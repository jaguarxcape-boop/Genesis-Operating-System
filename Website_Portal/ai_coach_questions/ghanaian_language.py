"""
Ghanaian Language dialect registry, prompt guidance, and BGL orthography checker.

Stdlib-only so both ``portal.services.ai_service`` and ``ai_coach_questions``
can import this module without circular dependencies.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import re
from typing import Mapping


GHANAIAN_LANGUAGE_DIALECTS: dict[str, dict] = {
    'asante_twi': {
        'label': 'Asante Twi',
        'family': 'akan',
        'bgl_chars': ('ɛ', 'ɔ'),
        'bgl_display': 'ɛ/Ɛ, ɔ/Ɔ',
        'guidance': (
            'Use standard Asante Twi spelling and vocabulary consistently '
            '(e.g., sɛ, wɔ, kɔ, yɛ, mepɛ). Do not blend in Akuapem or Fante '
            'variants such as hɔn, nyim, or wɔdze.'
        ),
    },
    'akuapem_twi': {
        'label': 'Akuapem Twi',
        'family': 'akan',
        'bgl_chars': ('ɛ', 'ɔ'),
        'bgl_display': 'ɛ/Ɛ, ɔ/Ɔ',
        'guidance': (
            'Use standard Akuapem Twi spelling and vocabulary consistently. '
            'Do not blend in Asante or Fante variants such as hɔn, nyim, or wɔdze.'
        ),
    },
    'fante': {
        'label': 'Fante',
        'family': 'akan',
        'bgl_chars': ('ɛ', 'ɔ'),
        'bgl_display': 'ɛ/Ɛ, ɔ/Ɔ',
        'guidance': (
            'Use standard Mfantse/Fante spelling and vocabulary consistently '
            '(e.g., dɛ, hɔn, ɔyɛ, nyim). Do not blend in Asante or Akuapem variants.'
        ),
    },
    'ewe': {
        'label': 'Ewe',
        'family': 'ewe',
        'bgl_chars': ('ɖ', 'ɛ', 'ƒ', 'ɣ', 'ŋ', 'ɔ', 'ʋ'),
        'bgl_display': 'ɖ/Ɖ, ɛ/Ɛ, ƒ/Ƒ, ɣ/Ɣ, ŋ/Ŋ, ɔ/Ɔ, ʋ/Ʋ',
        'guidance': (
            'Use standard Ewe (Eʋegbe) BGL orthography consistently. '
            'Always write genuine Unicode Ewe letters (ɖ/Ɖ, ɛ/Ɛ, ƒ/Ƒ, ɣ/Ɣ, ŋ/Ŋ, ɔ/Ɔ, ʋ/Ʋ) '
            'and never substitute plain Latin letters such as d, e, f, g, n, o, or v.'
        ),
    },
    'ga': {
        'label': 'Ga',
        'family': 'ga',
        'bgl_chars': ('ɛ', 'ŋ', 'ɔ'),
        'bgl_display': 'ɛ/Ɛ, ŋ/Ŋ, ɔ/Ɔ',
        'guidance': (
            'Use standard Ga BGL orthography consistently, including the special '
            'letters ɛ/Ɛ, ŋ/Ŋ, and ɔ/Ɔ. Do not substitute plain ASCII letters.'
        ),
    },
}

GHANAIAN_LANGUAGE_DIALECT_CHOICES: tuple[str, ...] = tuple(
    GHANAIAN_LANGUAGE_DIALECTS.keys()
)

_GHANAIAN_SUBJECT_KEYWORDS = (
    'ghanaian language and culture',
    'ghanaian languages',
    'ghanaian language',
    'asante twi',
    'akuapem twi',
    'mfantse',
    'eʋegbe',
    'dangme',
    'dagbani',
    'gonja',
    'kasem',
    'nzema',
    'dagaare',
    'kusaal',
    'fante',
    'akan',
    'twi',
    'ewe',
)

_GA_WORD_RE = re.compile(r'\bga\b', re.IGNORECASE)
_KEYWORD_RES = tuple(
    re.compile(rf'\b{re.escape(keyword)}\b', re.IGNORECASE)
    for keyword in _GHANAIAN_SUBJECT_KEYWORDS
)

_DIALECT_ALIASES = {
    'asante_twi': 'asante_twi',
    'asante': 'asante_twi',
    'ashanti_twi': 'asante_twi',
    'akuapem_twi': 'akuapem_twi',
    'akuapem': 'akuapem_twi',
    'akwapem_twi': 'akuapem_twi',
    'fante': 'fante',
    'mfantse': 'fante',
    'ewe': 'ewe',
    'eʋegbe': 'ewe',
    'evegbe': 'ewe',
    'ga': 'ga',
}

_ASCII_THREE_SUB_RE = re.compile(
    r'\b(?:[a-zA-ZɛɔƐƆ]+3[a-zA-ZɛɔƐƆ]*|[a-zA-ZɛɔƐƆ]*3[a-zA-ZɛɔƐƆ]+)\b'
)
_CLASS_CODE_RE = re.compile(r'^[Bb][1-9]$')
_FANTE_MARKER_RE = re.compile(r'\b(hɔn|nyim|wɔdze|dɛm)\b', re.IGNORECASE)
_WORD_RE = re.compile(r"[^\W\d_]+", re.UNICODE)

_ENGLISH_STOPWORDS = frozenset({
    'the', 'is', 'are', 'was', 'were', 'of', 'in', 'to', 'which', 'what',
    'why', 'how', 'that', 'this', 'for', 'with', 'from', 'by', 'on', 'at',
    'an', 'as', 'following', 'best', 'means', 'used', 'called',
})


@dataclass
class GhanaianLanguageCheckResult:
    """Outcome of deterministic BGL orthography and dialect checks."""

    status: str  # 'ok' | 'warning'
    warnings: list[str] = field(default_factory=list)
    detected_bgl_chars: list[str] = field(default_factory=list)
    dialect: str | None = None
    has_ascii_substitution: bool = False
    requires_language_review: bool = True


def is_ghanaian_language_subject(subject: str | None) -> bool:
    """Return True when ``subject`` refers to a Ghanaian language subject."""
    if not subject:
        return False
    text = str(subject).strip()
    if not text:
        return False
    if any(pattern.search(text) for pattern in _KEYWORD_RES):
        return True
    return bool(_GA_WORD_RE.search(text))


def get_dialect_spec(dialect: str | None) -> dict | None:
    """Return metadata dict for a normalized or aliased dialect string."""
    if not dialect:
        return None
    slug = normalize_dialect(dialect)
    if slug is None:
        return None
    return GHANAIAN_LANGUAGE_DIALECTS.get(slug)


def normalize_dialect(dialect: str | None, subject: str | None = None) -> str | None:
    """
    Normalize a dialect slug/label, or infer an unambiguous dialect from ``subject``.

    Returns ``None`` for generic subjects such as ``'Ghanaian Language'`` or ``'Twi'``
    when no explicit dialect is provided.
    """
    if dialect:
        cleaned = re.sub(r'[\s\-]+', '_', str(dialect).strip().casefold()).strip('_')
        if cleaned in _DIALECT_ALIASES:
            return _DIALECT_ALIASES[cleaned]

    if not subject:
        return None
    subject_cf = str(subject).strip().casefold()
    if 'asante twi' in subject_cf or 'ashanti twi' in subject_cf:
        return 'asante_twi'
    if 'akuapem twi' in subject_cf or 'akwapem twi' in subject_cf:
        return 'akuapem_twi'
    if re.search(r'\b(fante|mfantse)\b', subject_cf):
        return 'fante'
    if re.search(r'\b(ewe|eʋegbe)\b', subject_cf):
        return 'ewe'
    if _GA_WORD_RE.search(subject_cf):
        return 'ga'
    return None


def build_dialect_prompt_block(dialect: str | None, subject: str | None = None) -> str:
    """Build concise dialect and BGL orthography instructions for generation prompts."""
    resolved = normalize_dialect(dialect, subject)
    spec = GHANAIAN_LANGUAGE_DIALECTS.get(resolved) if resolved else None

    if spec:
        target_line = f"Target Ghanaian Language / Dialect: {spec['label']}"
        bgl_line = f"Required BGL Unicode characters: {spec['bgl_display']}"
        dialect_rule = spec['guidance']
    else:
        subject_label = str(subject or 'Ghanaian Language').strip() or 'Ghanaian Language'
        target_line = (
            f"Target Ghanaian Language / Dialect: {subject_label} "
            "(stay strictly in one consistent standard dialect across all items)"
        )
        bgl_line = (
            "Required BGL Unicode characters: use genuine Unicode letters as appropriate "
            "(ɛ/Ɛ, ɔ/Ɔ for Akan/Twi/Fante; ɖ/Ɖ, ɛ/Ɛ, ƒ/Ƒ, ɣ/Ɣ, ŋ/Ŋ, ɔ/Ɔ, ʋ/Ʋ for Ewe; "
            "ɛ/Ɛ, ŋ/Ŋ, ɔ/Ɔ for Ga)."
        )
        dialect_rule = (
            "Pick one standard dialect matching the curriculum indicator or source material "
            "and keep spelling, grammar, and vocabulary consistent across the stem and all four options."
        )

    return (
        "GHANAIAN LANGUAGE & ORTHOGRAPHY CONSTRAINTS:\n"
        f"- {target_line}\n"
        f"- {bgl_line}\n"
        f"- {dialect_rule}\n"
        "- Never substitute digits or ASCII lookalikes ('3' for 'ɛ', 'c' for 'ɔ', "
        "plain 'e'/'o' where 'ɛ'/'ɔ' is required, or plain Latin letters for Ewe "
        "ɖ, ƒ, ɣ, ŋ, ʋ).\n"
        "- Do not fabricate unverified proverbs (mmɛ), idioms (kasakoa), or obscure terms "
        "unless they appear in the supplied indicator, exemplars, or <SOURCE_MATERIAL>."
    )


def validate_ghanaian_language_question(
    question_text: str,
    options: Mapping[str, str],
    explanation: str = '',
    dialect: str | None = None,
    subject: str | None = None,
) -> GhanaianLanguageCheckResult:
    """Run deterministic BGL orthography and dialect-consistency checks on one MCQ."""
    del explanation  # Reserved for future explanation checks; stem + options drive orthography QA.
    resolved_dialect = normalize_dialect(dialect, subject)
    spec = GHANAIAN_LANGUAGE_DIALECTS.get(resolved_dialect) if resolved_dialect else None

    option_values = [str(v) for v in (options or {}).values() if v is not None]
    combined = ' '.join([str(question_text or ''), *option_values])
    combined_cf = combined.casefold()

    warnings: list[str] = []
    has_ascii_substitution = False

    # Check 1: ASCII '3' substituted inside alphabetic tokens (ignoring numbers/units and class codes like B3).
    three_hits = [
        match.group(0)
        for match in _ASCII_THREE_SUB_RE.finditer(combined)
        if not _CLASS_CODE_RE.match(match.group(0))
        and not re.fullmatch(r'\d+(?:cm|mm|km|kg|mg|ml|hr|hrs|min|mins|sec|secs|m|g|l|s)', match.group(0), re.IGNORECASE)
    ]
    if three_hits:
        has_ascii_substitution = True
        warnings.append(
            "Possible ASCII substitute ('3' used in place of 'ɛ') detected; verify BGL orthography."
        )

    # Check 2: Determine expected BGL Unicode characters.
    expected_bgl_chars: tuple[str, ...] = ()
    check_label = 'Ghanaian Language'
    check_display = 'ɛ/Ɛ, ɔ/Ɔ'
    if spec:
        expected_bgl_chars = spec['bgl_chars']
        check_label = spec['label']
        check_display = spec['bgl_display']
    elif subject and re.search(r'\b(twi|akan)\b', str(subject), re.IGNORECASE):
        expected_bgl_chars = ('ɛ', 'ɔ')
        check_label = 'Twi/Akan'
        check_display = 'ɛ/Ɛ, ɔ/Ɔ'

    detected_bgl_chars = [
        ch for ch in ('ɖ', 'ɛ', 'ƒ', 'ɣ', 'ŋ', 'ɔ', 'ʋ') if ch in combined_cf
    ]

    non_ws_len = len(re.sub(r'\s+', '', combined))
    words = [w.casefold() for w in _WORD_RE.findall(combined)]
    stopword_ratio = (
        sum(1 for w in words if w in _ENGLISH_STOPWORDS) / len(words)
        if words else 0.0
    )

    if (
        expected_bgl_chars
        and non_ws_len >= 40
        and stopword_ratio < 0.30
        and not any(ch in combined_cf for ch in expected_bgl_chars)
    ):
        warnings.append(
            f"No {check_label} BGL orthography characters ({check_display}) detected; "
            "verify spelling and Unicode characters."
        )

    # Check 3: High-confidence Fante marker bleed inside Asante/Akuapem Twi.
    if resolved_dialect in ('asante_twi', 'akuapem_twi') and _FANTE_MARKER_RE.search(combined):
        warnings.append(
            f"Possible Fante form detected in {check_label} question; verify dialect consistency."
        )

    return GhanaianLanguageCheckResult(
        status='warning' if warnings else 'ok',
        warnings=warnings,
        detected_bgl_chars=detected_bgl_chars,
        dialect=resolved_dialect,
        has_ascii_substitution=has_ascii_substitution,
        requires_language_review=True,
    )
