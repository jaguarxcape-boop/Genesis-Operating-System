import uuid
from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.db import DatabaseError
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import CurriculumIndicator, PublicPlanFeedback, PublicPlanGeneration


class PublicPlanMetricsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_basic_5_science', stdout=StringIO())
        cls.indicator = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
        ).order_by('code').first()

    def setUp(self):
        self.client = APIClient(HTTP_HOST='public-metrics-test.genesisengine.org')
        patcher = patch(
            'lessons.views.AIService.generate_chat_json',
            return_value=(None, 'AI service disabled in tests', None),
        )
        patcher.start()
        self.addCleanup(patcher.stop)

    def _generate(self, visitor_id=None, **extra):
        payload = {
            'indicator_code': self.indicator.code,
            'subject': 'Science',
            'level': 'Basic 5',
            **extra,
        }
        if visitor_id is not None:
            payload['visitor_id'] = str(visitor_id)
        return self.client.post(
            '/api/lessons/public/generate-plan/',
            payload,
            format='json',
        )

    def test_successful_public_generation_records_anonymous_metadata(self):
        visitor_id = uuid.uuid4()
        response = self._generate(visitor_id=visitor_id, mode='learner_notes')

        self.assertEqual(response.status_code, 200)
        generation = PublicPlanGeneration.objects.get(pk=response.json()['usage_id'])
        self.assertEqual(generation.visitor_id, visitor_id)
        self.assertEqual(generation.status, PublicPlanGeneration.STATUS_SUCCEEDED)
        self.assertEqual(generation.doc_type, 'learner_notes')
        self.assertEqual(generation.subject, 'Science')
        self.assertEqual(generation.level, 'Basic 5')
        self.assertTrue(generation.used_fallback)
        self.assertIsNotNone(generation.duration_ms)
        self.assertNotIn(
            'plan_data',
            {field.name for field in PublicPlanGeneration._meta.get_fields()},
        )

    def test_staged_weekly_steps_share_one_generation_metric(self):
        visitor_id = uuid.uuid4()
        code = self.indicator.code
        outline = {
            'title': 'Living Things',
            'lessons': [{
                'title': 'Lesson 1: Classify living things',
                'focus': 'Use life processes to classify examples.',
                'indicator_codes': [code],
                'performance_indicators': ['Learners classify examples using evidence.'],
            }],
        }
        with patch(
            'lessons.views.AIService.generate_chat_json',
            return_value=(outline, None, 'test-provider'),
        ):
            first = self._generate(
                visitor_id,
                weekly_plan=True,
                weekly_plan_step='outline',
                indicator_codes=[code],
                duration_minutes=40,
                class_size=35,
            )
        self.assertEqual(first.status_code, 200, first.content)
        usage_id = first.json()['usage_id']
        self.assertEqual(PublicPlanGeneration.objects.count(), 1)
        self.assertEqual(
            PublicPlanGeneration.objects.get(pk=usage_id).status,
            PublicPlanGeneration.STATUS_PENDING,
        )

        failed_step = self._generate(
            visitor_id,
            weekly_plan=True,
            weekly_plan_step='lesson',
            weekly_outline=outline,
            lesson_index=1,
            indicator_codes=[code],
            duration_minutes=40,
            class_size=35,
            usage_id=usage_id,
        )
        self.assertEqual(failed_step.status_code, 400)
        self.assertEqual(PublicPlanGeneration.objects.count(), 1)
        generation = PublicPlanGeneration.objects.get(pk=usage_id)
        self.assertEqual(generation.status, PublicPlanGeneration.STATUS_FAILED)
        self.assertIsNotNone(generation.duration_ms)

    def test_handled_generation_failure_is_counted(self):
        response = self._generate(uuid.uuid4(), indicator_code='')

        self.assertEqual(response.status_code, 400)
        generation = PublicPlanGeneration.objects.get()
        self.assertEqual(generation.status, PublicPlanGeneration.STATUS_FAILED)
        self.assertEqual(generation.http_status, 400)

    def test_metrics_create_failure_does_not_block_public_generation(self):
        with patch(
            'lessons.views.ai_plan.PublicPlanGeneration.objects.create',
            side_effect=DatabaseError('temporary metrics database outage'),
        ):
            response = self._generate(uuid.uuid4())

        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn('lesson_overview', response.json())
        self.assertNotIn('usage_id', response.json())

    def test_metrics_completion_write_failure_does_not_hide_generated_plan(self):
        generation = PublicPlanGeneration.objects.create(visitor_id=uuid.uuid4())
        with (
            patch(
                'lessons.views.ai_plan.PublicPlanGeneration.objects.create',
                return_value=generation,
            ),
            patch.object(
                generation,
                'save',
                side_effect=DatabaseError('temporary metrics database outage'),
            ),
        ):
            response = self._generate(generation.visitor_id)

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()['usage_id'], generation.pk)

    def test_generation_rejects_malformed_visitor_ids(self):
        response = self._generate(visitor_id='not-a-uuid')

        self.assertEqual(response.status_code, 400)
        self.assertFalse(PublicPlanGeneration.objects.exists())

    def test_feedback_is_bound_to_the_generating_browser_and_can_be_enriched(self):
        visitor_id = uuid.uuid4()
        generated = self._generate(visitor_id=visitor_id)
        generation_id = generated.json()['usage_id']
        body = {
            'generation_id': generation_id,
            'visitor_id': str(visitor_id),
            'helpful': False,
        }

        wrong_browser = self.client.post(
            '/api/lessons/public/feedback/',
            {**body, 'visitor_id': str(uuid.uuid4())},
            format='json',
        )
        self.assertEqual(wrong_browser.status_code, 404)

        submitted = self.client.post(
            '/api/lessons/public/feedback/',
            {**body, 'reason': 'missing_detail'},
            format='json',
        )
        self.assertEqual(submitted.status_code, 201)

        enriched = self.client.post(
            '/api/lessons/public/feedback/',
            {**body, 'reason': 'missing_detail', 'comment': 'Please include one more example.'},
            format='json',
        )
        self.assertEqual(enriched.status_code, 200)
        feedback = PublicPlanFeedback.objects.get(generation_id=generation_id)
        self.assertFalse(feedback.helpful)
        self.assertEqual(feedback.reason, 'missing_detail')
        self.assertEqual(feedback.comment, 'Please include one more example.')

    def test_feedback_rejects_invalid_values(self):
        visitor_id = uuid.uuid4()
        generated = self._generate(visitor_id=visitor_id)
        payload = {
            'generation_id': generated.json()['usage_id'],
            'visitor_id': str(visitor_id),
            'helpful': 'yes',
        }

        response = self.client.post(
            '/api/lessons/public/feedback/',
            payload,
            format='json',
        )

        self.assertEqual(response.status_code, 400)
        self.assertFalse(PublicPlanFeedback.objects.exists())

    def test_retention_command_removes_usage_and_feedback_older_than_one_year(self):
        old_generation = PublicPlanGeneration.objects.create(
            visitor_id=uuid.uuid4(),
            status=PublicPlanGeneration.STATUS_SUCCEEDED,
        )
        PublicPlanFeedback.objects.create(generation=old_generation, helpful=True)
        PublicPlanGeneration.objects.filter(pk=old_generation.pk).update(
            created_at=timezone.now() - timedelta(days=366),
        )
        recent_generation = PublicPlanGeneration.objects.create(
            visitor_id=uuid.uuid4(),
            status=PublicPlanGeneration.STATUS_SUCCEEDED,
        )

        call_command('purge_public_plan_metrics', stdout=StringIO())

        self.assertFalse(PublicPlanGeneration.objects.filter(pk=old_generation.pk).exists())
        self.assertFalse(PublicPlanFeedback.objects.filter(generation=old_generation).exists())
        self.assertTrue(PublicPlanGeneration.objects.filter(pk=recent_generation.pk).exists())

    def test_platform_metrics_are_available_only_on_django_admin_index(self):
        visitor_id = uuid.uuid4()
        new_plan = PublicPlanGeneration.objects.create(
            visitor_id=visitor_id,
            status=PublicPlanGeneration.STATUS_SUCCEEDED,
        )
        PublicPlanGeneration.objects.create(
            visitor_id=visitor_id,
            status=PublicPlanGeneration.STATUS_SUCCEEDED,
            is_regeneration=True,
        )
        PublicPlanGeneration.objects.create(
            visitor_id=uuid.uuid4(),
            status=PublicPlanGeneration.STATUS_FAILED,
        )
        PublicPlanFeedback.objects.create(generation=new_plan, helpful=True)

        user_model = get_user_model()
        platform_admin = user_model.objects.create_superuser(
            username='platform-admin',
            email='platform-admin@example.com',
            password='test-password',
        )
        self.client.force_login(platform_admin)
        admin_response = self.client.get('/genesis-admin/')
        metrics = admin_response.context['public_learner_planner']

        self.assertEqual(admin_response.status_code, 200)
        self.assertContains(admin_response, 'Public Learner Planner')
        self.assertContains(
            admin_response,
            '/genesis-admin/lessons/publicplanfeedback/',
        )
        self.assertEqual(metrics['unique_visitors'], 1)
        self.assertEqual(metrics['new_plans'], 1)
        self.assertEqual(metrics['successful_requests'], 2)
        self.assertEqual(metrics['regenerations'], 1)
        self.assertEqual(metrics['failed_requests'], 1)
        self.assertEqual(metrics['feedback_responses'], 1)
        self.assertEqual(metrics['helpful_rate'], 100)
        self.assertEqual(metrics['feedback_rate'], 50)
        self.assertEqual(
            self.client.get('/genesis-admin/lessons/publicplangeneration/').status_code,
            200,
        )

        school_admin = user_model.objects.create_user(
            username='school-admin',
            email='school-admin@example.com',
            password='test-password',
            is_staff=True,
        )
        self.client.force_login(school_admin)
        school_admin_response = self.client.get('/genesis-admin/')
        self.assertEqual(school_admin_response.status_code, 200)
        self.assertNotIn('public_learner_planner', school_admin_response.context)

        metrics_permissions = Permission.objects.filter(
            content_type__in=ContentType.objects.get_for_models(
                PublicPlanGeneration,
                PublicPlanFeedback,
            ).values(),
            codename__in=(
                'view_publicplangeneration',
                'change_publicplangeneration',
                'view_publicplanfeedback',
                'change_publicplanfeedback',
            ),
        )
        school_admin.user_permissions.add(*metrics_permissions)
        for route in (
            '/genesis-admin/lessons/publicplangeneration/',
            '/genesis-admin/lessons/publicplanfeedback/',
        ):
            response = self.client.get(route)
            self.assertEqual(response.status_code, 403)
