import uuid
from unittest.mock import patch

from django.core.cache import cache
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from .models import PublicAnswerChallenge, PublicQuestionFeedback, PublicQuestionGeneration
from .views import PublicAnswerChallengeThrottle


def _science_payload(**overrides):
    data = {
        'subject': 'Integrated Science',
        'class_level': 'JHS 2',
        'indicator_code': 'B8.1.1.1.1',
        'question_text': 'Which gas makes up the largest percentage of Earth’s atmosphere?',
        'options': {'A': 'Oxygen', 'B': 'Nitrogen', 'C': 'Carbon dioxide', 'D': 'Argon'},
        'selected_option': 'B',
        'correct_answer': 'A',
        'explanation': 'Oxygen is essential for life.',
        'learner_reason': 'Air is mostly nitrogen (about 78%).',
    }
    data.update(overrides)
    return data


def _grounded_sources():
    return [
        {
            'id': 0,
            'title': 'NASA — Atmosphere Composition',
            'url': 'https://climate.nasa.gov/atmosphere',
            'domain': 'climate.nasa.gov',
        },
        {
            'id': 1,
            'title': 'Britannica — Air',
            'url': 'https://www.britannica.com/science/air',
            'domain': 'britannica.com',
        },
    ]


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}},
    ANSWER_CHALLENGE_ENABLED=True,
    REST_FRAMEWORK={
        'DEFAULT_THROTTLE_CLASSES': [],
        'DEFAULT_THROTTLE_RATES': {'public_question_challenge': '100/hour'},
    },
)
class PublicAnswerChallengeTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.url = '/api/ai-coach/question-generator/public/challenge/'
        self.generation = PublicQuestionGeneration.objects.create(
            visitor_id=uuid.uuid4(),
            subject='Integrated Science',
            level='JHS 2',
            status=PublicQuestionGeneration.STATUS_SUCCEEDED,
            quantity_requested=5,
            quantity_generated=5,
        )

    def tearDown(self):
        cache.clear()

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_verdict_types_and_audit_row_created(self, grounded):
        for idx, verdict in enumerate(
            ['original_correct', 'learner_correct', 'question_flawed', 'inconclusive']
        ):
            cache.clear()
            grounded.return_value = (
                {
                    'verdict': verdict,
                    'confidence': 'high' if verdict != 'inconclusive' else 'low',
                    'summary': f'Ruling for {verdict}.',
                    'evidence': [{'point': 'Nitrogen accounts for roughly 78% of air.', 'source_ids': [0]}],
                },
                _grounded_sources(),
                [{'text': 'Nitrogen accounts for roughly 78% of air.', 'source_ids': [0]}],
                None,
                'gemini',
            )
            resp = self.client.post(
                self.url,
                _science_payload(
                    question_text=f'Test question {idx}?',
                    generation_id=self.generation.pk,
                ),
                format='json',
            )
            self.assertEqual(resp.status_code, 200, resp.data)
            self.assertEqual(resp.data['verdict'], verdict)
            self.assertIn('challenge_id', resp.data)

            row = PublicAnswerChallenge.objects.get(pk=resp.data['challenge_id'])
            self.assertEqual(row.verdict, verdict)
            self.assertEqual(row.generation_id, self.generation.pk)
            self.assertEqual(len(row.question_hash), 64)
            # Audit row stores no question text.
            self.assertFalse(hasattr(row, 'question_text'))

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_no_sources_forces_inconclusive(self, grounded):
        grounded.return_value = (
            {
                'verdict': 'learner_correct',
                'confidence': 'high',
                'summary': 'Nitrogen is 78%.',
                'evidence': [{'point': 'Unbacked claim', 'source_ids': [0]}],
            },
            [],
            [],
            None,
            'gemini',
        )
        resp = self.client.post(self.url, _science_payload(), format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['verdict'], 'inconclusive')
        self.assertEqual(resp.data['confidence'], 'low')
        self.assertEqual(resp.data['evidence'], [])
        self.assertEqual(resp.data['sources'], [])

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_model_written_urls_stripped_and_model_sources_ignored(self, grounded):
        grounded.return_value = (
            {
                'verdict': 'learner_correct',
                'confidence': 'high',
                'summary': 'See [fake site](https://evil.example/claim) and https://bad.example for proof.',
                'evidence': [
                    {'point': 'Nitrogen makes up about 78% per https://fake.example/x.', 'source_ids': [0]},
                    {'point': 'Unlinked hallucinated point.', 'source_ids': [99]},
                ],
                'sources': [
                    {'id': 0, 'title': 'Model Fake', 'url': 'https://evil.example/fake', 'domain': 'evil.example'}
                ],
            },
            _grounded_sources(),
            [{'text': 'Nitrogen makes up about 78% of the atmosphere.', 'source_ids': [0]}],
            None,
            'gemini',
        )
        resp = self.client.post(self.url, _science_payload(), format='json')
        self.assertEqual(resp.status_code, 200)
        self.assertNotIn('https://', resp.data['summary'])
        self.assertNotIn('evil.example', resp.data['summary'])
        self.assertEqual(resp.data['sources'][0]['url'], 'https://climate.nasa.gov/atmosphere')
        self.assertEqual(len(resp.data['evidence']), 1)
        self.assertNotIn('https://', resp.data['evidence'][0]['point'])
        self.assertEqual(resp.data['evidence'][0]['source_ids'], [0])

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_invalid_verdict_returns_503(self, grounded):
        grounded.return_value = (
            {'verdict': 'maybe_true', 'confidence': 'high', 'summary': 'Unsure.', 'evidence': []},
            _grounded_sources(),
            [],
            None,
            'gemini',
        )
        resp = self.client.post(self.url, _science_payload(), format='json')
        self.assertEqual(resp.status_code, 503)

    @patch('portal.services.ai_service.requests.post')
    @patch('portal.services.ai_service.AIService.get_provider_config')
    def test_missing_openrouter_key_returns_503_without_fallback(self, get_config, post):
        get_config.return_value = {
            'ai_provider': 'auto',
            'gemini_api_key': 'gem-key',
            'gemini_model': '',
            'nvidia_api_key': 'nv-key',
            'nvidia_model': 'nv-model',
            'groq_api_key': 'gq-key',
            'groq_model': 'gq-model',
            'openrouter_api_key': '',
            'openrouter_model': 'or-model',
            'openrouter_models': ['or-model'],
            'openrouter_grounded_models': ['or-model'],
        }
        resp = self.client.post(self.url, _science_payload(), format='json')
        self.assertEqual(resp.status_code, 503)
        post.assert_not_called()

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_math_question_resolved_without_calling_ai(self, grounded):
        resp = self.client.post(
            self.url,
            {
                'subject': 'Mathematics',
                'class_level': 'Basic 5',
                'question_text': 'Calculate 15% of 240',
                'options': {'A': '30', 'B': '36', 'C': '40', 'D': '42'},
                'selected_option': 'B',
                'correct_answer': 'A',
            },
            format='json',
        )
        self.assertEqual(resp.status_code, 200, resp.data)
        self.assertEqual(resp.data['verdict'], 'learner_correct')
        self.assertEqual(resp.data['evidence_type'], 'worked_solution')
        self.assertEqual(resp.data['confidence'], 'high')
        self.assertTrue(resp.data['worked_solution'])
        grounded.assert_not_called()

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_cache_hit_avoids_second_ai_call(self, grounded):
        grounded.return_value = (
            {
                'verdict': 'learner_correct',
                'confidence': 'high',
                'summary': 'Nitrogen is about 78%.',
                'evidence': [{'point': 'Nitrogen makes up about 78% of dry air.', 'source_ids': [0]}],
            },
            _grounded_sources(),
            [{'text': 'Nitrogen makes up about 78% of dry air.', 'source_ids': [0]}],
            None,
            'gemini',
        )
        first = self.client.post(self.url, _science_payload(), format='json')
        second = self.client.post(self.url, _science_payload(), format='json')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(grounded.call_count, 1)
        self.assertNotEqual(first.data['challenge_id'], second.data['challenge_id'])
        cached_row = PublicAnswerChallenge.objects.get(pk=second.data['challenge_id'])
        self.assertEqual(cached_row.provider, 'cache')

    @patch.object(
        PublicAnswerChallengeThrottle,
        'THROTTLE_RATES',
        {'public_question_challenge': '1/hour'},
    )
    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_throttling_returns_429(self, grounded):
        grounded.return_value = (
            {
                'verdict': 'inconclusive',
                'confidence': 'low',
                'summary': 'Not enough info.',
                'evidence': [],
            },
            [],
            [],
            None,
            'gemini',
        )
        first = self.client.post(self.url, _science_payload(question_text='Q1?'), format='json')
        second = self.client.post(self.url, _science_payload(question_text='Q2?'), format='json')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 429)

    def test_feature_flag_disabled_returns_503(self):
        with override_settings(ANSWER_CHALLENGE_ENABLED=False):
            resp = self.client.post(self.url, _science_payload(), format='json')
            self.assertEqual(resp.status_code, 503)

    @patch('ai_coach_questions.views.AIService.generate_grounded_json')
    def test_follow_up_response_endpoint(self, grounded):
        grounded.return_value = (
            {
                'verdict': 'original_correct',
                'confidence': 'medium',
                'summary': 'Original key stands.',
                'evidence': [{'point': 'Verified fact.', 'source_ids': [0]}],
            },
            _grounded_sources(),
            [{'text': 'Verified fact.', 'source_ids': [0]}],
            None,
            'gemini',
        )
        created = self.client.post(
            self.url, _science_payload(generation_id=self.generation.pk), format='json'
        )
        cid = created.data['challenge_id']

        accept_resp = self.client.post(
            f'/api/ai-coach/question-generator/public/challenge/{cid}/response/',
            {'accepted': True},
            format='json',
        )
        self.assertEqual(accept_resp.status_code, 200)
        self.assertTrue(PublicAnswerChallenge.objects.get(pk=cid).learner_accepted)
        self.assertEqual(PublicQuestionFeedback.objects.count(), 0)

        disagree_resp = self.client.post(
            f'/api/ai-coach/question-generator/public/challenge/{cid}/response/',
            {'accepted': False, 'comment': 'My textbook disagrees.'},
            format='json',
        )
        self.assertEqual(disagree_resp.status_code, 200)
        self.assertFalse(PublicAnswerChallenge.objects.get(pk=cid).learner_accepted)
        self.assertEqual(PublicQuestionFeedback.objects.count(), 1)
        fb = PublicQuestionFeedback.objects.first()
        self.assertFalse(fb.helpful)
        self.assertEqual(fb.reason, PublicQuestionFeedback.REASON_ACCURACY)
        self.assertIn('My textbook disagrees.', fb.comment)


class RuntimeConfigAnswerChallengeTests(SimpleTestCase):
    def _inject(self, *, enabled, openrouter_key):
        from Website_Portal.urls import _inject_runtime_config

        request = RequestFactory().get('/', HTTP_HOST='genesisengine.org')
        with override_settings(ANSWER_CHALLENGE_ENABLED=enabled), patch(
            'portal.services.ai_service.AIService.get_provider_config',
            return_value={'openrouter_api_key': openrouter_key},
        ):
            return _inject_runtime_config('<html><head></head></html>', request)

    def test_enabled_only_when_flag_and_openrouter_key_are_set(self):
        self.assertIn('"answerChallengeEnabled": true', self._inject(enabled=True, openrouter_key='test-key'))
        self.assertIn('"answerChallengeEnabled": false', self._inject(enabled=True, openrouter_key=''))
        self.assertIn('"answerChallengeEnabled": false', self._inject(enabled=False, openrouter_key='test-key'))
