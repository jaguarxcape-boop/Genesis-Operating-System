import time

import requests
from django.core.management.base import BaseCommand, CommandError

from portal.services.ai_service import AIService


OPENROUTER_AUTH_URL = 'https://openrouter.ai/api/v1/auth/key'
OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models'


class Command(BaseCommand):
    help = 'Validate OpenRouter API key, verify configured AI models exist live, and optionally run smoke checks.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--smoke',
            action='store_true',
            help='Run live JSON generation and grounded web-search smoke checks.',
        )

    def handle(self, *args, **options):
        config = AIService.get_provider_config()
        api_key = config.get('openrouter_api_key') or ''
        if not api_key:
            raise CommandError('OPENROUTER_API_KEY is not configured in the environment.')

        self.stdout.write(f"AI_PROVIDER: {config.get('ai_provider')}")

        # 1. Verify API key and remaining budget/credits (never prints the key).
        try:
            key_resp = requests.get(
                OPENROUTER_AUTH_URL,
                headers={'Authorization': f'Bearer {api_key}'},
                timeout=15,
            )
        except requests.RequestException as exc:
            raise CommandError(f'Could not reach OpenRouter auth endpoint: {AIService._redact_error(exc)}')

        if not key_resp.ok:
            raise CommandError(
                f'OPENROUTER_API_KEY validation failed (HTTP {key_resp.status_code}).'
            )

        key_data = (key_resp.json() or {}).get('data') or {}
        limit_remaining = key_data.get('limit_remaining')
        limit_total = key_data.get('limit')
        label = key_data.get('label') or '(unlabeled)'
        self.stdout.write(self.style.SUCCESS(
            f'Key valid: {label} | remaining={limit_remaining} / limit={limit_total}'
        ))
        for budget in key_data.get('budgets') or []:
            scope = budget.get('scope') or 'unknown'
            remaining = budget.get('remaining_usd')
            limit_usd = budget.get('limit_usd')
            reset_interval = budget.get('reset_interval')
            self.stdout.write(
                f'  budget[{scope}]: remaining=${remaining} / limit=${limit_usd} (reset={reset_interval})'
            )

        # 2. Fetch live OpenRouter model catalog.
        try:
            models_resp = requests.get(
                OPENROUTER_MODELS_URL,
                headers={'Authorization': f'Bearer {api_key}'},
                timeout=20,
            )
        except requests.RequestException as exc:
            raise CommandError(f'Could not reach OpenRouter models endpoint: {AIService._redact_error(exc)}')

        if not models_resp.ok:
            raise CommandError(
                f'Failed to fetch OpenRouter models catalog (HTTP {models_resp.status_code}).'
            )

        live_ids = {
            item.get('id')
            for item in ((models_resp.json() or {}).get('data') or [])
            if isinstance(item, dict) and item.get('id')
        }
        self.stdout.write(f'Live OpenRouter catalog count: {len(live_ids)}')

        required_groups = [
            ('openrouter_models', config.get('openrouter_models') or []),
            ('ghanaian_language_openrouter_models', config.get('ghanaian_language_openrouter_models') or []),
            ('openrouter_vision_models', config.get('openrouter_vision_models') or []),
            ('openrouter_grounded_models', config.get('openrouter_grounded_models') or []),
            ('openrouter_lesson_source_image_models', config.get('openrouter_lesson_source_image_models') or []),
        ]

        missing = []
        for group_name, model_list in required_groups:
            self.stdout.write(f'\n[{group_name}]')
            for model_id in model_list:
                if model_id in live_ids:
                    self.stdout.write(self.style.SUCCESS(f'  OK   {model_id}'))
                else:
                    self.stdout.write(self.style.ERROR(f'  MISS {model_id}'))
                    missing.append((group_name, model_id))

        # Audio models are informational because specialized audio routes may not appear in /api/v1/models.
        try:
            from ai_coach_questions.views import PublicQuestionSpeechView, PublicQuestionTranscriptionView
            audio_models = [
                ('transcription', PublicQuestionTranscriptionView.TRANSCRIPTION_MODEL),
                ('speech', PublicQuestionSpeechView.SPEECH_MODEL),
            ]
            self.stdout.write('\n[audio_models (informational)]')
            for role, model_id in audio_models:
                status_label = 'OK  ' if model_id in live_ids else 'INFO'
                note = '' if model_id in live_ids else ' (not listed in /api/v1/models)'
                self.stdout.write(f'  {status_label} {role}: {model_id}{note}')
        except Exception as exc:
            self.stdout.write(f'  INFO Could not inspect audio models: {exc}')

        if missing:
            formatted = ', '.join(f'{grp}:{mid}' for grp, mid in missing)
            raise CommandError(f'Missing/retired OpenRouter model(s): {formatted}')

        if options.get('smoke'):
            self.stdout.write('\n[smoke: generate_chat_json]')
            t0 = time.monotonic()
            parsed, err, provider = AIService.generate_chat_json(
                prompt='Return JSON {"ok": true} only.',
                system_message='Return JSON only.',
                temperature=0.0,
                max_tokens=32,
                budget_seconds=25,
                provider_override=AIService.PROVIDER_OPENROUTER,
            )
            dt = time.monotonic() - t0
            if err or parsed is None:
                raise CommandError(f'Chat JSON smoke check failed ({dt:.2f}s): {err}')
            self.stdout.write(self.style.SUCCESS(
                f'  OK   provider={provider} ({dt:.2f}s) parsed={parsed!r}'
            ))

            self.stdout.write('\n[smoke: generate_grounded_json]')
            t0 = time.monotonic()
            parsed, sources, supports, err, provider = AIService.generate_grounded_json(
                prompt='What is the capital of Ghana? Return JSON {"answer": "..."}.',
                system_message='Return JSON only.',
                temperature=0.0,
                max_tokens=200,
                budget_seconds=30,
            )
            dt = time.monotonic() - t0
            if err or parsed is None:
                raise CommandError(f'Grounded web-search smoke check failed ({dt:.2f}s): {err}')
            self.stdout.write(self.style.SUCCESS(
                f'  OK   provider={provider} ({dt:.2f}s) parsed={parsed!r} sources={len(sources)} supports={len(supports)}'
            ))
            if not sources:
                self.stdout.write(self.style.WARNING(
                    '  WARN Grounded smoke check returned 0 web citation sources.'
                ))

        self.stdout.write(self.style.SUCCESS('\nAll configured OpenRouter checks passed.'))
