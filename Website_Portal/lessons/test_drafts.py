import uuid

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import School
from .models import LessonPlanDraft


class LessonPlanDraftEndpointTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.school = School.objects.create(
            name='Draft Test School',
            subdomain='lesson-drafts',
        )
        cls.teacher = get_user_model().objects.create_user(
            username='draft-owner@school.test',
            password='draft-test-pass',
            school=cls.school,
        )
        cls.other_teacher = get_user_model().objects.create_user(
            username='draft-other@school.test',
            password='draft-test-pass',
            school=cls.school,
        )

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(user=self.teacher)
        self.draft_id = uuid.uuid4()

    def test_requires_authentication(self):
        response = APIClient().get('/api/lessons/drafts/')

        self.assertEqual(response.status_code, 401)

    def test_create_list_resume_and_update_a_draft_with_revision_checks(self):
        draft_data = {
            'activeStep': 6,
            'selectedSubject': 'Science',
            'selectedLevel': 'Basic 5',
            'sourcePreview': {
                'content': 'Reviewed source text',
                'sources': [{
                    'index': 0,
                    'filename': 'worksheet.jpg',
                    'kind': 'image',
                    'status': 'success',
                    'content': 'Reviewed source text',
                }],
            },
        }
        created = self.client.put(
            f'/api/lessons/drafts/{self.draft_id}/',
            {'draft_data': draft_data, 'expected_revision': 0},
            format='json',
        )

        self.assertEqual(created.status_code, 200)
        self.assertEqual(created.data['revision'], 1)
        self.assertEqual(created.data['draft_data'], draft_data)

        listed = self.client.get('/api/lessons/drafts/')
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data['drafts'][0]['id'], str(self.draft_id))
        self.assertEqual(listed.data['drafts'][0]['active_step'], 6)

        resumed = self.client.get(f'/api/lessons/drafts/{self.draft_id}/')
        self.assertEqual(resumed.status_code, 200)
        self.assertEqual(resumed.data['draft_data'], draft_data)

        updated_data = {**draft_data, 'activeStep': 7}
        updated = self.client.put(
            f'/api/lessons/drafts/{self.draft_id}/',
            {'draft_data': updated_data, 'expected_revision': 1},
            format='json',
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.data['revision'], 2)

        stale = self.client.put(
            f'/api/lessons/drafts/{self.draft_id}/',
            {'draft_data': draft_data, 'expected_revision': 1},
            format='json',
        )
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(
            LessonPlanDraft.objects.get(pk=self.draft_id).draft_data['activeStep'],
            7,
        )

    def test_draft_is_private_to_its_owner_and_can_be_deleted(self):
        self.client.put(
            f'/api/lessons/drafts/{self.draft_id}/',
            {'draft_data': {'activeStep': 1}, 'expected_revision': 0},
            format='json',
        )
        other_client = APIClient()
        other_client.force_authenticate(user=self.other_teacher)

        self.assertEqual(
            other_client.get(f'/api/lessons/drafts/{self.draft_id}/').status_code,
            404,
        )
        self.assertEqual(
            other_client.delete(f'/api/lessons/drafts/{self.draft_id}/').status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(f'/api/lessons/drafts/{self.draft_id}/').status_code,
            204,
        )
        self.assertFalse(LessonPlanDraft.objects.filter(pk=self.draft_id).exists())
