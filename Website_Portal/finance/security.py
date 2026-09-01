"""
Security audit and action-token utilities for sensitive finance operations.
"""
import logging
from datetime import timedelta
from ipaddress import ip_address

from django.conf import settings
from django.core.signing import TimestampSigner, BadSignature, SignatureExpired
from django.utils import timezone
from django.db import models
from django.contrib.auth import get_user_model

logger = logging.getLogger("finance.security")

User = get_user_model()

ACTION_TOKEN_MAX_AGE = getattr(settings, "FINANCE_ACTION_TOKEN_MAX_AGE", 600)  # 10 minutes


class SensitiveActionToken:
    """
    Short-lived signed token proving the user recently re-authenticated.
    """
    signer = TimestampSigner(salt="finance-sensitive-action")
    
    ACTION_TOKEN_MAX_AGE = getattr(settings, "FINANCE_ACTION_TOKEN_MAX_AGE", 600)

    @classmethod
    def generate(cls, user, action):
        value = f"{user.pk}:{action}"
        return cls.signer.sign(value)

    @classmethod
    def validate(cls, token, user, action):
        if not token:
            return False
        try:
            raw = cls.signer.unsign(token, max_age=cls.ACTION_TOKEN_MAX_AGE)
            expected = f"{user.pk}:{action}"
            return raw == expected
        except (BadSignature, SignatureExpired):
            return False


class FinanceSecurityEvent(models.Model):
    """
    Immutable audit log for security-sensitive finance actions.
    """
    class EventType(models.TextChoices):
        PAYSTACK_KEY_UPDATED = "PAYSTACK_KEY_UPDATED", "Paystack keys updated"
        PAYSTACK_VERIFICATION_ATTEMPT = "PAYSTACK_VERIFICATION_ATTEMPT", "Paystack key verification attempted"
        CASHIER_SESSIONS_TOGGLED = "CASHIER_SESSIONS_TOGGLED", "Cashier sessions toggled"
        REAUTH_REQUIRED = "REAUTH_REQUIRED", "Re-authentication required"
        REAUTH_FAILED = "REAUTH_FAILED", "Re-authentication failed"
        SENSITIVE_ACTION_DENIED = "SENSITIVE_ACTION_DENIED", "Sensitive action denied"

    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="finance_security_events",
    )
    school = models.ForeignKey(
        "accounts.School",
        on_delete=models.CASCADE,
        related_name="finance_security_events",
    )
    event_type = models.CharField(max_length=50, choices=EventType.choices)
    description = models.TextField(blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "finance_security_event"
        ordering = ["-created_at"]
        verbose_name = "Finance Security Event"
        verbose_name_plural = "Finance Security Events"

    def __str__(self):
        return f"{self.event_type} by {self.user} at {self.created_at}"


def log_security_event(request, event_type, description="", metadata=None):
    """
    Helper to create a FinanceSecurityEvent from a request.
    """
    try:
        school = getattr(request.user, "school", None)
        if not school:
            return None

        ip = None
        xff = request.META.get("HTTP_X_FORWARDED_FOR")
        if xff:
            ip = xff.split(",")[0].strip()
        else:
            ip = request.META.get("REMOTE_ADDR")

        if ip:
            try:
                ip_address(ip)
            except ValueError:
                ip = None

        return FinanceSecurityEvent.objects.create(
            user=request.user if request.user.is_authenticated else None,
            school=school,
            event_type=event_type,
            description=description,
            ip_address=ip,
            user_agent=request.META.get("HTTP_USER_AGENT", "")[:512],
            metadata=metadata or {},
        )
    except Exception as e:
        logger.exception("Failed to log finance security event: %s", e)
        return None
