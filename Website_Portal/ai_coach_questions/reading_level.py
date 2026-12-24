"""Wording & vocabulary register helpers for Basic 1–5 question generation.

Keeps Bloom's Taxonomy and conceptual Difficulty strictly decoupled from English
readability so lower/upper-primary teachers can pick Simple, Medium, or
Challenging wording without lowering the thinking skill.
"""

from __future__ import annotations

import re

from lessons.prompting import read_prompt_text


READING_LEVEL_CHOICES = ('simple', 'medium', 'challenging')
READING_LEVEL_ELIGIBLE_LEVELS = frozenset({
    'Basic 1',
    'Basic 2',
    'Basic 3',
    'Basic 4',
    'Basic 5',
})
LOWER_PRIMARY_SIMPLE_DEFAULT_LEVELS = frozenset({
    'Basic 1',
    'Basic 2',
    'Basic 3',
})

HEAVY_REGISTER_WORDS = frozenset({
    'demonstrate',
    'utilize',
    'utilise',
    'consequently',
    'subsequently',
    'furthermore',
    'nevertheless',
    'respectively',
    'characteristics',
    'attributes',
    'approximately',
    'distinguish',
    'categorize',
    'categorise',
    'comprehend',
    'ascertain',
    'predominantly',
    'corresponding',
    'illustrative',
    'facilitate',
    'sufficient',
    'insufficient',
    'appropriate',
    'inappropriate',
})

_NORMALIZED_ELIGIBLE = {lbl.casefold(): lbl for lbl in READING_LEVEL_ELIGIBLE_LEVELS}
_NORMALIZED_SIMPLE_DEFAULT = {lbl.casefold() for lbl in LOWER_PRIMARY_SIMPLE_DEFAULT_LEVELS}
_SECTION_HEADERS = {
    'simple': '[SIMPLE]',
    'medium': '[MEDIUM]',
    'challenging': '[CHALLENGING]',
}


def _normalize_class_level(class_level: str | None) -> str:
    return re.sub(r'\s+', ' ', str(class_level or '').strip()).casefold()


def is_reading_level_eligible(class_level: str | None) -> bool:
    """Return True only for Basic 1–5 classes."""
    return _normalize_class_level(class_level) in _NORMALIZED_ELIGIBLE


def default_reading_level_for_class(class_level: str | None) -> str | None:
    """Return default wording register: 'simple' for B1–B3, 'medium' for B4–B5, else None."""
    norm = _normalize_class_level(class_level)
    if norm not in _NORMALIZED_ELIGIBLE:
        return None
    if norm in _NORMALIZED_SIMPLE_DEFAULT:
        return 'simple'
    return 'medium'


def resolve_reading_level(requested: str | None, class_level: str | None) -> str | None:
    """Resolve the active reading level for a class level, or None if ineligible."""
    if not is_reading_level_eligible(class_level):
        return None
    norm_req = str(requested or '').strip().casefold()
    if norm_req in READING_LEVEL_CHOICES:
        return norm_req
    return default_reading_level_for_class(class_level)


def _extract_section(raw: str, marker: str) -> str:
    parts = re.split(r'(?m)^(?=\[[A-Z_]+\]\s*$)', raw)
    for part in parts:
        stripped = part.strip()
        if stripped.startswith(marker):
            lines = stripped.splitlines()[1:]
            return '\n'.join(lines).strip()
    return ''


def build_reading_level_prompt_block(reading_level: str | None, class_level: str = '') -> str:
    """Return the prompt guidance block for the selected wording register."""
    norm = str(reading_level or '').strip().casefold()
    marker = _SECTION_HEADERS.get(norm)
    if not marker:
        return ''
    raw = read_prompt_text('question_generation/reading_levels.txt')
    bloom_lock = _extract_section(raw, '[BLOOM_LOCK]')
    body = _extract_section(raw, marker)
    if not body:
        return ''
    class_line = f'Target class level: {class_level.strip()}' if str(class_level or '').strip() else ''
    chunks = [chunk for chunk in (bloom_lock, class_line, body) if chunk]
    return '\n\n'.join(chunks).strip()
