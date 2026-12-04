from django.urls import include, path

from .featured_badge_api import FeaturedBadgeListView
from .views import LeadCaptureView

urlpatterns = [
    path('leads/', LeadCaptureView.as_view(), name='lead-capture'),
    path('featured-badges/', FeaturedBadgeListView.as_view(), name='featured-badge-list'),
    path('internal/', include('marketing.api_urls')),
]
