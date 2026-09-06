import json
import logging
import os
import re
import time
from typing import Any

import requests


logger = logging.getLogger('portal')


class AIService:
	"""Provider adapter for JSON-only text and vision requests via Gemini with automatic retry."""

	GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
	DEFAULT_TIMEOUT = 90
	DEFAULT_GEMINI_MODEL = 'gemini-3.7-flash'

	@classmethod
	def get_provider_config(cls):
		return {
			'gemini_api_key': os.environ.get('GEMINI_API_KEY', '').strip(),
			'gemini_model': os.environ.get('GEMINI_MODEL', cls.DEFAULT_GEMINI_MODEL).strip(),
		}

	@classmethod
	def extract_vision_json(cls, base64_image, mime_type, system_prompt, temperature=0.0):
		config = cls.get_provider_config()
		if not config['gemini_api_key']:
			return None, 'Gemini API key is not configured.', None

		try:
			text = cls._gemini_request(
				api_key=config['gemini_api_key'],
				model=config['gemini_model'],
				system_prompt=system_prompt,
				base64_image=base64_image,
				mime_type=mime_type,
				temperature=temperature,
			)
			parsed = cls._parse_json(text)
			if parsed is None:
				raise ValueError('Gemini returned invalid or unparseable JSON.')
			return parsed, None, 'gemini'
		except Exception as exc:
			err_msg = str(exc)
			logger.warning('AI provider Gemini failed: %s', err_msg)
			return None, f"Gemini failed: {err_msg}", None

	@classmethod
	def generate_chat_json(cls, prompt, system_message, temperature=0.2):
		config = cls.get_provider_config()
		if not config['gemini_api_key']:
			return None, 'Gemini API key is not configured.', None

		combined_prompt = f"{system_message}\n\n{prompt}" if system_message else prompt

		try:
			text = cls._gemini_request(
				api_key=config['gemini_api_key'],
				model=config['gemini_model'],
				system_prompt=combined_prompt,
				base64_image=None,
				mime_type=None,
				temperature=temperature,
			)
			parsed = cls._parse_json(text)
			if parsed is None:
				raise ValueError('Gemini returned invalid or unparseable JSON.')
			return parsed, None, 'gemini'
		except Exception as exc:
			err_msg = str(exc)
			logger.warning('AI provider Gemini failed: %s', err_msg)
			return None, f"Gemini failed: {err_msg}", None

	@classmethod
	def _gemini_request(cls, api_key, model, system_prompt, base64_image, mime_type, temperature):
		"""
		Execute request to Gemini API with automatic exponential retry on network/503/429 hiccups.
		"""
		parts = [{'text': system_prompt}]
		if base64_image:
			parts.append({'inline_data': {'mime_type': mime_type, 'data': base64_image}})

		payload = {
			'contents': [{'role': 'user', 'parts': parts}],
			'generationConfig': {
				'temperature': temperature,
				'responseMimeType': 'application/json',
			},
		}

		max_retries = 3
		backoff_seconds = 2.0
		last_error = None

		for attempt in range(1, max_retries + 1):
			try:
				response = requests.post(
					cls.GEMINI_URL.format(model=model),
					params={'key': api_key},
					json=payload,
					timeout=cls.DEFAULT_TIMEOUT,
				)

				# Transient server errors or rate limits: retry
				if response.status_code in (429, 500, 502, 503, 504):
					response.raise_for_status()

				response.raise_for_status()
				data = response.json()
				return data['candidates'][0]['content']['parts'][0]['text']

			except (requests.RequestException, requests.ConnectionError) as exc:
				last_error = exc
				if attempt < max_retries:
					logger.warning(
						"Gemini API attempt %s/%s failed (%s). Retrying in %ss...",
						attempt, max_retries, exc, backoff_seconds
					)
					time.sleep(backoff_seconds)
					backoff_seconds *= 2
				else:
					logger.error("Gemini API failed after %s attempts: %s", max_retries, exc)
					raise last_error

	@staticmethod
	def _parse_json(text):
		if not isinstance(text, str):
			return None
		text = text.strip()

		# Try removing exact markdown wrappers first
		if text.startswith('```'):
			clean_text = re.sub(r'^```(?:json)?\s*', '', text)
			clean_text = re.sub(r'\s*```$', '', clean_text)
			try:
				return json.loads(clean_text)
			except json.JSONDecodeError:
				pass

		# Try standard parse
		try:
			return json.loads(text)
		except json.JSONDecodeError:
			pass

		# Try finding markdown blocks anywhere in text
		match = re.search(r'```(?:json)?\s*(.*?)\s*```', text, re.DOTALL)
		if match:
			try:
				return json.loads(match.group(1))
			except json.JSONDecodeError:
				pass

		# Try finding outermost array or object
		match = re.search(r'(\[.*\]|\{.*\})', text, re.DOTALL)
		if match:
			try:
				return json.loads(match.group(1))
			except json.JSONDecodeError:
				pass

		return None
