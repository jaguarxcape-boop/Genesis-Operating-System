"""API response helpers for upstream AI-provider rate limits."""

import math

from rest_framework.response import Response

from portal.services.ai_service import AIService


RATE_LIMIT_MESSAGE = (
    'Groq is sharing its capacity so every teacher gets a fair turn. '
    'Your setup and completed lesson-plan steps are safe. Please wait for the '
    'countdown before retrying; we will be ready to continue with you.'
)


def ai_rate_limit_response(error_message):
    """Build a 429 response only when the AI adapter identified an upstream limit."""
    details = AIService.rate_limit_details(error_message)
    if not details:
        return None

    retry_after_seconds = details.get('retry_after_seconds')
    response = Response(
        {
            'error': 'AI provider rate limit reached.',
            'message': RATE_LIMIT_MESSAGE,
            'rate_limited': True,
            'retry_after_seconds': retry_after_seconds,
        },
        status=429,
    )
    if retry_after_seconds and retry_after_seconds > 0:
        response['Retry-After'] = str(max(1, math.ceil(retry_after_seconds)))
    return response
