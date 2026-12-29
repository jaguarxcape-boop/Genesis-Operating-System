import json
from pathlib import Path
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from lessons.notes_stream_parser import StudyNotesStreamParser
from portal.services.ai_service import (
    AIProviderPermanentError,
    AIProviderRateLimitError,
    AIService,
)

GOLDEN_PATH = (
    Path(__file__).resolve().parents[2]
    / 'docs'
    / 'plans'
    / 'fixtures'
    / 'study_notes_stream_golden.json'
)


def _run_parser(raw_stream: str, fallback_topic: str, chunk_size: int | None = None):
    parser = StudyNotesStreamParser()
    events = []
    if chunk_size is None:
        events.extend(parser.feed(raw_stream))
    else:
        for i in range(0, len(raw_stream), chunk_size):
            events.extend(parser.feed(raw_stream[i:i + chunk_size]))
    events.extend(parser.finish())
    return parser, events, parser.to_canonical_study_notes(fallback_topic=fallback_topic)


class StudyNotesStreamParserTests(SimpleTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        with GOLDEN_PATH.open('r', encoding='utf-8') as fh:
            cls.fixtures = json.load(fh)

    def test_golden_fixtures_match_full_1char_and_7char_chunks(self):
        self.assertGreaterEqual(len(self.fixtures), 4)
        for fixture in self.fixtures:
            for chunk_size in (None, 1, 7):
                with self.subTest(fixture=fixture['id'], chunk_size=chunk_size):
                    parser, events, canonical = _run_parser(
                        fixture['raw_stream'],
                        fixture['fallback_topic'],
                        chunk_size=chunk_size,
                    )
                    self.assertEqual(canonical, fixture['expected'])
                    if fixture['id'] == 'fallback_markdown_headings':
                        self.assertFalse(parser.saw_marker)
                        self.assertTrue(parser.used_heading_fallback)
                    else:
                        self.assertTrue(parser.saw_marker)
                        self.assertFalse(parser.used_heading_fallback)
                        self.assertTrue(any(e['event'] == 'block_start' for e in events))
                        self.assertTrue(any(e['event'] == 'block_end' for e in events))
                        # Preamble must never leak into emitted delta events.
                        joined_deltas = ''.join(e['text'] for e in events if e['event'] == 'delta')
                        self.assertNotIn('Sure! Here are your study notes.', joined_deltas)

    def test_math_less_than_and_html_tags_flush_immediately(self):
        parser = StudyNotesStreamParser()
        ev1 = parser.feed('<!-- block:overview -->\n')
        self.assertEqual(ev1[0]['event'], 'block_start')

        ev2 = parser.feed('Check $x < 5$ and 2 < 3 < 5 with <b>bold</b> text.')
        emitted = ''.join(e['text'] for e in ev2 if e['event'] == 'delta')
        self.assertIn('$x < 5$', emitted)
        self.assertIn('2 < 3 < 5', emitted)
        self.assertIn('<b>bold</b> text.', emitted)

    def test_unclosed_comment_newline_does_not_deadlock(self):
        parser = StudyNotesStreamParser()
        parser.feed('<!-- block:overview -->\n')
        ev = parser.feed('Before <!-- unclosed note\nAfter newline text')
        emitted = ''.join(e['text'] for e in ev if e['event'] == 'delta')
        self.assertIn('Before <!-- unclosed note\nAfter newline text', emitted)

    def test_unclosed_comment_over_120_chars_does_not_deadlock(self):
        parser = StudyNotesStreamParser()
        parser.feed('<!-- block:overview -->\n')
        long_fragment = '<!-- ' + ('a' * 130)
        ev = parser.feed(long_fragment)
        emitted = ''.join(e['text'] for e in ev if e['event'] == 'delta')
        self.assertEqual(emitted, long_fragment)


def _make_fake_stream_response(status_code=200, byte_chunks=None, text='', headers=None):
    resp = MagicMock()
    resp.status_code = status_code
    resp.text = text
    resp.headers = headers or {}
    resp.iter_content.return_value = iter(byte_chunks or [])
    return resp


class StreamOpenRouterTextTests(SimpleTestCase):
    def setUp(self):
        AIService._clear_openrouter_model_cooldowns()

    def tearDown(self):
        AIService._clear_openrouter_model_cooldowns()

    @patch('portal.services.ai_service.requests.post')
    def test_handles_comments_empty_choices_split_utf8_and_em_dash(self, mock_post):
        raw_stream = (
            ': OPENROUTER PROCESSING\n\n'
            'data: {"choices": [{"delta": {"content": "Hello \u2014 ɛ"}}]}\n\n'
            'data: {"choices": [], "usage": {"total_tokens": 12}}\n\n'
            'data: {"choices": [{"delta": {"content": "world"}}]}\n\n'
            'data: [DONE]\n\n'
        ).encode('utf-8')
        # Split mid-UTF8 byte boundary around 'ɛ' (0xC9 0x9B)
        split_at = raw_stream.index('ɛ'.encode('utf-8')) + 1
        resp = _make_fake_stream_response(
            status_code=200,
            byte_chunks=[raw_stream[:split_at], raw_stream[split_at:]],
        )
        mock_post.return_value = resp

        it, close_upstream = AIService.stream_openrouter_text(
            api_key='test-key',
            prompt='hi',
            system_prompt='sys',
            models=['model-a'],
        )
        chunks = list(it)
        close_upstream()

        self.assertEqual(''.join(chunks), 'Hello  -  ɛworld')
        resp.iter_content.assert_called_once_with(chunk_size=None, decode_unicode=False)
        sent_payload = mock_post.call_args.kwargs['json']
        self.assertTrue(sent_payload['stream'])
        self.assertNotIn('response_format', sent_payload)
        self.assertGreaterEqual(resp.close.call_count, 1)

    @patch('portal.services.ai_service.requests.post')
    def test_pre_first_token_failover_on_429_and_inline_error(self, mock_post):
        rate_limited = _make_fake_stream_response(
            status_code=429,
            text='Rate limit exceeded',
            headers={'Retry-After': '5'},
        )
        inline_error = _make_fake_stream_response(
            status_code=200,
            byte_chunks=[b'data: {"error": {"code": 502, "message": "upstream bad"}}\n\n'],
        )
        ok_resp = _make_fake_stream_response(
            status_code=200,
            byte_chunks=[
                b'data: {"choices": [{"delta": {"content": "Recovered"}}]}\n\n',
                b'data: [DONE]\n\n',
            ],
        )
        mock_post.side_effect = [rate_limited, inline_error, ok_resp]

        it, _ = AIService.stream_openrouter_text(
            api_key='test-key',
            prompt='hi',
            system_prompt='sys',
            models=['twi-model-1', 'twi-model-2', 'twi-model-3'],
        )
        self.assertEqual(''.join(list(it)), 'Recovered')
        tried_models = [c.kwargs['json']['model'] for c in mock_post.call_args_list]
        self.assertEqual(tried_models, ['twi-model-1', 'twi-model-2', 'twi-model-3'])

    @patch('portal.services.ai_service.requests.post')
    def test_mid_stream_error_does_not_fail_over_and_closes_socket(self, mock_post):
        resp_1 = _make_fake_stream_response(
            status_code=200,
            byte_chunks=[
                b'data: {"choices": [{"delta": {"content": "Part 1"}}]}\n\n',
                b'data: {"error": {"code": 503, "message": "dropped"}}\n\n',
            ],
        )
        resp_2 = _make_fake_stream_response(
            status_code=200,
            byte_chunks=[
                b'data: {"choices": [{"delta": {"content": "Should not run"}}]}\n\n',
                b'data: [DONE]\n\n',
            ],
        )
        mock_post.side_effect = [resp_1, resp_2]

        it, _ = AIService.stream_openrouter_text(
            api_key='test-key',
            prompt='hi',
            system_prompt='sys',
            models=['model-1', 'model-2'],
        )
        self.assertEqual(next(it), 'Part 1')
        with self.assertRaises(AIProviderPermanentError):
            next(it)
        self.assertEqual(mock_post.call_count, 1)
        self.assertGreaterEqual(resp_1.close.call_count, 1)

    @patch('portal.services.ai_service.requests.post')
    def test_all_429_raises_rate_limit_error(self, mock_post):
        mock_post.return_value = _make_fake_stream_response(
            status_code=429,
            text='Too many requests',
            headers={'Retry-After': '12'},
        )
        it, _ = AIService.stream_openrouter_text(
            api_key='test-key',
            prompt='hi',
            system_prompt='sys',
            models=['model-1'],
        )
        with self.assertRaises(AIProviderRateLimitError) as ctx:
            list(it)
        self.assertEqual(ctx.exception.retry_after_seconds, 12.0)

    @patch('portal.services.ai_service.requests.post')
    def test_close_upstream_closes_active_response(self, mock_post):
        def slow_chunks():
            yield b'data: {"choices": [{"delta": {"content": "First"}}]}\n\n'
            yield b'data: {"choices": [{"delta": {"content": "Second"}}]}\n\n'

        resp = MagicMock()
        resp.status_code = 200
        resp.headers = {}
        resp.iter_content.return_value = slow_chunks()
        mock_post.return_value = resp

        it, close_upstream = AIService.stream_openrouter_text(
            api_key='test-key',
            prompt='hi',
            system_prompt='sys',
            models=['model-1'],
        )
        self.assertEqual(next(it), 'First')
        close_upstream()
        resp.close.assert_called_once()
        # Idempotent second call
        close_upstream()
        resp.close.assert_called_once()
