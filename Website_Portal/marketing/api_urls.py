"""URL routing for the portal-facing Sales API.

Mounted at ``/api/marketing/internal/`` by ``marketing/urls.py`` so the
frontend's ``API_BASE = '/marketing/internal'`` client keeps working unchanged.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .api_views import (
    LeadActivityViewSet,
    MarketingCampaignViewSet,
    SalesAnalyticsView,
    SalesLeadViewSet,
    SalesProfileUpdateView,
)

router = DefaultRouter()
router.register(r"sales-leads", SalesLeadViewSet, basename="sales-lead")
router.register(r"lead-activities", LeadActivityViewSet, basename="lead-activity")
router.register(r"campaigns", MarketingCampaignViewSet, basename="marketing-campaign")

urlpatterns = [
    path("profile/", SalesProfileUpdateView.as_view(), name="sales-profile-update"),
    path("analytics/", SalesAnalyticsView.as_view(), name="sales-analytics"),
    path("", include(router.urls)),
]
