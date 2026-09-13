"""DRF permission classes for the marketing / Sales API.

Extracted from ``marketing.views`` so ``api_views`` can import them without a
circular dependency and so future modules can reuse them safely.
"""

from rest_framework.permissions import IsAuthenticated

from accounts.models import User


def _is_superuser(user):
    return bool(getattr(user, "is_superuser", False))


class IsSalesOrAdmin(IsAuthenticated):
    """Allows Sales representatives, tenant Admins and platform superusers."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        user = request.user
        if _is_superuser(user):
            return True
        return getattr(user, "role", "") in (User.Role.SALES, User.Role.ADMIN)


class IsAdminOrSuperuser(IsAuthenticated):
    """Guards sensitive operations (tenant provisioning, campaign launch)."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        user = request.user
        if _is_superuser(user):
            return True
        return getattr(user, "role", "") == User.Role.ADMIN


def is_admin_user(user):
    """Shared role helper used by serializers for field-level decisions."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return _is_superuser(user) or getattr(user, "role", "") == User.Role.ADMIN
