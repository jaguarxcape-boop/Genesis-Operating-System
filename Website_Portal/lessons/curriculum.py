"""
Level profiles and learner-content validation for the lesson-planning engine.

GenesisOS plans lessons from Kindergarten to JHS across every subject, so no
single-class assumption can live in the generators. Everything the engine needs
to know about a class is looked up per level here:

* **Register** - a KG learner does not copy prose into an exercise book, so
  KG/Lower-Primary notes are teacher-delivered oral cues (``oral``); Upper
  Primary learners write notes into exercise books (``written``); JHS notes also
  carry exam-style practice (``exam``).
* **Period length** - phase timings must sum to this, otherwise a plan budgets
  less time than the lesson actually has.
* **Language policy** - KG to B3 notes carry an L1 gloss column.

This module is deliberately data-only plus pure functions: adding a new level or
subject must never require editing the generators.
"""

import hashlib
import json

NOTES_MODE_ORAL = 'oral'
NOTES_MODE_WRITTEN = 'written'
NOTES_MODE_EXAM = 'exam'
NOTES_MODES = (NOTES_MODE_ORAL, NOTES_MODE_WRITTEN, NOTES_MODE_EXAM)

CONTENT_STATUS_MISSING = 'missing'
CONTENT_STATUS_DRAFT = 'draft'
CONTENT_STATUS_REVIEWED = 'reviewed'
CONTENT_STATUSES = (
    (CONTENT_STATUS_MISSING, 'No learner content'),
    (CONTENT_STATUS_DRAFT, 'Draft - awaiting teacher review'),
    (CONTENT_STATUS_REVIEWED, 'Reviewed by a teacher'),
)

DEFAULT_PERIOD_MINUTES = 40
DEFAULT_NOTES_MODE = NOTES_MODE_WRITTEN

# Keyed by the level names the platform uses for classes (see
# ``academics.seed_data``), so lesson planning, classes and content agree.
LEVEL_PROFILES = {
    'Kindergarten 1': {'notes_mode': NOTES_MODE_ORAL, 'period_minutes': 30, 'language_policy': 'l1_first'},
    'Kindergarten 2': {'notes_mode': NOTES_MODE_ORAL, 'period_minutes': 30, 'language_policy': 'l1_first'},
    'Basic 1': {'notes_mode': NOTES_MODE_ORAL, 'period_minutes': 30, 'language_policy': 'l1_first'},
    'Basic 2': {'notes_mode': NOTES_MODE_ORAL, 'period_minutes': 30, 'language_policy': 'l1_first'},
    'Basic 3': {'notes_mode': NOTES_MODE_ORAL, 'period_minutes': 30, 'language_policy': 'l1_first'},
    'Basic 4': {'notes_mode': NOTES_MODE_WRITTEN, 'period_minutes': 40, 'language_policy': 'english_with_l1_gloss'},
    'Basic 5': {'notes_mode': NOTES_MODE_WRITTEN, 'period_minutes': 40, 'language_policy': 'english_with_l1_gloss'},
    'Basic 6': {'notes_mode': NOTES_MODE_WRITTEN, 'period_minutes': 40, 'language_policy': 'english_with_l1_gloss'},
    'JHS 1': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 40, 'language_policy': 'english'},
    'JHS 2': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 40, 'language_policy': 'english'},
    'JHS 3': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 40, 'language_policy': 'english'},
    'SHS 1': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 60, 'language_policy': 'english'},
    'SHS 2': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 60, 'language_policy': 'english'},
    'SHS 3': {'notes_mode': NOTES_MODE_EXAM, 'period_minutes': 60, 'language_policy': 'english'},
}

# Fields that describe the review, not the content. They are excluded from the
# revision hash so that stamping a review does not look like a content edit.
VOLATILE_CONTENT_FIELDS = ('status', 'reviewed_by', 'reviewed_at')

# Definitions that define nothing. The offline generator used to emit these.
TAUTOLOGY_MARKERS = (
    'an important idea in',
    'an important concept in',
    'an important idea of',
    'an important concept of',
)


def get_profile(level_name, overrides=None):
    """
    Returns the delivery profile for a level name, falling back to the upper
    primary defaults for any level the table does not know yet.
    """
    profile = dict(LEVEL_PROFILES.get(
        str(level_name or '').strip(),
        {'notes_mode': DEFAULT_NOTES_MODE, 'period_minutes': DEFAULT_PERIOD_MINUTES,
         'language_policy': 'english'},
    ))
    for key, value in (overrides or {}).items():
        if value not in (None, ''):
            profile[key] = value
    return profile


def format_shs_curriculum_enrichment(
    indicator,
    sub_strand=None,
    offering=None,
    *,
    max_tasks=3,
    max_task_chars=300,
):
    """
    Formats optional rich SHS curriculum fields stored in Postgres into a
    compact, token-budgeted prompt block. Returns '' when none of the enriched
    fields are populated so Basic/JHS prompts stay unchanged.
    """
    if sub_strand is None:
        cs = getattr(indicator, 'content_standard', None)
        sub_strand = getattr(cs, 'sub_strand', None)
    if offering is None and sub_strand is not None:
        strand = getattr(sub_strand, 'strand', None)
        offering = getattr(strand, 'offering', None)

    lines = []

    raw_outcomes = getattr(sub_strand, 'learning_outcomes', None) or []
    lo_items = []
    if isinstance(raw_outcomes, list):
        for lo in raw_outcomes:
            if not isinstance(lo, dict):
                continue
            desc = _text(lo.get('description'))
            if not desc:
                continue
            code = _text(lo.get('code'))
            lo_items.append(f'{code}: {desc}' if code else desc)
    if lo_items:
        lines.append('Official Learning Outcomes:')
        for item in lo_items[:6]:
            lines.append(f'  - {item}')

    resources = getattr(sub_strand, 'teaching_resources', None) or []
    clean_resources = [_text(r) for r in resources if _text(r)]
    if clean_resources:
        lines.append(f'Official Teaching & Learning Resources: {", ".join(clean_resources[:12])}')

    inst_ctx = getattr(sub_strand, 'instructional_context', None) or {}
    if isinstance(inst_ctx, dict):
        approach = _text(inst_ctx.get('approach'))
        if approach:
            lines.append(f'Instructional Approach: {approach}')

    assessment = getattr(indicator, 'assessment', None) or {}
    if isinstance(assessment, dict):
        primary_dok = [
            _text(item) for item in (assessment.get('primary_depth_of_knowledge') or [])
            if _text(item)
        ]
        if primary_dok:
            lines.append(f'Target Depth of Knowledge (DoK): {", ".join(primary_dok)}')

        raw_tasks = assessment.get('tasks') or []
        task_lines = []
        if isinstance(raw_tasks, list):
            for task in raw_tasks[:max_tasks]:
                if not isinstance(task, dict):
                    continue
                prompt = _text(task.get('prompt'))
                if not prompt:
                    continue
                if len(prompt) > max_task_chars:
                    prompt = prompt[: max_task_chars - 3].rstrip() + '...'
                dok_level = _text(task.get('dok_level'))
                task_lines.append(f'  - [{dok_level}] {prompt}' if dok_level else f'  - {prompt}')
        if task_lines:
            lines.append('Official NaCCA Sample Assessment Tasks:')
            lines.extend(task_lines)

    curr_ctx = getattr(offering, 'curriculum_context', None) or {}
    if isinstance(curr_ctx, dict):
        goal = _text(curr_ctx.get('goal'))
        if goal:
            lines.append(f'Curriculum Goal: {goal}')
        assess_ctx = curr_ctx.get('assessment') or {}
        if isinstance(assess_ctx, dict):
            assess_approach = _text(assess_ctx.get('approach'))
            if assess_approach:
                lines.append(f'Assessment Framework: {assess_approach}')

    return '\n'.join(lines)


def content_revision(block):
    """
    Stable fingerprint of a content block, used to detect that a reviewed block
    has been edited - an edit must send the block back for review.
    """
    payload = {
        key: value for key, value in (block or {}).items()
        if key not in VOLATILE_CONTENT_FIELDS
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(',', ':'), ensure_ascii=False)
    return hashlib.sha256(canonical.encode('utf-8')).hexdigest()


def _text(value):
    return str(value or '').strip()


def validate_content_block(block):
    """
    Returns a list of human-readable problems with a learner content block.

    The rules come from the classroom: a block that cannot define its own terms,
    or that asks a question it never answers, is not revision material no matter
    how complete it looks on the page.
    """
    errors = []
    if not isinstance(block, dict):
        return ['block is not an object']

    code = _text(block.get('code'))
    if not code:
        errors.append('missing indicator code')

    for field in ('topic', 'introduction', 'decision_rule'):
        if not _text(block.get(field)):
            errors.append(f'{code or "?"}: {field} is empty')

    if len(list(block.get('you_will_know') or [])) < 2:
        errors.append(f'{code}: you_will_know needs at least 2 outcomes')

    definitions = list(block.get('definitions') or [])
    if not definitions:
        errors.append(f'{code}: no definitions - there is nothing for the learner to revise from')
    for item in definitions:
        term, meaning = _text(item.get('term')), _text(item.get('meaning'))
        if not term or not meaning:
            errors.append(f'{code}: a definition is missing its term or meaning')
        elif len(meaning) < 15:
            errors.append(f'{code}: the meaning of "{term}" is too short to teach anything')

    table = block.get('table')
    if table:
        columns = list(table.get('columns') or [])
        rows = list(table.get('rows') or [])
        if len(columns) < 2 or not rows:
            errors.append(f'{code}: table needs at least 2 columns and 1 row')
        for row in rows:
            if len(list(row)) != len(columns):
                errors.append(f'{code}: a table row does not match the column count')

    worked = block.get('worked_example')
    if worked and not (_text(worked.get('question')) and _text(worked.get('answer'))):
        errors.append(f'{code}: worked_example needs both a question and an answer')

    misconceptions = list(block.get('misconceptions') or [])
    if not misconceptions:
        errors.append(f'{code}: no misconceptions listed')
    for item in misconceptions:
        if not (_text(item.get('wrong')) and _text(item.get('right'))):
            errors.append(f'{code}: a misconception is missing its wrong or right statement')

    key_words = list(block.get('key_words') or [])
    if len(key_words) < 3:
        errors.append(f'{code}: fewer than 3 key words with meanings')
    for item in key_words:
        term, meaning = _text(item.get('term')), _text(item.get('meaning'))
        if not term or not meaning:
            errors.append(f'{code}: a key word is missing its term or meaning')
        elif any(marker in meaning.lower() for marker in TAUTOLOGY_MARKERS):
            errors.append(f'{code}: the meaning of "{term}" defines nothing')

    self_test = list(block.get('self_test') or [])
    if len(self_test) < 2:
        errors.append(f'{code}: fewer than 2 self-test questions')
    for item in self_test:
        if not _text(item.get('question')):
            errors.append(f'{code}: a self-test item has no question')
        if not _text(item.get('answer')):
            errors.append(f'{code}: a self-test question has no answer - the learner cannot check it')

    if not list(block.get('summary') or []):
        errors.append(f'{code}: no summary')

    return errors
