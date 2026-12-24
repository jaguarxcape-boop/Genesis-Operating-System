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

from .reading_level import (
    build_reading_level_prompt_block,
    default_reading_level_for_class,
    is_reading_level_eligible,
    resolve_reading_level,
)
from .serializers import PublicQuestionGenerationSerializer
from .validators import WAECValidationService


class ReadingLevelHelperTests(TestCase):
    def test_eligibility_and_defaults(self):
        for lvl in ('Basic 1', 'Basic 2', 'Basic 3'):
            self.assertTrue(is_reading_level_eligible(lvl))
            self.assertEqual(default_reading_level_for_class(lvl), 'simple')
            self.assertEqual(resolve_reading_level(None, lvl), 'simple')
            self.assertEqual(resolve_reading_level('challenging', lvl), 'challenging')

        for lvl in ('Basic 4', 'Basic 5'):
            self.assertTrue(is_reading_level_eligible(lvl))
            self.assertEqual(default_reading_level_for_class(lvl), 'medium')
            self.assertEqual(resolve_reading_level(None, lvl), 'medium')
            self.assertEqual(resolve_reading_level('simple', lvl), 'simple')

        for lvl in ('Basic 6', 'JHS 1', 'JHS 3', 'SHS 1', 'SHS 3', ''):
            self.assertFalse(is_reading_level_eligible(lvl))
            self.assertIsNone(default_reading_level_for_class(lvl))
            self.assertIsNone(resolve_reading_level('simple', lvl))

    def test_prompt_block_sections_and_bloom_lock(self):
        simple = build_reading_level_prompt_block('simple', 'Basic 2')
        self.assertIn('SIMPLE VOCABULARY', simple)
        self.assertIn('NEVER lower or change the selected Bloom thinking skill', simple)
        self.assertIn('Target class level: Basic 2', simple)
        self.assertNotIn('CHALLENGING VOCABULARY', simple)

        medium = build_reading_level_prompt_block('medium', 'Basic 4')
        self.assertIn('MEDIUM VOCABULARY', medium)
        self.assertNotIn('SIMPLE VOCABULARY', medium)

        challenging = build_reading_level_prompt_block('challenging', 'Basic 5')
        self.assertIn('CHALLENGING VOCABULARY', challenging)

        self.assertEqual(build_reading_level_prompt_block(None, 'Basic 2'), '')

    def test_serializer_validates_reading_level(self):
        math = CurriculumSubject.objects.create(name='Mathematics')
        b2 = CurriculumLevel.objects.create(name='Basic 2')
        st = CurriculumStrand.objects.create(subject=math, level=b2, code='B2.1', name='Number')
        ss = CurriculumSubStrand.objects.create(strand=st, code='B2.1.1', name='Counting')
        cs = CurriculumContentStandard.objects.create(sub_strand=ss, code='B2.1.1.1', description='Counting')
        ind = CurriculumIndicator.objects.create(content_standard=cs, code='B2.1.1.1.1', description='Count numbers')

        for val in ('simple', 'medium', 'challenging', None):
            s = PublicQuestionGenerationSerializer(data={
                'indicator': ind.pk, 'quantity': 5, 'bloom_level': 3,
                'difficulty_level': 'core', 'reading_level': val,
            })
            self.assertTrue(s.is_valid(), s.errors)

        bad = PublicQuestionGenerationSerializer(data={
            'indicator': ind.pk, 'quantity': 5, 'bloom_level': 3,
            'difficulty_level': 'core', 'reading_level': 'expert',
        })
        self.assertFalse(bad.is_valid())
        self.assertIn('reading_level', bad.errors)

    def test_validator_simple_mode_length_and_soft_warning(self):
        short_simple = {
            'question_text': 'Ama has 5 mangoes. She buys 3 more. How many?',
            'options': {'A': '6', 'B': '7', 'C': '8', 'D': '9'},
            'correct_answer': 'C',
            'explanation': '5 plus 3 makes 8 mangoes.',
            'bloom_level': 3,
            'subject': 'Mathematics',
            'reading_level': 'simple',
            'indicator_description': 'Add whole numbers up to 20.',
        }
        res_simple = WAECValidationService.validate_question(short_simple)
        self.assertFalse(any('Stem too short' in issue for issue in res_simple['issues']))

        heavy_stem = {
            **short_simple,
            'question_text': 'Which option best demonstrates the characteristics of a cube?',
            'options': {'A': '6 flat faces', 'B': '1 curved face', 'C': '2 flat faces', 'D': 'No corners'},
            'correct_answer': 'A',
            'indicator_description': 'Describe 3D shapes.',
        }
        res_heavy = WAECValidationService.validate_question(heavy_stem)
        self.assertTrue(any('Simple wording check' in w for w in res_heavy['warnings']))

        # Words that appear in the indicator description itself must NOT be flagged.
        res_ind_word = WAECValidationService.validate_question({
            **heavy_stem,
            'indicator_description': 'Identify the characteristics of 3D shapes.',
        })
        self.assertFalse(any('characteristics' in w for w in res_ind_word['warnings']))


@override_settings(
    ALLOWED_HOSTS=['testserver', 'localhost', '127.0.0.1'],
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    LEARNER_QUESTION_VISUALS_ENABLED=True,
    ENHANCED_MATH_VISUALS_ENABLED=True,
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class ReadingLevelIntegrationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.url = '/api/ai-coach/question-generator/public/generate/'

        self.math = CurriculumSubject.objects.create(name='Mathematics')
        self.sci = CurriculumSubject.objects.create(name='Science')

        b2 = CurriculumLevel.objects.create(name='Basic 2')
        b2_st = CurriculumStrand.objects.create(subject=self.sci, level=b2, code='B2.1', name='Diversity')
        b2_ss = CurriculumSubStrand.objects.create(strand=b2_st, code='B2.1.1', name='Living things')
        b2_cs = CurriculumContentStandard.objects.create(sub_strand=b2_ss, code='B2.1.1.1', description='Living things')
        self.b2_sci_ind = CurriculumIndicator.objects.create(
            content_standard=b2_cs, code='B2.1.1.1.1', description='Group living and non-living things',
        )

        b3 = CurriculumLevel.objects.create(name='Basic 3')
        b3_st = CurriculumStrand.objects.create(subject=self.math, level=b3, code='B3.3', name='Geometry and Measurement')
        b3_ss = CurriculumSubStrand.objects.create(strand=b3_st, code='B3.3.1', name='2D Shapes')
        b3_cs = CurriculumContentStandard.objects.create(sub_strand=b3_ss, code='B3.3.1.1', description='2D shapes')
        self.b3_math_ind = CurriculumIndicator.objects.create(
            content_standard=b3_cs,
            code='B3.3.1.1.1',
            description='Identify 2D shapes',
            needs_diagram=True,
            diagram_types=['mensuration_shape'],
            allow_diagram_labels=False,
        )

        b4 = CurriculumLevel.objects.create(name='Basic 4')
        b4_st = CurriculumStrand.objects.create(subject=self.math, level=b4, code='B4.1', name='Number')
        b4_ss = CurriculumSubStrand.objects.create(strand=b4_st, code='B4.1.1', name='Whole numbers')
        b4_cs = CurriculumContentStandard.objects.create(sub_strand=b4_ss, code='B4.1.1.1', description='Place value')
        self.b4_math_ind = CurriculumIndicator.objects.create(
            content_standard=b4_cs, code='B4.1.1.1.1', description='Model multi-digit whole numbers',
            needs_diagram=False,
        )

        jhs2 = CurriculumLevel.objects.create(name='JHS 2')
        j_st = CurriculumStrand.objects.create(subject=self.sci, level=jhs2, code='B8.1', name='Diversity')
        j_ss = CurriculumSubStrand.objects.create(strand=j_st, code='B8.1.1', name='Materials')
        j_cs = CurriculumContentStandard.objects.create(sub_strand=j_ss, code='B8.1.1.1', description='Materials')
        self.jhs2_sci_ind = CurriculumIndicator.objects.create(
            content_standard=j_cs, code='B8.1.1.1.1', description='Classify mixtures',
        )

    def tearDown(self):
        cache.clear()

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_standard_mc_basic_2_injects_simple_register(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Ama sees a mango tree and a stone. Which one is alive?',
                'options': {'A': 'Mango tree', 'B': 'Stone', 'C': 'Table', 'D': 'Cup'},
                'correct_answer': 'A',
                'explanation': 'A mango tree grows and needs water, so it is alive.',
                'difficulty': 'core',
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.b2_sci_ind.pk,
                'quantity': 1,
                'bloom_level': 4,
                'difficulty_level': 'core',
                'reading_level': 'simple',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['reading_level'], 'simple')
        self.assertIn('SIMPLE VOCABULARY', mock_gen.call_args.kwargs['prompt'])
        self.assertIn('WORDING & VOCABULARY REGISTER', mock_gen.call_args.kwargs['system_message'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_math_split_batch_injects_reading_level_into_both_slices(self, mock_gen):
        captured_prompts = []

        def fake_gen(prompt, system_message, **kwargs):
            captured_prompts.append((prompt, system_message))
            if 'REQUIRED 6th key' in system_message:
                return ({
                    'questions': [
                        {
                            'question_text': f'Look at shape {i}. How many sides does it have?',
                            'options': {'A': '3', 'B': '4', 'C': '5', 'D': '6'},
                            'correct_answer': 'B',
                            'explanation': 'A rectangle has 4 sides.',
                            'difficulty': 'core',
                            'visual': {'version': 1, 'type': 'mensuration_shape', 'shape': 'rectangle', 'dimensions': {}},
                        }
                        for i in range(3)
                    ],
                }, None, 'openrouter')
            return ({
                'questions': [
                    {
                        'question_text': f'Shape {i} has 3 sides and 3 corners. What shape is it?',
                        'options': {'A': 'Triangle', 'B': 'Square', 'C': 'Circle', 'D': 'Rectangle'},
                        'correct_answer': 'A',
                        'explanation': 'A triangle has 3 sides and 3 corners.',
                        'difficulty': 'core',
                    }
                    for i in range(4)
                ],
            }, None, 'openrouter')

        mock_gen.side_effect = fake_gen
        res = self.client.post(
            self.url,
            {
                'indicator': self.b3_math_ind.pk,
                'quantity': 5,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'visual_mode': 'auto',
                'reading_level': 'simple',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['reading_level'], 'simple')
        self.assertEqual(len(captured_prompts), 2)
        for prompt_txt, _ in captured_prompts:
            self.assertIn('SIMPLE VOCABULARY', prompt_txt)
            self.assertNotRegex(prompt_txt, r'\[\[[A-Z][A-Z0-9_]*\]\]')

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_subjective_basic_4_injects_reading_level(self, mock_gen):
        mock_gen.return_value = ({
            'instructions': 'Answer all questions.',
            'questions': [{
                'strand': 'Number',
                'indicator_ids': [self.b4_math_ind.pk],
                'sub_questions': [{
                    'label': 'a',
                    'mathematical_skill': 'Procedural fluency',
                    'profile_dimension': 'Application of Knowledge',
                    'prompt_text': 'Write the number 2,345 in words.',
                    'requires_diagram': False,
                    'diagram_spec': None,
                    'model_answer': 'Two thousand, three hundred and forty-five.',
                    'marking_guidance': {'steps': [{'description': 'Correct number words'}]},
                }],
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.b4_math_ind.pk,
                'quantity': 1,
                'question_format': 'subjective',
                'part_layout': 'lettered',
                'bloom_level': 3,
                'difficulty_level': 'core',
                'reading_level': 'simple',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['reading_level'], 'simple')
        self.assertIn('SIMPLE VOCABULARY', mock_gen.call_args.kwargs['prompt'])

    @patch('ai_coach_questions.views.AIService.generate_chat_json')
    def test_jhs_2_ignores_reading_level(self, mock_gen):
        mock_gen.return_value = ({
            'questions': [{
                'question_text': 'Which method best separates a mixture of sand and iron filings?',
                'options': {'A': 'Magnetic separation', 'B': 'Filtration', 'C': 'Evaporation', 'D': 'Decanting'},
                'correct_answer': 'A',
                'explanation': 'A magnet attracts iron filings and leaves sand behind.',
                'difficulty': 'core',
            }],
        }, None, 'openrouter')

        res = self.client.post(
            self.url,
            {
                'indicator': self.jhs2_sci_ind.pk,
                'quantity': 1,
                'bloom_level': 3,
                'difficulty_level': 'core',
                'reading_level': 'simple',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 200, res.data)
        self.assertNotIn('reading_level', res.data)
        self.assertNotIn('SIMPLE VOCABULARY', mock_gen.call_args.kwargs['prompt'])
