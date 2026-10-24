"""
URL configuration for Website_Portal project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
"""
import logging
import hashlib
from pathlib import Path

from django.urls import reverse
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include, re_path
from django.views.generic import TemplateView
from django.http import HttpResponse, JsonResponse

logger = logging.getLogger(__name__)

from portal.admin_site import admin_site
from accounts.views import TenantTokenObtainPairView, TenantTokenRefreshView, CurrentUserView, LogoutView, VerifyOTPView
from portal.webhook_views import PaystackWebhookView


def _is_genesis_learn_host(request):
    hostname = request.get_host().split(':', 1)[0].lower()
    return hostname in {'learn.genesisengine.org', 'learn.localhost'}


def robots_txt(request):
    if _is_genesis_learn_host(request):
        body = (
            'User-agent: *\n'
            'Allow: /\n'
            'Sitemap: https://learn.genesisengine.org/sitemap.xml\n'
        )
    else:
        body = (
            'User-agent: *\n'
            'Allow: /\n'
            'Disallow: /login\n'
            'Disallow: /admin\n'
            'Disallow: /student\n'
            'Disallow: /teacher\n'
            'Disallow: /dashboard\n'
            'Sitemap: https://genesisengine.org/sitemap.xml\n'
        )
    return HttpResponse(body, content_type='text/plain; charset=utf-8')


def sitemap_xml(request):
    if _is_genesis_learn_host(request):
        body = '''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://learn.genesisengine.org/</loc></url>
  <url><loc>https://learn.genesisengine.org/team</loc></url>
</urlset>'''
    else:
        sitemap_path = settings.FRONTEND_DIST / 'sitemap.xml'
        try:
            body = sitemap_path.read_text(encoding='utf-8')
        except OSError:
            body = '''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://genesisengine.org/</loc></url>
</urlset>'''
    return HttpResponse(body, content_type='application/xml; charset=utf-8')


def frontend_app(request):
    template_name = 'learn.html' if _is_genesis_learn_host(request) else 'index.html'

    # --- DEPLOYMENT DEBUG LOG ---
    # Confirms which physical index.html is being served so the host's
    # server log proves the latest build is actually deployed.
    try:
        index_path = Path(settings.FRONTEND_DIST) / template_name
        if index_path.exists():
            content = index_path.read_bytes()
            md5 = hashlib.md5(content).hexdigest()
            size = len(content)
            mtime = index_path.stat().st_mtime
            import datetime
            mtime_str = datetime.datetime.utcfromtimestamp(mtime).strftime('%Y-%m-%d %H:%M:%S UTC')
            logger.warning(
                "[GENESIS DEPLOY CHECK] Serving %s | size=%d bytes | md5=%s | modified=%s | FRONTEND_DIST=%s",
                template_name, size, md5, mtime_str, settings.FRONTEND_DIST,
            )
        else:
            logger.error(
                "[GENESIS DEPLOY CHECK] %s NOT FOUND at %s", template_name, index_path
            )
    except Exception as _exc:
        logger.exception("[GENESIS DEPLOY CHECK] Failed to inspect %s: %s", template_name, _exc)
    # --- END DEPLOYMENT DEBUG LOG ---

    return TemplateView.as_view(template_name=template_name)(request)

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

    # Search crawler discovery endpoints; Learn has a separate public sitemap.
    path('robots.txt', robots_txt, name='robots-txt'),
    path('sitemap.xml', sitemap_xml, name='sitemap-xml'),

    # React Frontend Catch-all: serve index.html for any other route
    re_path(r'^.*$', frontend_app, name='react-frontend'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
