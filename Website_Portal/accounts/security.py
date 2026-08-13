from datetime import datetime, timedelta

from django.core.cache import cache
from django.utils import timezone

from portal.tenant_context import get_current_school

from .models import School, SecurityAuditLog

LOGIN_FAILURE_LIMIT = 5
LOGIN_LOCKOUT_DURATION = timedelta(minutes=15)
LOGIN_LOCKOUT_SECONDS = int(LOGIN_LOCKOUT_DURATION.total_seconds())


def normalize_identifier(identifier):
    return (identifier or '').strip().lower()


def get_client_ip(request):
    forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded_for:
        return forwarded_for.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def resolve_request_school(request=None):
    school = get_current_school()
    if school is not None:
        return school

    if request is None:
        return None

    school_id = request.headers.get('X-School-ID') or request.META.get('HTTP_X_SCHOOL_ID')
    if school_id and str(school_id).isdigit():
        return School.objects.filter(pk=school_id).first()
    return None


def _login_key(prefix, identifier, school_id=None):
    normalized_identifier = normalize_identifier(identifier) or 'anonymous'
    return f'{prefix}:{school_id or "global"}:{normalized_identifier}'


def get_lockout_state(identifier, school_id=None):
    lockout_timestamp = cache.get(_login_key('auth:lockout', identifier, school_id))
    if not lockout_timestamp:
        return None

    locked_until = datetime.fromtimestamp(lockout_timestamp, tz=timezone.get_current_timezone())
    if locked_until <= timezone.now():
        clear_login_failures(identifier, school_id)
        return None
    return locked_until


def clear_login_failures(identifier, school_id=None):
    cache.delete_many(
        [
            _login_key('auth:failures', identifier, school_id),
            _login_key('auth:lockout', identifier, school_id),
        ]
    )


def register_login_failure(identifier, school_id=None):
    failure_key = _login_key('auth:failures', identifier, school_id)
    failures = int(cache.get(failure_key, 0)) + 1
    cache.set(failure_key, failures, timeout=LOGIN_LOCKOUT_SECONDS)

    locked_until = None
    if failures >= LOGIN_FAILURE_LIMIT:
        locked_until = timezone.now() + LOGIN_LOCKOUT_DURATION
        cache.set(
            _login_key('auth:lockout', identifier, school_id),
            locked_until.timestamp(),
            timeout=LOGIN_LOCKOUT_SECONDS,
        )

    return failures, locked_until


def seconds_until_lockout_expires(locked_until):
    remaining_seconds = int((locked_until - timezone.now()).total_seconds())
    return max(remaining_seconds, 0)


def record_security_event(
    *,
    event_type,
    outcome,
    request=None,
    user=None,
    school=None,
    identifier='',
    description='',
    metadata=None,
):
    resolved_school = school or getattr(user, 'school', None) or resolve_request_school(request)
    resolved_identifier = normalize_identifier(identifier) or getattr(user, 'username_handle', '') or getattr(user, 'username', '')

    return SecurityAuditLog.objects.create(
        school_id=resolved_school.id if resolved_school else None,
        user_id=user.id if user else None,
        identifier=resolved_identifier,
        event_type=event_type,
        outcome=outcome,
        ip_address=get_client_ip(request) if request else None,
        user_agent=(request.META.get('HTTP_USER_AGENT', '')[:500] if request else ''),
        description=description[:255],
        metadata=metadata or {},
    )
