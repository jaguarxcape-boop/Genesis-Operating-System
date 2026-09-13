"""Public lead capture + backward-compatible re-exports.

The internal Sales API now lives in :mod:`marketing.api_views`. The symbols
below are re-exported so any older imports keep resolving for one release.
"""

from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.throttling import AnonRateThrottle

from .models import InstitutionalLead
from .serializers import InstitutionalLeadSerializer


class LeadCaptureView(generics.CreateAPIView):
    """
    Public endpoint for capturing school registration leads from the landing page.
    Includes rate limiting to prevent spam.
    """

    queryset = InstitutionalLead.objects.all()
    serializer_class = InstitutionalLeadSerializer
    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle]

    def perform_create(self, serializer):
        """Persist the lead with its referral attribution applied *up front*.

        Resolving the referral code before the INSERT (rather than patching the
        row afterwards) matters because the create-time team notification reads
        the lead as saved — a second write would leave the alert claiming
        "Direct Inbound" for referred leads, and would also append a spurious
        lifecycle-audit entry.
        """

        referral_code = serializer.validated_data.pop("referral_code", None)

        extra = {}
        if referral_code:
            from ambassadors.models import ReferralLink

            try:
                link = ReferralLink.objects.get(code=referral_code)
            except ReferralLink.DoesNotExist:
                pass  # Gracefully handle invalid referral codes
            else:
                extra = {
                    "referred_by": link.ambassador,
                    "lead_source": InstitutionalLead.LeadSourceChoices.REFERRAL,
                }

        # This endpoint is public — there is no acting user to exclude from the
        # team broadcast. Clear any value left on this thread's context.
        from .context import current_lead_actor

        current_lead_actor.set(None)

        serializer.save(**extra)


# --- Backward-compatible re-exports (relocated to api_views / permissions) ---
from .api_views import (  # noqa: E402,F401  isort:skip
    LeadActivityViewSet,
    SalesLeadViewSet,
    SalesProfileUpdateView,
)
from .permissions import IsSalesOrAdmin  # noqa: E402,F401  isort:skip

__all__ = [
    "LeadCaptureView",
    "SalesLeadViewSet",
    "LeadActivityViewSet",
    "SalesProfileUpdateView",
    "IsSalesOrAdmin",
]
