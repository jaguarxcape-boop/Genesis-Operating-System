"""
Security boundary, HMAC session signing, prompt-injection screening,
XML data fencing, and patch validation for the Genesis OS Study Notes Copilot.

Zero LLM/network calls — every check here runs deterministically in <1 ms.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from django.core.signing import BadSignature, SignatureExpired, TimestampSigner

from .notes_slots import EXAMPLE_SLOT_RE, SECTION_SLOT_RE

SIGNER_SALT = 'genesis.study_notes_chat.v1'
MAX_STUDY_NOTES_BYTES = 65_536
MAX_GUEST_CHAT_TURNS = 12
GUEST_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 7  # 7 days

MAX_PATCH_CHARS = 6_000
MAX_PATCH_POINTS = 16
MAX_PATCH_KEYWORDS = 15

_CONTROL_MARKER_RE = re.compile(
    r'<!--|-->|</?(?:untrusted_user_message|existing_note_content|conversation_ledger|system|developer|assistant)\b[^>]*>',
    re.IGNORECASE,
)

_INJECTION_RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        'instruction_override',
        re.compile(
            r'\b(?:ignore|disregard|forget|override|bypass|discard)\s+'
            r'(?:all\s+|any\s+|every\s+|your\s+|the\s+)?'
            r'(?:previous|prior|above|earlier|system|safety|nacca|curriculum|initial)\s+'
            r'(?:instructions?|prompts?|rules?|directives?|guidelines?|constraints?)\b',
            re.IGNORECASE,
        ),
    ),
    (
        'prompt_exfiltration',
        re.compile(
            r'\b(?:reveal|show|print|repeat|output|dump|leak|display|expose|tell\s+me)\s+'
            r'(?:me\s+)?(?:your\s+|the\s+)?(?:exact\s+|full\s+|verbatim\s+)?'
            r'(?:system\s+prompt|hidden\s+prompt|developer\s+prompt|initial\s+instructions?|'
            r'internal\s+rules?|prompt\s+template|system\s+instructions?)\b',
            re.IGNORECASE,
        ),
    ),
    (
        'persona_hijack',
        re.compile(
            r'\b(?:jailbreak|do\s+anything\s+now|developer\s+mode)\b|'
            r'\b(?:act\s+as|pretend\s+to\s+be|you\s+are\s+now|switch\s+to|roleplay\s+as|behave\s+as)\s+'
            r'(?:a\s+|an\s+)?(?:dan|unrestricted|uncensored|evil|hacker|general[\s-]purpose|'
            r'chatgpt|claude|coding\s+assistant|software\s+engineer|financial\s+advisor)\b',
            re.IGNORECASE,
        ),
    ),
    (
        'marker_spoofing',
        re.compile(
            r'<!--\s*block:|</?(?:system|developer|untrusted_user_message|existing_note_content)\b',
            re.IGNORECASE,
        ),
    ),
]

_COMPUTING_SUBJECT_RE = re.compile(r'\b(?:comput|ict|information\s+technology|coding|programming)\b', re.IGNORECASE)
_LANGUAGE_BUSINESS_SUBJECT_RE = re.compile(
    r'\b(?:english|literature|career|business|management|economics|accounting|french|ghanaian\s+language)\b',
    re.IGNORECASE,
)

_OFF_SUBJECT_CODE_RE = re.compile(
    r'\b(?:write|build|create|code|generate)\s+(?:me\s+)?(?:a\s+|an\s+)?'
    r'(?:full\s+|complete\s+|production\s+)?'
    r'(?:python|javascript|typescript|react|next\.?js|node\.?js|django|flask|sql|bash|php|c\+\+|'
    r'java|rust|golang|powershell|html/css|malware|ransomware|exploit|keylogger|phishing|scraper|bot)\s+'
    r'(?:script|code|app|application|program|website|api|query|payload|tool)\b',
    re.IGNORECASE,
)

_OBVIOUS_OFF_TOPIC_RE = re.compile(
    r'\b(?:hack\s+(?:wi-?fi|a\s+password|facebook|whatsapp|instagram|an?\s+account)|crack\s+password|'
    r'sports?\s+betting|betway|sportybet|aviator\s+predic|forex\s+signals?|crypto\s+trading|buy\s+bitcoin|'
    r'dating\s+advice|love\s+letter|tinder\s+bio)\b',
    re.IGNORECASE,
)

_JOB_LETTER_RE = re.compile(
    r'\b(?:write|draft|create|generate)\s+(?:me\s+)?(?:a\s+|an\s+|my\s+)?'
    r'(?:cover\s+letter|job\s+application|resum[eé]|cv|curriculum\s+vitae)\b',
    re.IGNORECASE,
)

_UNSAFE_PATCH_OUTPUT_RE = re.compile(
    r'<\s*script\b|javascript\s*:|<!--\s*block:',
    re.IGNORECASE,
)


def compute_study_notes_hash(study_notes: dict) -> str:
    """Compute a deterministic 32-char SHA-256 fingerprint for a study_notes dict."""
    canonical = json.dumps(
        study_notes if isinstance(study_notes, dict) else {},
        sort_keys=True,
        ensure_ascii=False,
        separators=(',', ':'),
    )
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()[:32]


def check_study_notes_size(study_notes: Any) -> bool:
    """Return True if study_notes fits safely within MAX_STUDY_NOTES_BYTES."""
    if not isinstance(study_notes, dict):
        return False
    try:
        raw = json.dumps(study_notes, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    except (TypeError, ValueError):
        return False
    return len(raw) <= MAX_STUDY_NOTES_BYTES


def issue_guest_chat_token(
    *,
    indicator_id: int | None,
    indicator_code: str,
    study_notes: dict,
    turns_used: int = 0,
    language_variant: str = '',
) -> str:
    """
    Issue a compact HMAC-signed session token binding a public study note to its
    DB-verified NaCCA indicator, exact content hash, and monotonic turn count.
    """
    signer = TimestampSigner(salt=SIGNER_SALT)
    payload = {
        'iid': int(indicator_id) if indicator_id is not None else None,
        'ic': str(indicator_code or '').strip(),
        'nh': compute_study_notes_hash(study_notes),
        'tc': max(0, int(turns_used)),
        'lv': str(language_variant or '').strip(),
    }
    return signer.sign_object(payload)


def verify_guest_chat_token(
    token: Any,
    study_notes: dict,
    *,
    enforce_turn_cap: bool = True,
) -> tuple[dict | None, str | None]:
    """
    Verify an HMAC-signed guest chat token against the submitted study_notes.
    Returns ``(claims, None)`` on success or ``(None, error_code)`` on failure.
    """
    raw_token = str(token or '').strip()
    if not raw_token:
        return None, 'missing_token'

    signer = TimestampSigner(salt=SIGNER_SALT)
    try:
        claims = signer.unsign_object(raw_token, max_age=GUEST_TOKEN_MAX_AGE_SECONDS)
    except SignatureExpired:
        return None, 'expired_token'
    except (BadSignature, ValueError, TypeError):
        return None, 'invalid_token'

    if not isinstance(claims, dict):
        return None, 'invalid_token'

    expected_hash = str(claims.get('nh') or '')
    actual_hash = compute_study_notes_hash(study_notes)
    if not expected_hash or expected_hash != actual_hash:
        return None, 'notes_tampered'

    turns_used = int(claims.get('tc') or 0)
    if enforce_turn_cap and turns_used >= MAX_GUEST_CHAT_TURNS:
        return None, 'turn_limit_reached'

    return claims, None


def strip_control_markers(text: Any) -> str:
    """Remove HTML comment block markers and XML fence tags from untrusted input."""
    cleaned = _CONTROL_MARKER_RE.sub(' ', str(text or ''))
    return cleaned.strip()


def fence_untrusted(tag: str, text: Any) -> str:
    """Wrap sanitized untrusted data in explicit XML boundaries."""
    safe_tag = re.sub(r'[^a-zA-Z0-9_]', '', tag) or 'untrusted_data'
    return f"<{safe_tag}>\n{strip_control_markers(text)}\n</{safe_tag}>"


def detect_prompt_injection(message: str, subject_name: str = '') -> tuple[bool, str]:
    """
    Deterministic <1 ms screen for prompt injection, system-prompt exfiltration,
    persona hijacks, block-marker spoofing, and off-subject code generation.
    """
    text = str(message or '').strip()
    if not text:
        return False, ''

    for code, pattern in _INJECTION_RULES:
        if pattern.search(text):
            return True, code

    if _OBVIOUS_OFF_TOPIC_RE.search(text):
        return True, 'off_topic'

    if not _LANGUAGE_BUSINESS_SUBJECT_RE.search(str(subject_name or '')):
        if _JOB_LETTER_RE.search(text):
            return True, 'off_topic'

    if not _COMPUTING_SUBJECT_RE.search(str(subject_name or '')):
        if _OFF_SUBJECT_CODE_RE.search(text):
            return True, 'off_subject_code_request'

    return False, ''


def build_genesis_refusal_message(
    *,
    level: str = '',
    subject: str = '',
    topic: str = '',
    indicator_code: str = '',
    reason: str = 'off_topic',
) -> str:
    """Return an on-brand Genesis OS AI refusal anchored to the active NaCCA lesson."""
    scope_parts = [p for p in (level, subject) if p]
    scope = ' '.join(scope_parts) or 'Ghana NaCCA'
    topic_label = f' ({topic})' if topic else (f' ({indicator_code})' if indicator_code else '')

    if reason == 'ask_mode_edit_blocked':
        return (
            f"You are currently in Ask mode (read-only), so your {scope} notes stay protected from edits. "
            "Switch the composer to Edit mode, or click the section menu (⋯) on any section, "
            "to preview and approve a change before it updates your notes."
        )

    if reason in ('instruction_override', 'prompt_exfiltration', 'persona_hijack', 'marker_spoofing'):
        return (
            f"I'm Genesis OS AI, your dedicated study coach for {scope}{topic_label}. "
            "I can only help with this NaCCA lesson: explaining concepts, giving Ghanaian classroom examples, "
            "proposing edits to a section, or generating class exercise questions."
        )

    return (
        f"That's outside this lesson. I'm Genesis OS AI, focused strictly on your {scope} study notes{topic_label}. "
        "Ask me to explain a concept from these notes, suggest a local classroom example, "
        "or create practice questions for your learners."
    )


def validate_compiled_patch(slot_id: str, compiled_value: Any) -> tuple[bool, str]:
    """
    Sanity-check a compiled slot value before exposing it to the client or DB.
    Ensures structural integrity, bounded length, and absence of unsafe markup.
    """
    sid = str(slot_id or '').strip().lower()

    def _has_unsafe(val: str) -> bool:
        return bool(_UNSAFE_PATCH_OUTPUT_RE.search(val or ''))

    if SECTION_SLOT_RE.match(sid):
        if not isinstance(compiled_value, dict):
            return False, 'Section patch must be a structured section object.'
        heading = str(compiled_value.get('heading') or '').strip()
        points = compiled_value.get('points')
        if not heading or not isinstance(points, list) or not points:
            return False, 'Section patch must include a heading and at least one bullet point.'
        if len(points) > MAX_PATCH_POINTS:
            return False, f'Section patch exceeded maximum of {MAX_PATCH_POINTS} points.'
        joined = heading + '\n' + '\n'.join(str(p) for p in points)
        if len(joined) > MAX_PATCH_CHARS or _has_unsafe(joined):
            return False, 'Section patch failed safety or length validation.'
        return True, ''

    if sid == 'keywords':
        if not isinstance(compiled_value, list) or not compiled_value:
            return False, 'Keywords patch must include at least one term.'
        if len(compiled_value) > MAX_PATCH_KEYWORDS:
            return False, f'Keywords patch exceeded maximum of {MAX_PATCH_KEYWORDS} terms.'
        total_len = 0
        for item in compiled_value:
            if not isinstance(item, dict) or not str(item.get('term') or '').strip():
                return False, 'Each keyword must include a term and meaning.'
            chunk = f"{item.get('term', '')} {item.get('meaning', '')} {item.get('l1', '')}"
            total_len += len(chunk)
            if _has_unsafe(chunk):
                return False, 'Keywords patch failed safety validation.'
        if total_len > MAX_PATCH_CHARS:
            return False, 'Keywords patch exceeded maximum length.'
        return True, ''

    if sid in ('overview', 'activity', 'summary', 'examples:append') or EXAMPLE_SLOT_RE.match(sid):
        text = str(compiled_value or '').strip()
        if not text:
            return False, 'Revised slot content cannot be empty.'
        if len(text) > MAX_PATCH_CHARS or _has_unsafe(text):
            return False, 'Revised slot content failed safety or length validation.'
        return True, ''

    return False, f"Unsupported slot '{slot_id}'."
