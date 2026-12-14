from types import SimpleNamespace

from django.test import SimpleTestCase, override_settings

from lessons.views.ai_plan import PublicAILessonPlanView


class PublicAILessonPlanThrottleSettingTests(SimpleTestCase):
    def setUp(self):
        self.view = PublicAILessonPlanView()
        self.view.request = SimpleNamespace(data={
            'weekly_plan': True,
            'weekly_plan_step': 'outline',
        })

    @override_settings(PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=False)
    def test_throttling_can_be_disabled(self):
        self.assertEqual(self.view.get_throttles(), [])

    @override_settings(PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED=True)
    def test_enabled_throttling_keeps_existing_weekly_plan_limits(self):
        throttles = self.view.get_throttles()
        self.assertEqual(len(throttles), 2)
