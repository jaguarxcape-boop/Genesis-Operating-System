"""Comprehensive tests for card-by-card Assessment Tools question streaming."""

from __future__ import annotations

import json
from unittest.mock import MagicMock, patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumSubject,
)
from portal.services.ai_service import AIProviderPermanentError, AIProviderRateLimitError
from portal.services.question_balancer import (
    QuestionBalancer,
    generate_balanced_sequence,
    remap_single_question_to_key,
)

from .models import PublicQuestionGeneration, SystemRateLimitTracker
from .question_stream_parser import NdjsonQuestionStreamParser


def _parse_sse(raw_bytes: bytes) -> list[tuple[str, dict]]:
    text = raw_bytes.decode('utf-8')
    events: list[tuple[str, dict]] = []
    for frame in text.split('\n\n'):
        frame = frame.strip()
        if not frame:
            continue
        ev_name = 'message'
        data_lines: list[str] = []
        for line in frame.splitlines():
            if line.startswith('event:'):
                ev_name = line[len('event:'):].strip()
            elif line.startswith('data:'):
                data_lines.append(line[len('data:'):].strip())
        if data_lines:
            events.append((ev_name, json.loads('\n'.join(data_lines))))
    return events


def _collect_stream(response) -> bytes:
    chunks: list[bytes] = []
    try:
        for chunk in response.streaming_content:
            chunks.append(chunk if isinstance(chunk, bytes) else chunk.encode('utf-8'))
    finally:
        response.close()
    return b''.join(chunks)


def _mcq(
    question_text: str,
    options: dict[str, str] | None = None,
    correct_answer: str = 'B',
    explanation: str = 'Option B is correct because of the core principle.',
    difficulty: str = 'core',
    **extra,
) -> dict:
    return {
        'question_text': question_text,
        'options': options or {
            'A': 'First plausible distractor',
            'B': 'The verified correct response',
            'C': 'Second plausible distractor',
            'D': 'Third plausible distractor',
        },
        'correct_answer': correct_answer,
        'explanation': explanation,
        'difficulty': difficulty,
        **extra,
    }


def _nested_subjective(
    strand: str = 'Number',
    indicator_ids: list[int] | None = None,
    prompt_prefix: str = 'Solve',
    with_marks: bool = False,
) -> dict:
    step_field = (
        {
            'marks': 2,
            'marking_scheme': {
                'steps': [
                    {'description': 'Show correct method', 'marks': 1},
                    {'description': 'State final answer', 'marks': 1},
                ]
            },
        }
        if with_marks
        else {
            'marking_guidance': {
                'steps': [
                    {'description': 'Show correct method'},
                    {'description': 'State final answer'},
                ]
            }
        }
    )
    q = {
        'strand': strand,
        'sub_questions': [
            {
                'label': 'a',
                'prompt_text': f'{prompt_prefix}: Use the data to answer parts (i) and (ii).',
                'sub_questions': [
                    {
                        'label': 'i',
                        'prompt_text': f'{prompt_prefix} the first part.',
                        'requires_diagram': False,
                        'diagram_spec': None,
                        'model_answer': '12',
                        **step_field,
                    },
                    {
                        'label': 'ii',
                        'prompt_text': f'{prompt_prefix} the second part.',
                        'requires_diagram': False,
                        'diagram_spec': None,
                        'model_answer': '24',
                        **step_field,
                    },
                ],
            }
        ],
    }
    if with_marks:
        q['total_marks'] = 4
    if indicator_ids is not None:
        q['indicator_ids'] = indicator_ids
    return q


class NdjsonQuestionStreamParserTests(TestCase):
    def test_parses_single_character_chunks_and_nested_objects(self):
        parser = NdjsonQuestionStreamParser()
        obj1 = {
            'question_text': 'Find the volume of the cuboid with length $8\\text{ cm}$.',
            'options': {'A': '$96$', 'B': '$48$', 'C': '$24$', 'D': '$14$'},
            'correct_answer': 'A',
            'explanation': 'Multiply $8 \\times 4 \\times 3 = 96$.',
            'difficulty': 'core',
            'visual': {
                'version': 1,
                'type': 'mensuration_shape',
                'shape': 'cuboid',
                'dimensions': {'length': '8 cm', 'width': '4 cm', 'height': '3 cm'},
            },
        }
        obj2 = _nested_subjective(indicator_ids=[7])
        payload = json.dumps(obj1) + '\n' + json.dumps(obj2, indent=2) + '\n'

        parsed = []
        for ch in payload:
            parsed.extend(parser.feed(ch))
        parsed.extend(parser.finish())

        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0]['visual']['dimensions']['length'], '8 cm')
        self.assertEqual(parsed[1]['sub_questions'][0]['sub_questions'][1]['label'], 'ii')
        self.assertEqual(parser.parse_errors, 0)

    def test_handles_markdown_fences_leading_chatter_and_stray_quotes(self):
        parser = NdjsonQuestionStreamParser()
        raw = (
            'Here are your 2 "WAEC-style" questions:\n'
            '```json\n'
            '{"question_text": "What is \\"photosynthesis\\" in green plants?", '
            '"options": {"A": "Light food making", "B": "Respiration", "C": "Decay", "D": "Osmosis"}, '
            '"correct_answer": "A", "explanation": "Plants make food using light.", "difficulty": "core",}\n'
            '{"question_text": "Find $x$ if $\\{1, 2\\} \\cup \\{3\\}$ has size $x$.", '
            '"options": {"A": "1", "B": "2", "C": "3", "D": "4"}, '
            '"correct_answer": "C", "explanation": "There are 3 distinct elements, } not counted.", '
            '"difficulty": "core"}\n'
            '```\n'
            'Hope these help!'
        )

        # Feed in awkward 7-char slices
        parsed = []
        for idx in range(0, len(raw), 7):
            parsed.extend(parser.feed(raw[idx:idx + 7]))
        parsed.extend(parser.finish())

        self.assertEqual(len(parsed), 2)
        self.assertIn('"photosynthesis"', parsed[0]['question_text'])
        self.assertEqual(parsed[1]['correct_answer'], 'C')
        self.assertIn('elements, } not counted.', parsed[1]['explanation'])

    def test_repairs_unescaped_latex_backslashes_and_trailing_commas(self):
        parser = NdjsonQuestionStreamParser()
        raw = (
            '{"question_text": "Find $\\sqrt{16}$ and angle $90\\circ$ with \\underline{steps}.",'
            ' "options": {"A": "$4$", "B": "$8$", "C": "$16$", "D": "$2$",},'
            ' "correct_answer": "A",'
            ' "explanation": "Because $\\sqrt{16} = 4$.",'
            ' "difficulty": "core",}'
        )
        parsed = parser.feed(raw) + parser.finish()
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]['correct_answer'], 'A')
        self.assertIn('sqrt{16}', parsed[0]['question_text'])

    def test_unwraps_accidental_questions_envelope_and_discards_truncated_tail(self):
        parser = NdjsonQuestionStreamParser()
        envelope = json.dumps({
            'instructions': 'Answer all questions clearly.',
            'questions': [
                {'question_text': 'Q1 text here?', 'correct_answer': 'A'},
                {'question_text': 'Q2 text here?', 'correct_answer': 'C'},
            ],
        })
        parsed = parser.feed(envelope + '\n{"question_text": "truncated')
        parsed.extend(parser.finish())

        self.assertEqual(len(parsed), 2)
        self.assertEqual(parser.envelope_instructions, 'Answer all questions clearly.')
        self.assertEqual(parser.parse_errors, 1)


class QuestionBalancerStreamingHelpersTests(TestCase):
    def test_generate_balanced_sequence_respects_existing_counts(self):
        seq = generate_balanced_sequence(
            4,
            existing_counts={'A': 2, 'B': 2, 'C': 0, 'D': 0},
        )
        self.assertEqual(len(seq), 4)
        self.assertEqual(seq.count('A'), 0)
        self.assertEqual(seq.count('B'), 0)
        self.assertEqual(seq.count('C'), 2)
        self.assertEqual(seq.count('D'), 2)

    def test_remap_single_question_to_key_and_preserves_self_referential(self):
        q = _mcq(
            'Which gas is essential for respiration?',
            options={'A': 'Nitrogen', 'B': 'Oxygen', 'C': 'Argon', 'D': 'Neon'},
            correct_answer='B',
            explanation='Option B is correct because cells use oxygen for aerobic respiration.',
        )
        remapped = remap_single_question_to_key(q, 'D')
        self.assertEqual(remapped['correct_answer'], 'D')
        self.assertEqual(remapped['options']['D'], 'Oxygen')
        self.assertIn('Option D is correct', remapped['explanation'])

        self_ref = _mcq(
            'Which statement holds?',
            options={'A': 'One', 'B': 'Two', 'C': 'Both A and B', 'D': 'None of the above'},
            correct_answer='C',
            explanation='Both A and B are true.',
        )
        untouched = remap_single_question_to_key(self_ref, 'A')
        self.assertEqual(untouched['correct_answer'], 'C')
        self.assertEqual(untouched['options']['C'], 'Both A and B')


@override_settings(
    QUESTION_STREAMING_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
    LEARNER_QUESTION_VISUALS_ENABLED=True,
    ENHANCED_MATH_VISUALS_ENABLED=True,
)
class PublicQuestionStreamViewTests(TestCase):
    URL = '/api/ai-coach/question-generator/public/generate/stream/'

    @classmethod
    def setUpTestData(cls):
        cls.b5 = CurriculumLevel.objects.create(name='Basic 5')

        # Mathematics (text-only indicator)
        cls.math_subj = CurriculumSubject.objects.create(name='Mathematics')
        math_strand = CurriculumStrand.objects.create(
            subject=cls.math_subj, level=cls.b5, code='B5.1', name='Number'
        )
        math_sub = CurriculumSubStrand.objects.create(
            strand=math_strand, code='B5.1.1', name='Whole Numbers'
        )
        math_cs = CurriculumContentStandard.objects.create(
            sub_strand=math_sub, code='B5.1.1.1', description='Operations on whole numbers.'
        )
        cls.math_ind = CurriculumIndicator.objects.create(
            content_standard=math_cs,
            code='B5.1.1.1.1',
            description='Solve multi-step arithmetic problems involving whole numbers.',
            needs_diagram=False,
        )
        cls.math_ind_2 = CurriculumIndicator.objects.create(
            content_standard=math_cs,
            code='B5.1.1.1.2',
            description='Apply properties of operations to mental calculation.',
            needs_diagram=False,
        )

        # Mathematics (diagram-suitable indicator for split-batch + visual sanitization)
        geom_strand = CurriculumStrand.objects.create(
            subject=cls.math_subj, level=cls.b5, code='B5.3', name='Geometry and Measurement'
        )
        geom_sub = CurriculumSubStrand.objects.create(
            strand=geom_strand, code='B5.3.2', name='Measurement'
        )
        geom_cs = CurriculumContentStandard.objects.create(
            sub_strand=geom_sub, code='B5.3.2.2', description='Calculate volume of cuboids.'
        )
        cls.math_diag_ind = CurriculumIndicator.objects.create(
            content_standard=geom_cs,
            code='B5.3.2.2.2',
            description='Calculate the volume of a cuboid given its dimensions in centimetres.',
            needs_diagram=True,
            diagram_types=['mensuration_shape'],
            allow_diagram_labels=True,
        )

        # Science indicator
        cls.sci_subj = CurriculumSubject.objects.create(name='Science')
        sci_strand = CurriculumStrand.objects.create(
            subject=cls.sci_subj, level=cls.b5, code='B5.2', name='Cycles'
        )
        sci_sub = CurriculumSubStrand.objects.create(
            strand=sci_strand, code='B5.2.1', name='Earth Science'
        )
        sci_cs = CurriculumContentStandard.objects.create(
            sub_strand=sci_sub, code='B5.2.1.1', description='Understand the water cycle.'
        )
        cls.sci_ind = CurriculumIndicator.objects.create(
            content_standard=sci_cs,
            code='B5.2.1.1.1',
            description='Explain the processes of evaporation and condensation.',
            needs_diagram=False,
        )

        # Ghanaian Language indicator
        cls.gh_subj = CurriculumSubject.objects.create(name='Ghanaian Language')
        gh_strand = CurriculumStrand.objects.create(
            subject=cls.gh_subj, level=cls.b5, code='B5.GL.1', name='Oral Language'
        )
        gh_sub = CurriculumSubStrand.objects.create(
            strand=gh_strand, code='B5.GL.1.1', name='Reading Comprehension'
        )
        gh_cs = CurriculumContentStandard.objects.create(
            sub_strand=gh_sub, code='B5.GL.1.1.1', description='Read passages accurately.'
        )
        cls.gh_ind = CurriculumIndicator.objects.create(
            content_standard=gh_cs,
            code='B5.GL.1.1.1.1',
            description='Answer comprehension questions in Twi.',
        )

    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def tearDown(self):
        cache.clear()

    def _provider_config(self, api_key: str = 'test-openrouter-key'):
        return {
            'openrouter_api_key': api_key,
            'openrouter_models': ['google/gemini-2.5-flash-lite'],
            'ghanaian_language_openrouter_models': ['google/gemini-3.1-flash-lite', 'google/gemini-2.5-flash-lite'],
        }

    @override_settings(QUESTION_STREAMING_ENABLED=False)
    def test_feature_flag_disabled_returns_503_json_even_for_event_stream_accept(self):
        res = self.client.post(
            self.URL,
            {'indicator': self.sci_ind.pk, 'quantity': 3, 'bloom_level': 3, 'difficulty_level': 'core'},
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 503)
        self.assertIn('application/json', res['Content-Type'])
        self.assertEqual(res.json()['code'], 'streaming_disabled')

    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_missing_openrouter_key_returns_503_streaming_unavailable(self, mock_cfg):
        mock_cfg.return_value = self._provider_config(api_key='')
        res = self.client.post(
            self.URL,
            {'indicator': self.sci_ind.pk, 'quantity': 3, 'bloom_level': 3, 'difficulty_level': 'core'},
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 503)
        self.assertIn('application/json', res['Content-Type'])
        self.assertEqual(res.json()['code'], 'streaming_unavailable')

    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_pre_stream_400_returns_json_with_event_stream_accept_header(self, mock_cfg):
        mock_cfg.return_value = self._provider_config()
        res = self.client.post(
            self.URL,
            {'quantity': 999},  # Missing indicator, bloom, difficulty, quantity out of bounds
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('application/json', res['Content-Type'])
        self.assertIn('quantity', res.json())

        # Invalid continue_context also returns JSON 400 pre-stream
        res_bad_ctx = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 2,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'continue_context': {'existing_answer_counts': {'Z': 2}},
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res_bad_ctx.status_code, 400)
        self.assertIn('application/json', res_bad_ctx['Content-Type'])

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_mcq_math_streaming_autocorrects_drops_stops_early_and_persists_telemetry(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        close_mock = MagicMock()

        q_verified_1 = _mcq(
            'What is the value of $6 \\times 7$?',
            options={'A': '$36$', 'B': '$42$', 'C': '$48$', 'D': '$49$'},
            correct_answer='B',
            explanation='Six multiplied by seven equals forty-two.',
        )
        # Miskeyed: says A ($11$) instead of C ($13$) -> math_checker auto-corrects to C before rebalancing
        q_autocorrect = _mcq(
            'Evaluate $8 + 5$.',
            options={'A': '$11$', 'B': '$12$', 'C': '$13$', 'D': '$14$'},
            correct_answer='A',
            explanation='Adding eight and five gives thirteen.',
        )
        # Unfixable arithmetic: $9 + 9 = 18$, none of the options is 18 -> dropped by math_checker
        q_dropped = _mcq(
            'What is $9 + 9$?',
            options={'A': '$15$', 'B': '$16$', 'C': '$17$', 'D': '$19$'},
            correct_answer='B',
            explanation='Nine plus nine.',
        )
        q_verified_2 = _mcq(
            'Calculate $15 - 6$.',
            options={'A': '$8$', 'B': '$9$', 'C': '$10$', 'D': '$11$'},
            correct_answer='B',
            explanation='Fifteen minus six equals nine.',
        )
        # Extra 5th item that should never be emitted because target=3 is already met
        q_extra = _mcq(
            'Calculate $4 \\times 5$.',
            options={'A': '$15$', 'B': '$20$', 'C': '$25$', 'D': '$30$'},
            correct_answer='B',
            explanation='Four times five is twenty.',
        )

        ndjson_lines = [
            json.dumps(q) + '\n'
            for q in (q_verified_1, q_autocorrect, q_dropped, q_verified_2, q_extra)
        ]
        # Stream each line split into two chunks to test incremental streaming
        chunks = []
        for line in ndjson_lines:
            mid = len(line) // 2
            chunks.extend([line[:mid], line[mid:]])

        mock_stream.return_value = (iter(chunks), close_mock)

        res = self.client.post(
            self.URL,
            {
                'indicator': self.math_ind.pk,
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Encoding'], 'identity')
        self.assertEqual(res['Cache-Control'], 'no-cache, no-transform')
        self.assertEqual(res['X-Accel-Buffering'], 'no')
        self.assertIn('text/event-stream', res['Content-Type'])

        events = _parse_sse(_collect_stream(res))
        ev_names = [name for name, _ in events]
        self.assertEqual(ev_names[0], 'thinking')
        self.assertEqual(ev_names[-1], 'complete')

        q_events = [data for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 3)
        self.assertEqual([ev['index'] for ev in q_events], [0, 1, 2])
        self.assertEqual([ev['delivered_count'] for ev in q_events], [1, 2, 3])
        self.assertTrue(all(ev['requested_count'] == 3 for ev in q_events))

        # Auto-corrected card has auto_corrected=True and its correct option resolves to $13$
        corrected_card = q_events[1]['question']
        self.assertTrue(corrected_card.get('auto_corrected'))
        self.assertEqual(corrected_card['options'][corrected_card['correct_answer']], '$13$')

        # Early close invoked when delivered_count reached requested_count (3)
        close_mock.assert_called()

        complete = events[-1][1]
        self.assertEqual(complete['provider'], 'openrouter')
        self.assertEqual(complete['source_type'], 'curriculum')
        self.assertEqual(complete['generation_status'], 'complete')
        self.assertEqual(complete['requested_count'], 3)
        self.assertEqual(complete['delivered_count'], 3)
        self.assertEqual(complete['omitted_count'], 0)
        self.assertEqual(complete['warnings'], [])

        # Verify DB telemetry row
        rec = PublicQuestionGeneration.objects.get(pk=complete['generation_id'])
        self.assertEqual(rec.status, PublicQuestionGeneration.STATUS_SUCCEEDED)
        self.assertEqual(rec.http_status, 200)
        self.assertEqual(rec.quantity_generated, 3)
        self.assertEqual(rec.math_verified, 2)
        self.assertEqual(rec.math_corrected, 1)
        self.assertEqual(rec.math_dropped, 1)
        self.assertIsNotNone(rec.completed_at)
        self.assertIsNotNone(rec.avg_quality_score)

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_mcq_streaming_balances_answer_keys_across_stream(self, mock_cfg, mock_stream):
        mock_cfg.return_value = self._provider_config()
        # All 8 questions initially have correct_answer='B'
        lines = [
            json.dumps(
                _mcq(
                    f'Explain evaporation scenario number {i + 1} in the water cycle.',
                    options={
                        'A': f'Condensation distraction {i + 1}',
                        'B': f'Liquid turns to vapour {i + 1}',
                        'C': f'Freezing distraction {i + 1}',
                        'D': f'Melting distraction {i + 1}',
                    },
                    correct_answer='B',
                    explanation=f'Option B is correct for scenario {i + 1}.',
                )
            ) + '\n'
            for i in range(8)
        ]
        mock_stream.return_value = (iter(lines), MagicMock())

        res = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 8,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events = _parse_sse(_collect_stream(res))
        q_events = [data['question'] for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 8)

        answers = [q['correct_answer'] for q in q_events]
        counts = {k: answers.count(k) for k in ('A', 'B', 'C', 'D')}
        self.assertEqual(counts, {'A': 2, 'B': 2, 'C': 2, 'D': 2})

        for idx, q in enumerate(q_events):
            ans = q['correct_answer']
            self.assertEqual(q['options'][ans], f'Liquid turns to vapour {idx + 1}')
            self.assertIn(f'Option {ans} is correct', q['explanation'])

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_visual_sanitization_strips_leaked_answer_and_keeps_answer_visual(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        leaked_visual_q = _mcq(
            'Look at the coordinate graph shown. Write the equation of the line.',
            options={
                'A': '$y = 2x + 1$',
                'B': '$y = 2x - 1$',
                'C': '$y = x + 2$',
                'D': '$y = 3x + 1$',
            },
            correct_answer='A',
            explanation='The line has gradient 2 and y-intercept 1.',
            visual={
                'version': 1,
                'type': 'coordinate_graph',
                'x_min': 0,
                'x_max': 6,
                'y_min': 0,
                'y_max': 12,
                'points': [{'x': 2, 'y': 5, 'label': 'A'}],
                'lines': [{'x1': 0, 'y1': 1, 'x2': 5, 'y2': 11, 'label': 'y = 2x + 1'}],
            },
        )
        mock_stream.return_value = (iter([json.dumps(leaked_visual_q) + '\n']), MagicMock())

        res = self.client.post(
            self.URL,
            {
                'indicator': self.math_diag_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'more',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events = _parse_sse(_collect_stream(res))
        q_events = [data['question'] for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 1)
        q = q_events[0]
        self.assertIn('visual', q)
        self.assertNotIn('label', q['visual']['lines'][0])
        self.assertEqual(q['answer_visual']['lines'][0]['label'], 'y = 2x + 1')

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_continue_context_sets_global_index_balances_remaining_and_avoids_duplicates(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        duplicate_stem = 'Already delivered question about whole numbers?'
        fresh_lines = [
            json.dumps(_mcq(duplicate_stem, indicator_ids=[self.math_ind_2.pk])) + '\n',
            *[
                json.dumps(
                    _mcq(
                        f'Fresh continued question number {i + 1} on mental arithmetic?',
                        options={
                            'A': f'Option alpha {i + 1}',
                            'B': f'Option beta {i + 1}',
                            'C': f'Option gamma {i + 1}',
                            'D': f'Option delta {i + 1}',
                        },
                        correct_answer='A',
                        explanation='Mental calculation method.',
                        indicator_ids=[self.math_ind_2.pk],
                    )
                ) + '\n'
                for i in range(4)
            ],
        ]
        mock_stream.return_value = (iter(fresh_lines), MagicMock())

        res = self.client.post(
            self.URL,
            {
                'indicators': [self.math_ind.pk, self.math_ind_2.pk],
                'quantity': 4,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'continue_context': {
                    'start_index': 4,
                    'existing_stems': [duplicate_stem],
                    'existing_answer_counts': {'A': 2, 'B': 2, 'C': 0, 'D': 0},
                    'existing_visuals_delivered': 1,
                    'existing_indicator_codes': [self.math_ind.code],
                },
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 200)
        events = _parse_sse(_collect_stream(res))
        q_events = [data for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 4)
        self.assertEqual([ev['index'] for ev in q_events], [4, 5, 6, 7])
        self.assertEqual([ev['delivered_count'] for ev in q_events], [1, 2, 3, 4])

        # Duplicate stem was skipped
        stems = [ev['question']['question_text'] for ev in q_events]
        self.assertNotIn(duplicate_stem, stems)

        # Prompt included <ALREADY_GENERATED> and uncovered indicator priority
        prompt_sent = mock_stream.call_args.kwargs['prompt']
        self.assertIn('<ALREADY_GENERATED>', prompt_sent)
        self.assertIn(duplicate_stem, prompt_sent)
        self.assertIn(self.math_ind_2.code, prompt_sent)

        # Remaining answer keys balanced against existing {A:2, B:2, C:0, D:0} -> 2 C + 2 D
        answers = [ev['question']['correct_answer'] for ev in q_events]
        self.assertEqual(answers.count('A'), 0)
        self.assertEqual(answers.count('B'), 0)
        self.assertEqual(answers.count('C'), 2)
        self.assertEqual(answers.count('D'), 2)

        # Prior covered indicator code counts as covered -> zero uncovered indicators
        complete = events[-1][1]
        self.assertEqual(complete['coverage']['uncovered_indicators'], [])
        self.assertEqual(complete['generation_status'], 'complete')

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_split_batch_streams_diagram_slice_then_text_slice_sequentially(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()

        def _cuboid_q(idx: int, l: int, w: int, h: int) -> dict:
            vol = l * w * h
            return _mcq(
                f'Look at cuboid {idx} shown. What is its volume?',
                options={
                    'A': f'${vol}\\text{{ cm}}^3$',
                    'B': f'${vol + 10}\\text{{ cm}}^3$',
                    'C': f'${vol + 20}\\text{{ cm}}^3$',
                    'D': f'${vol + 30}\\text{{ cm}}^3$',
                },
                correct_answer='A',
                explanation=f'Volume is {l} x {w} x {h} = {vol} cubic centimetres.',
                visual={
                    'version': 1,
                    'type': 'mensuration_shape',
                    'shape': 'cuboid',
                    'dimensions': {'length': f'{l} cm', 'width': f'{w} cm', 'height': f'{h} cm'},
                },
            )

        diag_slice = [
            json.dumps(_cuboid_q(1, 5, 4, 2)) + '\n',
            json.dumps(_cuboid_q(2, 6, 3, 2)) + '\n',
            json.dumps(_cuboid_q(3, 7, 2, 2)) + '\n',
        ]
        text_slice = [
            json.dumps(
                _mcq(
                    f'A rectangular box {i} holds 10 blocks per layer and has {i + 2} layers. How many blocks fit in total?',
                    options={
                        'A': f'{10 * (i + 2)}',
                        'B': f'{10 * (i + 1)}',
                        'C': f'{10 * (i + 3)}',
                        'D': f'{5 * (i + 2)}',
                    },
                    correct_answer='A',
                    explanation='Multiply blocks per layer by the number of layers.',
                )
            ) + '\n'
            for i in range(1, 5)
        ]

        close_diag = MagicMock()
        close_text = MagicMock()
        mock_stream.side_effect = [
            (iter(diag_slice), close_diag),
            (iter(text_slice), close_text),
        ]

        # Basic 5 Math diagram indicator, quantity=5, visual_mode='auto' -> target_diagrams=2, text_count=3 (split batch!)
        res = self.client.post(
            self.URL,
            {
                'indicator': self.math_diag_ind.pk,
                'quantity': 5,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'auto',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 200)
        events = _parse_sse(_collect_stream(res))

        self.assertEqual(mock_stream.call_count, 2)
        thinking_labels = [data['label'] for name, data in events if name == 'thinking']
        self.assertEqual(
            thinking_labels,
            ['Designing diagram questions…', 'Writing remaining questions…'],
        )

        q_events = [data for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 5)
        self.assertEqual([ev['index'] for ev in q_events], [0, 1, 2, 3, 4])
        # First 2 cards carry diagrams, remaining 3 are text-only
        self.assertIn('visual', q_events[0]['question'])
        self.assertIn('visual', q_events[1]['question'])
        self.assertNotIn('visual', q_events[2]['question'])
        self.assertNotIn('visual', q_events[3]['question'])
        self.assertNotIn('visual', q_events[4]['question'])

        close_diag.assert_called()
        close_text.assert_called()

        complete = events[-1][1]
        self.assertEqual(complete['visual_summary']['visuals_delivered'], 2)
        self.assertTrue(complete['visual_summary']['quota_met'])
        self.assertEqual(complete['generation_status'], 'complete')

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_subjective_streaming_strips_marks_validates_and_emits_exam_metadata(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()

        invalid_q = {'strand': '', 'sub_questions': []}
        valid_q1 = _nested_subjective(
            strand='Number',
            indicator_ids=[self.math_ind.pk],
            prompt_prefix='Set A',
            with_marks=True,
        )
        valid_q2 = _nested_subjective(
            strand='Number',
            indicator_ids=[self.math_ind.pk],
            prompt_prefix='Set B',
            with_marks=False,
        )
        chunks = [
            json.dumps(invalid_q) + '\n',
            json.dumps(valid_q1) + '\n',
            json.dumps(valid_q2) + '\n',
        ]
        mock_stream.return_value = (iter(chunks), MagicMock())

        res = self.client.post(
            self.URL,
            {
                'indicator': self.math_ind.pk,
                'quantity': 2,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'question_format': 'subjective',
                'part_layout': 'nested',
                'subquestion_count': 2,
                'continue_context': {
                    'start_index': 2,
                    'existing_stems': ['Earlier subjective problem'],
                },
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 200)
        events = _parse_sse(_collect_stream(res))

        q_events = [data for name, data in events if name == 'question']
        self.assertEqual(len(q_events), 2)
        self.assertEqual([ev['index'] for ev in q_events], [2, 3])
        self.assertEqual([ev['question']['question_number'] for ev in q_events], [3, 4])

        # Mark allocations stripped and marking_scheme converted to marking_guidance
        first_q = q_events[0]['question']
        self.assertNotIn('total_marks', first_q)
        leaf = first_q['sub_questions'][0]['sub_questions'][0]
        self.assertNotIn('marks', leaf)
        self.assertNotIn('marking_scheme', leaf)
        self.assertIn('marking_guidance', leaf)
        self.assertEqual(first_q['indicator_code'], self.math_ind.code)
        self.assertEqual(first_q['indicator_id'], self.math_ind.pk)
        self.assertEqual(first_q['indicator_codes'], [self.math_ind.code])
        self.assertEqual(first_q['indicator_ids'], [self.math_ind.pk])

        complete = events[-1][1]
        self.assertEqual(complete['question_format'], 'subjective')
        self.assertEqual(complete['part_layout'], 'nested')
        self.assertEqual(complete['subquestion_count'], 2)
        self.assertEqual(complete['exam_metadata']['class_level'], 'Basic 5')
        self.assertEqual(complete['exam_metadata']['subject'], 'Mathematics')
        self.assertIn('instructions', complete['exam_metadata'])

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_client_abort_closes_upstream_and_marks_generation_cleanly(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        close_mock = MagicMock()

        def slow_stream():
            yield json.dumps(_mcq('First water cycle question about evaporation?')) + '\n'
            yield json.dumps(_mcq('Second water cycle question about condensation?')) + '\n'
            yield json.dumps(_mcq('Third water cycle question about precipitation?')) + '\n'

        mock_stream.return_value = (slow_stream(), close_mock)

        res = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 200)

        # Read thinking + first question frame, then simulate client disconnect via close()
        it = iter(res.streaming_content)
        first_chunk = next(it)
        second_chunk = next(it)
        self.assertIn(b'event: thinking', first_chunk if isinstance(first_chunk, bytes) else first_chunk.encode())
        self.assertIn(b'event: question', second_chunk if isinstance(second_chunk, bytes) else second_chunk.encode())
        res.close()

        close_mock.assert_called_once()
        rec = PublicQuestionGeneration.objects.latest('id')
        self.assertEqual(rec.status, PublicQuestionGeneration.STATUS_FAILED)
        self.assertEqual(rec.http_status, 499)
        self.assertEqual(rec.quantity_generated, 1)
        self.assertIsNotNone(rec.completed_at)

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_mid_stream_rate_limit_emits_error_with_delivered_count(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        close_mock = MagicMock()

        def failing_stream():
            yield json.dumps(_mcq('First question delivered before rate limit?')) + '\n'
            raise AIProviderRateLimitError('Rate limited upstream', retry_after_seconds=12.0)

        mock_stream.return_value = (failing_stream(), close_mock)

        res = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events = _parse_sse(_collect_stream(res))
        self.assertEqual(events[-1][0], 'error')
        err = events[-1][1]
        self.assertEqual(err['code'], 'rate_limited')
        self.assertEqual(err['delivered_count'], 1)
        self.assertEqual(err['retry_after_seconds'], 12.0)
        close_mock.assert_called()

        rec = PublicQuestionGeneration.objects.get(pk=err['generation_id'])
        self.assertEqual(rec.status, PublicQuestionGeneration.STATUS_FAILED)
        self.assertEqual(rec.http_status, 429)
        self.assertEqual(rec.quantity_generated, 1)

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_ghanaian_language_routing_and_uploaded_source_metadata(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        twi_q = _mcq(
            'Asem bɛn na ɛkyerɛ anigye wɔ akenkan no mu?',
            options={'A': 'Anigye', 'B': 'Awerɛhow', 'C': 'Abufuw', 'D': 'Ehu'},
            correct_answer='A',
            explanation='Anigye kyerɛ asomdwoe ne ahosɛpɛw.',
        )
        mock_stream.return_value = (iter([json.dumps(twi_q) + '\n']), MagicMock())

        res_gh = self.client.post(
            self.URL,
            {
                'indicator': self.gh_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'language_dialect': 'asante_twi',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events_gh = _parse_sse(_collect_stream(res_gh))
        self.assertEqual(
            mock_stream.call_args.kwargs['models'],
            ['google/gemini-3.1-flash-lite', 'google/gemini-2.5-flash-lite'],
        )
        complete_gh = events_gh[-1][1]
        self.assertTrue(complete_gh['language_review_required'])
        self.assertEqual(complete_gh['language_dialect'], 'asante_twi')

        # Uploaded source material request
        src_q = _mcq(
            'According to the uploaded notes, which process forms clouds?',
            source_reference='notes.pdf p.2',
        )
        mock_stream.return_value = (iter([json.dumps(src_q) + '\n']), MagicMock())
        res_src = self.client.post(
            self.URL,
            {
                'source_material': {
                    'content': 'Water vapour cools and condenses into clouds in the sky.',
                    'files': ['notes.pdf'],
                    'subject': 'Science',
                    'level': 'Basic 5',
                },
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events_src = _parse_sse(_collect_stream(res_src))
        q_src = [data['question'] for name, data in events_src if name == 'question'][0]
        self.assertEqual(q_src['source_reference'], 'notes.pdf p.2')
        complete_src = events_src[-1][1]
        self.assertEqual(complete_src['source_type'], 'uploaded_material')
        self.assertEqual(complete_src['source_files'], ['notes.pdf'])

    @patch('ai_coach_questions.stream_views.RateLimitService.reserve_system_quota')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_system_quota_exceeded_returns_429_json_and_marks_rate_limited(
        self, mock_cfg, mock_quota,
    ):
        mock_cfg.return_value = self._provider_config()
        mock_quota.return_value = (False, 'System hourly limit exceeded', 180, True)

        res = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        self.assertEqual(res.status_code, 429)
        self.assertIn('application/json', res['Content-Type'])
        body = res.json()
        self.assertEqual(body['error_code'], 'RATE_LIMITED')
        self.assertTrue(body['rate_limited'])
        self.assertEqual(body['retry_after_seconds'], 180)
        rec = PublicQuestionGeneration.objects.get(pk=body['generation_id'])
        self.assertEqual(rec.status, PublicQuestionGeneration.STATUS_RATE_LIMITED)

    @patch('ai_coach_questions.stream_views.AIService.stream_openrouter_text')
    @patch('ai_coach_questions.stream_views.AIService.get_provider_config')
    def test_zero_usable_questions_emits_no_usable_questions_error(
        self, mock_cfg, mock_stream,
    ):
        mock_cfg.return_value = self._provider_config()
        # Question fails structural lint (duplicate options)
        bad_q = _mcq(
            'Which process turns liquid water into vapour?',
            options={'A': 'Evaporation', 'B': 'Evaporation', 'C': 'Freezing', 'D': 'Melting'},
            correct_answer='A',
        )
        mock_stream.return_value = (iter([json.dumps(bad_q) + '\n']), MagicMock())

        res = self.client.post(
            self.URL,
            {
                'indicator': self.sci_ind.pk,
                'quantity': 2,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
            HTTP_ACCEPT='text/event-stream',
        )
        events = _parse_sse(_collect_stream(res))
        self.assertEqual(events[-1][0], 'error')
        err = events[-1][1]
        self.assertEqual(err['code'], 'no_usable_questions')
        self.assertEqual(err['delivered_count'], 0)
        rec = PublicQuestionGeneration.objects.get(pk=err['generation_id'])
        self.assertEqual(rec.status, PublicQuestionGeneration.STATUS_FAILED)
        self.assertEqual(rec.http_status, 503)
