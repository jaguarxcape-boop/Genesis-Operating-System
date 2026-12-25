from unittest.mock import patch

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

from .math_visual_policy import (
    build_science_visual_prompt_block,
    build_science_visual_schemas,
    is_science_subject,
    resolve_indicator_visual_profile,
)
from .question_visuals import diagnose_visual, valid_visual


class ScienceVisualPolicyUnitTests(TestCase):
    def setUp(self):
        self.sci = CurriculumSubject.objects.create(name='Science')
        self.lvl = CurriculumLevel.objects.create(name='JHS 2')
        strand = CurriculumStrand.objects.create(
            subject=self.sci, level=self.lvl, code='B8.5', name='Humans and the Environment'
        )
        sub = CurriculumSubStrand.objects.create(
            strand=strand, code='B8.5.5', name='Understanding the Environment'
        )
        cs = CurriculumContentStandard.objects.create(
            sub_strand=sub, code='B8.5.5.1', description='Soil physical properties'
        )
        self.t1_ind = CurriculumIndicator.objects.create(
            content_standard=cs,
            code='B8.5.5.1.2',
            description='Analyse physical properties of soils and soil water content',
            needs_diagram=True,
            diagram_types=['table', 'bar_chart'],
            allow_diagram_labels=True,
            diagram_note='Soil water retention data across sandy, loamy, and clayey soils.',
        )
        self.t2_ind = CurriculumIndicator.objects.create(
            content_standard=cs,
            code='B8.4.2.1.1',
            description='Circuit diagram planned indicator',
            needs_diagram=False,
            diagram_types=[],
            allow_diagram_labels=True,
            diagram_note='[Phase 2: circuit_diagram] Planned parametric SVG.',
        )
        self.unaudited_ind = CurriculumIndicator.objects.create(
            content_standard=cs,
            code='B8.9.9.9.9',
            description='Unaudited fixture indicator',
            needs_diagram=None,
        )

    def test_is_science_subject(self):
        self.assertTrue(is_science_subject('Science'))
        self.assertTrue(is_science_subject('Integrated Science'))
        self.assertTrue(is_science_subject('Biology'))
        self.assertTrue(is_science_subject('Chemistry'))
        self.assertFalse(is_science_subject('Mathematics'))
        self.assertFalse(is_science_subject('English Language'))

    def test_resolve_profile_for_tier1_planned_and_unaudited(self):
        p1 = resolve_indicator_visual_profile(self.t1_ind)
        self.assertEqual(p1['diagram_suitability'], 'high')
        self.assertEqual(p1['preferred_visual_types'], ['table', 'bar_chart'])
        self.assertTrue(p1['labeling_policy']['allow_measurements'])

        p2 = resolve_indicator_visual_profile(self.t2_ind)
        self.assertEqual(p2['diagram_suitability'], 'none')
        self.assertIn('Phase 2', p2['reason'])

        p3 = resolve_indicator_visual_profile(self.unaudited_ind)
        self.assertEqual(p3['diagram_suitability'], 'none')

    def test_build_science_visual_prompt_block_quotas(self):
        p1 = resolve_indicator_visual_profile(self.t1_ind)
        p2 = resolve_indicator_visual_profile(self.t2_ind)

        auto_plan = build_science_visual_prompt_block([p1], 'auto', 10)
        self.assertEqual(auto_plan['prompt_family'], 'science')
        self.assertEqual(auto_plan['min_diagrams'], 3)
        self.assertEqual(auto_plan['target_diagrams'], 3)
        self.assertTrue(auto_plan['use_split_batch'])
        self.assertIn('bar_chart', auto_plan['visual_schemas_text'])
        self.assertIn('table', auto_plan['visual_schemas_text'])
        self.assertNotIn('Number Line (', auto_plan['visual_schemas_text'])

        more_plan = build_science_visual_prompt_block([p1], 'more', 10)
        self.assertEqual(more_plan['min_diagrams'], 4)
        self.assertEqual(more_plan['target_diagrams'], 5)

        none_plan = build_science_visual_prompt_block([p1], 'none', 10)
        self.assertFalse(none_plan['should_request_visuals'])
        self.assertEqual(none_plan['target_diagrams'], 0)

        only_t2 = build_science_visual_prompt_block([p2], 'more', 5)
        self.assertFalse(only_t2['should_request_visuals'])

        all_schemas = build_science_visual_schemas(None, strip_escape_hatch=True)
        self.assertIn('table', all_schemas)
        self.assertIn('sequence', all_schemas)
        self.assertIn('number_line', all_schemas)
        self.assertNotIn('write a self-contained text question without', all_schemas.casefold())

    def test_sequence_step_max_length_120_and_diagnostic_message(self):
        step_81 = 'Respiratory and circulatory systems increase activity to supply O₂ and remove CO₂'
        self.assertEqual(len(step_81), 81)
        valid_81 = {'version': 1, 'type': 'sequence', 'steps': ['Exercise starts', step_81]}
        self.assertTrue(valid_visual(valid_81))
        self.assertEqual(diagnose_visual(valid_81), (True, []))

        valid_120 = {'version': 1, 'type': 'sequence', 'steps': ['Start', 'A' * 120]}
        self.assertTrue(valid_visual(valid_120))
        self.assertEqual(diagnose_visual(valid_120), (True, []))

        invalid_121 = {'version': 1, 'type': 'sequence', 'steps': ['Start', 'A' * 121]}
        self.assertFalse(valid_visual(invalid_121))
        ok_121, errs_121 = diagnose_visual(invalid_121)
        self.assertFalse(ok_121)
        self.assertIn(
            'invalid_steps: each step must be a non-empty string <= 120 chars',
            errs_121,
        )

        invalid_count = {'version': 1, 'type': 'sequence', 'steps': ['Only one']}
        self.assertFalse(valid_visual(invalid_count))
        ok_cnt, errs_cnt = diagnose_visual(invalid_count)
        self.assertFalse(ok_cnt)
        self.assertIn('invalid_steps: expected 2..6 non-empty strings', errs_cnt)


@override_settings(
    ALLOWED_HOSTS=['testserver', 'localhost', '127.0.0.1'],
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    MATH_DIAGRAM_LAB_ENABLED=True,
    SCIENCE_DIAGRAM_LAB_ENABLED=True,
    ENHANCED_MATH_VISUALS_ENABLED=True,
    LEARNER_QUESTION_VISUALS_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class PublicScienceDiagramGenerationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.url = '/api/ai-coach/question-generator/public/science-diagrams/generate/'

        sci = CurriculumSubject.objects.create(name='Science')
        math_subj = CurriculumSubject.objects.create(name='Mathematics')
        lvl = CurriculumLevel.objects.create(name='Basic 5')

        s_strand = CurriculumStrand.objects.create(
            subject=sci, level=lvl, code='B5.4', name='Forces and Energy'
        )
        s_sub = CurriculumSubStrand.objects.create(
            strand=s_strand, code='B5.4.1', name='Sources and Forms of Energy'
        )
        s_cs = CurriculumContentStandard.objects.create(
            sub_strand=s_sub, code='B5.4.1.1', description='Energy conversions'
        )
        self.sci_ind = CurriculumIndicator.objects.create(
            content_standard=s_cs,
            code='B5.4.1.1.1',
            description='Explain how energy is transformed from one form to another',
            needs_diagram=True,
            diagram_types=['sequence'],
            allow_diagram_labels=True,
            diagram_note='Energy transformation chain.',
        )

        m_strand = CurriculumStrand.objects.create(
            subject=math_subj, level=lvl, code='B5.3', name='Geometry and Measurement'
        )
        m_sub = CurriculumSubStrand.objects.create(
            strand=m_strand, code='B5.3.1', name='Shapes'
        )
        m_cs = CurriculumContentStandard.objects.create(
            sub_strand=m_sub, code='B5.3.1.1', description='2D shapes'
        )
        self.math_ind = CurriculumIndicator.objects.create(
            content_standard=m_cs, code='B5.3.1.1.1', description='Identify 2D shapes'
        )

    def tearDown(self):
        cache.clear()

    @override_settings(SCIENCE_DIAGRAM_LAB_ENABLED=False, MATH_DIAGRAM_LAB_ENABLED=False)
    def test_returns_404_when_flag_disabled(self):
        res = self.client.post(
            self.url, {'topic': 'Energy conversions', 'class_level': 'Basic 5', 'quantity': 2}, format='json'
        )
        self.assertEqual(res.status_code, 404)

    def test_rejects_math_indicator(self):
        res = self.client.post(self.url, {'indicator': self.math_ind.pk, 'quantity': 2}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('indicator', res.data)

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_generates_science_visuals_and_rejects_emoji_table(self, mock_gen):
        mock_gen.return_value = (
            {
                'questions': [
                    {
                        'question_text': 'What energy form belongs in the missing step of the torch sequence?',
                        'options': {'A': 'Electrical energy', 'B': 'Sound energy', 'C': 'Nuclear energy', 'D': 'Magnetic energy'},
                        'correct_answer': 'A',
                        'explanation': 'Chemical energy becomes electrical energy before light and heat.',
                        'difficulty': 'core',
                        'visual': {
                            'version': 1,
                            'type': 'sequence',
                            'steps': ['Chemical energy', '?', 'Light and heat energy'],
                        },
                    },
                    {
                        'question_text': 'Look at the table below. Which item had the most eggs?',
                        'options': {'A': 'Hen A', 'B': 'Hen B', 'C': 'Hen C', 'D': 'Hen D'},
                        'correct_answer': 'A',
                        'explanation': 'Hen A had 3 eggs.',
                        'difficulty': 'core',
                        'visual': {
                            'version': 1,
                            'type': 'table',
                            'headers': ['Hen', 'Eggs'],
                            'rows': [['Hen A', '🥚🥚🥚'], ['Hen B', '🥚']],
                        },
                    },
                ]
            },
            None,
            'openrouter',
        )
        res = self.client.post(
            self.url,
            {'indicator': self.sci_ind.pk, 'quantity': 2, 'bloom_level': 3, 'difficulty_level': 'core'},
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['diagnostics']['endpoint'], 'science-diagrams')
        items = res.data['diagnostics']['raw_items']
        self.assertEqual(items[0]['visual_status'], 'valid')
        self.assertEqual(items[1]['visual_status'], 'invalid')
        self.assertIn('table_contains_emoji', items[1]['visual_errors'])
        self.assertIn('Science assessment designer', mock_gen.call_args.kwargs['system_message'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_production_split_batch_uses_science_diagram_prompt(self, mock_gen):
        def _fake_gen(prompt, system_message, **kwargs):
            if 'REQUIRED 6th key' in system_message:
                return (
                    {
                        'questions': [
                            {
                                'question_text': f'Study the sequence #{i}. What belongs in the missing step?',
                                'options': {'A': 'Electrical energy', 'B': 'Sound energy', 'C': 'Kinetic energy', 'D': 'Nuclear energy'},
                                'correct_answer': 'A',
                                'explanation': 'Batteries produce electrical energy.',
                                'difficulty': 'core',
                                'visual': {
                                    'version': 1,
                                    'type': 'sequence',
                                    'steps': ['Chemical energy', '?', 'Light energy'],
                                },
                            }
                            for i in range(4)
                        ]
                    },
                    None,
                    'openrouter',
                )
            return (
                {
                    'questions': [
                        {
                            'question_text': f'Which of the following is an example of energy conversion #{i}?',
                            'options': {'A': 'Torch lighting up', 'B': 'Rock resting', 'C': 'Table standing', 'D': 'Wall painted'},
                            'correct_answer': 'A',
                            'explanation': 'A torch converts chemical to electrical to light energy.',
                            'difficulty': 'core',
                        }
                        for i in range(4)
                    ]
                },
                None,
                'openrouter',
            )

        mock_gen.side_effect = _fake_gen
        res = self.client.post(
            '/api/ai-coach/question-generator/public/generate/',
            {
                'indicator': self.sci_ind.pk,
                'quantity': 5,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'question_format': 'multiple_choice',
                'visual_mode': 'more',
                'learner_visuals': True,
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['visual_summary']['quota_met'])
        self.assertGreaterEqual(res.data['visual_summary']['visuals_delivered'], 2)
        sys_msgs = [c.kwargs['system_message'] for c in mock_gen.call_args_list]
        self.assertTrue(any('Science assessment designer' in m for m in sys_msgs))
