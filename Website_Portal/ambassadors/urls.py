from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import AmbassadorDashboardView, AmbassadorLeadViewSet, AmbassadorCommissionViewSet, AmbassadorRegistrationView, AmbassadorProfileView

router = DefaultRouter()
router.register(r'leads', AmbassadorLeadViewSet, basename='ambassador-leads')
router.register(r'commissions', AmbassadorCommissionViewSet, basename='ambassador-commissions')

urlpatterns = [
    path('register/', AmbassadorRegistrationView.as_view(), name='ambassador-register'),
    path('dashboard/', AmbassadorDashboardView.as_view(), name='ambassador-dashboard'),
    path('profile/', AmbassadorProfileView.as_view(), name='ambassador-profile'),
    path('', include(router.urls)),
]
