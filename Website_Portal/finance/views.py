"""
Finance Platform — Phase 0 API Views
======================================
Phase 0 Deliverable: Minimal API surface for the Finance module.

What exists in Phase 0:
  GET  /api/finance/status/         → Health check + permission check
  GET  /api/finance/settings/       → Retrieve this school's finance settings
  PATCH /api/finance/settings/      → Update finance settings (manage_settings perm)

What is intentionally absent:
  Billing, payment, ledger, and reporting endpoints are NOT implemented here.
  They belong to Phases 2–10 and will be added as dedicated ViewSets in
  their respective bounded context modules.

Permission enforcement:
  Every finance endpoint requires authentication (IsAuthenticated default).
  Sensitive endpoints additionally check the specific finance.* permission
  using the has_perm() pattern consistent with the rest of Genesis OS.

URL prefix: /api/finance/
Registered in: Website_Portal/urls.py (updated separately)
"""

import logging
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from finance.models import FinanceSettings
from finance.permissions import FinancePermissions
from accounts.models import School

logger = logging.getLogger("finance")


def _get_request_school(request):
    """Retrieves the active school from request.user or request.school_id."""
    school = getattr(request.user, "school", None)
    if school:
        return school
    school_id = getattr(request, "school_id", None)
    if school_id:
        return School.objects.filter(id=school_id).first()
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def finance_status(request):
    """
    GET /api/finance/status/
    """
    school = _get_request_school(request)
    if not school:
        return Response(
            {"error": "No institutional context found."},
            status=status.HTTP_403_FORBIDDEN,
        )

    finance_settings = FinanceSettings.get_for_school(school)

    # Build the permissions map for this user
    user_finance_perms = {
        key: request.user.has_perm(f"finance.{key}")
        for key in FinancePermissions.ALL_CODENAMES
    }

    return Response(
        {
            "finance_platform": "Genesis OS Finance Platform v1.0 (Phase 0)",
            "school": school.subdomain,
            "currency": finance_settings.primary_currency,
            "clearance_enabled": finance_settings.finance_clearance_enabled,
            "features": {
                "cashier_sessions": finance_settings.enable_cashier_sessions,
                "online_payments": finance_settings.enable_online_payments,
                "general_ledger": finance_settings.enable_general_ledger,
                "bank_reconciliation": finance_settings.enable_bank_reconciliation,
            },
            "permissions": user_finance_perms,
        }
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def finance_settings_view(request):
    """
    GET  /api/finance/settings/  → Returns full FinanceSettings for this school.
    PATCH /api/finance/settings/ → Updates allowed fields (requires manage_settings).
    """
    school = _get_request_school(request)
    if not school:
        return Response(
            {"error": "No institutional context found."},
            status=status.HTTP_403_FORBIDDEN,
        )

    # Access gate: at minimum, user must hold finance.access
    if not (
        request.user.role == "ADMIN"
        or request.user.is_superuser
        or request.user.has_perm("finance.access")
    ):
        return Response(
            {"error": "You do not have permission to access Finance settings."},
            status=status.HTTP_403_FORBIDDEN,
        )

    settings_obj = FinanceSettings.get_for_school(school)

    if request.method == "GET":
        return Response(_serialize_settings(settings_obj))

    # PATCH — requires manage_settings permission
    if not (
        request.user.role == "ADMIN"
        or request.user.is_superuser
        or request.user.has_perm("finance.manage_settings")
    ):
        return Response(
            {"error": "You do not have permission to modify Finance settings."},
            status=status.HTTP_403_FORBIDDEN,
        )

    # Allowed writable fields for Phase 0
    writable_fields = [
        "primary_currency",
        "rounding_mode",
        "invoice_number_format",
        "receipt_number_format",
        "account_number_format",
        "allow_partial_payments",
        "minimum_payment_percentage",
        "grace_period_days",
        "late_fee_type",
        "late_fee_value",
        "revenue_recognition_policy",
        "carry_forward_policy",
        "carry_forward_credits",
        "finance_clearance_enabled",
        "enable_advanced_accounting",
        "enable_enterprise_modules",
    ]

    updated_fields = []
    for field in writable_fields:
        if field in request.data:
            setattr(settings_obj, field, request.data[field])
            updated_fields.append(field)

    if updated_fields:
        settings_obj.last_modified_by = request.user
        settings_obj.modification_reason = request.data.get(
            "modification_reason", "Updated via Finance Settings API"
        )
        settings_obj.save(update_fields=updated_fields + ["last_modified_by", "modification_reason", "updated_at"])
        logger.info(
            "[FinanceSettings] Updated by %s | School: %s | Fields: %s",
            request.user.username,
            school.subdomain,
            updated_fields,
        )

    return Response(_serialize_settings(settings_obj))


def _serialize_settings(obj: FinanceSettings) -> dict:
    """Internal serializer for FinanceSettings. Replaced by DRF serializer in Phase 2."""
    return {
        "primary_currency": obj.primary_currency,
        "rounding_mode": obj.rounding_mode,
        "invoice_number_format": obj.invoice_number_format,
        "receipt_number_format": obj.receipt_number_format,
        "account_number_format": obj.account_number_format,
        "allow_partial_payments": obj.allow_partial_payments,
        "minimum_payment_percentage": str(obj.minimum_payment_percentage),
        "grace_period_days": obj.grace_period_days,
        "late_fee_type": obj.late_fee_type,
        "late_fee_value": str(obj.late_fee_value),
        "revenue_recognition_policy": obj.revenue_recognition_policy,
        "carry_forward_policy": obj.carry_forward_policy,
        "carry_forward_credits": obj.carry_forward_credits,
        "finance_clearance_enabled": obj.finance_clearance_enabled,
        "features": {
            "cashier_sessions": obj.enable_cashier_sessions,
            "online_payments": obj.enable_online_payments,
            "general_ledger": obj.enable_general_ledger,
            "bank_reconciliation": obj.enable_bank_reconciliation,
            "advanced_accounting": obj.enable_advanced_accounting,
            "enterprise_modules": obj.enable_enterprise_modules,
        },
    }
