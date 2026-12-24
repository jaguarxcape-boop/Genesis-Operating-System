"""Deterministic structural linter for generated multiple-choice questions.

Blocks high-frequency defects observed across classroom exam papers (duplicate
options, invalid filler options, dangling visual references, and perishable
officeholder trivia) while emitting non-blocking warnings for quality review.
"""

from __future__ import annotations

import re
import statistics

_BANNED_FILLER_OPTIONS = frozenset({
    'none',
    'none of the above',
    'none of these',
    'none of them',
    'all of the above',
    'all of these',
    'all of them',
    'both a and b',
    'somehow',
    'not sure',
    'neither',
    'n/a',
})

_DANGLING_VISUAL_RE = re.compile(
    r'\b(?:the|this)\s+(?:diagram|figure|picture|image|shape|graph|chart|map|'
    r'venn\s+diagram|clock|circuit)\s+(?:below|above|shown)\b'
    r'|\b(?:diagram|figure|picture|shape|graph|chart|map)\s+(?:below|above)\b'
    r'|\bshown\s+(?:below|above)\b'
    r'|\bthis\s+shape\b',
    re.IGNORECASE,
)

_DANGLING_TABLE_RE = re.compile(
    r'\bthe\s+table\s+(?:below|above)\b',
    re.IGNORECASE,
)

_PERISHABLE_OFFICEHOLDER_RE = re.compile(
    r'\bwho\s+is\s+the\s+current\s+'
    r'(?:president|vice[\s-]+president|prime\s+minister|speaker|'
    r'chief\s+justice|minister)\b',
    re.IGNORECASE,
)

# Case-sensitive: flags lowercase negative selectors where NOT/EXCEPT is unemphasized.
_UNEMPHASIZED_NEGATIVE_RE = re.compile(
    r'\b(?:[Ww]hich\s+of\s+the\s+following\s+is\s+not|'
    r'[Aa]ll\s+of\s+the\s+following\b[^.?!\n]{0,80}\bexcept|'
    r'does\s+not\s+belong)\b'
)

_GHS_PRICE_RE = re.compile(
    r'(?:GH[₵¢]|GHS)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)',
    re.IGNORECASE,
)

_LOW_COST_ITEM_RE = re.compile(
    r'\b(?:pencil|pen|eraser|ruler|sachet|orange|mango|bread|exercise\s+book|'
    r'sweet|biscuit)s?\b',
    re.IGNORECASE,
)

_PRE_CCP_OBSOLETE_RE = re.compile(
    r'(?:floppy\s+disk|diskette|encarta|windows\s+95|internet\s+explorer|'
    r'fetish\s+priest|flagstaff\s+house|\boau\b)',
    re.IGNORECASE,
)

_EXPLANATION_META_LEAK_RE = re.compile(
    r"(?:wait,\s*let\s+me|\bwait,\s+|let's\s+fix|let's\s+recalculate|"
    r"let\s+me\s+check|correction:|actually,\s*let's|\bmy\s+mistake\b|\boops,\s*)",
    re.IGNORECASE,
)


def _normalize_option(value: str) -> str:
    return re.sub(r'\s+', ' ', value.strip()).casefold()


def _has_inline_table_or_data(question_text: str) -> bool:
    if '\n' in question_text and ('|' in question_text or '\t' in question_text):
        return True
    lines = [ln.strip() for ln in question_text.splitlines() if ln.strip()]
    return len(lines) >= 3


def lint_waec_question(question: dict) -> dict:
    """Return ``{'ok': bool, 'errors': list[str], 'warnings': list[str]}``."""
    errors: list[str] = []
    warnings: list[str] = []

    if not isinstance(question, dict):
        return {'ok': False, 'errors': ['invalid_question_object'], 'warnings': []}

    question_text = question.get('question_text')
    stem = question_text if isinstance(question_text, str) else ''
    options = question.get('options')
    explanation = question.get('explanation')
    explanation_text = explanation if isinstance(explanation, str) else ''

    if isinstance(options, dict) and options:
        str_values = [v for v in options.values() if isinstance(v, str)]
        normalized = [_normalize_option(v) for v in str_values]

        if len(set(normalized)) < len(normalized):
            errors.append('duplicate_options')

        if any(opt.rstrip('.!?') in _BANNED_FILLER_OPTIONS for opt in normalized):
            errors.append('invalid_filler_option')

        lengths = [len(re.sub(r'\s+', ' ', v.strip())) for v in str_values]
        if lengths:
            max_len = max(lengths)
            median_len = statistics.median(lengths)
            if max_len >= 35 and median_len > 0 and max_len > 2.5 * median_len:
                warnings.append('option_length_imbalance')

    has_visual = bool(question.get('visual'))
    if not has_visual and stem:
        if _DANGLING_VISUAL_RE.search(stem):
            errors.append('dangling_visual_reference')
        elif _DANGLING_TABLE_RE.search(stem) and not _has_inline_table_or_data(stem):
            errors.append('dangling_visual_reference')

    if stem and _PERISHABLE_OFFICEHOLDER_RE.search(stem):
        errors.append('perishable_officeholder')

    if stem and _UNEMPHASIZED_NEGATIVE_RE.search(stem):
        warnings.append('unemphasized_negative_stem')

    combined_text = stem + (' ' + ' '.join(
        v for v in (options.values() if isinstance(options, dict) else [])
        if isinstance(v, str)
    ))
    if _LOW_COST_ITEM_RE.search(combined_text):
        for match in _GHS_PRICE_RE.finditer(combined_text):
            try:
                amount = float(match.group(1).replace(',', ''))
            except ValueError:
                continue
            if amount >= 5000:
                warnings.append('implausible_ghs_price')
                break

    if _PRE_CCP_OBSOLETE_RE.search(combined_text + ' ' + explanation_text):
        warnings.append('pre_ccp_obsolete_term')

    if explanation_text and _EXPLANATION_META_LEAK_RE.search(explanation_text):
        errors.append('explanation_meta_leak')

    return {
        'ok': not errors,
        'errors': errors,
        'warnings': warnings,
    }
