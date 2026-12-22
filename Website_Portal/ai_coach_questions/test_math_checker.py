from fractions import Fraction
from unittest.mock import patch

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from lessons.models import (
    CurriculumContentStandard,
    CurriculumIndicator,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumSubject,
)

from .math_checker import (
    check_math_question,
    extract_arithmetic_expression,
    is_math_subject,
    parse_numeric_option,
    repair_corrupted_latex,
    repair_question_latex,
    safe_eval_expression,
)
from .models import PublicQuestionGeneration


class MathCheckerUnitTests(SimpleTestCase):
    def test_is_math_subject(self):
        self.assertTrue(is_math_subject('Mathematics'))
        self.assertTrue(is_math_subject('Core Maths'))
        self.assertTrue(is_math_subject('Primary Math'))
        self.assertFalse(is_math_subject('Integrated Science'))
        self.assertFalse(is_math_subject(''))
        self.assertFalse(is_math_subject(None))

    def test_fractions_and_mixed_numbers(self):
        self.assertEqual(safe_eval_expression('3/4 + 2/3'), Fraction(17, 12))
        self.assertEqual(safe_eval_expression('2 1/2 × 4'), Fraction(10, 1))
        self.assertEqual(safe_eval_expression('-2 1/2 + 1/2'), Fraction(-2, 1))
        self.assertEqual(parse_numeric_option('1 5/12'), Fraction(17, 12))
        self.assertEqual(parse_numeric_option(r'$1\frac{5}{12}$'), Fraction(17, 12))

    def test_percentages(self):
        self.assertEqual(safe_eval_expression('15% of 240'), Fraction(36, 1))
        result = check_math_question(
            'Calculate 15% of 240',
            {'A': '30', 'B': '36', 'C': '40', 'D': '42'},
            'B',
        )
        self.assertEqual(result.status, 'verified')
        self.assertEqual(result.expected_answer, 'B')
        self.assertTrue(result.worked_steps)

    def test_operator_precedence_and_brackets(self):
        self.assertEqual(safe_eval_expression('2 + 3 × 4'), Fraction(14, 1))
        self.assertEqual(safe_eval_expression('(12 + 8) ÷ 4'), Fraction(5, 1))
        self.assertEqual(safe_eval_expression('2^3 + 5'), Fraction(13, 1))

    def test_decimal_rounding_tolerance(self):
        result = check_math_question(
            'Simplify 3/4 + 2/3',
            {'A': '1.4167', 'B': '1.25', 'C': '1.5', 'D': '1.1667'},
            'A',
        )
        self.assertEqual(result.status, 'verified')
        self.assertEqual(result.matched_options, ['A'])

    def test_division_by_zero_and_unsafe_inputs(self):
        self.assertIsNone(safe_eval_expression('5 / 0'))
        self.assertIsNone(safe_eval_expression("__import__('os').system('ls')"))
        self.assertIsNone(safe_eval_expression('abs(-5)'))
        self.assertIsNone(safe_eval_expression('2 ** 100000'))
        self.assertIsNone(safe_eval_expression('x + 3'))

    def test_mismatch_identifies_other_option_or_none(self):
        wrong_key = check_math_question(
            'Evaluate: (12 + 8) ÷ 4',
            {'A': '5', 'B': '14', 'C': '8', 'D': '10'},
            'B',
        )
        self.assertEqual(wrong_key.status, 'mismatch')
        self.assertEqual(wrong_key.expected_answer, 'A')

        no_match = check_math_question(
            'Compute 45 - 18 + 7.',
            {'A': '30', 'B': '32', 'C': '36', 'D': '40'},
            'B',
        )
        self.assertEqual(no_match.status, 'mismatch')
        self.assertIsNone(no_match.expected_answer)
        self.assertEqual(no_match.matched_options, [])

    def test_not_checkable_cases(self):
        self.assertIsNone(extract_arithmetic_expression('Solve for x: 2x + 3 = 7'))
        self.assertIsNone(
            extract_arithmetic_expression('Ama bought 3 mangoes and 2 oranges. How many fruits?')
        )
        self.assertIsNone(extract_arithmetic_expression('What is 5?'))

        algebra = check_math_question(
            'Solve for x: 2x + 3 = 7',
            {'A': '2', 'B': '3', 'C': '4', 'D': '5'},
            'A',
        )
        self.assertEqual(algebra.status, 'not_checkable')

        non_numeric_opt = check_math_question(
            'What is 3 + 4?',
            {'A': '7', 'B': '6', 'C': '5', 'D': 'None of the above'},
            'A',
        )
        self.assertEqual(non_numeric_opt.status, 'not_checkable')


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False,
)
class MathCheckerGenerationPipelineTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        subject = CurriculumSubject.objects.create(name='Mathematics')
        level = CurriculumLevel.objects.create(name='Basic 5')
        strand = CurriculumStrand.objects.create(subject=subject, level=level, code='B5.1', name='Number')
        sub_strand = CurriculumSubStrand.objects.create(strand=strand, code='B5.1.1', name='Operations')
        standard = CurriculumContentStandard.objects.create(
            sub_strand=sub_strand, code='B5.1.1.1', description='Arithmetic'
        )
        self.indicator = CurriculumIndicator.objects.create(
            content_standard=standard, code='B5.1.1.1.1', description='Solve fraction expressions'
        )
        self.url = '/api/ai-coach/question-generator/public/generate/'

    def tearDown(self):
        cache.clear()

    @patch('ai_coach_questions.views.AIService.generate_waec_questions')
    def test_generation_auto_corrects_and_drops_mismatched_math_questions(self, generate):
        generate.return_value = (
            [
                {
                    'question_text': 'Calculate 15% of 240',
                    'options': {'A': '30', 'B': '36', 'C': '40', 'D': '45'},
                    'correct_answer': 'A',  # wrong — should auto-correct to B
                    'explanation': '15% of 240 is 36.',
                    'indicator_ids': [self.indicator.pk],
                },
                {
                    'question_text': 'Compute 10 + 5 × 2',
                    'options': {'A': '30', 'B': '25', 'C': '15', 'D': '40'},
                    'correct_answer': 'A',  # wrong — true value 20 matches no option -> drop
                    'explanation': 'Incorrect options.',
                    'indicator_ids': [self.indicator.pk],
                },
                {
                    'question_text': 'Simplify 3/4 + 1/4',
                    'options': {'A': '1', 'B': '2', 'C': '3/4', 'D': '1/2'},
                    'correct_answer': 'A',  # verified
                    'explanation': '3/4 + 1/4 = 4/4 = 1.',
                    'indicator_ids': [self.indicator.pk],
                },
            ],
            None,
            'mock-provider',
        )

        response = self.client.post(
            self.url,
            {
                'indicator': self.indicator.pk,
                'quantity': 3,
                'bloom_level': 3,
                'difficulty_level': 'core',
            },
            format='json',
        )

        self.assertEqual(response.status_code, 200, response.data)
        questions = response.data['questions']
        self.assertEqual(len(questions), 2)

        corrected = next(q for q in questions if '15%' in q['question_text'])
        self.assertEqual(corrected['correct_answer'], 'B')
        self.assertTrue(corrected.get('auto_corrected'))

        gen = PublicQuestionGeneration.objects.get(pk=response.data['generation_id'])
        self.assertEqual(gen.math_verified, 1)
        self.assertEqual(gen.math_corrected, 1)
        self.assertEqual(gen.math_dropped, 1)


class LatexRepairTests(SimpleTestCase):
    def test_repair_corrupted_latex_escapes(self):
        self.assertEqual(
            repair_corrupted_latex('Angle is $140^\x08ullet$.'),
            r'Angle is $140^\circ$.',
        )
        self.assertEqual(
            repair_corrupted_latex(r'Angle is $140^\ullet$ and $90^\bullet$.'),
            r'Angle is $140^\circ$ and $90^\circ$.',
        )
        self.assertEqual(
            repair_corrupted_latex('$\x0crac{1}{2} \x09imes \x09heta$'),
            r'$\frac{1}{2} \times \theta$',
        )

    def test_repair_question_latex_repairs_all_fields(self):
        repaired = repair_question_latex({
            'question_text': 'Angle is $140^\x08ullet$.',
            'options': {'A': '$140^\\ullet$', 'B': '$90^\\bullet$'},
            'explanation': '$\x0crac{360}{40} = 9$',
        })
        self.assertEqual(repaired['question_text'], r'Angle is $140^\circ$.')
        self.assertEqual(repaired['options']['A'], r'$140^\circ$')
        self.assertEqual(repaired['options']['B'], r'$90^\circ$')
        self.assertEqual(repaired['explanation'], r'$\frac{360}{40} = 9$')
