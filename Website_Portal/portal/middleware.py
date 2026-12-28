import logging
from time import perf_counter

from django.contrib import messages
from django.shortcuts import redirect
from django.urls import resolve, reverse
from .tenant_context import set_current_school_id, clear_current_school_id, get_current_school_id

request_logger = logging.getLogger("django.request")

STAGING_PLATFORM_HOSTS = frozenset({
    "genesis-operating-system.st.addinysite.com",
    "genesis-operating-system-2.st.addinysite.com",
})

STAGING_NOINDEX_HOSTS = frozenset({
    "study.genesisengine.org",
    *STAGING_PLATFORM_HOSTS,
})


def is_staging_noindex_host(hostname, environment=None):
    """
    Returns True when requests for this host or environment must never be
    indexed by search engines (study.genesisengine.org, Addinysite staging
    addresses, or any host served with DJANGO_ENV=staging).
    """
    from django.conf import settings

    env = (
        environment
        if environment is not None
        else getattr(settings, "ENVIRONMENT", "development")
    )
    if str(env).strip().lower() == "staging":
        return True

    host = str(hostname or "").split(":", 1)[0].strip().lower()
    if not host:
        return False

    configured_hosts = {
        str(h).strip().lower()
        for h in (getattr(settings, "STAGING_NOINDEX_HOSTS", None) or [])
        if str(h).strip()
    }
    return (
        host in STAGING_NOINDEX_HOSTS
        or host in configured_hosts
        or host.startswith("study.")
        or host.endswith(".st.addinysite.com")
        or host.endswith(".addinysite.com")
    )


class NoIndexStagingMiddleware:
    """
    Adds X-Robots-Tag: noindex, nofollow to every HTTP response on staging
    hosts so crawlers do not index study.genesisengine.org or Addinysite
    staging URLs (HTML, blog, static assets, or API routes).
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        try:
            hostname = request.get_host()
        except Exception:
            hostname = request.META.get("HTTP_HOST", "")
        if is_staging_noindex_host(hostname):
            response["X-Robots-Tag"] = "noindex, nofollow"
        return response


class RequestLoggingMiddleware:
    """Write concise request outcomes to the deployment's console log."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        started_at = perf_counter()
        response = self.get_response(request)
        duration_ms = round((perf_counter() - started_at) * 1000)
        route = getattr(getattr(request, "resolver_match", None), "route", None)
        route = route or "unresolved"
        message = "request method=%s route=%s status=%s duration_ms=%s"
        args = (request.method, route, response.status_code, duration_ms)

        if response.status_code >= 500:
            request_logger.error(message, *args)
        elif response.status_code >= 400:
            request_logger.warning(message, *args)
        else:
            request_logger.info(message, *args)

        return response


class TenantMiddleware:
    """
    Identifies the tenant (school) for each request and sets the global 
    tenant context for downstream processing and query filtering.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from django.conf import settings
        from accounts.models import School
        from .tenant_context import set_genesis_context

        school_id = None

        if request.user.is_authenticated:
            # --- SECURITY: For authenticated users, ALWAYS derive tenant from the
            # JWT-backed user record. Never trust a client-supplied header. ---
            user_school_id = getattr(request.user, 'school_id', None)

            # Identify GENESIS ROOT (Platform Admin):
            # A superuser with no school binding accessing no particular subdomain.
            if request.user.is_superuser and user_school_id is None:
                # Check whether the request is targeting a specific school subdomain
                host_school_id = self._resolve_from_host(request)
                if host_school_id is None:
                    set_genesis_context(True)
                    set_current_school_id(None)
                    request.school_id = None
                    try:
                        response = self.get_response(request)
                    finally:
                        clear_current_school_id()
                    return response
            
            set_genesis_context(False)
            # Authenticated school-bound users: their profile school is the authority
            school_id = user_school_id

        else:
            # Unauthenticated requests (webhooks, login, CSRF seed):
            # Derive school from subdomain. In DEBUG/dev mode only, fall back to
            # the X-School-ID header so localhost multi-tenant dev still works.
            set_genesis_context(False)
            school_id = self._resolve_from_host(request)
            if not school_id and getattr(settings, 'DEBUG', False):
                header_school_id = request.headers.get('X-School-ID', '')
                if header_school_id.isdigit():
                    school_id = int(header_school_id)

        set_current_school_id(school_id)
        request.school_id = school_id

        try:
            response = self.get_response(request)
        finally:
            # Always clear thread-local context after request is done
            clear_current_school_id()
            
        return response

    def _resolve_from_host(self, request):
        """
        Derives a school_id from the request's Host header subdomain.
        Returns None if the host cannot be mapped to a known school.
        """
        from django.conf import settings
        from accounts.models import School

        host = request.get_host().split(':')[0].lower()
        parent_hosts = getattr(settings, 'PARENT_HOSTS', None)
        if not parent_hosts:
            configured_parent = getattr(settings, 'PARENT_HOST', 'genesisengine.org')
            parent_hosts = [p.strip() for p in str(configured_parent).split(',') if p.strip()]

        learn_hosts = {
            str(h).strip().lower()
            for h in (getattr(settings, 'LEARN_HOSTS', []) or [])
            if str(h).strip()
        }

        # Check if root domain on any recognized platform domain
        for p in parent_hosts:
            if host == p or host == f"www.{p}":
                return None  # Root domain — no school context

        if host in STAGING_PLATFORM_HOSTS or host in {f"www.{h}" for h in STAGING_PLATFORM_HOSTS}:
            return None  # Staging platform root — no school context

        # Check if Learn workspace app on any recognized platform domain
        if host in learn_hosts or host.startswith(('learn.', 'study.')):
            return None  # Learn workspace app — no school context

        subdomain = None
        for p in parent_hosts:
            if host.endswith(f".{p}"):
                subdomain = host[:-len(p)-1]
                break

        if not subdomain:
            # Fallback for localhost or bare domains
            parts = host.split('.')
            subdomain = parts[0]

        if subdomain in ('localhost', 'www', '127', '0', 'learn', 'study') or host in parent_hosts:
            return None

        school = School.objects.filter(subdomain=subdomain).first()
        return school.id if school else None

from django.http import JsonResponse

class SubscriptionMiddleware:
    """
    Enforces subscription state. If a school's subscription is PAST_DUE, 
    it blocks all API requests except billing and auth endpoints, returning a 403.
    The frontend should intercept this 403 and redirect to the LockdownScreen.
    """
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        school_id = getattr(request, 'school_id', None)
        
        if school_id and request.path.startswith('/api/'):
            # Allow billing, auth, webhook, and public tenant config endpoints
            allowed_paths = [
                '/api/billing/', 
                '/api/auth/', 
                '/api/webhooks/', 
                '/api/token/', 
                '/api/accounts/tenants/config/'
            ]
            if not any(request.path.startswith(path) for path in allowed_paths):
                from accounts.models import SchoolSubscription
                from django.core.cache import cache
                
                cache_key = f'school_subscription_status_{school_id}'
                status = None
                try:
                    status = cache.get(cache_key)
                except Exception as e:
                    import logging
                    logging.getLogger('portal').warning(f"Cache error in SubscriptionMiddleware: {e}")
                
                if status is None:
                    try:
                        sub = SchoolSubscription.objects.get(school_id=school_id)
                        status = sub.status
                        try:
                            cache.set(cache_key, status, 60 * 15) # Cache for 15 minutes
                        except Exception:
                            pass
                    except SchoolSubscription.DoesNotExist:
                        status = 'NOT_FOUND'
                        try:
                            cache.set(cache_key, status, 60 * 15)
                        except Exception:
                            pass
                
                if status == SchoolSubscription.Status.PAST_DUE:
                    return JsonResponse({
                        'error': 'Subscription Suspended', 
                        'code': 'SUBSCRIPTION_PAST_DUE',
                        'detail': 'Your school\'s subscription is past due. Please settle your invoice to restore access.'
                    }, status=403)

        response = self.get_response(request)
        return response
