import os
import re
import unicodedata


# ---------------------------------------------------------------------------
# Learner-notes honesty guard
# ---------------------------------------------------------------------------
# ``indicator.exemplars`` are NaCCA *classroom activities* ("Learners go outside
# the classroom...", "Engage learners to..."). Rendering them under a
# "DETAILED LEARNER NOTES (FOR LEARNERS' EXERCISE BOOKS)" heading sent a
# to-do list home as revision material: no definitions, no criteria, nothing a
# learner can revise from. Until reviewed learner content exists per indicator,
# the engine must refuse to pass activity text off as notes and say so plainly.
LEARNER_NOTES_UNAVAILABLE = (
    "Reviewed learner notes are not yet available for this indicator. Activity "
    "instructions are not revision material, so develop the note from the "
    "activities above in your own words before learners copy it into their "
    "exercise books."
)

# Which content may be served as notes. Reviewed content only: a draft has not
# been read by a teacher, so it must not print as if it had been. Flip this to
# True only to pilot a subject before review, and the documents will say so.
SERVE_DRAFT_NOTES = False


NACCA_CORE_COMPETENCIES = (
    'Critical Thinking and Problem Solving (CP)',
    'Creativity and Innovation (CI)',
    'Communication and Collaboration (CC)',
    'Cultural Identity and Global Citizenship (CG)',
    'Personal Development and Leadership (PL)',
    'Digital Literacy (DL)',
)


def _core_competency_key(value):
    text = unicodedata.normalize('NFKC', str(value or '')).strip().lower()
    text = text.replace('problem-solving', 'problem solving').replace('problem solving', 'problem solving')
    text = text.replace('collaboration and communication', 'communication and collaboration')
    text = re.sub(r'\s*\((?:cp|ci|cc|cg|pl|dl)\)\s*$', '', text)
    return re.sub(r'\s+', ' ', text).strip().rstrip('.')


_NACCA_CORE_COMPETENCY_LOOKUP = {
    _core_competency_key(value): value
    for value in NACCA_CORE_COMPETENCIES
}

_NACCA_CODE_TO_COMPETENCY = {
    'cp': 'Critical Thinking and Problem Solving (CP)',
    'ci': 'Creativity and Innovation (CI)',
    'cc': 'Communication and Collaboration (CC)',
    'cg': 'Cultural Identity and Global Citizenship (CG)',
    'pl': 'Personal Development and Leadership (PL)',
    'dl': 'Digital Literacy (DL)',
}

_NACCA_LEADING_CODE_RE = re.compile(
    r'^\s*(cp|ci|cc|cg|pl|dl|c1(?=\s*[.\d]))(?:\s*[.\d]+)?(?:\s*[:\-–.\u2013\u2014]|\s|$)',
    re.IGNORECASE,
)

_NACCA_PAREN_CODE_RE = re.compile(r'\(\s*(cp|ci|cc|cg|pl|dl)\s*\)\s*$', re.IGNORECASE)


def _match_nacca_core_competency(value):
    raw = unicodedata.normalize('NFKC', str(value or '')).strip()
    if not raw:
        return None
    direct = _NACCA_CORE_COMPETENCY_LOOKUP.get(_core_competency_key(raw))
    if direct:
        return direct
    leading = _NACCA_LEADING_CODE_RE.match(raw)
    if leading:
        code = leading.group(1).lower()
        if code == 'c1':
            code = 'ci'
        return _NACCA_CODE_TO_COMPETENCY.get(code)
    paren = _NACCA_PAREN_CODE_RE.search(raw)
    if paren:
        return _NACCA_CODE_TO_COMPETENCY.get(paren.group(1).lower())
    return None


def normalise_nacca_core_competencies(values):
    if isinstance(values, str):
        values = [values]
    if not isinstance(values, (list, tuple, set)):
        return []

    normalised = []
    for value in values:
        canonical = _match_nacca_core_competency(value)
        if canonical and canonical not in normalised:
            normalised.append(canonical)
    return normalised


def infer_fallback_core_competencies(subject_name='', lesson_text=''):
    """Last-resort deterministic guard strictly from the 6 official NaCCA competencies."""
    subject = str(subject_name or '').strip().lower()
    text = f"{subject} {str(lesson_text or '').strip().lower()}"

    if any(token in subject for token in ('ghanaian language', 'english', 'french', 'arabic', 'language')):
        return [
            _NACCA_CODE_TO_COMPETENCY['cc'],
            _NACCA_CODE_TO_COMPETENCY['cg'],
        ]
    if any(token in subject for token in ('computing', 'ict', 'information technology')):
        return [
            _NACCA_CODE_TO_COMPETENCY['dl'],
            _NACCA_CODE_TO_COMPETENCY['cp'],
        ]
    if any(token in subject for token in ('creative arts', 'design', 'art', 'music')):
        return [
            _NACCA_CODE_TO_COMPETENCY['ci'],
            _NACCA_CODE_TO_COMPETENCY['cg'],
        ]
    if any(token in subject for token in ('social studies', 'history', 'religious', 'rme', 'our world', 'owop', 'geography', 'government')):
        return [
            _NACCA_CODE_TO_COMPETENCY['cg'],
            _NACCA_CODE_TO_COMPETENCY['cp'],
        ]
    if any(token in subject for token in ('mathematics', 'maths', 'science', 'physics', 'chemistry', 'biology', 'stem')):
        return [
            _NACCA_CODE_TO_COMPETENCY['cp'],
            _NACCA_CODE_TO_COMPETENCY['cc'],
        ]
    if any(token in text for token in ('computer', 'digital', 'internet', 'spreadsheet', 'software')):
        return [
            _NACCA_CODE_TO_COMPETENCY['dl'],
            _NACCA_CODE_TO_COMPETENCY['cp'],
        ]
    return [
        _NACCA_CODE_TO_COMPETENCY['cp'],
        _NACCA_CODE_TO_COMPETENCY['cc'],
    ]


def resolve_lesson_core_competencies(
    ai_lesson_competencies=None,
    phase2_steps=None,
    db_indicator_competencies=None,
    *,
    subject_name='',
    lesson_text='',
    max_items=4,
):
    """Merge AI choices, Phase 2 applied competencies, and normalized DB entries.

    Guarantees a non-empty list containing only exact ``NACCA_CORE_COMPETENCIES`` items.
    """
    resolved = []

    def _add(items):
        for canonical in normalise_nacca_core_competencies(items):
            if canonical not in resolved:
                resolved.append(canonical)
                if len(resolved) >= max_items:
                    return True
        return False

    if _add(ai_lesson_competencies):
        return resolved

    if isinstance(phase2_steps, list):
        for step in phase2_steps:
            if isinstance(step, dict):
                if _add(step.get('core_competencies_applied')):
                    return resolved

    if _add(db_indicator_competencies):
        return resolved

    if not resolved:
        _add(infer_fallback_core_competencies(subject_name, lesson_text))

    return resolved


def enforce_nacca_core_competencies(value):
    if isinstance(value, dict):
        return {
            key: (
                normalise_nacca_core_competencies(item)
                if key in ('core_competencies', 'core_competencies_applied')
                else enforce_nacca_core_competencies(item)
            )
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [enforce_nacca_core_competencies(item) for item in value]
    return value


# ---------------------------------------------------------------------------
# Exemplar coverage mode ("one complete lesson per exemplar")
# ---------------------------------------------------------------------------
# An indicator can carry several NaCCA exemplars. Indicator-based lessons use
# the teacher's approved outcomes for lesson scope; full exemplar coverage is a
# separate, explicit mode that creates one complete lesson per official exemplar.
# Any exemplar the model failed to plan is rebuilt from the authoritative NaCCA
# taxonomy and disclosed rather than silently merged away.
EXEMPLAR_SCOPE_AUTO = 'auto'
EXEMPLAR_SCOPE_ALL_ALIASES = frozenset({
    'all', 'all_exemplars', 'every_exemplar', 'cover_all', 'full',
})

# The week-overview block is a MAP of periods, not a lesson, so it owns no
# learner note. Saying so stops the sheet printing the "note not written yet"
# gap notice as if a note were missing from the overview.
WEEK_OVERVIEW_NOTES_NOTICE = (
    "This week overview is a plan of the period-by-period lessons below. Each "
    "lesson carries its own board note; the overview itself is not a lesson, "
    "so it has no learner note."
)


def _env_seconds(name, default):
    """Seconds from the environment, or ``default`` when unset/unusable."""
    try:
        return float(os.environ.get(name) or default)
    except (TypeError, ValueError):
        return float(default)


def _env_int(name, default, minimum=1):
    """Integer from the environment, or ``default`` when unset/unusable."""
    try:
        value = int(os.environ.get(name) or default)
    except (TypeError, ValueError):
        return int(default)
    return max(int(minimum), value)


# One AI call per exemplar means N calls could otherwise run N times the
# single-call budget. They therefore share ONE wall-clock budget (kept under the
# WSGI worker's own timeout) and each call gets an even slice of what is left;
# an exemplar a call could not cover is rebuilt from the authoritative taxonomy
# and listed in ``exemplars_pending`` so the client can regenerate just those.
COVERAGE_AI_BUDGET_MIN_SECONDS = _env_seconds('AI_COVERAGE_BUDGET_MIN_SECONDS', 5.0)
COVERAGE_AI_BUDGET_SECONDS = max(COVERAGE_AI_BUDGET_MIN_SECONDS, _env_seconds('AI_COVERAGE_BUDGET_SECONDS', 90.0))
COVERAGE_MIN_CALL_SECONDS = _env_seconds('AI_COVERAGE_MIN_CALL_SECONDS', 3.0)


def _normalise_exemplar_text(value):
    """
    Whitespace- and case-insensitive form of an exemplar, so what the model
    returned can be matched against the authoritative NaCCA list without being
    defeated by a re-wrapped line, a trailing full stop, smart quotes, or
    dashes — all routine when a model echoes the text back.

    This is a *matching* aid only; matching is a tiebreak, so its misses are
    repaired and disclosed rather than shipped silently.
    """
    text = unicodedata.normalize('NFKC', str(value or ''))
    # Smart punctuation folding (models emit these freely).
    for src, dst in (
        ('\u2018', "'"), ('\u2019', "'"), ('\u201c', '"'), ('\u201d', '"'),
        ('\u2013', '-'), ('\u2014', '-'), ('\u2026', '...'),
    ):
        text = text.replace(src, dst)
    text = re.sub(r'\s+', ' ', text).strip().lower()
    return text.rstrip('.')


def _coverage_plan_is_requested(exemplar_scope, exemplars):
    """
    True when this request must produce one complete lesson per exemplar.

    A single-exemplar indicator has nothing to split, so it keeps the ordinary
    single-lesson shape even when the client asks for full coverage. An absent
    or unknown scope keeps today's behaviour exactly.
    """
    scope = str(exemplar_scope or '').strip().lower().replace('-', '_').replace(' ', '_')
    return scope in EXEMPLAR_SCOPE_ALL_ALIASES and len(exemplars) > 1


# ---------------------------------------------------------------------------
# Assessment / pacing honesty guard
# ---------------------------------------------------------------------------
# Same failure mode as the learner-notes gap above, on two different fields:
# a blank ``formative_assessment_questions`` array still prints a "Formative
# Assessment Questions:" heading with nothing under it, and a Phase 2 with no
# per-step ``duration`` still renders a full page of activities with no way
# for the teacher to pace them inside the lesson's actual minutes. Both are
# made visible on the payload rather than silently shipped as finished.
ASSESSMENT_GAP_NOTICE = (
    "Formative assessment questions were not generated for this lesson. "
    "Write two or three questions here that check the indicator directly "
    "before this document is used in class."
)


def _served_content_status(indicator):
    """
    Returns the learner-content status worth serving for an indicator, or ''.

    Kept in one place because three surfaces ask the same question: the lesson
    plan's notes block, the standalone notes sheet, and the plan listing.
    """
    from ..curriculum import CONTENT_STATUS_DRAFT, CONTENT_STATUS_REVIEWED

    status = getattr(indicator, 'content_status', '') or ''
    if status == CONTENT_STATUS_REVIEWED:
        return CONTENT_STATUS_REVIEWED
    if status == CONTENT_STATUS_DRAFT and SERVE_DRAFT_NOTES:
        return CONTENT_STATUS_DRAFT
    return ''
