"""Structured, backward-compatible validation error responses for Lesson Planner views.

Every response preserves the top-level ``error`` string expected by legacy
clients and tests, while adding structured ``source_field`` attribution,
fine-grained ``field_context`` locators, optional ``secondary_field``
remediation targets, and optional teacher-approvable ``suggested_fix`` payloads.
"""

from __future__ import annotations

from rest_framework import status
from rest_framework.response import Response

from ..outcomes import PerformanceIndicatorValidationError


def build_pi_error_metadata(exc: Exception, *, indicator_code: str | None = None) -> tuple[dict, dict | None]:
    """Extract ``field_context`` and optional ``suggested_fix`` from a PI validation error."""
    context: dict = {}
    if indicator_code:
        context['indicator_code'] = indicator_code
    suggested_fix = None

    if isinstance(exc, PerformanceIndicatorValidationError):
        if exc.item_index is not None:
            context['item_index'] = exc.item_index
        if exc.item_text:
            context['item_text'] = exc.item_text
        if exc.invalid_verb:
            context['invalid_verb'] = exc.invalid_verb
        if exc.suggested_replacement:
            suggested_fix = {
                'kind': 'replace_performance_indicator',
                'indicator_code': indicator_code,
                'item_index': exc.item_index or 1,
                'original_text': exc.item_text or '',
                'replacement_text': exc.suggested_replacement,
                'label': 'Approve & apply suggested wording',
            }

    return context, suggested_fix


def validation_error_response(
    message: str,
    *,
    source_field: str,
    error_code: str | None = None,
    field_context: dict | None = None,
    secondary_field: str | None = None,
    recovery_target: str | None = None,
    suggested_fix: dict | None = None,
    http_status: int = status.HTTP_400_BAD_REQUEST,
    extra: dict | None = None,
) -> Response:
    """Return a DRF Response with canonical ``source_field`` attribution."""
    payload: dict = {
        'error': message,
        'source_field': source_field,
    }
    if error_code:
        payload['error_code'] = error_code
    if field_context:
        payload['field_context'] = field_context
    if secondary_field:
        payload['secondary_field'] = secondary_field
    if recovery_target:
        payload['recovery_target'] = recovery_target
    if suggested_fix:
        payload['suggested_fix'] = suggested_fix
    if extra:
        payload.update(extra)
    return Response(payload, status=http_status)
