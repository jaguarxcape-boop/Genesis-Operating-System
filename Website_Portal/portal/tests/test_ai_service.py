"""
Tests for the AI provider adapter's capability routing and failover.

The policy these tests pin is the one the platform agreed to:

* ``extract_vision_json`` - existing general image extraction, pinned to direct
  Gemini.
* ``extract_lesson_source_image_json`` - lesson-source images, pinned to
  Gemini 3.1 Flash Lite through OpenRouter, with no model/provider fallback.
* ``generate_chat_json``  - text. OpenRouter first, then NVIDIA, Groq, and Gemini as
  automatic failovers, so a provider failure degrades rather than breaks the engine.

It also pins the retry contract: transient 5xx/429 are retried, permanent 4xx
(unknown model, end-of-life, bad key) fail fast instead of burning three
attempts and ~6s per generation.
"""

import time
import os
from unittest.mock import patch

from django.test import SimpleTestCase

from portal.services.ai_service import AIProviderPermanentError, AIService


class _FakeResponse:
	"""Minimal requests.Response stand-in: a status code plus either text or a body."""

	def __init__(self, status_code=200, text='', payload=None):
		self.status_code = status_code
		self.ok = status_code < 400
		self.text = text
		self._payload = payload

	def json(self):
		return self._payload

	def close(self):
		pass


def _gemini_payload(text):
	return {'candidates': [{'content': {'parts': [{'text': text}]}}]}


def _openrouter_responses_payload(text):
	return {
		'output': [{
			'type': 'message',
			'content': [{'type': 'output_text', 'text': text}],
		}],
	}


def _nvidia_payload(text):
	return {'choices': [{'message': {'content': text}}]}


def _groq_payload(text):
	return {'choices': [{'message': {'content': text}}]}


def _both_providers_configured():
	config = AIService.get_provider_config()
	config['ai_provider'] = 'auto'
	# Keep legacy failover tests isolated even when a developer has a local key.
	config['openrouter_api_key'] = ''
	config['openrouter_model'] = 'openai/gpt-oss-20b'
	config['openrouter_models'] = ['openai/gpt-oss-20b']
	config['nvidia_api_key'] = 'nvidia-test-key'
	config['nvidia_model'] = 'nvidia/test-model'
	config['groq_api_key'] = 'groq-test-key'
	config['groq_model'] = 'groq/test-model'
	config['gemini_api_key'] = 'gemini-test-key'
	config['gemini_model'] = 'gemini-test-model'
	return config


class ProviderOrderTests(SimpleTestCase):
	def test_auto_order_starts_with_openrouter_then_existing_providers(self):
		config = AIService.get_provider_config()
		config['ai_provider'] = 'auto'
		self.assertEqual(AIService._provider_order(config), ['openrouter', 'nvidia', 'groq', 'gemini'])

	def test_missing_or_blank_setting_behaves_like_auto(self):
		for value in ('', None):
			config = AIService.get_provider_config()
			config['ai_provider'] = value
			self.assertEqual(AIService._provider_order(config), ['openrouter', 'nvidia', 'groq', 'gemini'], msg=repr(value))

	def test_an_explicit_setting_pins_one_provider(self):
		"""Pinning is the documented meaning of AI_PROVIDER, so there is no failover then."""
		for requested, expected in (
			('gemini', ['gemini']),
			('nvidia', ['nvidia']),
			('groq', ['groq']),
			('openrouter', ['openrouter']),
		):
			config = AIService.get_provider_config()
			config['ai_provider'] = requested
			self.assertEqual(AIService._provider_order(config), expected, msg=requested)

	def test_provider_config_always_exposes_all_provider_keys(self):
		"""
		vision_views' error branch reads both keys, so neither may ever be absent
		from get_provider_config() or it raises KeyError inside an error handler.
		"""
		config = AIService.get_provider_config()
		for key in (
			'ai_provider', 'gemini_api_key', 'gemini_model',
			'nvidia_api_key', 'nvidia_model', 'groq_api_key', 'groq_model',
			'openrouter_api_key', 'openrouter_model', 'openrouter_models',
		):
			self.assertIn(key, config)


class _FailoverTestBase(SimpleTestCase):
	def setUp(self):
		AIService._clear_openrouter_model_cooldowns()
		patch.object(AIService, 'get_provider_config', return_value=_both_providers_configured()).start()
		self.addCleanup(patch.stopall)
		self.addCleanup(AIService._clear_openrouter_model_cooldowns)
		self.calls = []

	def _fake_post(self, nvidia_status, nvidia_text='', nvidia_payload=None,
	               groq_status=404, groq_payload=None, gemini_status=None, gemini_payload=None):
		self.calls.clear()

		def fake_post(url, **kwargs):
			self.calls.append(url)
			if 'integrate.api.nvidia.com' in url:
				return _FakeResponse(nvidia_status, text=nvidia_text, payload=nvidia_payload)
			if 'api.groq.com' in url:
				return _FakeResponse(groq_status, text='Groq unavailable', payload=groq_payload)
			return _FakeResponse(gemini_status if gemini_status is not None else 200, payload=gemini_payload)

		return fake_post

	def _nvidia_call_count(self):
		return len([call for call in self.calls if 'nvidia' in call])


class TextFailoverTests(_FailoverTestBase):
	def test_openrouter_is_used_when_configured_and_sends_json_request(self):
		config = _both_providers_configured()
		config.update({
			'openrouter_api_key': 'openrouter-test-key',
			'openrouter_model': 'openai/gpt-oss-20b',
		})
		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_groq_payload('{"ok": true}'))
			parsed, error, provider = AIService.generate_chat_json('p', 'system')

		self.assertIsNone(error)
		self.assertEqual(provider, 'openrouter')
		self.assertEqual(parsed, {'ok': True})
		args, kwargs = post.call_args
		self.assertEqual(args[0], AIService.OPENROUTER_URL)
		self.assertEqual(kwargs['headers']['Authorization'], 'Bearer openrouter-test-key')
		self.assertEqual(kwargs['headers']['X-Title'], 'Genesis OS')
		self.assertEqual(kwargs['json']['model'], 'openai/gpt-oss-20b')
		self.assertEqual(kwargs['json']['response_format'], {'type': 'json_object'})
		self.assertEqual(kwargs['json']['messages'][0], {'role': 'system', 'content': 'system'})

	def test_a_retired_nvidia_model_falls_through_to_groq(self):
		with patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
			404, '{"detail": "Function not found for account"}',
			groq_status=200, groq_payload=_groq_payload('{"ok": true}'),
			gemini_payload=_gemini_payload('{"ok": true}'),
		)) as post:
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertIsNone(error)
		self.assertEqual(provider, 'groq')
		self.assertEqual(parsed, {'ok': True})
		# Fail fast on the permanent 404: one attempt, not three.
		self.assertEqual(self._nvidia_call_count(), 1)
		self.assertEqual(len([call for call in self.calls if 'api.groq.com' in call]), 1)
		self.assertEqual(len([call for call in self.calls if 'generativelanguage.googleapis.com' in call]), 0)
		groq_call = post.call_args_list[1]
		self.assertEqual(groq_call.args[0], AIService.GROQ_URL)
		self.assertEqual(groq_call.kwargs['headers']['Authorization'], 'Bearer groq-test-key')
		self.assertEqual(groq_call.kwargs['json']['model'], 'groq/test-model')
		self.assertEqual(groq_call.kwargs['json']['response_format'], {'type': 'json_object'})

	def test_groq_failure_falls_through_to_gemini(self):
		with patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
			404, 'NVIDIA model unavailable',
			groq_status=429,
			gemini_payload=_gemini_payload('{"ok": true}'),
		)), patch('portal.services.ai_service.time.sleep', return_value=None):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertIsNone(error)
		self.assertEqual(provider, 'gemini')
		self.assertEqual(parsed, {'ok': True})
		self.assertEqual(len([call for call in self.calls if 'api.groq.com' in call]), 3)
		self.assertEqual(len([call for call in self.calls if 'generativelanguage.googleapis.com' in call]), 1)

	def test_groq_success_short_circuits_gemini(self):
		with patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
			404, 'NVIDIA model unavailable',
			groq_status=200, groq_payload=_groq_payload('{"ok": true}'),
			gemini_payload=_gemini_payload('{"should_not_be_reached": true}'),
		)):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertIsNone(error)
		self.assertEqual(provider, 'groq')
		self.assertEqual(parsed, {'ok': True})

	def test_failure_on_every_provider_aggregates_the_reasons(self):
		with patch('portal.services.ai_service.time.sleep', return_value=None), \
			patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
				404, 'gone', groq_status=404, gemini_status=404,
			)):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertIsNone(parsed)
		self.assertIsNone(provider)
		self.assertIn('nvidia', error)
		self.assertIn('groq', error)
		self.assertIn('gemini', error)

	def test_a_rate_limited_nvidia_is_retried_before_failing_over(self):
		with patch('portal.services.ai_service.time.sleep', return_value=None), \
			patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
				503, 'upstream unavailable', gemini_payload=_gemini_payload('{"ok": true}'),
			)):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertEqual(provider, 'gemini')
		self.assertEqual(parsed, {'ok': True})
		# 429/5xx ARE transient, so NVIDIA gets its full three attempts first.
		self.assertEqual(self._nvidia_call_count(), 3)

	def test_nvidia_success_short_circuits_gemini(self):
		with patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
			200, nvidia_payload=_nvidia_payload('{"ok": true}'),
			groq_status=200, groq_payload=_groq_payload('{"should_not_be_reached": true}'),
			gemini_payload=_gemini_payload('{"should_not_be_reached": true}'),
		)):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertEqual(provider, 'nvidia')
		self.assertEqual(parsed, {'ok': True})
		self.assertEqual(len([call for call in self.calls if 'api.groq.com' in call]), 0)
		self.assertEqual(len([call for call in self.calls if 'gemini' in call]), 0)

	def test_empty_content_is_treated_as_a_failure_not_a_success(self):
		"""Reasoning models (e.g. gpt-oss) can answer with null content."""
		with patch('portal.services.ai_service.time.sleep', return_value=None), \
			patch('portal.services.ai_service.requests.post', side_effect=self._fake_post(
				200, nvidia_text='', gemini_payload=_gemini_payload('{"ok": true}'),
			)):
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertEqual(provider, 'gemini')
		self.assertEqual(parsed, {'ok': True})


class OpenRouterModelFallbackTests(SimpleTestCase):
	def setUp(self):
		AIService._clear_openrouter_model_cooldowns()
		self.addCleanup(AIService._clear_openrouter_model_cooldowns)

	def test_json_parser_removes_em_dashes_recursively(self):
		parsed = AIService._parse_json(
			'{"title":"Plants — growth","nested":{"items":["Light — energy"]},"count":1}'
		)

		self.assertEqual(parsed['title'], 'Plants - growth')
		self.assertEqual(parsed['nested']['items'], ['Light - energy'])

	def test_config_defaults_to_cheapest_gemini_then_openai_then_deepseek(self):
		with patch.dict(os.environ, {
			'OPENROUTER_MODEL': '',
			'OPENROUTER_MODELS': '',
		}, clear=False):
			config = AIService.get_provider_config()

		self.assertEqual(config['openrouter_models'], [
			'google/gemini-2.5-flash-lite',
			'openai/gpt-oss-120b',
			'deepseek/deepseek-v3.2',
		])

	def test_config_reads_ordered_model_list(self):
		with patch.dict(os.environ, {
			'OPENROUTER_MODEL': 'google/gemini-2.5-flash-lite',
			'OPENROUTER_MODELS': (
				'google/gemini-2.5-flash-lite,'
				'openai/gpt-oss-120b,'
				'deepseek/deepseek-v3.2'
			),
		}, clear=False):
			config = AIService.get_provider_config()

		self.assertEqual(config['openrouter_models'], [
			'google/gemini-2.5-flash-lite',
			'openai/gpt-oss-120b',
			'deepseek/deepseek-v3.2',
		])

	def test_rate_limited_primary_model_moves_immediately_to_next_openrouter_model(self):
		models = ['first/model', 'fallback/model']
		attempted_models = []

		def fake_post(url, **kwargs):
			model = kwargs['json']['model']
			attempted_models.append(model)
			if model == 'first/model':
				return _FakeResponse(429, text='rate limited')
			return _FakeResponse(200, payload={'choices': [{'message': {'content': '{"ok": true}'}}]})

		with patch('portal.services.ai_service.requests.post', side_effect=fake_post), \
			patch('portal.services.ai_service.time.sleep', return_value=None):
			content = AIService._openrouter_request(
				api_key='test-key',
				model=models[0],
				models=models,
				prompt='p',
				system_prompt='s',
				temperature=0.2,
				max_tokens=1024,
			)

		self.assertEqual(attempted_models, ['first/model', 'fallback/model'])
		self.assertIn('"ok": true', content)

	def test_max_tokens_is_forwarded_when_provided(self):
		with patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload={'choices': [{'message': {'content': '{"ok": true}'}}]})
			AIService._openrouter_request(
				api_key='test-key',
				model='google/gemini-2.5-flash-lite',
				models=['google/gemini-2.5-flash-lite'],
				prompt='p',
				system_prompt='s',
				temperature=0.2,
				max_tokens=4096,
			)

		self.assertEqual(post.call_args.kwargs['json']['max_tokens'], 4096)

	def test_timeout_fails_over_to_next_openrouter_model(self):
		import requests as _requests
		models = ['slow/model', 'fast/model']
		attempted_models = []

		def fake_post(url, **kwargs):
			model = kwargs['json']['model']
			attempted_models.append(model)
			if model == 'slow/model':
				raise _requests.ReadTimeout('read timed out')
			return _FakeResponse(200, payload={'choices': [{'message': {'content': '{"ok": true}'}}]})

		with patch('portal.services.ai_service.requests.post', side_effect=fake_post):
			content = AIService._openrouter_request(
				api_key='test-key',
				model=models[0],
				models=models,
				prompt='p',
				system_prompt='s',
				temperature=0.2,
				deadline=time.monotonic() + 30.0,
				require_json=True,
			)

		self.assertEqual(attempted_models, ['slow/model', 'fast/model'])
		self.assertIn('"ok": true', content)

	def test_invalid_json_fails_over_to_next_openrouter_model(self):
		models = ['bad-json/model', 'good-json/model']
		attempted_models = []

		def fake_post(url, **kwargs):
			model = kwargs['json']['model']
			attempted_models.append(model)
			if model == 'bad-json/model':
				return _FakeResponse(200, payload={'choices': [{'message': {'content': 'not json at all'}}]})
			return _FakeResponse(200, payload={'choices': [{'message': {'content': '{"ok": true}'}}]})

		with patch('portal.services.ai_service.requests.post', side_effect=fake_post):
			content = AIService._openrouter_request(
				api_key='test-key',
				model=models[0],
				models=models,
				prompt='p',
				system_prompt='s',
				temperature=0.2,
				require_json=True,
			)

		self.assertEqual(attempted_models, ['bad-json/model', 'good-json/model'])
		self.assertIn('"ok": true', content)

	def test_per_model_budget_slicing_leaves_time_for_fallbacks(self):
		models = ['first/model', 'second/model']
		timeouts = []

		def fake_post(url, **kwargs):
			timeouts.append((kwargs['json']['model'], kwargs['timeout']))
			return _FakeResponse(503, text='upstream error')

		with patch('portal.services.ai_service.requests.post', side_effect=fake_post):
			with self.assertRaises(AIProviderPermanentError):
				AIService._openrouter_request(
					api_key='test-key',
					model=models[0],
					models=models,
					prompt='p',
					system_prompt='s',
					temperature=0.2,
					deadline=time.monotonic() + 30.0,
				)

		self.assertEqual([m for m, _ in timeouts], ['first/model', 'second/model'])
		# First model gets ~55% of 30s (~16.5s), leaving time for second model.
		self.assertLess(timeouts[0][1], 20.0)
		self.assertGreater(timeouts[1][1], 10.0)

	def test_retired_model_cooldown_skips_bad_model_and_falls_back_when_all_cooled(self):
		models = ['retired/model', 'healthy/model']
		calls = []

		def fake_post(url, **kwargs):
			model = kwargs['json']['model']
			calls.append(model)
			if model == 'retired/model':
				return _FakeResponse(404, text='no longer available')
			return _FakeResponse(200, payload={'choices': [{'message': {'content': '{"ok": true}'}}]})

		with patch('portal.services.ai_service.requests.post', side_effect=fake_post):
			AIService._openrouter_request(
				api_key='test-key', model=models[0], models=models,
				prompt='p', system_prompt='s', temperature=0.2,
			)
			# Second call should try healthy/model first, skipping retired/model.
			calls.clear()
			AIService._openrouter_request(
				api_key='test-key', model=models[0], models=models,
				prompt='p', system_prompt='s', temperature=0.2,
			)
			self.assertEqual(calls, ['healthy/model'])

			# If ALL models are cooled, we still attempt them instead of deadlocking.
			AIService._mark_model_cooldown('healthy/model', 60.0)
			calls.clear()
			AIService._openrouter_request(
				api_key='test-key', model=models[0], models=models,
				prompt='p', system_prompt='s', temperature=0.2,
			)
			self.assertEqual(calls, ['retired/model', 'healthy/model'])


class RetryPolicyTests(SimpleTestCase):
	def test_a_permanent_4xx_raises_immediately(self):
		"""Unknown model, end-of-life and bad key can never succeed, so fail fast."""
		for status in (401, 404, 410):
			with self.subTest(status=status), \
				patch('portal.services.ai_service.requests.post') as post:
				post.return_value = _FakeResponse(status, text='gone')
				with self.assertRaises(AIProviderPermanentError):
					AIService._post_with_retry(
						'probe', 'https://example.invalid/', json_payload={}, extract=lambda r: '',
					)
				self.assertEqual(post.call_count, 1, msg=status)

	def test_a_transient_5xx_is_retried_three_times_then_raises(self):
		with patch('portal.services.ai_service.time.sleep', return_value=None), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(503, text='unavailable')
			with self.assertRaises(AIProviderPermanentError):
				AIService._post_with_retry(
					'probe', 'https://example.invalid/', json_payload={}, extract=lambda r: '',
				)
			self.assertEqual(post.call_count, 3)

	def test_a_transient_failure_followed_by_success_recovers(self):
		responses = [_FakeResponse(503, text='unavailable'), _FakeResponse(200, payload={'ok': 1})]

		with patch('portal.services.ai_service.time.sleep', return_value=None), \
			patch('portal.services.ai_service.requests.post') as post:
			post.side_effect = responses
			result = AIService._post_with_retry(
				'probe', 'https://example.invalid/', json_payload={}, extract=lambda r: r.json(),
			)
		self.assertEqual(result, {'ok': 1})
		self.assertEqual(post.call_count, 2)


class VisionRoutingTests(SimpleTestCase):
	def setUp(self):
		AIService._clear_openrouter_model_cooldowns()
		config = _both_providers_configured()
		config['openrouter_api_key'] = 'openrouter-test-key'
		config['gemini_api_key'] = ''
		patch.object(AIService, 'get_provider_config', return_value=config).start()
		self.addCleanup(patch.stopall)
		self.addCleanup(AIService._clear_openrouter_model_cooldowns)

	def test_vision_is_routed_to_openrouter_and_never_direct_gemini(self):
		with patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_groq_payload('[{"score": 5}]'))
			rows, error, provider = AIService.extract_vision_json('b64data', 'image/png', 'extract marks')

		self.assertIsNone(error)
		self.assertEqual(provider, AIService.PROVIDER_OPENROUTER)
		self.assertEqual(rows, [{'score': 5}])
		self.assertEqual(post.call_args.args[0], AIService.OPENROUTER_URL)
		for call in post.call_args_list:
			self.assertNotIn('generativelanguage.googleapis.com', call.args[0])
			self.assertNotIn('integrate.api.nvidia.com', call.args[0])

	def test_vision_sends_the_image_as_data_url(self):
		with patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_groq_payload('[]'))
			AIService.extract_vision_json('b64data', 'image/png', 'extract marks')

		body = post.call_args.kwargs['json']
		image_url = body['messages'][0]['content'][1]['image_url']['url']
		self.assertEqual(image_url, 'data:image/png;base64,b64data')

	def test_a_missing_openrouter_key_is_a_hard_error_not_a_downgrade(self):
		"""Vision uses OpenRouter only, so an unconfigured key must fail loudly."""
		stubbed = {
			'ai_provider': 'auto',
			'openrouter_api_key': '',
			'gemini_api_key': 'gemini-test-key',
			'gemini_model': '',
			'nvidia_api_key': 'nvidia-test-key',
			'nvidia_model': 'nvidia/test-model',
			'groq_api_key': 'groq-test-key',
			'groq_model': 'groq/test-model',
		}

		with patch.object(AIService, 'get_provider_config', return_value=stubbed), \
			patch('portal.services.ai_service.requests.post') as post:
			rows, error, provider = AIService.extract_vision_json('b64data', 'image/png', 'extract marks')

		self.assertIsNone(provider)
		self.assertIn('OPENROUTER_API_KEY', error)
		post.assert_not_called()


class LessonSourceImageRoutingTests(SimpleTestCase):
	def setUp(self):
		AIService._clear_openrouter_model_cooldowns()
		config = _both_providers_configured()
		config['openrouter_api_key'] = 'openrouter-test-key'
		config['gemini_api_key'] = ''
		patch.object(AIService, 'get_provider_config', return_value=config).start()
		self.addCleanup(patch.stopall)
		self.addCleanup(AIService._clear_openrouter_model_cooldowns)

	def test_lesson_images_use_the_pinned_gemini_model_through_openrouter(self):
		with patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(
				200,
				payload=_openrouter_responses_payload('{"text":"Read source"}'),
			)
			result, error, provider = AIService.extract_lesson_source_image_json(
				'b64data', 'image/jpeg', 'Read the source',
			)

		self.assertIsNone(error)
		self.assertEqual(provider, AIService.PROVIDER_OPENROUTER)
		self.assertEqual(result, {'text': 'Read source'})
		self.assertEqual(post.call_count, 1)
		self.assertEqual(
			post.call_args.args[0],
			AIService.OPENROUTER_RESPONSES_URL,
		)
		self.assertEqual(
			post.call_args.kwargs['headers']['Authorization'],
			'Bearer openrouter-test-key',
		)
		body = post.call_args.kwargs['json']
		self.assertEqual(body['model'], 'google/gemini-3.1-flash-lite')
		self.assertEqual(body['text']['format'], {'type': 'json_object'})
		self.assertFalse(body['store'])
		self.assertEqual(
			body['input'][0]['content'][1]['image_url'],
			'data:image/jpeg;base64,b64data',
		)

	def test_missing_openrouter_key_does_not_fall_back_to_direct_gemini(self):
		config = _both_providers_configured()
		config['openrouter_api_key'] = ''
		config['gemini_api_key'] = 'gemini-test-key'
		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			result, error, provider = AIService.extract_lesson_source_image_json(
				'b64data', 'image/png', 'Read the source',
			)

		self.assertIsNone(result)
		self.assertIn('OPENROUTER_API_KEY', error)
		self.assertIsNone(provider)
		post.assert_not_called()


class GenerationBudgetTests(SimpleTestCase):
	"""
	The generation budget, not the retry policy, is what keeps a plan request
	inside its worker's lifetime.

	The AI call runs synchronously inside the gunicorn worker (Render starts it
	with `--timeout 120`), so a walk that spends three 90s attempts on each of two
	providers makes the request outlive the worker: gunicorn aborts and SIGKILLs
	it mid-call ("Perhaps out of memory?"), boots a second copy of the app beside
	the dying one, and a 512MB instance cannot carry both. The budget is what
	makes the engine answer with the offline template instead of being killed.
	"""

	def test_a_spent_budget_skips_every_provider_instead_of_calling_out(self):
		with patch.object(AIService, 'get_provider_config', return_value=_both_providers_configured()), \
			patch.object(AIService, 'GENERATION_BUDGET', 0.0), \
			patch('portal.services.ai_service.requests.post') as post:
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertIsNone(parsed)
		self.assertIsNone(provider)
		self.assertIn('nvidia', error)
		self.assertIn('gemini', error)
		post.assert_not_called()

	def test_an_attempt_is_not_started_once_the_deadline_has_passed(self):
		with patch('portal.services.ai_service.requests.post') as post:
			with self.assertRaises(AIProviderPermanentError):
				AIService._post_with_retry(
					'probe', 'https://example.invalid/', json_payload={},
					extract=lambda r: '', deadline=time.monotonic() - 1,
				)

		post.assert_not_called()

	def test_a_retry_wait_never_outlives_the_deadline(self):
		self.assertEqual(AIService._backoff_for(2.0, None), 2.0)
		self.assertEqual(AIService._backoff_for(2.0, time.monotonic() + 60), 2.0)
		self.assertEqual(AIService._backoff_for(2.0, time.monotonic() - 1), 0.0)

	def test_the_budget_reaches_the_transport_as_a_shorter_timeout(self):
		"""
		The chain that actually matters is
		generate_chat_json -> _text_request -> _nvidia_request -> _post_with_retry
		-> requests.post. If any link drops the deadline, the attempt quietly goes
		back to the full 90s timeout and the worker can be killed again, while the
		tests above still pass - so the transport timeout is asserted here.
		"""
		config = _both_providers_configured()
		config['ai_provider'] = 'nvidia'

		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch.object(AIService, 'GENERATION_BUDGET', 30.0), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_nvidia_payload('{"ok": true}'))
			parsed, error, provider = AIService.generate_chat_json('p', 's')

		self.assertEqual(provider, 'nvidia')
		self.assertEqual(parsed, {'ok': True})
		timeout = post.call_args.kwargs['timeout']
		self.assertLessEqual(timeout, 30.0)
		self.assertGreater(timeout, 0)


class GroundedVerificationTests(SimpleTestCase):
	def setUp(self):
		AIService._clear_openrouter_model_cooldowns()
		self.addCleanup(AIService._clear_openrouter_model_cooldowns)

	def test_requires_openrouter_api_key_without_falling_back(self):
		config = _both_providers_configured()
		config['openrouter_api_key'] = ''
		config['gemini_api_key'] = 'gemini-test-key'

		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			parsed, sources, supports, error, provider = AIService.generate_grounded_json('p', 's')

		self.assertIsNone(parsed)
		self.assertEqual(sources, [])
		self.assertEqual(supports, [])
		self.assertIsNone(provider)
		self.assertIn('OPENROUTER_API_KEY', error)
		post.assert_not_called()

	def test_uses_openrouter_web_plugin_and_extracts_valid_http_sources(self):
		config = _both_providers_configured()
		config['openrouter_api_key'] = 'openrouter-test-key'

		openrouter_raw = {
			'choices': [{
				'message': {
					'content': '{"verdict":"learner_correct","confidence":"high","summary":"Ok","evidence":[]}',
					'annotations': [
						{
							'type': 'url_citation',
							'url_citation': {
								'url': 'https://climate.nasa.gov/air',
								'title': 'NASA Air',
								'content': 'Nitrogen is 78%.',
							},
						},
						{
							'type': 'url_citation',
							'url_citation': {
								'url': 'javascript:alert(1)',
								'title': 'Bad',
							},
						},
						{
							'type': 'url_citation',
							'url_citation': {
								'url': 'https://climate.nasa.gov/air',
								'title': 'Duplicate NASA Air',
							},
						},
						{
							'type': 'url_citation',
							'url_citation': {
								'url': 'https://www.britannica.com/science/atmosphere',
								'title': 'Britannica',
								'content': 'Earth atmosphere overview.',
							},
						},
					],
				},
			}]
		}

		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=openrouter_raw)
			parsed, sources, supports, error, provider = AIService.generate_grounded_json('p', 's')

		self.assertIsNone(error)
		self.assertEqual(provider, AIService.PROVIDER_OPENROUTER)
		self.assertEqual(parsed['verdict'], 'learner_correct')
		self.assertEqual(len(sources), 2)
		self.assertEqual(sources[0]['domain'], 'climate.nasa.gov')
		self.assertEqual(sources[1]['domain'], 'britannica.com')
		self.assertEqual(supports[0]['source_ids'], [0])
		self.assertEqual(supports[1]['source_ids'], [1])

		sent_url = post.call_args.args[0]
		sent_payload = post.call_args.kwargs['json']
		self.assertEqual(sent_url, AIService.OPENROUTER_URL)
		self.assertEqual(sent_payload['model'], config['openrouter_grounded_models'][0])
		self.assertEqual(sent_payload['plugins'], [{'id': 'web', 'max_results': 5}])


class GhanaianLanguageRoutingTests(SimpleTestCase):
	def test_provider_order_override_and_model_overrides_apply_in_auto_mode(self):
		config = _both_providers_configured()
		config['openrouter_api_key'] = 'openrouter-test-key'
		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_gemini_payload('{"ok": true}'))
			parsed, error, provider = AIService.generate_chat_json(
				'p',
				's',
				provider_order_override=['gemini', 'openrouter'],
				model_overrides={
					'gemini': 'gemini-2.5-flash',
					'openrouter': ['google/gemini-2.5-flash', 'anthropic/claude-sonnet-4.5'],
				},
			)

		self.assertIsNone(error)
		self.assertEqual(provider, 'gemini')
		self.assertEqual(parsed, {'ok': True})
		self.assertIn('gemini-2.5-flash', post.call_args.args[0])

	def test_explicit_provider_pin_is_preserved_with_model_override(self):
		config = _both_providers_configured()
		config['ai_provider'] = 'openrouter'
		config['openrouter_api_key'] = 'openrouter-test-key'
		with patch.object(AIService, 'get_provider_config', return_value=config), \
			patch('portal.services.ai_service.requests.post') as post:
			post.return_value = _FakeResponse(200, payload=_groq_payload('{"ok": true}'))
			parsed, error, provider = AIService.generate_chat_json(
				'p',
				's',
				provider_order_override=['gemini', 'openrouter'],
				model_overrides={
					'gemini': 'gemini-2.5-flash',
					'openrouter': ['google/gemini-2.5-flash', 'anthropic/claude-sonnet-4.5'],
				},
			)

		self.assertIsNone(error)
		self.assertEqual(provider, 'openrouter')
		self.assertEqual(parsed, {'ok': True})
		self.assertEqual(post.call_args.args[0], AIService.OPENROUTER_URL)
		self.assertEqual(post.call_args.kwargs['json']['model'], 'google/gemini-2.5-flash')
