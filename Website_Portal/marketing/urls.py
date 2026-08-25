from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import LeadCaptureView, SalesLeadViewSet, LeadActivityViewSet, SalesProfileUpdateView

router = DefaultRouter()
router.register(r'sales-leads', SalesLeadViewSet, basename='sales-lead')
router.register(r'lead-activities', LeadActivityViewSet, basename='lead-activity')

urlpatterns = [
    path('leads/', LeadCaptureView.as_view(), name='lead-capture'),
    path('internal/profile/', SalesProfileUpdateView.as_view(), name='sales-profile-update'),
    path('internal/', include(router.urls)),
]
