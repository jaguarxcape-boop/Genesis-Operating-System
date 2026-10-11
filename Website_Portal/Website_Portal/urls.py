"""
URL configuration for Website_Portal project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
"""
from django.urls import reverse
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.http import JsonResponse

from portal.admin_site import admin_site
from accounts.views import TenantTokenObtainPairView, TenantTokenRefreshView, CurrentUserView, LogoutView, VerifyOTPView
from portal.webhook_views import PaystackWebhookView

urlpatterns = [
    # Genesis Command Center
    path('genesis-admin/', admin_site.urls),

    # --- REST API ---
    # Auth: obtain and refresh JWT tokens
    path('api/token/', TenantTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('api/token/verify-otp/', VerifyOTPView.as_view(), name='token_verify_otp'),
    path('api/token/refresh/', TenantTokenRefreshView.as_view(), name='token_refresh'),
    
    # Auth endpoints (Moved to portal.api.api_urls for enhanced functionality)
    # path('api/auth/me/', CurrentUserView.as_view(), name='auth_me'),
    # path('api/auth/logout/', LogoutView.as_view(), name='auth_logout'),
    
    # All Portal API endpoints (Auth, Students, Teachers, Admin Dashboards)
    path('api/', include('portal.api.api_urls')),
    # Shared/Public API Endpoints
    path('api/accounts/', include('accounts.public_urls')),
    
    # Admin-Specific Namespace
    path('api/admin/accounts/', include('accounts.urls')),
    path('api/admin/students/', include('students.urls')),
    path('api/admin/staff/', include('staff.urls')),
    path('api/exams/', include('exams.urls')),
    path('api/academics/', include('academics.urls')),
    path('api/attendance/', include('attendance.urls')),
    path('api/marketing/', include('marketing.urls')),
    path('api/ambassadors/', include('ambassadors.urls')),
    path('api/lessons/', include('lessons.urls')),
    
    # -------------------------------------------------------------------------
    # Core Finance Module API Routes
    path('api/finance/', include('finance.urls', namespace='finance')),

    # Communications (Announcements / SMS / Email broadcast)
    path('api/communications/', include('communications.urls', namespace='communications')),

    # SaaS Billing (Genesis OS Platform Subscription)
    path('api/billing/', include('accounts.billing_urls')),

    # Webhooks (Paystack - CSRF exempt, signature-verified)
    path('api/webhooks/paystack/', PaystackWebhookView.as_view(), name='paystack-webhook'),

    # Ping Endpoint for UptimeRobot
    path('api/ping/', lambda r: JsonResponse({'status': 'ok'})),

    # API 404 Catch-all (Ensures invalid API calls return JSON, not HTML)
    re_path(r'^api/.*$', lambda r: JsonResponse({'error': 'API endpoint not found', 'status': 404}, status=404)),

    # React Frontend Catch-all: serve index.html for any other route
    re_path(r'^.*$', TemplateView.as_view(template_name='index.html'), name='react-frontend'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
