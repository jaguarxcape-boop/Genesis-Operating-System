import json
import uuid
from pathlib import Path
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School
from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumSubject,
    GeneratedLessonPlan,
    PublicPlanGeneration,
)
from portal.services.ai_service import AIProviderPermanentError
from portal.tenant_context import clear_current_school_id, set_current_school_id

GOLDEN_PATH = (
    Path(__file__).resolve().parents[2]
    / 'docs'
    / 'plans'
    / 'fixtures'
    / 'study_notes_stream_golden.json'
)


def _parse_sse(raw_bytes: bytes) -> list[tuple[str, dict]]:
    text = raw_bytes.decode('utf-8')
    events = []
    for frame in text.split('\n\n'):
        frame = frame.strip()
        if not frame:
            continue
        ev_name = 'message'
        data_lines = []
        for line in frame.splitlines():
            if line.startswith('event:'):
                ev_name = line[len('event:'):].strip()
            elif line.startswith('data:'):
                data_lines.append(line[len('data:'):].strip())
        if data_lines:
            events.append((ev_name, json.loads('\n'.join(data_lines))))
    return events


def _collect_stream(response) -> bytes:
    chunks = []
    try:
        for chunk in response.streaming_content:
            chunks.append(chunk if isinstance(chunk, bytes) else chunk.encode('utf-8'))
    finally:
        response.close()
    return b''.join(chunks)


@override_settings(
    STUDY_NOTES_STREAMING_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class StreamLearnerNotesViewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        with GOLDEN_PATH.open('r', encoding='utf-8') as fh:
            fixtures = {f['id']: f for f in json.load(fh)}
        cls.science_fixture = fixtures['science_standard']
        cls.ghanaian_fixture = fixtures['ghanaian_language_l1']

        cls.school = School.objects.create(name='Stream Test School', subdomain='stream-test')
        User = get_user_model()
        cls.teacher = User.objects.create_user(
            username='stream.teacher@stream-test',
            password='password123',
            school=cls.school,
            role='TEACHER',
        )

        # Science indicator
        cls.sci_subject = CurriculumSubject.objects.create(name='Science')
        cls.b5_level = CurriculumLevel.objects.create(name='Basic 5')
        sci_strand = CurriculumStrand.objects.create(
            subject=cls.sci_subject, level=cls.b5_level, code='B5.3', name='Systems'
        )
        sci_sub = CurriculumSubStrand.objects.create(
            strand=sci_strand, code='B5.3.2', name='The Solar System'
        )
        sci_cs = CurriculumContentStandard.objects.create(
            sub_strand=sci_sub, code='B5.3.2.1', description='Understand the solar system.'
        )
        cls.sci_indicator = CurriculumIndicator.objects.create(
            content_standard=sci_cs,
            code='B5.3.2.1.1',
            description='Identify components of the solar system.',
        )

        # Ghanaian Language indicator
        cls.gh_subject = CurriculumSubject.objects.create(name='Ghanaian Language')
        gh_strand = CurriculumStrand.objects.create(
            subject=cls.gh_subject, level=cls.b5_level, code='B5.GL.1', name='Oral Language'
        )
        gh_sub = CurriculumSubStrand.objects.create(
            strand=gh_strand, code='B5.GL.1.1', name='Nkyekyɛmu ne Nkitahodi'
        )
        gh_cs = CurriculumContentStandard.objects.create(
            sub_strand=gh_sub, code='B5.GL.1.1.1', description='Understand basic sentence structure.'
        )
        cls.gh_indicator = CurriculumIndicator.objects.create(
            content_standard=gh_cs,
            code='B5.GL.1.1.1.1',
            description='Use sentences accurately in conversation.',
        )

    def _provider_config(self):
        return {
            'openrouter_api_key': 'test-key',
            'openrouter_models': ['default-model-1'],
            'ghanaian_language_openrouter_models': ['twi-special-1', 'twi-special-2'],
        }

    def tearDown(self):
        clear_current_school_id()

    @override_settings(STUDY_NOTES_STREAMING_ENABLED=False)
    def test_feature_flag_disabled_returns_503(self):
        anon = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        res = anon.post(
            '/api/lessons/public/stream-notes/',
            {'indicator_code': 'B5.3.2.1.1', 'subject': 'Science', 'level': 'Basic 5'},
            format='json',
        )
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.json()['code'], 'streaming_disabled')

        staff = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        staff.force_authenticate(user=self.teacher)
        res_auth = staff.post(
            '/api/lessons/stream-notes/',
            {'indicator_code': 'B5.3.2.1.1', 'subject': 'Science', 'level': 'Basic 5'},
            format='json',
        )
        self.assertEqual(res_auth.status_code, 503)
        self.assertEqual(res_auth.json()['code'], 'streaming_disabled')

    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_accept_event_stream_header_supported_and_errors_stay_json(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()
        raw = self.science_fixture['raw_stream']
        mock_stream.return_value = (
            iter([raw]),
            MagicMock(),
        )

        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        res = client.post(
            '/api/lessons/public/stream-notes/',
            {
                'indicator_code': 'B5.3.2.1.1',
                'subject': 'Science',
                'level': 'Basic 5',
                'visitor_id': str(uuid.uuid4()),
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
            HTTP_ACCEPT_ENCODING='gzip, deflate, br',
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn('text/event-stream', res['Content-Type'])
        self.assertEqual(res.get('Content-Encoding'), 'identity')
        b''.join(res.streaming_content)

        with override_settings(STUDY_NOTES_STREAMING_ENABLED=False):
            err_res = client.post(
                '/api/lessons/public/stream-notes/',
                {'indicator_code': 'B5.3.2.1.1', 'subject': 'Science', 'level': 'Basic 5'},
                format='json',
                HTTP_ACCEPT='text/event-stream',
            )
            self.assertEqual(err_res.status_code, 503)
            self.assertIn('application/json', err_res['Content-Type'])
            self.assertEqual(err_res.json()['code'], 'streaming_disabled')

    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_public_sse_streams_and_updates_telemetry(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()
        raw = self.science_fixture['raw_stream']
        mock_stream.return_value = (
            iter([raw[i:i + 19] for i in range(0, len(raw), 19)]),
            MagicMock(),
        )

        visitor_id = str(uuid.uuid4())
        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        res = client.post(
            '/api/lessons/public/stream-notes/',
            {
                'indicator_code': 'B5.3.2.1.1',
                'subject': 'Science',
                'level': 'Basic 5',
                'visitor_id': visitor_id,
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'text/event-stream; charset=utf-8')
        self.assertEqual(res['X-Accel-Buffering'], 'no')
        self.assertEqual(res['Cache-Control'], 'no-cache, no-transform')

        events = _parse_sse(_collect_stream(res))
        names = [e[0] for e in events]
        self.assertEqual(names[0], 'thinking')
        self.assertIn('block_start', names)
        self.assertIn('delta', names)
        self.assertIn('block_end', names)
        self.assertEqual(names[-1], 'complete')

        complete_data = events[-1][1]
        self.assertIsNone(complete_data['plan_id'])
        self.assertIsNotNone(complete_data['usage_id'])
        self.assertFalse(complete_data['stats']['marker_fallback_used'])

        sn = complete_data['plan_data']['study_notes']
        for key in ('topic', 'introduction', 'sections', 'examples', 'activity', 'key_words', 'summary', 'review_questions'):
            self.assertEqual(sn[key], self.science_fixture['expected'][key])

        gen = PublicPlanGeneration.objects.get(pk=complete_data['usage_id'])
        self.assertEqual(gen.status, PublicPlanGeneration.STATUS_SUCCEEDED)
        self.assertEqual(gen.http_status, 200)
        self.assertEqual(gen.used_fallback, False)

    @patch('lessons.views.stream_notes.close_old_connections')
    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_authenticated_persists_with_restored_tenant_context_and_closes_db_conn(
        self, mock_cfg, mock_stream, mock_close_db
    ):
        mock_cfg.return_value = self._provider_config()
        raw = self.science_fixture['raw_stream']
        mock_stream.return_value = (iter([raw]), MagicMock())

        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        client.force_authenticate(user=self.teacher)
        set_current_school_id(self.school.id)
        res = client.post(
            '/api/lessons/stream-notes/',
            {
                'indicator_code': 'B5.3.2.1.1',
                'subject': 'Science',
                'level': 'Basic 5',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200)
        mock_close_db.assert_called()

        # Simulate TenantMiddleware clearing ContextVar immediately when view returns response.
        clear_current_school_id()

        events = _parse_sse(_collect_stream(res))
        self.assertEqual(events[-1][0], 'complete')
        complete_data = events[-1][1]
        self.assertIsNotNone(complete_data['plan_id'])
        self.assertEqual(complete_data['version'], 1)

        plan = GeneratedLessonPlan.unfiltered_objects.get(pk=complete_data['plan_id'])
        self.assertEqual(plan.school_id, self.school.id)
        self.assertEqual(plan.teacher_id, self.teacher.id)
        self.assertEqual(plan.doc_type, GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES)

    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_ghanaian_language_requires_variant_and_uses_specialized_models(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()
        raw = self.ghanaian_fixture['raw_stream']
        mock_stream.return_value = (iter([raw]), MagicMock())

        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        bad = client.post(
            '/api/lessons/public/stream-notes/',
            {
                'indicator_code': 'B5.GL.1.1.1.1',
                'subject': 'Ghanaian Language',
                'level': 'Basic 5',
            },
            format='json',
        )
        self.assertEqual(bad.status_code, 400)

        ok = client.post(
            '/api/lessons/public/stream-notes/',
            {
                'indicator_code': 'B5.GL.1.1.1.1',
                'subject': 'Ghanaian Language',
                'level': 'Basic 5',
                'language_variant': 'Asante Twi',
            },
            format='json',
        )
        self.assertEqual(ok.status_code, 200)
        events = _parse_sse(_collect_stream(ok))
        # Ghanaian fixture has 1 section, so it triggers incomplete guard unless >= 2; verify model routing!
        self.assertEqual(
            mock_stream.call_args.kwargs['models'],
            ['twi-special-1', 'twi-special-2'],
        )
        self.assertTrue(any(e[0] in ('complete', 'error') for e in events))

    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_mid_stream_error_emits_error_and_does_not_persist_truncated_plan(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()

        def failing_gen():
            yield '<!-- block:topic -->\nPartial Topic\n<!-- block:overview -->\nHalf text'
            raise AIProviderPermanentError('upstream socket dropped')

        close_mock = MagicMock()
        mock_stream.return_value = (failing_gen(), close_mock)

        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        client.force_authenticate(user=self.teacher)
        before_count = GeneratedLessonPlan.unfiltered_objects.count()
        res = client.post(
            '/api/lessons/stream-notes/',
            {'indicator_code': 'B5.3.2.1.1', 'subject': 'Science', 'level': 'Basic 5'},
            format='json',
        )
        events = _parse_sse(_collect_stream(res))
        self.assertEqual(events[-1][0], 'error')
        self.assertEqual(events[-1][1]['code'], 'stream_failed')
        self.assertEqual(GeneratedLessonPlan.unfiltered_objects.count(), before_count)
        close_mock.assert_called_once()

    @patch('lessons.views.stream_notes.AIService.stream_openrouter_text')
    @patch('lessons.views.stream_notes.AIService.get_provider_config')
    def test_client_disconnect_closes_upstream_and_marks_public_failed(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()

        def infinite_gen():
            yield '<!-- block:topic -->\nSolar System\n'
            yield '<!-- block:overview -->\nMore text coming...'

        close_mock = MagicMock()
        mock_stream.return_value = (infinite_gen(), close_mock)

        visitor_id = str(uuid.uuid4())
        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        res = client.post(
            '/api/lessons/public/stream-notes/',
            {
                'indicator_code': 'B5.3.2.1.1',
                'subject': 'Science',
                'level': 'Basic 5',
                'visitor_id': visitor_id,
            },
            format='json',
        )
        it = iter(res.streaming_content)
        first = next(it)
        self.assertIn(b'thinking', first)
        # Read one chunk to open upstream, then abort client connection early.
        next(it)
        res.close()

        close_mock.assert_called_once()
        gen = PublicPlanGeneration.objects.filter(visitor_id=visitor_id).latest('id')
        self.assertEqual(gen.status, PublicPlanGeneration.STATUS_FAILED)
        self.assertEqual(gen.http_status, 499)

    @override_settings(PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=True)
    @patch('lessons.views.ai_plan.PublicLessonPlanThrottle.allow_request', return_value=False)
    @patch('lessons.views.ai_plan.PublicLessonPlanThrottle.wait', return_value=30.0)
    def test_public_throttle_returns_429_json_before_streaming(self, _mock_wait, _mock_allow):
        client = APIClient(HTTP_HOST='stream-test.genesisengine.org')
        res = client.post(
            '/api/lessons/public/stream-notes/',
            {'indicator_code': 'B5.3.2.1.1', 'subject': 'Science', 'level': 'Basic 5'},
            format='json',
        )
        self.assertEqual(res.status_code, 429)
        self.assertIn('application/json', res['Content-Type'])
