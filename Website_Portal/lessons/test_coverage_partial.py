from types import SimpleNamespace

from django.test import SimpleTestCase

from lessons.views.ai_plan import _normalize_plan_performance_indicators
from lessons.views.coverage import ExemplarCoverageMixin


class CoveragePartialResultTests(SimpleTestCase):
    def setUp(self):
        self.coverage = ExemplarCoverageMixin()
        self.exemplar = 'Learners compare habitats.'
        self.lesson = {
            'exemplar': self.exemplar,
            'title': 'Habitat comparison',
            'phases': {
                'phase_1_starter': {'duration': '10 mins'},
                'phase_2_main_activities': [{'title': 'Compare', 'duration': '40 mins'}],
                'phase_3_reflection': {
                    'duration': '10 mins',
                    'homework_or_project': ['List two habitats.'],
                },
            },
        }

    def _apply_coverage(self, lesson):
        return self.coverage._apply_exemplar_coverage(
            {'_ai_generated': True, 'exemplar_lessons': [lesson]},
            SimpleNamespace(code='B5.1.1.1.1'),
            [self.exemplar],
            SimpleNamespace(name='Science'),
            SimpleNamespace(name='Basic 5'),
            SimpleNamespace(name='Habitats'),
            60,
            35,
            1,
        )

    def test_bad_performance_indicator_marks_only_that_exemplar_pending(self):
        lesson = {**self.lesson, 'performance_indicators': []}

        result = self._apply_coverage(lesson)

        self.assertEqual(result['exemplars_pending'], [1])
        self.assertEqual(result['exemplar_lessons'][0]['title'], 'Habitat comparison')
        self.assertEqual(result['exemplar_lessons'][0]['performance_indicators'], [])
        self.assertEqual(
            result['exemplar_lessons'][0]['phases']['phase_2_main_activities'],
            self.lesson['phases']['phase_2_main_activities'],
        )

    def test_final_validation_skips_pending_exemplars_and_empty_coverage_overview(self):
        plan = {
            'lesson_overview': {'performance_indicators': []},
            'exemplars_pending': [1],
            'exemplar_lessons': [
                {'performance_indicators': []},
                {'performance_indicators': ['Learners can describe two habitats.']},
            ],
        }

        _normalize_plan_performance_indicators(plan, cover_all_exemplars=True)

        self.assertEqual(
            plan['exemplar_lessons'][1]['performance_indicators'],
            ['Learners can describe two habitats.'],
        )

    def test_non_pending_exemplar_still_requires_a_valid_indicator(self):
        plan = {
            'exemplars_pending': [],
            'exemplar_lessons': [{'performance_indicators': []}],
        }

        with self.assertRaisesRegex(ValueError, 'Exemplar lesson 1'):
            _normalize_plan_performance_indicators(plan, cover_all_exemplars=True)
