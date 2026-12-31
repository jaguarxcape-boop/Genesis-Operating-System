import hashlib
import hmac
import json
import logging
import math
import re
import secrets
import uuid
from datetime import timedelta
from urllib.parse import urlparse

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.db import transaction
from django.db.models import F
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.utils.html import strip_tags
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_POST

logger = logging.getLogger("learn_auth")
_JS_URL_RE = re.compile(r"javascript\s*:", re.IGNORECASE)

from .models import (
    LearnAccount,
    LearnProfile,
    LearnSecurityAudit,
    LearnSession,
    LearnArtifact,
    ShareLink,
    ShareReport,
    LearnModerator,
    OTPChallenge,
    SMSUsageCounter,
)
from .welcome_sms import queue_welcome_sms_if_first_time


PHONE_PREFIXES = (
    "020", "023", "024", "025", "026", "027", "028",
    "050", "054", "055", "056", "057", "059",
)

PREFERENCES_MAX_BYTES = 16 * 1024
ALLOWED_PREFERENCE_KEYS = frozenset({
    "theme",
    "workspace_mode",
    "lesson_term",
    "lesson_class_stream",
    "lesson_template",
    "sound_muted",
    "sound_volume",
    "sound_categories",
    "music_enabled",
    "vibration_enabled",
    "voice_tutor_audio",
    "question_projection",
    "teacher_orientation",
})
_ALLOWED_ORIENTATION_STATUSES = frozenset({"not_started", "in_progress", "completed", "dismissed"})
_ALLOWED_ORIENTATION_STEPS = frozenset({"lesson_plan", "study_note", "assessment"})
_ALLOWED_THEME_VALUES = frozenset({"", "light", "dark", "system"})
_ALLOWED_WORKSPACE_MODES = frozenset({"", "learner", "teacher"})
_BOOL_PREFERENCE_KEYS = frozenset({"sound_muted", "music_enabled", "vibration_enabled"})
_STR_PREFERENCE_LIMITS = {
    "lesson_term": 40,
    "lesson_class_stream": 40,
    "lesson_template": 64,
}


def _session_cookie_name():
    return getattr(settings, "LEARN_SESSION_COOKIE", "__Host-learn_session")


def _clean_text(value, max_length):
    if value is None:
        return ""
    cleaned = _JS_URL_RE.sub("", strip_tags(str(value))).strip()
    return cleaned[:max_length]


def _mask_email(email):
    value = str(email or "").strip()
    if not value or "@" not in value:
        return ""
    local, domain = value.split("@", 1)
    if not local or not domain:
        return ""
    return f"{local[0]}***@{domain}"


def _parse_subjects(raw_subjects, *, strict=False):
    if raw_subjects is None:
        return [], None
    if not isinstance(raw_subjects, list):
        if strict:
            return None, JsonResponse({"detail": "Subjects must be a list of strings."}, status=400)
        return [], None
    if strict and len(raw_subjects) > 20:
        return None, JsonResponse({"detail": "You can select up to 20 subjects."}, status=400)
    cleaned = []
    seen = set()
    for item in raw_subjects[:20]:
        if strict and not isinstance(item, str):
            return None, JsonResponse({"detail": "Each subject must be a text value."}, status=400)
        text = _clean_text(item, 40)
        if text and text.casefold() not in seen:
            seen.add(text.casefold())
            cleaned.append(text)
    return cleaned, None


def _validate_shallow_dict(raw_value, *, key_name, max_keys=30, bool_only=False):
    if not isinstance(raw_value, dict):
        return None, JsonResponse({"detail": f"Preference '{key_name}' must be an object."}, status=400)
    if len(raw_value) > max_keys:
        return None, JsonResponse({"detail": f"Preference '{key_name}' has too many entries."}, status=400)
    cleaned = {}
    for sub_key, sub_val in raw_value.items():
        if not isinstance(sub_key, str):
            return None, JsonResponse({"detail": f"Invalid key in '{key_name}'."}, status=400)
        clean_key = _clean_text(sub_key, 48)
        if not clean_key:
            return None, JsonResponse({"detail": f"Invalid key in '{key_name}'."}, status=400)
        if bool_only:
            if not isinstance(sub_val, bool):
                return None, JsonResponse({"detail": f"Values in '{key_name}' must be boolean."}, status=400)
            cleaned[clean_key] = sub_val
        else:
            if sub_val is None or isinstance(sub_val, bool):
                cleaned[clean_key] = sub_val
            elif isinstance(sub_val, (int, float)):
                if not math.isfinite(sub_val):
                    return None, JsonResponse({"detail": f"Invalid number in '{key_name}'."}, status=400)
                cleaned[clean_key] = sub_val
            elif isinstance(sub_val, str):
                cleaned[clean_key] = _clean_text(sub_val, 160)
            else:
                return None, JsonResponse(
                    {"detail": f"Values in '{key_name}' must be text, numbers, booleans, or null."},
                    status=400,
                )
    return cleaned, None


def _merge_and_validate_preferences(existing, patch):
    if patch is None:
        base = dict(existing) if isinstance(existing, dict) else {}
        return base, None
    if not isinstance(patch, dict):
        return None, JsonResponse({"detail": "Preferences must be a JSON object."}, status=400)
    merged = dict(existing) if isinstance(existing, dict) else {}
    for key, value in patch.items():
        if not isinstance(key, str) or key not in ALLOWED_PREFERENCE_KEYS:
            return None, JsonResponse({"detail": f"Unsupported preference key: {key}."}, status=400)
        if value is None:
            merged.pop(key, None)
            continue
        if key == "theme":
            if not isinstance(value, str):
                return None, JsonResponse({"detail": "Theme must be a string."}, status=400)
            normalized = value.strip().lower()
            if normalized not in _ALLOWED_THEME_VALUES:
                return None, JsonResponse({"detail": "Unsupported theme preference."}, status=400)
            merged[key] = normalized
        elif key == "workspace_mode":
            if not isinstance(value, str):
                return None, JsonResponse({"detail": "Workspace mode must be a string."}, status=400)
            normalized = value.strip().lower()
            if normalized not in _ALLOWED_WORKSPACE_MODES:
                return None, JsonResponse({"detail": "Unsupported workspace mode."}, status=400)
            merged[key] = normalized
        elif key in _STR_PREFERENCE_LIMITS:
            if not isinstance(value, str):
                return None, JsonResponse({"detail": f"Preference '{key}' must be a string."}, status=400)
            merged[key] = _clean_text(value, _STR_PREFERENCE_LIMITS[key])
        elif key in _BOOL_PREFERENCE_KEYS:
            if not isinstance(value, bool):
                return None, JsonResponse({"detail": f"Preference '{key}' must be a boolean."}, status=400)
            merged[key] = value
        elif key == "sound_volume":
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                return None, JsonResponse({"detail": "Sound volume must be a number between 0 and 1."}, status=400)
            numeric = float(value)
            if numeric < 0.0 or numeric > 1.0:
                return None, JsonResponse({"detail": "Sound volume must be between 0 and 1."}, status=400)
            merged[key] = round(numeric, 2)
        elif key == "sound_categories":
            cleaned_dict, err = _validate_shallow_dict(
                value, key_name="sound_categories", max_keys=20, bool_only=True
            )
            if err:
                return None, err
            prev = merged.get("sound_categories")
            combined = {**(prev if isinstance(prev, dict) else {}), **cleaned_dict}
            if len(combined) > 20:
                return None, JsonResponse({"detail": "Preference 'sound_categories' has too many entries."}, status=400)
            merged["sound_categories"] = combined
        elif key == "voice_tutor_audio":
            cleaned_dict, err = _validate_shallow_dict(
                value, key_name="voice_tutor_audio", max_keys=20, bool_only=False
            )
            if err:
                return None, err
            prev = merged.get("voice_tutor_audio")
            combined = {**(prev if isinstance(prev, dict) else {}), **cleaned_dict}
            if len(combined) > 20:
                return None, JsonResponse({"detail": "Preference 'voice_tutor_audio' has too many entries."}, status=400)
            merged["voice_tutor_audio"] = combined
        elif key == "question_projection":
            cleaned_dict, err = _validate_shallow_dict(
                value, key_name="question_projection", max_keys=30, bool_only=False
            )
            if err:
                return None, err
            prev = merged.get("question_projection")
            combined = {**(prev if isinstance(prev, dict) else {}), **cleaned_dict}
            if len(combined) > 30:
                return None, JsonResponse({"detail": "Preference 'question_projection' has too many entries."}, status=400)
            merged["question_projection"] = combined
        elif key == "teacher_orientation":
            cleaned_orientation, err = _validate_teacher_orientation(merged.get("teacher_orientation"), value)
            if err:
                return None, err
            merged["teacher_orientation"] = cleaned_orientation

    if len(json.dumps(merged, ensure_ascii=False).encode("utf-8")) > PREFERENCES_MAX_BYTES:
        return None, JsonResponse({"detail": "Preferences payload is too large (max 16KB)."}, status=400)
    return merged, None


def _validate_teacher_orientation(existing, patch):
    if not isinstance(patch, dict):
        return None, JsonResponse({"detail": "Preference 'teacher_orientation' must be an object."}, status=400)
    allowed_keys = frozenset({"pack_id", "status", "dismissed_at", "completed_at", "steps"})
    for sub_key in patch.keys():
        if not isinstance(sub_key, str) or sub_key not in allowed_keys:
            return None, JsonResponse({"detail": f"Unsupported key '{sub_key}' in 'teacher_orientation'."}, status=400)

    base = dict(existing) if isinstance(existing, dict) else {}
    if "pack_id" in patch and patch["pack_id"] is not None:
        if not isinstance(patch["pack_id"], str):
            return None, JsonResponse({"detail": "Orientation pack_id must be a string."}, status=400)
        base["pack_id"] = _clean_text(patch["pack_id"], 64)
    if "status" in patch and patch["status"] is not None:
        if not isinstance(patch["status"], str):
            return None, JsonResponse({"detail": "Orientation status must be a string."}, status=400)
        normalized_status = patch["status"].strip().lower()
        if normalized_status not in _ALLOWED_ORIENTATION_STATUSES:
            return None, JsonResponse({"detail": "Unsupported orientation status."}, status=400)
        base["status"] = normalized_status
    for ts_key in ("dismissed_at", "completed_at"):
        if ts_key in patch:
            if patch[ts_key] is None:
                base.pop(ts_key, None)
            elif not isinstance(patch[ts_key], str):
                return None, JsonResponse({"detail": f"Orientation '{ts_key}' must be an ISO string."}, status=400)
            else:
                base[ts_key] = _clean_text(patch[ts_key], 48)
    if "steps" in patch and patch["steps"] is not None:
        raw_steps = patch["steps"]
        if not isinstance(raw_steps, dict):
            return None, JsonResponse({"detail": "Orientation 'steps' must be an object."}, status=400)
        prev_steps = dict(base.get("steps")) if isinstance(base.get("steps"), dict) else {}
        for step_id, step_val in raw_steps.items():
            if not isinstance(step_id, str) or step_id not in _ALLOWED_ORIENTATION_STEPS:
                return None, JsonResponse({"detail": f"Unsupported orientation step '{step_id}'."}, status=400)
            if not isinstance(step_val, dict):
                return None, JsonResponse({"detail": f"Orientation step '{step_id}' must be an object."}, status=400)
            step_entry = dict(prev_steps.get(step_id)) if isinstance(prev_steps.get(step_id), dict) else {}
            for field_name, field_val in step_val.items():
                if field_name == "done":
                    if not isinstance(field_val, bool):
                        return None, JsonResponse({"detail": "Orientation step 'done' must be boolean."}, status=400)
                    step_entry["done"] = field_val
                elif field_name == "done_at":
                    if field_val is None:
                        step_entry.pop("done_at", None)
                    elif not isinstance(field_val, str):
                        return None, JsonResponse({"detail": "Orientation step 'done_at' must be a string."}, status=400)
                    else:
                        step_entry["done_at"] = _clean_text(field_val, 48)
                elif field_name == "artifact_ref":
                    if field_val is None:
                        step_entry.pop("artifact_ref", None)
                    elif not isinstance(field_val, str):
                        return None, JsonResponse({"detail": "Orientation step 'artifact_ref' must be a string."}, status=400)
                    else:
                        step_entry["artifact_ref"] = _clean_text(field_val, 160)
                else:
                    return None, JsonResponse({"detail": f"Unsupported field '{field_name}' in orientation step."}, status=400)
            prev_steps[step_id] = step_entry
        base["steps"] = prev_steps
    return base, None


def normalize_ghana_phone(raw):
    raw_phone = str(raw or "").strip()
    phone = "".join(ch for ch in raw_phone if ch.isdigit())
    if phone.startswith("233"):
        phone = "0" + phone[3:]
    elif len(phone) == 9 and not phone.startswith("0"):
        phone = "0" + phone
    if len(phone) != 10 or not phone.startswith(PHONE_PREFIXES):
        return None
    return "+233" + phone[1:]


def phone_hash(phone):
    pepper = getattr(settings, "LEARN_AUTH_PEPPER", "")
    if not pepper:
        raise RuntimeError("LEARN_AUTH_PEPPER must be configured.")
    return hmac.new(pepper.encode(), phone.encode(), hashlib.sha256).hexdigest()


def challenge_hash(challenge_id, code):
    pepper = getattr(settings, "LEARN_AUTH_PEPPER", "")
    if not pepper:
        raise RuntimeError("LEARN_AUTH_PEPPER must be configured.")
    payload = f"{challenge_id}:{code}".encode()
    return hmac.new(pepper.encode(), payload, hashlib.sha256).hexdigest()


def token_hash(token):
    pepper = getattr(settings, "LEARN_AUTH_PEPPER", "")
    if not pepper:
        raise RuntimeError("LEARN_AUTH_PEPPER must be configured.")
    return hmac.new(pepper.encode(), token.encode(), hashlib.sha256).hexdigest()


def ip_prefix(request):
    address = str(request.META.get("REMOTE_ADDR", "") or "").strip()
    hops = max(0, getattr(settings, "LEARN_TRUSTED_PROXY_HOPS", 1))
    forwarded = request.headers.get("X-Forwarded-For", "")
    if hops and forwarded:
        chain = [item.strip() for item in forwarded.split(",") if item.strip()]
        if len(chain) >= hops:
            address = chain[-hops]
    if ":" in address:
        return ":".join(address.split(":")[:4])
    parts = address.split(".")
    return ".".join(parts[:3]) if len(parts) == 4 else address


def audit(event, phone="", account=None, request=None, detail=""):
    LearnSecurityAudit.objects.create(
        event=event,
        account=account,
        phone_hash=phone_hash(phone) if phone else "",
        ip_prefix=ip_prefix(request) if request else "",
        detail=detail[:255],
    )


def allowed_learn_origin(request):
    origin = request.headers.get("Origin")
    if not origin:
        return True
    parsed = urlparse(origin)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    learn_hosts = {
        str(host).strip().lower()
        for host in (getattr(settings, "LEARN_HOSTS", []) or [])
        if str(host).strip()
    }
    if settings.DEBUG:
        if parsed.scheme != "http" or parsed.port not in (None, 8000, 5173):
            return False
        learn_hosts.update({"localhost", "127.0.0.1"})
        return parsed.hostname.lower() in learn_hosts
    if parsed.scheme != "https" or parsed.port is not None:
        return False
    return parsed.hostname.lower() in learn_hosts


def resolve_session(request):
    raw = request.COOKIES.get(_session_cookie_name())
    if not raw:
        return None, "missing"
    session = (
        LearnSession.objects.using("learn")
        .select_related("account", "active_profile")
        .filter(token_hash=token_hash(raw))
        .first()
    )
    if not session:
        return None, "missing"
    now = timezone.now()
    strict_deadline = session.strict_deadline()
    if session.revoked_at is not None:
        if session.revoked_at >= strict_deadline:
            return None, "session_expired"
        return None, "revoked"
    if strict_deadline <= now:
        session.revoked_at = now
        session.save(update_fields=["revoked_at"])
        audit("session_expired", session.account.phone_e164, account=session.account, request=request)
        return None, "session_expired"
    if session.account.status != LearnAccount.Status.ACTIVE:
        session.revoked_at = now
        session.save(update_fields=["revoked_at"])
        return None, "revoked"
    if now - session.last_seen_at >= timedelta(minutes=30):
        session.last_seen_at = now
        session.save(update_fields=["last_seen_at"])
    return session, None


def get_session(request):
    session, _reason = resolve_session(request)
    return session


def _unauthenticated_response(reason=None):
    if reason == "session_expired":
        response = JsonResponse(
            {
                "authenticated": False,
                "code": "session_expired",
                "detail": "Your 7-day session has expired. Please sign in again.",
            },
            status=401,
        )
        response.delete_cookie(_session_cookie_name(), path="/")
        return response
    response = JsonResponse({"authenticated": False}, status=401)
    if reason == "revoked":
        response.delete_cookie(_session_cookie_name(), path="/")
    return response


def read_json_object(request):
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return None, JsonResponse({"detail": "Invalid JSON request."}, status=400)
    if not isinstance(data, dict):
        return None, JsonResponse({"detail": "Invalid request."}, status=400)
    return data, None


def profile_json(profile):
    return {
        "id": str(profile.id),
        "kind": profile.kind,
        "display_name": profile.display_name,
        "grade_level": profile.grade_level,
        "subjects": profile.subjects if isinstance(profile.subjects, list) else [],
        "school_name": profile.school_name,
        "preferred_dialect": profile.preferred_dialect,
        "preferences": profile.preferences if isinstance(profile.preferences, dict) else {},
        "is_default": profile.is_default,
        "is_household_child": profile.is_household_child,
    }


def account_json(session):
    account = session.account
    profile = session.active_profile
    now = timezone.now()
    strict_deadline = session.strict_deadline()
    effective_expires = min(session.expires_at, strict_deadline)
    effective_absolute = min(session.absolute_expires_at, strict_deadline)
    return {
        "account": {
            "id": str(account.id),
            "phone": account.phone_e164,
            "has_pin": bool(account.pin_hash),
            "recovery_email_saved": bool(account.recovery_email),
            "recovery_email_verified": bool(account.recovery_email_verified_at),
            "recovery_email_masked": _mask_email(account.recovery_email),
        },
        "profile": profile_json(profile) if profile else None,
        "session": {
            "id": str(session.id),
            "created_at": session.created_at.isoformat() if session.created_at else now.isoformat(),
            "expires_at": effective_expires.isoformat(),
            "absolute_expires_at": effective_absolute.isoformat(),
            "last_seen_at": session.last_seen_at.isoformat() if session.last_seen_at else now.isoformat(),
            "remaining_seconds": max(0, int((strict_deadline - now).total_seconds())),
        },
    }


@require_GET
def csrf_seed(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    return JsonResponse({"csrfToken": get_token(request)})


@require_GET
def me(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    return JsonResponse({
        "authenticated": True,
        "onboarding_required": session.active_profile is None,
        **account_json(session),
    })


def _sms_windows(now, ip, phone):
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    hour_start = now.replace(minute=0, second=0, microsecond=0)
    # Deterministic lock order prevents deadlocks under concurrent requests.
    return [
        ("learn_day", "", "", day_start, getattr(settings, "LEARN_SMS_DAILY_CAP", 500)),
        ("ip_hour", "", ip, hour_start, 20),
        ("phone_day", phone, "", day_start, 8),
        ("phone_hour", phone, "", hour_start, 4),
    ]


def reserve_sms_usage(request, phone, now=None):
    now = now or timezone.now()
    ip = ip_prefix(request)
    windows = _sms_windows(now, ip, phone)
    SMSUsageCounter.objects.using("learn").bulk_create(
        [
            SMSUsageCounter(
                phone_e164=phone_key,
                ip_prefix=ip_key,
                bucket=bucket,
                window_start=window_start,
                count=0,
            )
            for bucket, phone_key, ip_key, window_start, _limit in windows
        ],
        ignore_conflicts=True,
    )
    counters = []
    for bucket, phone_key, ip_key, window_start, limit in windows:
        counter = SMSUsageCounter.objects.using("learn").select_for_update().get(
            phone_e164=phone_key,
            ip_prefix=ip_key,
            bucket=bucket,
            window_start=window_start,
        )
        if counter.count >= limit:
            return False
        counters.append(counter)
    for counter in counters:
        SMSUsageCounter.objects.using("learn").filter(pk=counter.pk).update(count=F("count") + 1)
    return True


@require_POST
@csrf_protect
def request_otp(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)

    import json
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Invalid request."}, status=400)
    phone = normalize_ghana_phone(data.get("phone"))
    if not phone:
        return JsonResponse({"detail": "Enter a valid Ghana mobile number."}, status=400)

    now = timezone.now()
    code = f"{secrets.randbelow(1000000):06d}"
    retry_after = None
    throttled = False
    daily_cap_alert = None
    challenge = None

    with transaction.atomic(using="learn"):
        # Lock phone_hour/ip_hour/learn_day rows in deterministic order before checking
        # cooldown so simultaneous requests cannot race past cooldown or SMS limits.
        ip = ip_prefix(request)
        windows = _sms_windows(now, ip, phone)
        SMSUsageCounter.objects.using("learn").bulk_create(
            [
                SMSUsageCounter(
                    phone_e164=phone_key,
                    ip_prefix=ip_key,
                    bucket=bucket,
                    window_start=window_start,
                    count=0,
                )
                for bucket, phone_key, ip_key, window_start, _limit in windows
            ],
            ignore_conflicts=True,
        )
        locked_counters = []
        for bucket, phone_key, ip_key, window_start, limit in windows:
            counter = SMSUsageCounter.objects.using("learn").select_for_update().get(
                phone_e164=phone_key,
                ip_prefix=ip_key,
                bucket=bucket,
                window_start=window_start,
            )
            locked_counters.append((counter, limit))

        active = (
            OTPChallenge.objects.using("learn")
            .select_for_update()
            .filter(phone_e164=phone, consumed_at__isnull=True, invalidated_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if active and active.resend_available_at > now:
            retry_after = max(1, int((active.resend_available_at - now).total_seconds()))
        elif any(counter.count >= limit for counter, limit in locked_counters):
            throttled = True
            for counter, limit in locked_counters:
                if counter.bucket == "learn_day" and counter.count >= limit:
                    daily_cap_alert = ("100%", counter.count, limit)
        else:
            for counter, limit in locked_counters:
                new_count = counter.count + 1
                SMSUsageCounter.objects.using("learn").filter(pk=counter.pk).update(count=F("count") + 1)
                if counter.bucket == "learn_day" and limit > 0:
                    if new_count >= limit:
                        daily_cap_alert = ("100%", new_count, limit)
                    elif new_count >= int(limit * 0.7) and counter.count < int(limit * 0.7):
                        daily_cap_alert = ("70%", new_count, limit)
            if active:
                active.invalidated_at = now
                active.save(update_fields=["invalidated_at"])
            challenge = OTPChallenge.objects.using("learn").create(
                phone_e164=phone,
                code_hash="",
                expires_at=now + timedelta(seconds=getattr(settings, "LEARN_OTP_TTL_SECONDS", 300)),
                resend_available_at=now + timedelta(seconds=60),
                ip_prefix=ip,
            )
            challenge.code_hash = challenge_hash(str(challenge.id), code)
            challenge.save(update_fields=["code_hash"])

    if daily_cap_alert:
        pct, used, cap = daily_cap_alert
        logger.warning("Learn SMS daily cap threshold reached (%s): %s/%s", pct, used, cap)

    if retry_after is not None:
        response = JsonResponse({"detail": "If this number is valid, a verification code has been sent.", "retry_after": retry_after})
        response["Retry-After"] = str(retry_after)
        return response

    if throttled:
        logger.warning("Learn OTP request throttled for ip_prefix=%s", ip_prefix(request))
        audit("otp_throttled", phone, request=request)
        return JsonResponse({"detail": "Too many attempts. Please try again later."}, status=429)

    if getattr(settings, "MOCK_SMS", False):
        if settings.DEBUG:
            print(f"[LEARN OTP][DEV] {phone}: {code}")
    else:
        api_key = getattr(settings, "LEARN_VYNFY_API_KEY", "") or getattr(settings, "VYNFY_API_KEY", "")
        sender_id = getattr(settings, "LEARN_VYNFY_SENDER_ID", "") or getattr(settings, "VYNFY_SENDER_ID", "GenesisOs")
        if not api_key:
            if not settings.DEBUG:
                raise RuntimeError("VYNFY_API_KEY must be set in production.")
            if settings.DEBUG:
                print(f"[LEARN OTP][DEV] {phone}: {code}")
        else:
            from accounts.otp_dispatchers import VynfySMSDispatcher

            dispatcher = VynfySMSDispatcher(
                api_key=api_key,
                sender_id=sender_id,
            )
            dispatcher.send_message(
                phone,
                f"[GenesisOs AI Coach] Your verification code is: {code}. Valid for 5 minutes. Do not share this code.",
                sender_id=sender_id,
            )

    audit("otp_requested", phone, request=request)
    return JsonResponse({"detail": "If this number is valid, a verification code has been sent."})


@require_POST
@csrf_protect
def verify_otp(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)

    import json
    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({"detail": "Invalid request."}, status=400)

    phone = normalize_ghana_phone(data.get("phone"))
    code = "".join(ch for ch in str(data.get("code") or "") if ch.isdigit())
    if not phone or len(code) != 6:
        return JsonResponse({"detail": "Enter the 6-digit code."}, status=400)

    initial_preferences = {}
    if "preferences" in data and data.get("preferences") is not None:
        initial_preferences, pref_error = _merge_and_validate_preferences({}, data.get("preferences"))
        if pref_error:
            return pref_error

    now = timezone.now()
    session_days = getattr(settings, "LEARN_SESSION_ABSOLUTE_DAYS", 7)
    with transaction.atomic(using="learn"):
        challenge = (
            OTPChallenge.objects.select_for_update()
            .filter(phone_e164=phone, consumed_at__isnull=True, invalidated_at__isnull=True)
            .order_by("-created_at")
            .first()
        )
        if not challenge or challenge.expires_at <= now:
            audit("otp_invalid", phone, request=request)
            return JsonResponse({"detail": "The code is invalid or has expired."}, status=400)
        if challenge.attempts >= 5:
            challenge.invalidated_at = now
            challenge.save(update_fields=["invalidated_at"])
            audit("otp_locked", phone, request=request)
            return JsonResponse({"detail": "Too many incorrect attempts. Request a new code."}, status=429)

        expected = challenge_hash(str(challenge.id), code)
        if not hmac.compare_digest(expected, challenge.code_hash):
            challenge.attempts += 1
            if challenge.attempts >= 5:
                challenge.invalidated_at = now
            challenge.save(update_fields=["attempts", "invalidated_at"])
            audit("otp_failed", phone, request=request)
            return JsonResponse({"detail": "The code is invalid or has expired."}, status=400)

        challenge.consumed_at = now
        challenge.save(update_fields=["consumed_at"])
        account, _ = LearnAccount.objects.select_for_update().get_or_create(phone_e164=phone)
        if account.status != LearnAccount.Status.ACTIVE:
            audit("otp_suspended_account", phone, account=account, request=request)
            return JsonResponse({"detail": "This account is not available."}, status=403)

        kind = str(data.get("kind") or "").strip().lower()
        display_name = _clean_text(data.get("display_name"), 80)
        consent = data.get("consent") is True
        if kind not in ("learner", "teacher"):
            kind = ""
        if account.profiles.using("learn").count() == 0:
            if not kind or not display_name or not consent:
                profile = None
            else:
                subjects, _ = _parse_subjects(data.get("subjects"), strict=False)
                profile = LearnProfile.objects.using("learn").create(
                    account=account,
                    kind=kind,
                    display_name=display_name,
                    grade_level=_clean_text(data.get("grade_level"), 40),
                    subjects=subjects,
                    school_name=_clean_text(data.get("school_name"), 120),
                    preferred_dialect=_clean_text(data.get("preferred_dialect"), 64),
                    preferences=initial_preferences,
                    is_default=True,
                )
                account.consent_version = _clean_text(data.get("consent_version") or "2026-01", 32)
                account.consent_at = now
                account.last_active_profile = profile
        else:
            profile = None
            if kind:
                if account.last_active_profile_id:
                    profile = (
                        account.profiles.using("learn")
                        .filter(id=account.last_active_profile_id, kind=kind)
                        .first()
                    )
                if profile is None:
                    profile = (
                        account.profiles.using("learn")
                        .filter(kind=kind)
                        .order_by("-is_default", "created_at")
                        .first()
                    )
            if profile is None and account.last_active_profile_id:
                profile = account.profiles.using("learn").filter(id=account.last_active_profile_id).first()
            if profile is None:
                profile = account.profiles.using("learn").filter(is_default=True).order_by("created_at").first()
            if profile is None:
                profile = account.profiles.using("learn").order_by("created_at").first()
            account.last_active_profile = profile

        account.last_login_at = now
        account.save(update_fields=["last_login_at", "consent_version", "consent_at", "last_active_profile", "updated_at"])

        if profile is not None and profile.kind == LearnProfile.Kind.TEACHER:
            queue_welcome_sms_if_first_time(
                account,
                profile,
                request=request,
                phone_hash_value=phone_hash(phone),
                ip_prefix_value=ip_prefix(request),
            )

        raw_token = secrets.token_urlsafe(48)
        session_expires = now + timedelta(days=session_days)
        session = LearnSession.objects.using("learn").create(
            account=account,
            active_profile=profile,
            token_hash=token_hash(raw_token),
            user_agent=str(request.headers.get("User-Agent") or "")[:255],
            ip_prefix=ip_prefix(request),
            expires_at=session_expires,
            absolute_expires_at=session_expires,
        )

    audit("otp_verified", phone, account=account, request=request)
    audit("login", phone, account=account, request=request)
    response = JsonResponse({
        "authenticated": True,
        "onboarding_required": profile is None,
        **account_json(session),
    })
    response.set_cookie(
        _session_cookie_name(),
        raw_token,
        max_age=60 * 60 * 24 * session_days,
        httponly=True,
        secure=not settings.DEBUG,
        samesite="Lax",
        path="/",
    )
    return response


@require_POST
@csrf_protect
def onboarding(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)

    data, error = read_json_object(request)
    if error:
        return error

    kind = str(data.get("kind") or "").strip().lower()
    display_name = _clean_text(data.get("display_name"), 80)
    consent = data.get("consent") is True
    if kind not in ("learner", "teacher"):
        return JsonResponse({"detail": "Choose whether you are learning or teaching."}, status=400)
    if not display_name:
        return JsonResponse({"detail": "Enter a name or nickname."}, status=400)
    if not consent:
        return JsonResponse({"detail": "Consent is required to create a Learn profile."}, status=400)

    subjects, subj_error = _parse_subjects(data.get("subjects"), strict=False)
    if subj_error:
        return subj_error
    school_name = _clean_text(data.get("school_name"), 120) if "school_name" in data else None
    preferred_dialect = _clean_text(data.get("preferred_dialect"), 64) if "preferred_dialect" in data else None
    raw_preferences = data.get("preferences") if "preferences" in data else None
    if raw_preferences is not None:
        _validated_prefs, pref_error = _merge_and_validate_preferences({}, raw_preferences)
        if pref_error:
            return pref_error

    now = timezone.now()
    with transaction.atomic(using="learn"):
        account = LearnAccount.objects.using("learn").select_for_update().get(pk=session.account_id)
        profile = account.profiles.using("learn").filter(kind=kind).first()
        if profile:
            update_fields = ["display_name", "grade_level", "subjects", "updated_at"]
            profile.display_name = display_name
            profile.grade_level = _clean_text(data.get("grade_level"), 40)
            profile.subjects = subjects
            if school_name is not None:
                profile.school_name = school_name
                update_fields.append("school_name")
            if preferred_dialect is not None:
                profile.preferred_dialect = preferred_dialect
                update_fields.append("preferred_dialect")
            if raw_preferences is not None:
                merged_prefs, pref_error = _merge_and_validate_preferences(profile.preferences, raw_preferences)
                if pref_error:
                    return pref_error
                profile.preferences = merged_prefs
                update_fields.append("preferences")
            profile.save(update_fields=update_fields)
        else:
            merged_prefs, _ = _merge_and_validate_preferences({}, raw_preferences)
            profile = LearnProfile.objects.using("learn").create(
                account=account,
                kind=kind,
                display_name=display_name,
                grade_level=_clean_text(data.get("grade_level"), 40),
                subjects=subjects,
                school_name=school_name or "",
                preferred_dialect=preferred_dialect or "",
                preferences=merged_prefs,
                is_default=not account.profiles.using("learn").exists(),
            )
        account.consent_version = _clean_text(data.get("consent_version") or "2026-01", 32)
        account.consent_at = now
        account.last_active_profile = profile
        account.save(update_fields=["consent_version", "consent_at", "last_active_profile", "updated_at"])
        session.account = account
        session.active_profile = profile
        session.save(update_fields=["active_profile", "last_seen_at"])

        if profile is not None and profile.kind == LearnProfile.Kind.TEACHER:
            queue_welcome_sms_if_first_time(
                account,
                profile,
                request=request,
                phone_hash_value=phone_hash(account.phone_e164),
                ip_prefix_value=ip_prefix(request),
            )

    audit("profile_created", account.phone_e164, account=account, request=request)
    return JsonResponse({"authenticated": True, "onboarding_required": False, **account_json(session)})


@require_POST
@csrf_protect
def logout(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, _reason = resolve_session(request)
    if session:
        session.revoked_at = timezone.now()
        session.save(update_fields=["revoked_at"])
        audit("logout", session.account.phone_e164, account=session.account, request=request)
    response = JsonResponse({"authenticated": False})
    response.delete_cookie(_session_cookie_name(), path="/")
    return response


@require_POST
@csrf_protect
def logout_all(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    now = timezone.now()
    LearnSession.objects.using("learn").filter(account=session.account, revoked_at__isnull=True).update(revoked_at=now)
    audit("logout_all", session.account.phone_e164, account=session.account, request=request)
    response = JsonResponse({"authenticated": False})
    response.delete_cookie(_session_cookie_name(), path="/")
    return response


@require_POST
@csrf_protect
def switch_profile(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)

    data, error = read_json_object(request)
    if error:
        return error
    try:
        parsed_profile_id = uuid.UUID(str(data.get("profile_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid profile ID."}, status=400)
    with transaction.atomic(using="learn"):
        profile = LearnProfile.objects.using("learn").filter(account=session.account, id=parsed_profile_id).first()
        if not profile:
            return JsonResponse({"detail": "Profile not found."}, status=404)
        session.active_profile = profile
        session.save(update_fields=["active_profile", "last_seen_at"])
        LearnAccount.objects.using("learn").filter(pk=session.account_id).update(
            last_active_profile=profile,
            updated_at=timezone.now(),
        )
        session.account.last_active_profile = profile
    audit("profile_switched", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse(account_json(session))


def _require_profile_session(request):
    session, reason = resolve_session(request)
    if not session:
        return None, _unauthenticated_response(reason)
    if not session.active_profile:
        return None, JsonResponse({"onboarding_required": True}, status=409)
    return session, None


@require_GET
def profile_list(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    profiles = LearnProfile.objects.using("learn").filter(account=session.account).order_by("created_at")
    return JsonResponse({"profiles": [profile_json(profile) for profile in profiles]})


@require_POST
@csrf_protect
def profile_create(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    kind = str(data.get("kind") or "").lower().strip()
    name = _clean_text(data.get("display_name"), 80)
    if kind not in ("learner", "teacher"):
        return JsonResponse({"detail": "Choose a learner or teacher profile."}, status=400)
    if not name:
        return JsonResponse({"detail": "Enter a profile name."}, status=400)
    subjects, subj_error = _parse_subjects(data.get("subjects"), strict=False)
    if subj_error:
        return subj_error
    preferences, pref_error = _merge_and_validate_preferences({}, data.get("preferences"))
    if pref_error:
        return pref_error
    with transaction.atomic(using="learn"):
        count = LearnProfile.objects.using("learn").filter(account=session.account).count()
        if count >= 8:
            return JsonResponse({"detail": "Profile limit reached."}, status=400)
        profile = LearnProfile.objects.using("learn").create(
            account=session.account,
            kind=kind,
            display_name=name,
            grade_level=_clean_text(data.get("grade_level"), 40),
            subjects=subjects,
            school_name=_clean_text(data.get("school_name"), 120),
            preferred_dialect=_clean_text(data.get("preferred_dialect"), 64),
            preferences=preferences,
            is_default=count == 0,
            is_household_child=data.get("is_household_child") is True,
        )
        if count == 0 and session.active_profile is None:
            session.active_profile = profile
            session.save(update_fields=["active_profile", "last_seen_at"])
            LearnAccount.objects.using("learn").filter(pk=session.account_id).update(
                last_active_profile=profile,
                updated_at=timezone.now(),
            )
            session.account.last_active_profile = profile
    audit("profile_created", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse(account_json(session) | {"created_profile_id": str(profile.id)}, status=201)


@require_POST
@csrf_protect
def profile_update(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error

    target_profile_id = None
    if "profile_id" in data and data.get("profile_id") not in (None, ""):
        try:
            target_profile_id = uuid.UUID(str(data.get("profile_id")))
        except (ValueError, TypeError):
            return JsonResponse({"detail": "Invalid profile ID."}, status=400)
    elif session.active_profile_id is None:
        return JsonResponse({"onboarding_required": True, "detail": "Complete profile onboarding first."}, status=409)
    else:
        target_profile_id = session.active_profile_id

    pending_updates = {}
    if "display_name" in data:
        if not isinstance(data.get("display_name"), str):
            return JsonResponse({"detail": "Enter a profile name."}, status=400)
        cleaned_name = _clean_text(data.get("display_name"), 80)
        if not cleaned_name:
            return JsonResponse({"detail": "Enter a profile name."}, status=400)
        pending_updates["display_name"] = cleaned_name

    if "kind" in data:
        if not isinstance(data.get("kind"), str):
            return JsonResponse({"detail": "Choose a learner or teacher profile."}, status=400)
        cleaned_kind = data.get("kind").strip().lower()
        if cleaned_kind not in ("learner", "teacher"):
            return JsonResponse({"detail": "Choose a learner or teacher profile."}, status=400)
        pending_updates["kind"] = cleaned_kind

    if "grade_level" in data:
        raw_grade = data.get("grade_level")
        if raw_grade is not None and not isinstance(raw_grade, str):
            return JsonResponse({"detail": "Grade level must be text."}, status=400)
        pending_updates["grade_level"] = _clean_text(raw_grade, 40)

    if "subjects" in data:
        cleaned_subjects, subj_error = _parse_subjects(data.get("subjects"), strict=True)
        if subj_error:
            return subj_error
        pending_updates["subjects"] = cleaned_subjects

    if "school_name" in data:
        raw_school = data.get("school_name")
        if raw_school is not None and not isinstance(raw_school, str):
            return JsonResponse({"detail": "School name must be text."}, status=400)
        pending_updates["school_name"] = _clean_text(raw_school, 120)

    if "preferred_dialect" in data:
        raw_dialect = data.get("preferred_dialect")
        if raw_dialect is not None and not isinstance(raw_dialect, str):
            return JsonResponse({"detail": "Preferred dialect must be text."}, status=400)
        pending_updates["preferred_dialect"] = _clean_text(raw_dialect, 64)

    if "is_household_child" in data:
        if not isinstance(data.get("is_household_child"), bool):
            return JsonResponse({"detail": "Household child flag must be boolean."}, status=400)
        pending_updates["is_household_child"] = data.get("is_household_child")

    set_default = None
    if "is_default" in data:
        if not isinstance(data.get("is_default"), bool):
            return JsonResponse({"detail": "Default profile flag must be boolean."}, status=400)
        set_default = data.get("is_default")

    has_preferences_patch = "preferences" in data
    raw_preferences_patch = data.get("preferences") if has_preferences_patch else None
    if has_preferences_patch and not isinstance(raw_preferences_patch, dict):
        return JsonResponse({"detail": "Preferences must be a JSON object."}, status=400)

    with transaction.atomic(using="learn"):
        profile = (
            LearnProfile.objects.using("learn")
            .select_for_update()
            .filter(account=session.account, id=target_profile_id)
            .first()
        )
        if not profile:
            return JsonResponse({"detail": "Profile not found."}, status=404)

        if has_preferences_patch:
            merged_prefs, pref_error = _merge_and_validate_preferences(profile.preferences, raw_preferences_patch)
            if pref_error:
                return pref_error
            pending_updates["preferences"] = merged_prefs

        update_fields = []
        for field_name, field_value in pending_updates.items():
            setattr(profile, field_name, field_value)
            update_fields.append(field_name)

        if set_default is True:
            LearnProfile.objects.using("learn").filter(account=session.account).exclude(pk=profile.pk).update(
                is_default=False
            )
            profile.is_default = True
            update_fields.append("is_default")
        elif set_default is False and profile.is_default:
            has_other_default = (
                LearnProfile.objects.using("learn")
                .filter(account=session.account, is_default=True)
                .exclude(pk=profile.pk)
                .exists()
            )
            if has_other_default:
                profile.is_default = False
                update_fields.append("is_default")

        if update_fields:
            update_fields.append("updated_at")
            profile.save(update_fields=update_fields)

        if profile.pk == session.active_profile_id:
            session.active_profile = profile

        if (
            profile.pk == session.active_profile_id
            or set_default is True
            or session.account.last_active_profile_id is None
        ):
            LearnAccount.objects.using("learn").filter(pk=session.account_id).update(
                last_active_profile=profile,
                updated_at=timezone.now(),
            )
            session.account.last_active_profile = profile

        profiles = list(
            LearnProfile.objects.using("learn")
            .filter(account=session.account)
            .order_by("created_at")
        )

    audit("profile_updated", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse({
        **account_json(session),
        "profiles": [profile_json(item) for item in profiles],
    })


@require_POST
@csrf_protect
def preferences_update(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    data, error = read_json_object(request)
    if error:
        return error

    raw_prefs = data.get("preferences")
    if "preferences" in data and raw_prefs is not None and not isinstance(raw_prefs, dict):
        return JsonResponse({"detail": "Preferences must be a JSON object."}, status=400)
    pref_patch = dict(raw_prefs) if isinstance(raw_prefs, dict) else {}
    for key, value in data.items():
        if key in ("preferences", "grade_level", "preferred_dialect"):
            continue
        pref_patch[key] = value

    has_grade = "grade_level" in data
    if has_grade and data.get("grade_level") is not None and not isinstance(data.get("grade_level"), str):
        return JsonResponse({"detail": "Grade level must be text."}, status=400)
    has_dialect = "preferred_dialect" in data
    if has_dialect and data.get("preferred_dialect") is not None and not isinstance(data.get("preferred_dialect"), str):
        return JsonResponse({"detail": "Preferred dialect must be text."}, status=400)

    with transaction.atomic(using="learn"):
        profile = (
            LearnProfile.objects.using("learn")
            .select_for_update()
            .filter(account=session.account, id=session.active_profile_id)
            .first()
        )
        if not profile:
            return JsonResponse({"detail": "Profile not found."}, status=404)
        merged_prefs, pref_error = _merge_and_validate_preferences(profile.preferences, pref_patch)
        if pref_error:
            return pref_error
        update_fields = ["preferences", "updated_at"]
        profile.preferences = merged_prefs
        if has_grade:
            profile.grade_level = _clean_text(data.get("grade_level"), 40)
            update_fields.append("grade_level")
        if has_dialect:
            profile.preferred_dialect = _clean_text(data.get("preferred_dialect"), 64)
            update_fields.append("preferred_dialect")
        profile.save(update_fields=update_fields)
        session.active_profile = profile
        if session.account.last_active_profile_id is None:
            LearnAccount.objects.using("learn").filter(pk=session.account_id).update(
                last_active_profile=profile,
                updated_at=timezone.now(),
            )
            session.account.last_active_profile = profile

    return JsonResponse(account_json(session))


@require_GET
def session_list(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    sessions = (
        LearnSession.objects.using("learn")
        .filter(account=session.account, revoked_at__isnull=True)
        .order_by("-last_seen_at", "-created_at")
    )
    active_sessions = [item for item in sessions if item.is_valid()]
    return JsonResponse({
        "sessions": [
            {
                "id": str(item.id),
                "user_agent": item.user_agent,
                "ip_prefix": item.ip_prefix,
                "created_at": item.created_at.isoformat(),
                "last_seen_at": item.last_seen_at.isoformat(),
                "expires_at": min(item.expires_at, item.strict_deadline()).isoformat(),
                "is_current": item.id == session.id,
            }
            for item in active_sessions
        ]
    })


@require_POST
@csrf_protect
def session_revoke(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    try:
        target_session_id = uuid.UUID(str(data.get("session_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid session ID."}, status=400)
    now = timezone.now()
    updated = (
        LearnSession.objects.using("learn")
        .filter(
            account=session.account,
            id=target_session_id,
            revoked_at__isnull=True,
        )
        .update(revoked_at=now)
    )
    if not updated:
        return JsonResponse({"detail": "Session not found."}, status=404)
    audit(
        "session_revoked",
        session.account.phone_e164,
        account=session.account,
        request=request,
        detail=f"session={target_session_id}",
    )
    revoked_current = target_session_id == session.id
    response = JsonResponse({
        "revoked": True,
        "session_id": str(target_session_id),
        "revoked_current": revoked_current,
        "authenticated": not revoked_current,
    })
    if revoked_current:
        response.delete_cookie(_session_cookie_name(), path="/")
    return response


@require_POST
@csrf_protect
def profile_delete(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    try:
        profile_id = uuid.UUID(str(data.get("profile_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid profile ID."}, status=400)
    with transaction.atomic(using="learn"):
        profile = (
            LearnProfile.objects.using("learn")
            .select_for_update()
            .filter(account=session.account, id=profile_id)
            .first()
        )
        if not profile:
            return JsonResponse({"detail": "Profile not found."}, status=404)
        if LearnProfile.objects.using("learn").filter(account=session.account).count() <= 1:
            return JsonResponse({"detail": "At least one profile is required."}, status=400)
        was_default = profile.is_default
        profile.delete()
        replacement = (
            LearnProfile.objects.using("learn")
            .filter(account=session.account, is_default=True)
            .order_by("created_at")
            .first()
            or LearnProfile.objects.using("learn")
            .filter(account=session.account)
            .order_by("created_at")
            .first()
        )
        if was_default and replacement and not replacement.is_default:
            replacement.is_default = True
            replacement.save(update_fields=["is_default", "updated_at"])
        if session.active_profile_id == profile_id:
            session.active_profile = replacement
            session.save(update_fields=["active_profile", "last_seen_at"])
        if session.account.last_active_profile_id in (profile_id, None):
            next_last = session.active_profile or replacement
            LearnAccount.objects.using("learn").filter(pk=session.account_id).update(
                last_active_profile=next_last,
                updated_at=timezone.now(),
            )
            session.account.last_active_profile = next_last
    audit("profile_deleted", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse(account_json(session))


def artifact_json(artifact):
    return {
        "id": str(artifact.id),
        "kind": artifact.kind,
        "external_id": artifact.external_id,
        "payload": artifact.payload,
        "version": artifact.version,
        "created_at": artifact.created_at.isoformat(),
        "updated_at": artifact.updated_at.isoformat(),
    }


@require_GET
def artifact_list(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    kind = str(request.GET.get("kind") or "").strip()
    artifacts = LearnArtifact.objects.using("learn").filter(profile=session.active_profile).order_by("-updated_at")
    if kind:
        artifacts = artifacts.filter(kind=kind)
    return JsonResponse({"artifacts": [artifact_json(item) for item in artifacts[:500]]})


@require_POST
@csrf_protect
def artifact_upsert(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    if len(request.body) > 1024 * 1024:
        return JsonResponse({"detail": "Payload is too large."}, status=413)
    data, error = read_json_object(request)
    if error:
        return error
    kind = str(data.get("kind") or "").strip()
    external_id = str(data.get("external_id") or "").strip()[:128]
    payload = data.get("payload")
    valid_kinds = {value for value, _label in LearnArtifact.Kind.choices}
    if kind not in valid_kinds or not external_id or not isinstance(payload, dict):
        return JsonResponse({"detail": "Invalid artifact."}, status=400)
    if len(json.dumps(payload, ensure_ascii=False)) > 512 * 1024:
        return JsonResponse({"detail": "Artifact payload is too large."}, status=413)
    expected_version = data.get("version")
    with transaction.atomic(using="learn"):
        artifact = (
            LearnArtifact.objects.using("learn")
            .select_for_update()
            .filter(profile=session.active_profile, kind=kind, external_id=external_id)
            .first()
        )
        if artifact:
            if expected_version is not None:
                try:
                    expected_version_number = int(expected_version)
                except (TypeError, ValueError):
                    return JsonResponse({"detail": "Invalid artifact version."}, status=400)
            else:
                expected_version_number = None
            if expected_version_number is not None and expected_version_number != artifact.version:
                return JsonResponse({
                    "detail": "The saved version changed. Refresh and retry.",
                    "conflict": artifact_json(artifact),
                }, status=409)
            artifact.payload = payload
            artifact.version += 1
            artifact.save(update_fields=["payload", "version", "updated_at"])
        else:
            artifact = LearnArtifact.objects.using("learn").create(
                profile=session.active_profile,
                kind=kind,
                external_id=external_id,
                payload=payload,
            )
    return JsonResponse({"artifact": artifact_json(artifact)})


@require_POST
@csrf_protect
def artifact_delete(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    data, error = read_json_object(request)
    if error:
        return error
    try:
        artifact_id = uuid.UUID(str(data.get("artifact_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid artifact ID."}, status=400)
    deleted, _ = LearnArtifact.objects.using("learn").filter(
        profile=session.active_profile,
        id=artifact_id,
    ).delete()
    if not deleted:
        return JsonResponse({"detail": "Artifact not found."}, status=404)
    return JsonResponse({"deleted": True})


@require_POST
@csrf_protect
def guest_import(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    if len(request.body) > 1024 * 1024:
        return JsonResponse({"detail": "Guest data is too large."}, status=413)
    data, error = read_json_object(request)
    if error:
        return error
    lessons = data.get("lessons")
    goals = data.get("goals")
    practice = data.get("practice")
    if lessons is not None and (not isinstance(lessons, list) or len(lessons) > 100):
        return JsonResponse({"detail": "Invalid saved lessons."}, status=400)
    if goals is not None and (not isinstance(goals, list) or len(goals) > 500):
        return JsonResponse({"detail": "Invalid goal history."}, status=400)
    if practice is not None and (not isinstance(practice, dict)):
        return JsonResponse({"detail": "Invalid practice data."}, status=400)

    imported = 0
    with transaction.atomic(using="learn"):
        profile = (
            LearnProfile.objects.using("learn")
            .select_for_update()
            .get(pk=session.active_profile_id)
        )
        if profile.guest_imported_at:
            return JsonResponse({"imported": 0, "already_imported": True})
        for index, lesson in enumerate(lessons or []):
            if not isinstance(lesson, dict) or not isinstance(lesson.get("id"), str):
                continue
            artifact, created = LearnArtifact.objects.using("learn").get_or_create(
                profile=profile,
                kind=LearnArtifact.Kind.LESSON,
                external_id=lesson["id"][:128],
                defaults={"payload": lesson},
            )
            if created:
                imported += 1
        for index, goal in enumerate(goals or []):
            if not isinstance(goal, dict) or not isinstance(goal.get("id"), str):
                continue
            _goal, created = LearnArtifact.objects.using("learn").get_or_create(
                profile=profile,
                kind=LearnArtifact.Kind.GOAL,
                external_id=goal["id"][:128],
                defaults={"payload": goal},
            )
            if created:
                imported += 1
        if isinstance(practice, dict) and practice:
            _practice, created = LearnArtifact.objects.using("learn").get_or_create(
                profile=profile,
                kind=LearnArtifact.Kind.PRACTICE,
                external_id="current-session",
                defaults={"payload": practice},
            )
            if created:
                imported += 1
        profile.guest_imported_at = timezone.now()
        profile.save(update_fields=["guest_imported_at", "updated_at"])
    audit("guest_data_imported", session.account.phone_e164, account=session.account, request=request, detail=f"{imported} items")
    return JsonResponse({"imported": imported})


@require_POST
@csrf_protect
def pin_set(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    pin = "".join(ch for ch in str(data.get("pin") or "") if ch.isdigit())
    if len(pin) not in (4, 6):
        return JsonResponse({"detail": "Use a 4- or 6-digit PIN."}, status=400)
    session.account.pin_hash = make_password(pin)
    session.account.save(update_fields=["pin_hash", "updated_at"])
    audit("pin_changed", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse({"pin_set": True})


@require_POST
@csrf_protect
def recovery_email_set(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    email = str(data.get("email") or "").strip().lower()[:254]
    if "@" not in email or "." not in email.rsplit("@", 1)[-1]:
        return JsonResponse({"detail": "Enter a valid recovery email."}, status=400)
    session.account.recovery_email = email
    session.account.recovery_email_verified_at = None
    session.account.save(update_fields=["recovery_email", "recovery_email_verified_at", "updated_at"])
    audit("recovery_email_changed", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse({
        "recovery_email_saved": True,
        "recovery_email_masked": _mask_email(email),
    })


@require_POST
@csrf_protect
def account_delete(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    data, error = read_json_object(request)
    if error:
        return error
    confirmation = str(data.get("confirmation") or "").upper()
    if confirmation != "DELETE":
        return JsonResponse({"detail": 'Type DELETE to confirm account deletion.'}, status=400)
    account = session.account
    original_phone = account.phone_e164
    now = timezone.now()
    with transaction.atomic(using="learn"):
        LearnSession.objects.using("learn").filter(account=account).update(revoked_at=now)
        LearnProfile.objects.using("learn").filter(account=account).update(
            display_name="Deleted learner",
            grade_level="",
            subjects=[],
            school_name="",
            preferred_dialect="",
            preferences={},
        )
        LearnArtifact.objects.using("learn").filter(profile__account=account).delete()
        ShareLink.objects.using("learn").filter(profile__account=account).update(
            revoked_at=now,
        )
        audit("account_deleted", original_phone, account=None, request=request)
        account.status = LearnAccount.Status.DELETED
        account.pin_hash = ""
        account.recovery_email = ""
        account.recovery_email_verified_at = None
        account.last_active_profile = None
        account.deletion_requested_at = now
        account.phone_e164 = f"del:{account.id.hex[:12]}"
        account.save(update_fields=[
            "status",
            "pin_hash",
            "recovery_email",
            "recovery_email_verified_at",
            "last_active_profile",
            "deletion_requested_at",
            "phone_e164",
            "updated_at",
        ])
    response = JsonResponse({"deleted": True})
    response.delete_cookie(_session_cookie_name(), path="/")
    return response


@require_POST
@csrf_protect
def share_create(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    data, error = read_json_object(request)
    if error:
        return error
    try:
        artifact_id = uuid.UUID(str(data.get("artifact_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid resource."}, status=400)
    artifact = LearnArtifact.objects.using("learn").filter(
        profile=session.active_profile,
        id=artifact_id,
        kind=LearnArtifact.Kind.TEACHER_RESOURCE,
    ).first()
    if not artifact:
        return JsonResponse({"detail": "Teacher resource not found."}, status=404)
    raw_token = secrets.token_urlsafe(32)
    snapshot = json.loads(json.dumps(artifact.payload, ensure_ascii=False))
    title = str(snapshot.get("title") or "GenesisOs AI Coach resource")[:160]
    link = ShareLink.objects.using("learn").create(
        profile=session.active_profile,
        artifact=artifact,
        token_hash=token_hash(raw_token),
        title=title,
        snapshot=snapshot,
    )
    audit("share_created", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse({
        "share_id": str(link.id),
        "token": raw_token,
    }, status=201)


@require_POST
@csrf_protect
def share_revoke(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, error = _require_profile_session(request)
    if error:
        return error
    data, error = read_json_object(request)
    if error:
        return error
    try:
        share_id = uuid.UUID(str(data.get("share_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid share link."}, status=400)
    updated = ShareLink.objects.using("learn").filter(
        profile=session.active_profile,
        id=share_id,
        revoked_at__isnull=True,
    ).update(revoked_at=timezone.now())
    if not updated:
        return JsonResponse({"detail": "Share link not found or already revoked."}, status=404)
    audit("share_revoked", session.account.phone_e164, account=session.account, request=request)
    return JsonResponse({"revoked": True})


@require_GET
def share_view(request, token):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    link = (
        ShareLink.objects.using("learn")
        .select_related("artifact")
        .filter(token_hash=token_hash(str(token)))
        .first()
    )
    if not link or link.revoked_at or (link.expires_at and link.expires_at <= timezone.now()):
        return JsonResponse({"detail": "This share link is unavailable."}, status=410)

    def sanitize(value):
        if isinstance(value, str):
            return _JS_URL_RE.sub("", strip_tags(value))
        if isinstance(value, list):
            return [sanitize(item) for item in value]
        if isinstance(value, dict):
            return {str(key)[:64]: sanitize(item) for key, item in value.items()}
        return value

    return JsonResponse({
        "title": link.title,
        "resource": sanitize(link.snapshot),
        "created_at": link.created_at.isoformat(),
    })


@require_POST
@csrf_protect
def share_report(request, token):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    data, error = read_json_object(request)
    if error:
        return error
    reason = str(data.get("reason") or "").strip()[:64]
    if reason not in ("copyright", "privacy", "unsafe", "spam", "other"):
        return JsonResponse({"detail": "Choose a valid report reason."}, status=400)
    link = ShareLink.objects.using("learn").filter(token_hash=token_hash(str(token))).first()
    if not link or link.revoked_at:
        return JsonResponse({"detail": "This share link is unavailable."}, status=410)
    now = timezone.now()
    hour_start = now.replace(minute=0, second=0, microsecond=0)
    ip = ip_prefix(request)
    with transaction.atomic(using="learn"):
        SMSUsageCounter.objects.using("learn").bulk_create(
            [
                SMSUsageCounter(
                    phone_e164="",
                    ip_prefix=ip,
                    bucket="share_rpt_hr",
                    window_start=hour_start,
                    count=0,
                )
            ],
            ignore_conflicts=True,
        )
        counter = SMSUsageCounter.objects.using("learn").select_for_update().get(
            phone_e164="",
            ip_prefix=ip,
            bucket="share_rpt_hr",
            window_start=hour_start,
        )
        if counter.count >= 10:
            return JsonResponse({"detail": "Too many reports. Please try again later."}, status=429)
        SMSUsageCounter.objects.using("learn").filter(pk=counter.pk).update(count=F("count") + 1)
        ShareReport.objects.using("learn").create(
            share=link,
            reason=reason,
            details=str(data.get("details") or "").strip()[:500],
            ip_prefix=ip,
        )
    audit("share_reported", "", request=request, detail=f"share={link.id} reason={reason}")
    return JsonResponse({"reported": True})


@require_POST
@csrf_protect
def share_moderate(request):
    if not allowed_learn_origin(request):
        return JsonResponse({"detail": "Learn authentication origin is not allowed."}, status=403)
    session, reason = resolve_session(request)
    if not session:
        return _unauthenticated_response(reason)
    moderator = LearnModerator.objects.using("learn").filter(
        account=session.account,
        active=True,
    ).first()
    if not moderator or "share_moderation" not in moderator.scopes:
        return JsonResponse({"detail": "Moderator access required."}, status=403)
    data, error = read_json_object(request)
    if error:
        return error
    try:
        share_id = uuid.UUID(str(data.get("share_id") or ""))
    except (ValueError, TypeError):
        return JsonResponse({"detail": "Invalid share link."}, status=400)
    now = timezone.now()
    updated = ShareLink.objects.using("learn").filter(id=share_id).update(revoked_at=now)
    ShareReport.objects.using("learn").filter(share_id=share_id, resolved_at__isnull=True).update(resolved_at=now)
    if not updated:
        return JsonResponse({"detail": "Share link not found."}, status=404)
    audit("share_taken_down", "", request=request, detail=f"share={share_id}")
    return JsonResponse({"taken_down": True})
