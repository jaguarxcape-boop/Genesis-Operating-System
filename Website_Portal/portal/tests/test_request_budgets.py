"""
Regression tests for request-level AI budgets.

Policy: no single web request may spend unbounded time on upstream AI calls.
Batched endpoints split one endpoint budget across batches; the transport
timeout of every provider attempt must stay inside the caller's remaining
budget so a slow vendor fails fast instead of outliving the gunicorn worker.
"""

from unittest.mock import patch

from django.test import SimpleTestCase

from portal.api.ai_views import compute_batch_budget
from portal.services.ai_service import AIService
from portal.tests.test_ai_service import (
    _both_providers_configured,
    _FakeResponse,
    _gemini_payload,
    _groq_payload,
    _openrouter_responses_payload,
)


class ComputeBatchBudgetTests(SimpleTestCase):
    def test_even_split_across_remaining_batches(self):
        self.assertAlmostEqual(compute_batch_budget(100.0, 4, 75.0), 25.0)
        self.assertAlmostEqual(compute_batch_budget(60.0, 2, 75.0), 30.0)

    def test_split_is_capped_by_provider_budget(self):
        self.assertAlmostEqual(compute_batch_budget(200.0, 1, 75.0), 75.0)

    def test_final_batch_is_floored_not_starved(self):
        self.assertGreaterEqual(compute_batch_budget(3.0, 2, 75.0), 5.0)
        self.assertGreaterEqual(compute_batch_budget(0.5, 1, 75.0), 5.0)


class ExtractVisionBudgetTests(SimpleTestCase):
    def setUp(self):
        AIService._clear_openrouter_model_cooldowns()
        self.addCleanup(AIService._clear_openrouter_model_cooldowns)

    def _openrouter_config(self):
        config = _both_providers_configured()
        config['openrouter_api_key'] = 'openrouter-test-key'
        return config

    def test_budget_seconds_caps_the_transport_timeout(self):
        config = self._openrouter_config()
        with patch.object(AIService, 'get_provider_config', return_value=config), \
                patch('portal.services.ai_service.requests.post') as post:
            post.return_value = _FakeResponse(200, payload=_groq_payload('[{"student_id": 1}]'))
            rows, error, provider = AIService.extract_vision_json(
                'b64data', 'image/png', 'extract marks', budget_seconds=5.0,
            )
        self.assertIsNone(error)
        self.assertEqual(provider, AIService.PROVIDER_OPENROUTER)
        self.assertEqual(rows, [{'student_id': 1}])
        timeout = post.call_args.kwargs['timeout']
        self.assertLessEqual(timeout, 5.0)
        self.assertGreater(timeout, 0)

    def test_default_budget_matches_generation_budget(self):
        config = self._openrouter_config()
        with patch.object(AIService, 'get_provider_config', return_value=config), \
                patch.object(AIService, 'GENERATION_BUDGET', 30.0), \
                patch('portal.services.ai_service.requests.post') as post:
            post.return_value = _FakeResponse(200, payload=_groq_payload('[]'))
            rows, error, provider = AIService.extract_vision_json('b64data', 'image/png', 'extract marks')
        self.assertIsNone(error)
        self.assertEqual(rows, [])
        self.assertLessEqual(post.call_args.kwargs['timeout'], 30.0)

    def test_lesson_image_budget_caps_openrouter_timeout(self):
        config = self._openrouter_config()
        with patch.object(AIService, 'get_provider_config', return_value=config), \
                patch('portal.services.ai_service.requests.post') as post:
            post.return_value = _FakeResponse(
                200,
                payload=_openrouter_responses_payload('{"text":"source"}'),
            )
            result, error, provider = AIService.extract_lesson_source_image_json(
                'b64data', 'image/png', 'Read image', budget_seconds=5.0,
            )
        self.assertIsNone(error)
        self.assertEqual(result, {'text': 'source'})
        self.assertEqual(provider, AIService.PROVIDER_OPENROUTER)
        timeout = post.call_args.kwargs['timeout']
        self.assertLessEqual(timeout, 5.0)
        self.assertGreater(timeout, 0)

    def test_exhausted_budget_skips_the_network_call(self):
        config = self._openrouter_config()
        start = 1000.0
        with patch.object(AIService, 'get_provider_config', return_value=config), \
                patch('portal.services.ai_service.time.monotonic', side_effect=[start, start + 60.0]), \
                patch('portal.services.ai_service.requests.post') as post:
            rows, error, provider = AIService.extract_vision_json(
                'b64data', 'image/png', 'extract marks', budget_seconds=30.0,
            )
        self.assertIsNone(rows)
        self.assertIsNone(provider)
        self.assertIn('budget', (error or '').lower())
        post.assert_not_called()

    def test_text_budget_is_clamped_by_generation_budget(self):
        config = _both_providers_configured()
        config['ai_provider'] = 'gemini'
        with patch.object(AIService, 'get_provider_config', return_value=config), \
                patch.object(AIService, 'GENERATION_BUDGET', 20.0), \
                patch('portal.services.ai_service.requests.post') as post:
            post.return_value = _FakeResponse(200, payload=_gemini_payload('{"ok": true}'))
            parsed, error, provider = AIService.generate_chat_json('p', 's', budget_seconds=999.0)
        self.assertIsNone(error)
        self.assertEqual(parsed, {'ok': True})
        self.assertLessEqual(post.call_args.kwargs['timeout'], 20.0)
