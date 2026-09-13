from django.urls import include, path

from .views import LeadCaptureView

urlpatterns = [
    path('leads/', LeadCaptureView.as_view(), name='lead-capture'),
    path('internal/', include('marketing.api_urls')),
]
