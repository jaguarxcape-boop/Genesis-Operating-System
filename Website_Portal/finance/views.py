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
  using the has_perm() pattern consistent with the rest of GenesisOs.

URL prefix: /api/finance/
Registered in: Website_Portal/urls.py (updated separately)
"""

import logging
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from finance.models import FinanceSettings, FinanceSecurityEvent
from finance.permissions import FinancePermissions
from finance.security import SensitiveActionToken, log_security_event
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
            "finance_platform": "GenesisOs Finance Platform v1.0 (Phase 0)",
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
        "enable_cashier_sessions",
        "momo_variance_tolerance",
        "bank_variance_tolerance",
    ]

    # Sensitive cashier fields require a valid action token.
    sensitive_cashier_fields = {
        "enable_cashier_sessions",
        "momo_variance_tolerance",
        "bank_variance_tolerance",
    }
    if any(field in request.data for field in sensitive_cashier_fields):
        token = request.headers.get("X-Action-Token", "")
        if not SensitiveActionToken.validate(token, request.user, "cashier"):
            log_security_event(
                request,
                FinanceSecurityEvent.EventType.SENSITIVE_ACTION_DENIED,
                description="Missing or invalid action token for cashier settings update",
                metadata={"action": "cashier"},
            )
            return Response(
                {"error": "Re-authentication required. Please verify your password."},
                status=status.HTTP_403_FORBIDDEN,
            )

    updated_fields = []
    old_cashier_enabled = settings_obj.enable_cashier_sessions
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

        if "enable_cashier_sessions" in request.data:
            new_cashier_enabled = request.data["enable_cashier_sessions"]
            log_security_event(
                request,
                FinanceSecurityEvent.EventType.CASHIER_SESSIONS_TOGGLED,
                description=f"Cashier sessions toggled from {old_cashier_enabled} to {new_cashier_enabled}",
                metadata={
                    "previous_value": old_cashier_enabled,
                    "new_value": new_cashier_enabled,
                },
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
        "cashier": {
            "enabled": obj.enable_cashier_sessions,
            "momo_variance_tolerance": str(obj.momo_variance_tolerance),
            "bank_variance_tolerance": str(obj.bank_variance_tolerance),
        },
    }


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def verify_finance_action(request):
    """
    POST /api/finance/settings/verify-action/

    Verifies the user's password (and optionally action type) and returns a
    short-lived signed token that must be included as X-Action-Token when
    performing sensitive finance operations (Paystack updates, cashier toggle).
    """
    school = _get_request_school(request)
    if not school:
        return Response({"error": "No institutional context found."}, status=status.HTTP_403_FORBIDDEN)

    password = request.data.get("password", "").strip()
    action = request.data.get("action", "")
    if not password:
        return Response({"error": "Password is required."}, status=status.HTTP_400_BAD_REQUEST)
    if action not in ("paystack", "cashier"):
        return Response({"error": "Invalid action type."}, status=status.HTTP_400_BAD_REQUEST)

    if not request.user.check_password(password):
        log_security_event(
            request,
            FinanceSecurityEvent.EventType.REAUTH_FAILED,
            description=f"Failed re-authentication attempt for action: {action}",
            metadata={"action": action},
        )
        return Response(
            {"error": "Incorrect password. Please try again."},
            status=status.HTTP_403_FORBIDDEN,
        )

    token = SensitiveActionToken.generate(request.user, action)
    log_security_event(
        request,
        FinanceSecurityEvent.EventType.REAUTH_REQUIRED,
        description=f"Re-authentication successful for action: {action}",
        metadata={"action": action},
    )
    return Response({"token": token, "expires_in": 600})

