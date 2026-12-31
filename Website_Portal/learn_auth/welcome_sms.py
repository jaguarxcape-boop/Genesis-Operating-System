"""One-time welcome SMS helper for newly onboarded Learn accounts."""

import logging
import re
import threading
from urllib.parse import urlparse

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import LearnAccount, LearnProfile, LearnSecurityAudit

logger = logging.getLogger("learn_auth")

_GSM_ASCII_RE = re.compile(r"[^A-Za-z0-9\s\-'\.]")
_DEFAULT_LEARN_URL = "https://study.genesisengine.org"


def _sanitize_first_name(display_name, max_len=18):
    raw = str(display_name or "").strip()
    if not raw:
        return "Teacher"
    first = raw.split()[0]
    cleaned = _GSM_ASCII_RE.sub("", first).strip()
    if not cleaned:
        return "Teacher"
    return cleaned[:max_len]


def _is_local_host(hostname):
    host = str(hostname or "").strip().lower().split(":", 1)[0]
    return (
        not host
        or host in ("localhost", "127.0.0.1", "0.0.0.0", "testserver")
        or host.endswith(".localhost")
    )


def _allowed_learn_hostnames():
    return {
        str(host).strip().lower()
        for host in (getattr(settings, "LEARN_HOSTS", None) or [])
        if str(host).strip()
    }


def _strip_default_port(scheme, netloc):
    if scheme == "https" and netloc.endswith(":443"):
        return netloc[:-4]
    if scheme == "http" and netloc.endswith(":80"):
        return netloc[:-3]
    return netloc


def resolve_app_url(request=None):
    """Resolve the Learn app URL dynamically from the current request host.

    Prefers the active user's Origin (if it is an allowed Learn host) or
    request.get_host() so staging, production, and custom domains each receive
    their own link instead of a hardcoded or localhost fallback.
    """
    if request is not None:
        origin = str(request.headers.get("Origin") or "").strip()
        if origin:
            parsed = urlparse(origin)
            hostname = (parsed.hostname or "").lower()
            if parsed.scheme in ("http", "https") and hostname:
                allowed = _allowed_learn_hostnames()
                is_allowed = hostname in allowed or (settings.DEBUG and _is_local_host(hostname))
                if is_allowed and (settings.DEBUG or parsed.scheme == "https"):
                    netloc = _strip_default_port(parsed.scheme, parsed.netloc)
                    return f"{parsed.scheme}://{netloc}".rstrip("/")

        try:
            raw_host = str(request.get_host() or "").strip()
        except Exception:
            raw_host = ""
        if raw_host:
            forwarded_proto = str(request.headers.get("X-Forwarded-Proto") or "").split(",", 1)[0].strip().lower()
            if forwarded_proto in ("http", "https"):
                scheme = forwarded_proto
            elif request.is_secure() or not settings.DEBUG:
                scheme = "https"
            else:
                scheme = "http"
            netloc = _strip_default_port(scheme, raw_host)
            return f"{scheme}://{netloc}".rstrip("/")

    configured = str(getattr(settings, "LEARN_APP_URL", "") or "").strip()
    if configured:
        return configured.rstrip("/")

    for host in getattr(settings, "LEARN_HOSTS", None) or []:
        candidate = str(host or "").strip().lower()
        if candidate and not _is_local_host(candidate):
            return f"https://{candidate}"
    return _DEFAULT_LEARN_URL


def _resolve_app_url(request=None):
    return resolve_app_url(request=request)


def build_welcome_sms_message(display_name, app_url=None, *, request=None):
    """Build Option D GSM-7 welcome SMS for teachers with a direct app link."""
    url = (app_url or resolve_app_url(request=request)).rstrip("/")
    first_name = _sanitize_first_name(display_name, max_len=18)
    message = (
        f"Akwaaba {first_name}! Thank you for joining GenesisOs AI Coach. "
        f"Return anytime to plan lessons and inspire your class: {url}. "
        "Teach with ease!"
    )
    if len(message) <= 160:
        return message
    # If the URL is long, trim the first name slightly to preserve 1-segment GSM-7 where possible.
    overflow = len(message) - 160
    shorter_name = first_name[: max(1, len(first_name) - overflow)]
    if shorter_name != first_name:
        candidate = (
            f"Akwaaba {shorter_name}! Thank you for joining GenesisOs AI Coach. "
            f"Return anytime to plan lessons and inspire your class: {url}. "
            "Teach with ease!"
        )
        if len(candidate) <= 160:
            return candidate
    return message


def _send_welcome_sms_sync(
    account_id,
    phone_e164,
    display_name,
    phone_hash_value="",
    ip_prefix_value="",
    app_url=None,
):
    message = build_welcome_sms_message(display_name, app_url=app_url)
    try:
        if getattr(settings, "MOCK_SMS", False):
            if settings.DEBUG:
                print(f"[LEARN WELCOME SMS][DEV] {phone_e164}: {message}")
            else:
                logger.info("Mock welcome SMS dispatched for account_id=%s", account_id)
        else:
            api_key = getattr(settings, "LEARN_VYNFY_API_KEY", "") or getattr(settings, "VYNFY_API_KEY", "")
            sender_id = (
                getattr(settings, "LEARN_VYNFY_SENDER_ID", "")
                or getattr(settings, "VYNFY_SENDER_ID", "GenesisOs")
            )[:11]
            if not api_key:
                if settings.DEBUG:
                    print(f"[LEARN WELCOME SMS][DEV] {phone_e164}: {message}")
                else:
                    logger.warning(
                        "Welcome SMS skipped: VYNFY_API_KEY not configured (account_id=%s).",
                        account_id,
                    )
                    LearnSecurityAudit.objects.using("learn").create(
                        event="welcome_sms_skipped",
                        account_id=account_id,
                        phone_hash=phone_hash_value,
                        ip_prefix=ip_prefix_value,
                        detail="missing_api_key",
                    )
                    return False
            else:
                from accounts.otp_dispatchers import VynfySMSDispatcher

                dispatcher = VynfySMSDispatcher(api_key=api_key, sender_id=sender_id)
                dispatcher.send_message(
                    phone_e164,
                    message,
                    sender_id=sender_id,
                    metadata={"purpose": "learn_teacher_welcome", "account_id": str(account_id)},
                )
        LearnSecurityAudit.objects.using("learn").create(
            event="welcome_sms_sent",
            account_id=account_id,
            phone_hash=phone_hash_value,
            ip_prefix=ip_prefix_value,
            detail=f"len={len(message)}",
        )
        return True
    except Exception as exc:
        logger.warning("Failed to send Learn welcome SMS for account_id=%s: %s", account_id, exc)
        try:
            LearnSecurityAudit.objects.using("learn").create(
                event="welcome_sms_failed",
                account_id=account_id,
                phone_hash=phone_hash_value,
                ip_prefix=ip_prefix_value,
                detail=str(exc)[:255],
            )
        except Exception:
            pass
        return False


def queue_welcome_sms_if_first_time(
    account,
    profile,
    *,
    request=None,
    phone_hash_value="",
    ip_prefix_value="",
):
    """Claim and schedule a one-time welcome SMS after first successful teacher login/onboarding.

    Must be called inside or alongside the transaction creating the profile.
    Dispatches on `transaction.on_commit()` so login responses never block or fail.
    """
    if not getattr(settings, "LEARN_WELCOME_SMS_ENABLED", True):
        return False
    if profile is None or account is None:
        return False
    if getattr(settings, "LEARN_WELCOME_SMS_TEACHER_ONLY", True):
        if profile.kind != LearnProfile.Kind.TEACHER:
            return False

    now = timezone.now()
    claimed = (
        LearnAccount.objects.using("learn")
        .filter(pk=account.pk, welcome_sms_sent_at__isnull=True)
        .update(welcome_sms_sent_at=now)
    )
    if not claimed:
        return False
    account.welcome_sms_sent_at = now

    account_id = account.pk
    phone_e164 = account.phone_e164
    display_name = profile.display_name
    resolved_app_url = resolve_app_url(request=request)
    run_async = getattr(settings, "LEARN_WELCOME_SMS_ASYNC", True)

    def _dispatch():
        if run_async:
            worker = threading.Thread(
                target=_send_welcome_sms_sync,
                args=(account_id, phone_e164, display_name, phone_hash_value, ip_prefix_value, resolved_app_url),
                daemon=True,
                name="learn-welcome-sms",
            )
            worker.start()
        else:
            _send_welcome_sms_sync(
                account_id, phone_e164, display_name, phone_hash_value, ip_prefix_value, resolved_app_url
            )

    transaction.on_commit(_dispatch, using="learn")
    return True
