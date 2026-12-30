import json
import logging
import math
import re
import threading
from datetime import date
from difflib import SequenceMatcher

from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject

from django.conf import settings
from rest_framework import status
from rest_framework.response import Response

from ..rate_limits import ai_rate_limit_response
from ..models import GeneratedLessonPlan, CurriculumIndicator
from ..outcomes import (
    _OUTCOME_COMPARISON_STOP_WORDS,
    deduplicate_performance_indicators,
    normalize_lesson_performance_indicators,
)
from ..pedagogy import (
    GHANAIAN_LANGUAGE_OUTCOME_STOP_WORDS,
    GHANAIAN_LANGUAGE_STARTER_PREFIX_RE,
    build_ghanaian_language_outcome_override,
    build_ghanaian_language_phase_reminder,
    build_ghanaian_language_variant_directive,
    build_pedagogy_directive,
    find_english_leaks_in_phases,
    normalize_ghanaian_language_variant,
)
from ..prompting import render_prompt
from ..richtext import normalise_note_blocks
from ..source_materials import (
    apply_indicator_source_materials_to_plan,
    apply_teacher_source_material_to_plan,
    build_indicator_material_policy_directive,
    build_indicator_source_passages,
    normalize_indicator_source_material,
    build_teacher_source_directive,
    normalize_teacher_source_material,
    has_poetry_source_context,
)


def build_subject_guidance(
    subject_name,
    language_variant='',
    *,
    require_phases_in_target_language=False,
):
    guidance = build_pedagogy_directive(subject_name)
    variant_guidance = build_ghanaian_language_variant_directive(
        subject_name,
        language_variant,
        require_phases_in_target_language=require_phases_in_target_language,
    )
    outcome_override = build_ghanaian_language_outcome_override(
        subject_name,
        language_variant,
    )
    parts = [part for part in (guidance, variant_guidance, outcome_override) if part]
    return '\n\n'.join(parts)


from ..references import build_apa_curriculum_reference
from .constants import (
    enforce_nacca_core_competencies,
    normalise_nacca_core_competencies,
    resolve_lesson_core_competencies,
    _env_int,
    _env_seconds,
)
from .error_responses import build_pi_error_metadata, validation_error_response
from .guards import _LOCALIZED_HOMEWORK_FALLBACKS

logger = logging.getLogger('portal')

MAX_WEEKLY_INDICATORS = 8
MAX_WEEKLY_LESSONS = 5
MAX_WEEKLY_CONTEXT_CHARS = 24000
MAX_WEEKLY_SOURCE_CONTEXT_CHARS = 100000
MAX_WEEKLY_TEACHER_NOTES = _env_int('MAX_WEEKLY_TEACHER_NOTES', 2000, minimum=1)
WEEKLY_STEP_BUDGET_SECONDS = _env_seconds('WEEKLY_STEP_BUDGET_SECONDS', 50.0)
WEEKLY_GENERATION_LOCK = threading.Lock()


def _source_excerpt_matches(excerpt, source_text):
    """Match a verbatim excerpt while ignoring OCR punctuation and whitespace.

    Image OCR frequently changes apostrophes, dashes, or line breaks between
    extraction and model output. Keep word order and every word intact so this
    remains a traceable source quote rather than a loose semantic similarity.
    """
    excerpt_words = re.findall(r"\w+", str(excerpt).casefold())
    source_words = re.findall(r"\w+", str(source_text).casefold())
    if len(excerpt_words) < 4 or len(excerpt_words) > len(source_words):
        return False
    return f" {' '.join(excerpt_words)} " in f" {' '.join(source_words)} "


def _normalize_source_planned_use(value):
    """Normalize common model paraphrases to the source-use enum."""
    if not isinstance(value, str):
        return value
    normalized = re.sub(r'[^a-z]+', ' ', value.casefold()).strip()
    aliases = {
        'explain': 'explain',
        'explanation': 'explain',
        'for explanation': 'explain',
        'explaining': 'explain',
        'concept explanation': 'explain',
        'teach': 'explain',
        'example': 'example',
        'examples': 'example',
        'for example': 'example',
        'illustration': 'example',
        'demonstration': 'example',
        'demonstrate': 'example',
        'practice': 'practice',
        'practise': 'practice',
        'learner practice': 'practice',
        'guided practice': 'practice',
        'independent practice': 'practice',
        'for practice': 'practice',
        'activity': 'practice',
        'exercise': 'practice',
        'assessment': 'assessment',
        'assessment use': 'assessment',
        'for assessment': 'assessment',
        'assess': 'assessment',
        'evaluation': 'assessment',
        'evaluate': 'assessment',
        'quiz': 'assessment',
    }
    if normalized in aliases:
        return aliases[normalized]
    for keyword, canonical in (
        ('assess', 'assessment'),
        ('evaluat', 'assessment'),
        ('practic', 'practice'),
        ('practis', 'practice'),
        ('exercis', 'practice'),
        ('activit', 'practice'),
        ('exampl', 'example'),
        ('demonstrat', 'example'),
        ('illustrat', 'example'),
        ('explanat', 'explain'),
        ('explain', 'explain'),
    ):
        if keyword in normalized:
            return canonical
    return normalized


class WeeklyPlanMixin:
    """Generate one bounded weekly sequence across selected sub-strand indicators."""

    @staticmethod
    def _validate_weekly_generated_text(value, path='lesson'):
        """Reject known corruption and dangling references in generated plan text."""
        strings = []

        def collect(node, node_path):
            if isinstance(node, str):
                strings.append((node_path, node))
            elif isinstance(node, dict):
                for key, child in node.items():
                    if key == 'source_evidence':
                        continue
                    collect(child, f'{node_path}.{key}')
            elif isinstance(node, list):
                for index, child in enumerate(node):
                    collect(child, f'{node_path}[{index}]')

        collect(value, path)
        all_text = '\n'.join(text for _, text in strings)
        checklist_supplied = bool(re.search(r'\bchecklist\s*:\s*\S', all_text, re.IGNORECASE))
        checks = (
            (re.compile(r'\bmandala\b', re.IGNORECASE), 'contains the banned word "mandala"'),
            (re.compile(r'\bmandatory\b', re.IGNORECASE), 'contains the banned word "mandatory"'),
            (re.compile(r'\[\[[^\]]+\]\]'), 'contains an unresolved prompt placeholder'),
            (re.compile(r'\b([\w]+)\s*\(\s*\1\s*\)', re.IGNORECASE), 'contains a duplicated word in parentheses'),
            (re.compile(r'\bthe\s+diagram\s+below\b', re.IGNORECASE), 'refers to a missing diagram below'),
            (re.compile(r'\bthe\s+checklist\b', re.IGNORECASE) if not checklist_supplied else None,
             'refers to a checklist that is not supplied'),
            (re.compile('\u2014'), 'contains an em dash'),
        )
        for text_path, text in strings:
            for pattern, message in checks:
                if pattern is not None and pattern.search(text):
                    raise ValueError(f'{text_path} {message}.')

    @staticmethod
    def _validate_weekly_outline(
        outline, codes, expected_count=None, indicator_descriptions=None,
        repair_generated_verbs=False, approved_performance_indicators_by_code=None,
        indicator_source_materials_by_code=None, source_passages_by_code=None,
        subject_name='', language_variant='',
    ):
        if not isinstance(outline, dict):
            raise ValueError('The weekly outline must be an object.')
        WeeklyPlanMixin._validate_weekly_generated_text(outline, path='Weekly outline')
        title = outline.get('title')
        if not isinstance(title, str) or not title.strip() or len(title.strip()) > 160:
            raise ValueError('The weekly outline must include a short title.')
        sequence_rationale = outline.get('sequence_rationale')
        if not isinstance(sequence_rationale, str) or len(sequence_rationale.strip()) < 20:
            raise ValueError('The weekly outline must explain why its lesson count can teach and assess the selected performance indicators.')
        lessons = outline.get('lessons')
        if not isinstance(lessons, list) or not 1 <= len(lessons) <= MAX_WEEKLY_LESSONS:
            raise ValueError(
                f'The weekly outline must contain between 1 and {MAX_WEEKLY_LESSONS} lessons.'
            )
        if expected_count is not None and len(lessons) != expected_count:
            raise ValueError(
                f'The weekly outline must contain exactly {expected_count} lessons.'
            )
        selected = set(codes)
        indicator_descriptions = indicator_descriptions or {}
        approved_performance_indicators_by_code = (
            approved_performance_indicators_by_code or {}
        )
        indicator_source_materials_by_code = indicator_source_materials_by_code or {}
        source_passages_by_code = source_passages_by_code or {}
        normalized_lessons = []
        covered_performance_indicators = set()
        covered = set()
        for index, lesson in enumerate(lessons):
            if not isinstance(lesson, dict):
                raise ValueError(f'Outline lesson {index + 1} must be an object.')
            lesson_title = lesson.get('title')
            focus = lesson.get('focus')
            lesson_codes = lesson.get('indicator_codes')
            if not isinstance(lesson_title, str) or not lesson_title.strip() or len(lesson_title) > 160:
                raise ValueError(f'Outline lesson {index + 1} must include a short title.')
            if (
                not isinstance(lesson_codes, list)
                or not lesson_codes
                or any(not isinstance(code, str) or code not in selected for code in lesson_codes)
            ):
                raise ValueError(
                    f'Outline lesson {index + 1} must assign selected indicator codes.'
                )
            lesson_codes = list(dict.fromkeys(lesson_codes))
            if focus is not None and not isinstance(focus, str):
                raise ValueError(f'Outline lesson {index + 1} focus must be text.')
            if isinstance(focus, str) and len(focus) > 500:
                raise ValueError(f'Outline lesson {index + 1} focus must be 500 characters or fewer.')
            if not isinstance(focus, str) or not focus.strip():
                approved_focus = [
                    outcome
                    for code in lesson_codes
                    for outcome in approved_performance_indicators_by_code.get(code, [])
                ]
                focus = ' '.join(approved_focus) or ' '.join(
                    str(indicator_descriptions.get(code, '')).strip()
                    for code in lesson_codes
                    if str(indicator_descriptions.get(code, '')).strip()
                )
                if not focus:
                    focus = (
                        'Teach and assess the selected official NaCCA indicator(s): '
                        f'{", ".join(lesson_codes)}.'
                    )
                focus = focus[:500].rstrip()
            try:
                outcomes = normalize_lesson_performance_indicators(
                    lesson.get('performance_indicators', []),
                    maximum=4,
                    repair_generated_verbs=repair_generated_verbs,
                    subject_name=subject_name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                raise ValueError(
                    f'Outline lesson {index + 1} has an invalid performance indicator: {exc}'
                ) from exc
            raw_coverage = lesson.get('indicator_coverage')
            if not isinstance(raw_coverage, list) or len(raw_coverage) != len(outcomes):
                raise ValueError(
                    f'Outline lesson {index + 1} must provide teaching and assessment evidence for every performance indicator.'
                )
            normalized_coverage = []
            for coverage_index, coverage in enumerate(raw_coverage):
                if not isinstance(coverage, dict):
                    raise ValueError(f'Outline lesson {index + 1} coverage item {coverage_index + 1} must be an object.')
                code = coverage.get('indicator_code')
                if not isinstance(code, str) or code not in lesson_codes:
                    raise ValueError(f'Outline lesson {index + 1} coverage item {coverage_index + 1} must name one of its assigned official indicators.')
                outcome = coverage.get('performance_indicator')
                matching_outcome = next((
                    item for item in outcomes
                    if isinstance(outcome, str)
                    and item.strip().rstrip('.!?').casefold() == outcome.strip().rstrip('.!?').casefold()
                ), None)
                if matching_outcome is None:
                    raise ValueError(f'Outline lesson {index + 1} coverage item {coverage_index + 1} must match a lesson performance indicator.')
                teaching_evidence = coverage.get('teaching_evidence')
                assessment_evidence = coverage.get('assessment_evidence')
                if not isinstance(teaching_evidence, str) or len(teaching_evidence.strip()) < 12:
                    raise ValueError(f'Outline lesson {index + 1} needs specific teaching evidence for each performance indicator.')
                if not isinstance(assessment_evidence, str) or len(assessment_evidence.strip()) < 12:
                    raise ValueError(f'Outline lesson {index + 1} needs specific assessment evidence for each performance indicator.')
                if re.fullmatch(
                    r'(?:whole[- ]class\s+)?(?:class\s+)?(?:discussion|participation)(?:\s+only)?[.! ]*',
                    teaching_evidence.strip().casefold(),
                ):
                    raise ValueError(f'Outline lesson {index + 1} teaching evidence must describe an observable learner task, not discussion alone.')
                source_evidence = coverage.get('source_evidence', [])
                if not isinstance(source_evidence, list) or len(source_evidence) > 3:
                    raise ValueError(f'Outline lesson {index + 1} coverage item {coverage_index + 1} may cite no more than three source excerpts.')
                source_note = coverage.get('source_note', '')
                if not isinstance(source_note, str) or len(source_note) > 500:
                    raise ValueError(f'Outline lesson {index + 1} source note must be text of at most 500 characters.')
                source_material = indicator_source_materials_by_code.get(code)
                normalized_source_evidence = []
                for source_index, source_item in enumerate(source_evidence):
                    if not isinstance(source_item, dict):
                        raise ValueError(f'Outline lesson {index + 1} source excerpt {source_index + 1} must be an object.')
                    source_file = source_item.get('source_file')
                    excerpt = source_item.get('excerpt')
                    source_id = source_item.get('source_id')
                    planned_use = _normalize_source_planned_use(
                        source_item.get('planned_use'),
                    )
                    included = source_item.get('included', True)
                    if not source_material:
                        raise ValueError(f'Outline lesson {index + 1} cites source material that was not uploaded for {code}.')
                    passage = source_passages_by_code.get(code, {}).get(source_id) if isinstance(source_id, str) else None
                    if passage:
                        source_file = passage['source_file']
                        excerpt = passage['excerpt']
                    elif source_id:
                        raise ValueError(f'Outline lesson {index + 1} cites an unknown source passage for {code}.')
                    if not isinstance(source_file, str) or source_file not in source_material.get('files', []):
                        raise ValueError(f'Outline lesson {index + 1} cites an unknown source file for {code}.')
                    min_excerpt_len = 10 if source_material.get('mode') == 'teacher_provided' else 20
                    if not isinstance(excerpt, str) or not min_excerpt_len <= len(excerpt.strip()) <= 1000:
                        raise ValueError(f'Outline lesson {index + 1} source excerpts must contain {min_excerpt_len} to 1,000 characters.')
                    if not _source_excerpt_matches(excerpt, source_material['content']):
                        raise ValueError(f'Outline lesson {index + 1} source excerpt does not match the uploaded text for {code}.')
                    if planned_use not in {'explain', 'example', 'practice', 'assessment'}:
                        raise ValueError(f'Outline lesson {index + 1} source excerpt needs a supported teaching use.')
                    if not isinstance(included, bool):
                        raise ValueError(f'Outline lesson {index + 1} source excerpt selection must be true or false.')
                    normalized_source_evidence.append({
                        **({'source_id': source_id} if source_id else {}),
                        'source_file': source_file,
                        'excerpt': excerpt.strip(),
                        'planned_use': planned_use,
                        'included': included,
                    })
                has_extractable_source = bool(
                    source_material
                    and source_material.get('content')
                    and (not source_passages_by_code or source_passages_by_code.get(code))
                )
                if has_extractable_source and not normalized_source_evidence and len(source_note.strip()) < 20:
                    raise ValueError(f'Outline lesson {index + 1} must explain why no uploaded source excerpt supports {matching_outcome}.')
                if not has_extractable_source and source_note.strip():
                    source_note = ''
                normalized_coverage.append({
                    'indicator_code': code,
                    'performance_indicator': matching_outcome,
                    'teaching_evidence': teaching_evidence.strip(),
                    'assessment_evidence': assessment_evidence.strip(),
                    'source_evidence': normalized_source_evidence,
                    'source_note': source_note.strip(),
                })
                covered_performance_indicators.add((code, matching_outcome.strip().rstrip('.!?').casefold()))
            normalized_lesson_outcomes = {
                item.strip().rstrip('.!?').casefold() for item in outcomes
            }
            normalized_coverage_outcomes = {
                item['performance_indicator'].strip().rstrip('.!?').casefold()
                for item in normalized_coverage
            }
            if normalized_coverage_outcomes != normalized_lesson_outcomes:
                raise ValueError(
                    f'Outline lesson {index + 1} must map each distinct lesson performance indicator exactly once.'
                )
            covered.update(lesson_codes)
            normalized_lessons.append({
                'title': lesson_title.strip(),
                'focus': focus.strip(),
                'indicator_codes': lesson_codes,
                'performance_indicators': outcomes,
                'indicator_coverage': normalized_coverage,
            })
        missing = [code for code in codes if code not in covered]
        if missing:
            raise ValueError(
                f'The outline did not assign every selected indicator ({", ".join(missing)}).'
            )
        outcomes_by_code = {}
        for code, outcome in covered_performance_indicators:
            outcomes_by_code.setdefault(code, set()).add(outcome)
        over_limit = [
            code for code in codes
            if len(outcomes_by_code.get(code, set())) > 5
        ]
        if over_limit:
            raise ValueError(
                'Each selected curriculum indicator can have at most 5 distinct '
                f'performance indicators ({", ".join(over_limit)}).'
            )
        for code, outcomes in approved_performance_indicators_by_code.items():
            missing_outcomes = [
                outcome for outcome in outcomes
                if (code, outcome.strip().rstrip('.!?').casefold()) not in covered_performance_indicators
            ]
            if missing_outcomes:
                raise ValueError(
                    f'The outline did not map every teacher-approved performance indicator for {code} to teaching and assessment evidence.'
                )
        return {
            'title': title.strip(),
            'sequence_rationale': sequence_rationale.strip(),
            'lessons': normalized_lessons,
        }

    @staticmethod
    def _merge_coverage_entries(existing, incoming):
        """Merge duplicate coverage rows for one outcome without inflating count."""
        for field in ('teaching_evidence', 'assessment_evidence'):
            incoming_val = incoming.get(field)
            existing_val = existing.get(field)
            if isinstance(incoming_val, str) and (
                not isinstance(existing_val, str)
                or len(incoming_val.strip()) > len(existing_val.strip())
            ):
                existing[field] = incoming_val

        if not (isinstance(existing.get('source_note'), str) and existing['source_note'].strip()):
            if isinstance(incoming.get('source_note'), str) and incoming['source_note'].strip():
                existing['source_note'] = incoming['source_note']

        merged_sources = []
        seen_keys = set()
        for entry in (existing.get('source_evidence'), incoming.get('source_evidence')):
            if not isinstance(entry, list):
                continue
            for item in entry:
                if not isinstance(item, dict):
                    continue
                key = (
                    item.get('source_id'),
                    item.get('source_file'),
                    item.get('excerpt'),
                    item.get('planned_use'),
                )
                if key in seen_keys:
                    continue
                seen_keys.add(key)
                merged_sources.append(item)
                if len(merged_sources) >= 3:
                    break
            if len(merged_sources) >= 3:
                break
        if merged_sources or 'source_evidence' in existing or 'source_evidence' in incoming:
            existing['source_evidence'] = merged_sources[:3]

    @staticmethod
    def _build_approved_outcome_catalog(codes, approved_by_code):
        """Assign stable outcome_id values (PI1..PIn) to teacher-approved outcomes."""
        catalog_by_code = {}
        outcome_by_id = {}
        counter = 1
        for code in codes:
            outcomes = (approved_by_code or {}).get(code) or []
            if not outcomes:
                continue
            entries = []
            for outcome in outcomes:
                outcome_id = f'PI{counter}'
                counter += 1
                entries.append({
                    'outcome_id': outcome_id,
                    'performance_indicator': outcome,
                })
                outcome_by_id[outcome_id] = {
                    'outcome_id': outcome_id,
                    'indicator_code': code,
                    'performance_indicator': outcome,
                }
            catalog_by_code[code] = entries
        return catalog_by_code, outcome_by_id

    @staticmethod
    def _sanitize_weekly_text(node):
        """Clean mechanical style noise (em dashes, parenthetical duplicates) across any weekly-plan payload while preserving verbatim source_evidence."""
        if not isinstance(node, (dict, list)):
            return

        def clean_string(text):
            cleaned = re.sub(r'\s*\u2014\s*', ' - ', text)
            cleaned = re.sub(
                r'\b([A-Za-z0-9_]+)\s*\(\s*\1\s*\)',
                r'\1',
                cleaned,
                flags=re.IGNORECASE,
            )
            return cleaned

        def walk(current, *, inside_source_evidence=False):
            if isinstance(current, dict):
                for key, value in list(current.items()):
                    if key == 'source_evidence':
                        continue
                    if isinstance(value, str):
                        current[key] = clean_string(value)
                    else:
                        walk(value, inside_source_evidence=inside_source_evidence)
            elif isinstance(current, list) and not inside_source_evidence:
                for index, value in enumerate(current):
                    if isinstance(value, str):
                        current[index] = clean_string(value)
                    else:
                        walk(value, inside_source_evidence=inside_source_evidence)

        walk(node)

    @classmethod
    def _sanitize_weekly_outline_text(cls, outline):
        """Clean mechanical style noise in AI outline text without weakening semantic guards."""
        if not isinstance(outline, dict):
            return

        cls._sanitize_weekly_text(outline)
        lessons = outline.get('lessons')
        if isinstance(lessons, list) and lessons:
            rationale = outline.get('sequence_rationale')
            if not isinstance(rationale, str) or len(rationale.strip()) < 20:
                count = len(lessons)
                noun = 'lesson' if count == 1 else 'lessons'
                outline['sequence_rationale'] = (
                    f'This {count}-{noun} sequence distributes the selected indicators '
                    'and learning outcomes for guided practice and assessment.'
                )

    @staticmethod
    def _outcome_body_tokens(text):
        normalized = ' '.join(re.findall(r'[^\W_]+', str(text or '').casefold(), re.UNICODE))
        body = re.sub(r'^learners can\s+', '', normalized)
        body = GHANAIAN_LANGUAGE_STARTER_PREFIX_RE.sub('', body)
        stop_words = (
            _OUTCOME_COMPARISON_STOP_WORDS | GHANAIAN_LANGUAGE_OUTCOME_STOP_WORDS
            if GHANAIAN_LANGUAGE_STARTER_PREFIX_RE.match(normalized)
            else _OUTCOME_COMPARISON_STOP_WORDS
        )
        return [
            token for token in body.split()
            if token not in stop_words
        ]

    @staticmethod
    def _resolve_outline_approved_outcomes(outline, approved_by_code, outcome_by_id):
        """Resolve outcome_id and slightly paraphrased outcomes back to canonical approved text."""
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list):
            return
        approved_by_code = approved_by_code or {}
        outcome_by_id = outcome_by_id or {}
        exact_lookup = {
            (code, outcome.strip().rstrip('.!?').casefold()): outcome
            for code, outcomes in approved_by_code.items()
            for outcome in outcomes
            if isinstance(outcome, str) and outcome.strip()
        }

        for lesson in outline['lessons']:
            if not isinstance(lesson, dict):
                continue
            coverage = lesson.get('indicator_coverage')
            if not isinstance(coverage, list):
                continue
            lesson_codes = lesson.get('indicator_codes')
            for item in coverage:
                if not isinstance(item, dict):
                    continue
                raw_oid = item.pop('outcome_id', None)
                canonical = None
                if isinstance(raw_oid, str):
                    canonical = outcome_by_id.get(raw_oid.strip().upper())
                if canonical is not None:
                    canonical_code = canonical['indicator_code']
                    item['indicator_code'] = canonical_code
                    item['performance_indicator'] = canonical['performance_indicator']
                    if (
                        isinstance(lesson_codes, list)
                        and canonical_code not in lesson_codes
                    ):
                        lesson_codes.append(canonical_code)
                    continue

                code = item.get('indicator_code')
                raw_outcome = item.get('performance_indicator')
                if not isinstance(code, str) or code not in approved_by_code:
                    continue
                if not isinstance(raw_outcome, str) or not raw_outcome.strip():
                    continue
                norm_key = raw_outcome.strip().rstrip('.!?').casefold()
                exact = exact_lookup.get((code, norm_key))
                if exact is not None:
                    item['performance_indicator'] = exact
                    continue

                candidates = approved_by_code[code]
                if not candidates:
                    continue
                raw_tokens = WeeklyPlanMixin._outcome_body_tokens(raw_outcome)
                raw_set = set(raw_tokens)
                raw_joined = ' '.join(raw_tokens)
                scored = []
                for candidate in candidates:
                    cand_tokens = WeeklyPlanMixin._outcome_body_tokens(candidate)
                    cand_set = set(cand_tokens)
                    cand_joined = ' '.join(cand_tokens)
                    jaccard = (
                        len(raw_set & cand_set) / len(raw_set | cand_set)
                        if (raw_set or cand_set) else 0.0
                    )
                    seq_ratio = SequenceMatcher(None, raw_joined, cand_joined).ratio()
                    scored.append((max(jaccard, seq_ratio), candidate))
                scored.sort(key=lambda pair: pair[0], reverse=True)
                best_score, best_candidate = scored[0]
                second_score = scored[1][0] if len(scored) > 1 else 0.0
                if best_score >= 0.72 and (len(scored) == 1 or (best_score - second_score) >= 0.08):
                    item['performance_indicator'] = best_candidate

            synced = [
                item['performance_indicator']
                for item in coverage
                if isinstance(item, dict)
                and isinstance(item.get('performance_indicator'), str)
                and item['performance_indicator'].strip()
            ]
            if synced:
                lesson['performance_indicators'] = synced

    @staticmethod
    def _missing_weekly_approved_outcomes(outline, approved_by_code, outcome_by_id):
        """Return exact teacher-approved outcomes not yet mapped in the outline."""
        del approved_by_code
        if not outcome_by_id:
            return []
        covered = set()
        lessons = outline.get('lessons') if isinstance(outline, dict) else None
        if isinstance(lessons, list):
            for lesson in lessons:
                if not isinstance(lesson, dict):
                    continue
                coverage = lesson.get('indicator_coverage')
                if not isinstance(coverage, list):
                    continue
                for item in coverage:
                    if not isinstance(item, dict):
                        continue
                    code = item.get('indicator_code')
                    outcome = item.get('performance_indicator')
                    if isinstance(code, str) and isinstance(outcome, str) and outcome.strip():
                        covered.add((code, outcome.strip().rstrip('.!?').casefold()))
        return [
            dict(entry)
            for entry in outcome_by_id.values()
            if (entry['indicator_code'], entry['performance_indicator'].strip().rstrip('.!?').casefold()) not in covered
        ]

    @staticmethod
    def _reconcile_missing_approved_outcomes(
        outline,
        codes,
        approved_by_code,
        outcome_by_id,
        *,
        expected_count=None,
        indicator_source_materials_by_code=None,
    ):
        """Place remaining missing approved outcomes into valid outline lessons for teacher review."""
        if not approved_by_code or not outcome_by_id:
            return 0
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list) or not outline['lessons']:
            return 0
        lessons = outline['lessons']
        if expected_count is not None and len(lessons) != expected_count:
            return 0
        selected = set(codes)
        for lesson in lessons:
            if not isinstance(lesson, dict):
                return 0
            lesson_codes = lesson.get('indicator_codes')
            if (
                not isinstance(lesson_codes, list)
                or not lesson_codes
                or any(not isinstance(code, str) or code not in selected for code in lesson_codes)
            ):
                return 0
            if not isinstance(lesson.get('indicator_coverage'), list):
                return 0

        missing = WeeklyPlanMixin._missing_weekly_approved_outcomes(
            outline, approved_by_code, outcome_by_id,
        )
        if not missing:
            return 0

        current_total = sum(len(lesson['indicator_coverage']) for lesson in lessons)
        max_capacity = (expected_count if expected_count is not None else MAX_WEEKLY_LESSONS) * 4
        if current_total + len(missing) > max_capacity:
            return 0

        indicator_source_materials_by_code = indicator_source_materials_by_code or {}
        for entry in missing:
            code = entry['indicator_code']
            outcome_text = entry['performance_indicator']
            matching_lessons = [
                lesson for lesson in lessons
                if code in lesson['indicator_codes']
            ]
            underfull_matching = [
                lesson for lesson in matching_lessons
                if len(lesson['indicator_coverage']) < 4
            ]
            if underfull_matching:
                target = min(underfull_matching, key=lambda lesson: len(lesson['indicator_coverage']))
            elif matching_lessons:
                target = min(matching_lessons, key=lambda lesson: len(lesson['indicator_coverage']))
            else:
                target = min(lessons, key=lambda lesson: len(lesson['indicator_coverage']))
                target['indicator_codes'].append(code)

            stripped_outcome = outcome_text.strip().rstrip('.!? ')
            is_english_starter = bool(re.match(r'^learners\s+can\s+', stripped_outcome, flags=re.IGNORECASE))
            if is_english_starter:
                clause = re.sub(r'^learners\s+can\s+', '', stripped_outcome, flags=re.IGNORECASE)
                if not clause:
                    clause = 'demonstrate the assigned outcome'
                teaching_ev = f'Guide learners through structured practice activities where they {clause}.'
                assessment_ev = f'Learners complete an individual written or oral task demonstrating they can {clause}.'
            else:
                teaching_ev = f'Structured guided practice aligned to: {stripped_outcome}.'
                assessment_ev = f'Individual written or oral assessment verifying: {stripped_outcome}.'
            source_note = (
                'No uploaded source excerpt was automatically matched; review and select relevant passages before approving.'
                if (indicator_source_materials_by_code.get(code) or {}).get('content') else ''
            )
            target['indicator_coverage'].append({
                'indicator_code': code,
                'performance_indicator': outcome_text,
                'teaching_evidence': teaching_ev,
                'assessment_evidence': assessment_ev,
                'source_evidence': [],
                'source_note': source_note,
            })
            if not isinstance(target.get('performance_indicators'), list):
                target['performance_indicators'] = []
            target['performance_indicators'].append(outcome_text)

        WeeklyPlanMixin._repartition_overfull_outline_lessons(
            outline, expected_count=expected_count,
        )
        return len(missing)

    @staticmethod
    def _apply_approved_weekly_indicators(lesson, approved_by_code):
        if not isinstance(lesson, dict):
            return
        approved_norm_by_code = {
            code: {
                outcome.strip().rstrip('.!?').casefold()
                for outcome in outcomes
                if isinstance(outcome, str) and outcome.strip()
            }
            for code, outcomes in (approved_by_code or {}).items()
            if isinstance(outcomes, list)
        }
        coverage = lesson.get('indicator_coverage')
        if isinstance(coverage, list):
            merged_coverage = []
            kept_texts_by_code = {}
            for item in coverage:
                if not isinstance(item, dict):
                    continue
                outcome = item.get('performance_indicator')
                if not isinstance(outcome, str) or not outcome.strip():
                    continue
                code = item.get('indicator_code')
                norm_key = outcome.strip().rstrip('.!?').casefold()

                match_index = None
                for idx, kept in enumerate(merged_coverage):
                    if kept.get('indicator_code') != code:
                        continue
                    kept_outcome = kept.get('performance_indicator', '')
                    if kept_outcome.strip().rstrip('.!?').casefold() == norm_key:
                        match_index = idx
                        break

                if match_index is None:
                    code_kept = kept_texts_by_code.get(code, [])
                    approved_norm_set = approved_norm_by_code.get(code, set())
                    if norm_key in approved_norm_set and code_kept:
                        code_kept = [
                            candidate for candidate in code_kept
                            if candidate.strip().rstrip('.!?').casefold() not in approved_norm_set
                        ]
                    if code_kept:
                        _, removed = deduplicate_performance_indicators(
                            [outcome], existing=code_kept,
                        )
                        if removed:
                            kept_match = removed[0]['kept_indicator']
                            match_index = next(
                                (
                                    idx for idx, kept in enumerate(merged_coverage)
                                    if kept.get('indicator_code') == code
                                    and kept.get('performance_indicator') == kept_match
                                ),
                                None,
                            )

                if match_index is not None:
                    WeeklyPlanMixin._merge_coverage_entries(merged_coverage[match_index], item)
                else:
                    cloned = dict(item)
                    if isinstance(cloned.get('source_evidence'), list):
                        cloned['source_evidence'] = list(cloned['source_evidence'])[:3]
                    merged_coverage.append(cloned)
                    kept_texts_by_code.setdefault(code, []).append(outcome)

            if merged_coverage:
                lesson['indicator_coverage'] = merged_coverage
                lesson['performance_indicators'] = [
                    item['performance_indicator'] for item in merged_coverage
                ]
            return
        lesson_codes = lesson.get('indicator_codes')
        if not isinstance(lesson_codes, list):
            return

        approved = []
        has_unapproved_code = False
        for code in lesson_codes:
            outcomes = (
                (approved_by_code.get(code) or [])
                if isinstance(code, str) else []
            )
            if outcomes:
                approved.extend(item for item in outcomes if item not in approved)
            else:
                has_unapproved_code = True
        if not approved:
            return

        if has_unapproved_code:
            generated = lesson.get('performance_indicators')
            if isinstance(generated, list):
                approved.extend(item for item in generated if item not in approved)
        lesson['performance_indicators'] = approved

    @staticmethod
    def _repartition_overfull_outline_lessons(outline, expected_count=None):
        """Split or rebalance lessons that exceed the 4-outcome per-lesson cap."""
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list):
            return
        lessons = outline['lessons']
        max_per_lesson = 4

        def extract_items(lesson):
            if not isinstance(lesson, dict):
                return []
            outcomes = lesson.get('performance_indicators')
            coverage = lesson.get('indicator_coverage')
            if not isinstance(outcomes, list):
                return []
            if isinstance(coverage, list) and len(coverage) == len(outcomes):
                return list(zip(outcomes, coverage))
            return [(outcome, None) for outcome in outcomes]

        def apply_items(lesson, items, fallback_codes=None):
            lesson['performance_indicators'] = [outcome for outcome, _ in items]
            if items and all(cov is not None for _, cov in items):
                lesson['indicator_coverage'] = [cov for _, cov in items]
                codes = list(dict.fromkeys(
                    cov['indicator_code'] for _, cov in items
                    if isinstance(cov, dict) and isinstance(cov.get('indicator_code'), str)
                ))
                if codes:
                    lesson['indicator_codes'] = codes
            elif fallback_codes is not None:
                lesson['indicator_codes'] = list(fallback_codes)

        if expected_count is None:
            rebuilt = []
            for idx, lesson in enumerate(lessons):
                items = extract_items(lesson)
                if len(items) <= max_per_lesson:
                    rebuilt.append(lesson)
                    continue
                remaining_after = len(lessons) - 1 - idx
                max_chunks_here = MAX_WEEKLY_LESSONS - len(rebuilt) - remaining_after
                if max_chunks_here <= 1:
                    rebuilt.append(lesson)
                    continue
                chunks = [
                    items[i:i + max_per_lesson]
                    for i in range(0, len(items), max_per_lesson)
                ]
                if len(chunks) > max_chunks_here:
                    tail = [
                        item for chunk in chunks[max_chunks_here - 1:]
                        for item in chunk
                    ]
                    chunks = [*chunks[:max_chunks_here - 1], tail]
                base_title = str(lesson.get('title') or f'Lesson {idx + 1}').strip()
                fallback_codes = (
                    list(lesson.get('indicator_codes'))
                    if isinstance(lesson.get('indicator_codes'), list) else None
                )
                for part_idx, chunk in enumerate(chunks, start=1):
                    split_lesson = dict(lesson)
                    if len(chunks) > 1:
                        suffix = f' (Part {part_idx})'
                        split_lesson['title'] = f'{base_title[:160 - len(suffix)]}{suffix}'
                    apply_items(split_lesson, chunk, fallback_codes=fallback_codes)
                    rebuilt.append(split_lesson)
            outline['lessons'] = rebuilt
            lessons = rebuilt

        while True:
            overfull_idx = next(
                (i for i, lesson in enumerate(lessons) if len(extract_items(lesson)) > max_per_lesson),
                None,
            )
            underfull_idx = next(
                (i for i, lesson in enumerate(lessons) if len(extract_items(lesson)) < max_per_lesson),
                None,
            )
            if overfull_idx is None or underfull_idx is None:
                break
            src_lesson = lessons[overfull_idx]
            dst_lesson = lessons[underfull_idx]
            src_items = extract_items(src_lesson)
            dst_items = extract_items(dst_lesson)
            moved_outcome, moved_cov = src_items.pop()
            dst_items.append((moved_outcome, moved_cov))
            apply_items(src_lesson, src_items)
            if moved_cov is not None and isinstance(dst_lesson.get('indicator_coverage'), list):
                dst_lesson['performance_indicators'] = [o for o, _ in dst_items]
                dst_lesson['indicator_coverage'].append(moved_cov)
                moved_code = moved_cov.get('indicator_code')
                if isinstance(moved_code, str) and isinstance(dst_lesson.get('indicator_codes'), list):
                    if moved_code not in dst_lesson['indicator_codes']:
                        dst_lesson['indicator_codes'].append(moved_code)
            else:
                dst_lesson['performance_indicators'] = [o for o, _ in dst_items]

    @staticmethod
    def _apply_approved_weekly_indicators_to_outline(outline, approved_by_code):
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list):
            return
        for lesson in outline['lessons']:
            WeeklyPlanMixin._apply_approved_weekly_indicators(
                lesson, approved_by_code,
            )

    @staticmethod
    def _missing_weekly_outline_codes(outline, codes):
        lessons = outline.get('lessons') if isinstance(outline, dict) else None
        if not isinstance(lessons, list):
            return list(codes)
        covered = {
            code
            for lesson in lessons if isinstance(lesson, dict)
            for code in (
                lesson.get('indicator_codes')
                if isinstance(lesson.get('indicator_codes'), list) else []
            )
            if isinstance(code, str)
        }
        return [code for code in codes if code not in covered]

    def _weekly_ai_step(
        self,
        *,
        prompt,
        system_message,
        indicator_code,
        max_tokens=None,
        subject_name=None,
        language_variant=None,
    ):
        if not WEEKLY_GENERATION_LOCK.acquire(blocking=False):
            response = Response(
                {
                    'error': 'A weekly lesson-plan generation step is already running. Please retry shortly.',
                    'retryable': True,
                    'retry_after_seconds': WEEKLY_STEP_BUDGET_SECONDS,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
            response['Retry-After'] = str(WEEKLY_STEP_BUDGET_SECONDS)
            return None, response
        try:
            generated, error_msg, provider = self._weekly_ai_generate(
                prompt=prompt,
                system_message=system_message,
                temperature=0.2,
                max_tokens=max_tokens,
                budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                subject_name=subject_name,
                language_variant=language_variant,
            )
        except Exception:
            logger.exception(
                'Weekly lesson-plan generation step raised an exception for %s.',
                indicator_code,
            )
            return None, Response(
                {'error': 'This weekly-plan step failed. Your completed steps are saved; retry this step.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        finally:
            WEEKLY_GENERATION_LOCK.release()
        if not isinstance(generated, dict):
            logger.warning(
                'Weekly lesson-plan generation step failed for %s: %s',
                indicator_code, error_msg,
            )
            rate_limit_response = ai_rate_limit_response(error_msg)
            if rate_limit_response is not None:
                return None, rate_limit_response
            return None, Response(
                {'error': 'The AI service could not complete this weekly-plan step. Retry this step.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return (generated, provider), None

    @staticmethod
    def _weekly_minutes(value):
        if isinstance(value, bool):
            return None
        if isinstance(value, int):
            return value
        if isinstance(value, float):
            if not math.isfinite(value):
                return None
            rounded = int(round(value))
            return rounded if rounded >= 1 else None
        raw = str(value or '').strip()
        if not raw:
            return None
        match = re.fullmatch(
            r'(\d+(?:\.\d+)?)\s*(?:[-–]\s*\d+(?:\.\d+)?)?\s*(?:mins?|minutes?)?\.?',
            raw,
            re.I,
        )
        if not match:
            return None
        parsed = int(round(float(match.group(1))))
        return parsed if parsed >= 1 else None

    @classmethod
    def _coerce_text_list_items(cls, raw, *, dict_keys=('question', 'prompt', 'task', 'text', 'description', 'name', 'item', 'material')):
        """Coerce flexible AI list/string/dict shapes into a clean list of non-empty strings."""
        if raw is None:
            return None
        if isinstance(raw, str):
            text = raw.strip()
            if not text:
                return []
            lines = [
                re.sub(r'^\s*(?:[-*•]|\d+[.)])\s+', '', line).strip()
                for line in text.splitlines()
                if line.strip()
            ]
            return [line for line in lines if line] or [text]
        if isinstance(raw, list):
            items = []
            for entry in raw:
                if isinstance(entry, str) and entry.strip():
                    items.append(entry.strip())
                elif isinstance(entry, dict):
                    for key in dict_keys:
                        val = entry.get(key)
                        if isinstance(val, str) and val.strip():
                            items.append(val.strip())
                            break
            return items
        return None

    @classmethod
    def _coerce_weekly_lesson_fields(cls, lesson, index, *, language_variant=''):
        """Normalize common benign AI shape drifts before missing-phase checks so created phases are not silently rejected."""
        if not isinstance(lesson, dict):
            return lesson
        updated = dict(lesson)

        # Normalize teaching_learning_materials if string or list of dicts
        tlm_coerced = cls._coerce_text_list_items(
            updated.get('teaching_learning_materials'),
            dict_keys=('name', 'material', 'item', 'title', 'text', 'description'),
        )
        if tlm_coerced:
            updated['teaching_learning_materials'] = tlm_coerced[:12]

        raw_phases = updated.get('phases')
        if not isinstance(raw_phases, dict):
            return updated
        phases = dict(raw_phases)

        # Move top-level class_exercises into phases if absent
        if 'class_exercises' not in phases and updated.get('class_exercises') is not None:
            phases['class_exercises'] = updated['class_exercises']

        # Normalize class_exercises (accept dict items or multiline string)
        if phases.get('class_exercises') is not None:
            coerced_ex = cls._coerce_text_list_items(
                phases.get('class_exercises'),
                dict_keys=('question', 'prompt', 'exercise', 'task', 'text', 'description'),
            )
            if coerced_ex:
                phases['class_exercises'] = coerced_ex[:6]

        # Normalize phase_2_main_activities step competencies if returned as string/dicts
        main_steps = phases.get('phase_2_main_activities')
        if isinstance(main_steps, list):
            fixed_steps = []
            for step in main_steps:
                if isinstance(step, dict):
                    step_copy = dict(step)
                    raw_comp = step_copy.get('core_competencies_applied')
                    if isinstance(raw_comp, str):
                        step_copy['core_competencies_applied'] = [
                            part.strip() for part in re.split(r'[,;\n]+', raw_comp) if part.strip()
                        ][:8]
                    elif isinstance(raw_comp, list):
                        coerced_comp = cls._coerce_text_list_items(
                            raw_comp, dict_keys=('name', 'competency', 'title', 'text'),
                        )
                        step_copy['core_competencies_applied'] = (coerced_comp or [])[:8]
                    fixed_steps.append(step_copy)
                else:
                    fixed_steps.append(step)
            phases['phase_2_main_activities'] = fixed_steps

        # Normalize phase_3_reflection: coerce homework string/dicts and synthesize
        # localized fallback homework ONLY when reflection summary & questions exist.
        raw_reflection = phases.get('phase_3_reflection')
        if isinstance(raw_reflection, dict):
            reflection = dict(raw_reflection)
            coerced_hw = cls._coerce_text_list_items(
                reflection.get('homework_or_project'),
                dict_keys=('task', 'homework', 'prompt', 'question', 'text', 'description'),
            )
            if coerced_hw:
                reflection['homework_or_project'] = coerced_hw[:4]
            else:
                has_summary = isinstance(reflection.get('summary_plenary'), str) and bool(reflection['summary_plenary'].strip())
                raw_qs = reflection.get('formative_assessment_questions')
                has_questions = isinstance(raw_qs, list) and len(raw_qs) >= 2
                if has_summary and has_questions:
                    normalized_variant = normalize_ghanaian_language_variant(language_variant)
                    fallback_hw = _LOCALIZED_HOMEWORK_FALLBACKS.get(
                        normalized_variant,
                        "In your exercise book, write one key idea from today's lesson "
                        "and explain how you would apply it in a familiar situation.",
                    )
                    reflection['homework_or_project'] = [fallback_hw]
            phases['phase_3_reflection'] = reflection

        updated['phases'] = phases
        return updated

    @classmethod
    def _resolve_lesson_indicator_coverage(cls, lesson, selected_lesson):
        """Align lesson indicator_coverage to the approved outline so light AI paraphrasing or omitted source notes never cause HTTP 502."""
        if not isinstance(lesson, dict) or not isinstance(selected_lesson, dict):
            return
        approved_outcomes = list(selected_lesson.get('performance_indicators') or [])
        if approved_outcomes:
            lesson['performance_indicators'] = approved_outcomes
        approved_coverage = selected_lesson.get('indicator_coverage')
        if not isinstance(approved_coverage, list) or not approved_coverage:
            return

        raw_coverage = lesson.get('indicator_coverage')
        raw_list = [item for item in raw_coverage if isinstance(item, dict)] if isinstance(raw_coverage, list) else []

        def norm_key(text):
            return str(text or '').strip().rstrip('.!?').casefold()

        used_raw = set()
        rebuilt = []
        for idx, approved in enumerate(approved_coverage):
            if not isinstance(approved, dict):
                continue
            target_outcome = str(approved.get('performance_indicator') or '').strip()
            target_code = str(approved.get('indicator_code') or '').strip()
            target_norm = norm_key(target_outcome)
            target_tokens = set(cls._outcome_body_tokens(target_outcome))

            matched_idx = None
            # 1. Exact case-insensitive match
            for r_idx, cand in enumerate(raw_list):
                if r_idx in used_raw:
                    continue
                if norm_key(cand.get('performance_indicator')) == target_norm:
                    matched_idx = r_idx
                    break
            # 2. Token + SequenceMatcher fuzzy match
            if matched_idx is None:
                best_score = 0.0
                for r_idx, cand in enumerate(raw_list):
                    if r_idx in used_raw:
                        continue
                    cand_text = str(cand.get('performance_indicator') or '').strip()
                    if not cand_text:
                        continue
                    cand_tokens = set(cls._outcome_body_tokens(cand_text))
                    overlap = (
                        len(target_tokens & cand_tokens) / max(1, len(target_tokens | cand_tokens))
                        if (target_tokens or cand_tokens) else 0.0
                    )
                    seq = SequenceMatcher(None, target_norm, norm_key(cand_text)).ratio()
                    score = max(overlap, seq)
                    if score > best_score and score >= 0.45:
                        best_score = score
                        matched_idx = r_idx
            # 3. Positional fallback
            if matched_idx is None and idx < len(raw_list) and idx not in used_raw:
                matched_idx = idx
            elif matched_idx is None:
                for r_idx in range(len(raw_list)):
                    if r_idx not in used_raw:
                        matched_idx = r_idx
                        break

            matched = raw_list[matched_idx] if matched_idx is not None else {}
            if matched_idx is not None:
                used_raw.add(matched_idx)

            approved_sources = [
                {
                    **({'source_id': src['source_id']} if src.get('source_id') else {}),
                    'source_file': src.get('source_file', ''),
                    'excerpt': src.get('excerpt', ''),
                    'planned_use': src.get('planned_use', 'explain'),
                    'included': True,
                }
                for src in (approved.get('source_evidence') or [])
                if isinstance(src, dict) and src.get('included') is True
            ]
            raw_app = str(matched.get('source_application') or '').strip()
            if approved_sources and len(raw_app) < 12:
                teaching_ev = str(approved.get('teaching_evidence') or '').strip()
                raw_app = (
                    teaching_ev[:500]
                    if len(teaching_ev) >= 12
                    else 'Use the approved uploaded source excerpt to guide learner explanation and practice.'
                )
            approved_note = '' if approved_sources else str(approved.get('source_note') or '').strip()

            rebuilt.append({
                'indicator_code': target_code or str(matched.get('indicator_code') or '').strip(),
                'performance_indicator': target_outcome,
                'teaching_activity_index': matched.get('teaching_activity_index', 1),
                'assessment_type': matched.get('assessment_type', 'class_exercise'),
                'assessment_index': matched.get('assessment_index', 1),
                'assessment_evidence': matched.get('assessment_evidence', ''),
                'source_evidence': approved_sources,
                'source_application': raw_app[:500],
                'source_note': approved_note[:500],
            })

        if rebuilt:
            lesson['indicator_coverage'] = rebuilt

    @staticmethod
    def _weekly_text(value, field, *, required=True, max_length=4000):
        if isinstance(value, list):
            if any(not isinstance(item, str) for item in value):
                raise ValueError(f'{field} must contain only text items.')
            value = '\n'.join(item.strip() for item in value if item.strip())
        elif not isinstance(value, str):
            raise ValueError(f'{field} must be text.')
        cleaned = value.strip()
        if required and not cleaned:
            raise ValueError(f'{field} cannot be empty.')
        if len(cleaned) > max_length:
            raise ValueError(f'{field} exceeds the {max_length}-character limit.')
        return cleaned

    @staticmethod
    def _weekly_date_range(value):
        if value is None or value == '':
            return None
        if not isinstance(value, dict):
            raise ValueError('date_range must be an object with start and end dates.')
        start = value.get('start')
        end = value.get('end')
        if (
            not isinstance(start, str)
            or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', start)
            or not isinstance(end, str)
            or not re.fullmatch(r'\d{4}-\d{2}-\d{2}', end)
        ):
            raise ValueError('date_range start and end must be valid YYYY-MM-DD dates.')
        try:
            start_date = date.fromisoformat(start)
            end_date = date.fromisoformat(end)
        except ValueError as exc:
            raise ValueError('date_range contains an invalid calendar date.') from exc
        if end_date < start_date:
            raise ValueError('date_range end must be on or after its start.')
        return {'start': start, 'end': end}

    @staticmethod
    def _weekly_list(value, field, *, minimum=0, maximum=20, max_item_length=1000):
        if not isinstance(value, list) or len(value) < minimum or len(value) > maximum:
            raise ValueError(
                f'{field} must contain between {minimum} and {maximum} items.'
            )
        result = []
        for index, item in enumerate(value):
            if not isinstance(item, str) or not item.strip():
                raise ValueError(f'{field}[{index}] must be non-empty text.')
            item = item.strip()
            if len(item) > max_item_length:
                raise ValueError(f'{field}[{index}] is too long.')
            result.append(item)
        return result

    @classmethod
    def _weekly_assessment_questions(cls, value, field, *, minimum=0, maximum=20):
        if not isinstance(value, list) or len(value) < minimum or len(value) > maximum:
            raise ValueError(
                f'{field} must contain between {minimum} and {maximum} items.'
            )

        result = []
        for index, item in enumerate(value):
            if isinstance(item, dict):
                item = item.get('question', item.get('prompt'))
            if not isinstance(item, str) or not item.strip():
                raise ValueError(f'{field}[{index}] must be non-empty text.')
            item = item.strip()
            if len(item) > 1000:
                raise ValueError(f'{field}[{index}] is too long.')
            result.append(item)
        return result

    @classmethod
    def _normalize_phase_retry_payload(cls, generated, phase_name):
        if not isinstance(generated, dict):
            return None

        phase_keys = {
            'phase_1_starter': {'phase_1_starter'},
            'phase_2_main_activities': {
                'phase_2_main_activities',
                'detailed_student_notes',
                'class_exercises',
            },
            'phase_3_reflection': {'phase_3_reflection'},
        }.get(phase_name)
        if not phase_keys:
            return None

        phase_data = generated.get('phase')
        if not isinstance(phase_data, dict) and phase_keys.issubset(generated):
            phase_data = generated

        if not isinstance(phase_data, dict):
            return None

        if phase_name == 'phase_2_main_activities':
            # Some OpenRouter responses wrap only the named phase in `phase`
            # and leave the companion notes/exercises beside that wrapper.
            # Merge those siblings before interpreting nested phase shapes.
            phase_data = {
                **{key: value for key, value in generated.items() if key != 'phase'},
                **phase_data,
            }
            if phase_name in phase_data and isinstance(phase_data[phase_name], dict):
                inner = phase_data[phase_name]
                if 'phase_2_main_activities' in inner:
                    phase_data = {
                        **{key: value for key, value in phase_data.items() if key != phase_name},
                        **inner,
                    }

            if (
                'class_exercises' not in phase_data
                and isinstance(phase_data.get('detailed_student_notes'), dict)
                and isinstance(phase_data['detailed_student_notes'].get('class_exercises'), list)
            ):
                phase_data = dict(phase_data)
                nested_notes = dict(phase_data['detailed_student_notes'])
                phase_data['class_exercises'] = nested_notes.pop('class_exercises', [])
                phase_data['detailed_student_notes'] = nested_notes

        elif phase_name in {'phase_1_starter', 'phase_3_reflection'}:
            if (
                phase_name in phase_data
                and isinstance(phase_data[phase_name], dict)
                and phase_name in phase_data[phase_name]
                and isinstance(phase_data[phase_name][phase_name], dict)
            ):
                phase_data = {phase_name: phase_data[phase_name][phase_name]}
            elif not phase_keys.issubset(phase_data):
                phase_data = {phase_name: phase_data}

        if not isinstance(phase_data, dict) or not phase_keys.issubset(phase_data):
            return None

        return phase_data

    def _normalise_weekly_lesson(
        self, lesson, index, selected_by_code, available_minutes,
        indicator_source_materials_by_code=None, source_passages_by_code=None,
        subject_name='', level_name='', offering=None, language_variant='',
    ):
        if not isinstance(lesson, dict):
            raise ValueError(f'Lesson {index + 1} must be an object.')
        self._validate_weekly_generated_text(lesson, path=f'Lesson {index + 1}')

        title = self._weekly_text(lesson.get('title'), f'Lesson {index + 1} title', max_length=160)
        focus = self._weekly_text(lesson.get('focus'), f'Lesson {index + 1} focus', max_length=500)
        codes = lesson.get('indicator_codes')
        if not isinstance(codes, list) or not codes:
            raise ValueError(f'Lesson {index + 1} must name at least one covered indicator.')
        if any(not isinstance(code, str) or code not in selected_by_code for code in codes):
            raise ValueError(f'Lesson {index + 1} refers to an indicator outside the selected scope.')
        codes = list(dict.fromkeys(codes))

        phases = lesson.get('phases')
        if not isinstance(phases, dict):
            raise ValueError(f'Lesson {index + 1} must include all three phases.')
        starter = phases.get('phase_1_starter')
        main_steps = phases.get('phase_2_main_activities')
        reflection = phases.get('phase_3_reflection')
        if not isinstance(starter, dict) or not isinstance(main_steps, list) or not main_steps:
            raise ValueError(f'Lesson {index + 1} has an incomplete Starter or Main phase.')
        if len(main_steps) > 5 or not all(isinstance(step, dict) for step in main_steps):
            raise ValueError(f'Lesson {index + 1} must have between one and five Main activities.')
        if not isinstance(reflection, dict):
            raise ValueError(f'Lesson {index + 1} has no Reflection phase.')

        starter_minutes = self._weekly_minutes(
            starter.get('duration_minutes', starter.get('duration')),
        )
        reflection_minutes = self._weekly_minutes(
            reflection.get('duration_minutes', reflection.get('duration')),
        )
        step_minutes = [
            self._weekly_minutes(step.get('duration_minutes', step.get('duration')))
            for step in main_steps
        ]
        durations = [starter_minutes, *step_minutes, reflection_minutes]
        if any(minutes is None or minutes < 1 for minutes in durations):
            raise ValueError(f'Lesson {index + 1} has invalid phase or activity durations.')

        planned_minutes = sum(durations)
        duration_adjustment = 0
        # AI drafts sometimes miss the exact slot total by a few minutes even
        # when the lesson phases are complete. Fit small discrepancies into
        # the main activities automatically, so teachers do not have to retry
        # a sound lesson for a timing arithmetic error. Larger discrepancies
        # still need a new draft because changing them could distort pacing.
        adjustment_limit = max(5, int(available_minutes * 0.2))
        discrepancy = available_minutes - planned_minutes
        if planned_minutes > 0 and 0 < abs(discrepancy) <= adjustment_limit:
            if discrepancy > 0:
                # Add unallocated minutes to the longest activity, where
                # guided practice and feedback can use the extra time.
                target_index = max(range(len(main_steps)), key=lambda i: step_minutes[i])
                step_minutes[target_index] += discrepancy
            else:
                remaining = -discrepancy
                while remaining:
                    candidates = [i for i, minutes in enumerate(step_minutes) if minutes > 1]
                    if not candidates:
                        break
                    target_index = max(candidates, key=lambda i: step_minutes[i])
                    reduction = min(remaining, step_minutes[target_index] - 1)
                    step_minutes[target_index] -= reduction
                    remaining -= reduction
                if remaining:
                    raise ValueError(f'Lesson {index + 1} cannot fit its activities into the available time.')
            for step, minutes in zip(main_steps, step_minutes):
                step['duration_minutes'] = minutes
                step.pop('duration', None)
            planned_minutes = available_minutes
            duration_adjustment = discrepancy
        elif planned_minutes > 0 and planned_minutes != available_minutes:
            # Proportionally scale all phases so a complete lesson is not rejected
            # with HTTP 502 purely due to AI phase-minute arithmetic drift.
            min_edge = 5 if available_minutes >= 20 else 1
            scaled = [
                max(min_edge if pos in (0, len(durations) - 1) else 1, int(round((m / planned_minutes) * available_minutes)))
                for pos, m in enumerate(durations)
            ]
            diff = available_minutes - sum(scaled)
            while diff != 0:
                if diff > 0:
                    # Add remainder to longest main activity
                    best_main = max(range(1, len(scaled) - 1), key=lambda i: scaled[i])
                    scaled[best_main] += 1
                    diff -= 1
                else:
                    # Trim from longest slot above its floor
                    candidates = [
                        i for i, m in enumerate(scaled)
                        if m > (min_edge if i in (0, len(scaled) - 1) else 1)
                    ]
                    if not candidates:
                        candidates = [i for i, m in enumerate(scaled) if m > 1]
                    if not candidates:
                        break
                    best = max(candidates, key=lambda i: scaled[i])
                    scaled[best] -= 1
                    diff += 1
            if sum(scaled) == available_minutes:
                starter_minutes = scaled[0]
                step_minutes = scaled[1:-1]
                reflection_minutes = scaled[-1]
                for step, minutes in zip(main_steps, step_minutes):
                    step['duration_minutes'] = minutes
                    step.pop('duration', None)
                logger.info(
                    'Proportionally fitted Lesson %s phase durations from %s to %s mins.',
                    index + 1, planned_minutes, available_minutes,
                )
                duration_adjustment = available_minutes - planned_minutes
                planned_minutes = available_minutes
        if planned_minutes <= 0 or planned_minutes != available_minutes:
            raise ValueError(
                f'Lesson {index + 1} plans {planned_minutes} minutes, but only '
                f'{available_minutes} minutes are available.'
            )
        reported_minutes = lesson.get('planned_duration_minutes')
        if (
            duration_adjustment == 0
            and reported_minutes is not None
            and self._weekly_minutes(reported_minutes) != planned_minutes
        ):
            raise ValueError(f'Lesson {index + 1} planned duration does not match its phases.')

        starter_result = {
            'duration': f'{starter_minutes} mins',
            'teacher_activities': self._weekly_text(
                starter.get('teacher_activities'), f'Lesson {index + 1} Starter teacher activities'
            ),
            'learner_activities': self._weekly_text(
                starter.get('learner_activities'), f'Lesson {index + 1} Starter learner activities'
            ),
        }
        normalised_steps = []
        for step_index, step in enumerate(main_steps):
            normalised_steps.append({
                'step': f'Step {step_index + 1}',
                'title': self._weekly_text(
                    step.get('title'), f'Lesson {index + 1} Main activity {step_index + 1} title',
                    max_length=160,
                ),
                'duration': f'{step_minutes[step_index]} mins',
                'teacher_activities': self._weekly_text(
                    step.get('teacher_activities'),
                    f'Lesson {index + 1} Main activity {step_index + 1} teacher activities',
                ),
                'learner_activities': self._weekly_text(
                    step.get('learner_activities'),
                    f'Lesson {index + 1} Main activity {step_index + 1} learner activities',
                ),
                'core_competencies_applied': self._weekly_list(
                    step.get('core_competencies_applied', []),
                    f'Lesson {index + 1} Main activity {step_index + 1} competencies',
                    maximum=8,
                ),
            })

        questions = self._weekly_assessment_questions(
            reflection.get('formative_assessment_questions'),
            f'Lesson {index + 1} formative assessment questions',
            minimum=2,
            maximum=6,
        )
        exercises = self._weekly_list(
            phases.get('class_exercises'),
            f'Lesson {index + 1} class exercises',
            minimum=2,
            maximum=6,
        )
        homework = self._weekly_list(
            reflection.get('homework_or_project', []),
            f'Lesson {index + 1} homework or project',
            minimum=1,
            maximum=4,
        )
        reflection_result = {
            'duration': f'{reflection_minutes} mins',
            'summary_plenary': self._weekly_text(
                reflection.get('summary_plenary'),
                f'Lesson {index + 1} Reflection summary',
            ),
            'formative_assessment_questions': questions,
            'homework_or_project': homework,
        }

        notes = phases.get('detailed_student_notes')
        if not isinstance(notes, (str, dict)) or not notes:
            raise ValueError(f'Lesson {index + 1} must include learner-facing board notes.')
        materials = self._weekly_list(
            lesson.get('teaching_learning_materials'),
            f'Lesson {index + 1} teaching and learning materials',
            minimum=1,
            maximum=12,
        )
        try:
            performance_indicators = normalize_lesson_performance_indicators(
                lesson.get('performance_indicators'),
                maximum=4,
                subject_name=subject_name,
                language_variant=language_variant,
            )
        except ValueError as exc:
            raise ValueError(
                f'Lesson {index + 1} has an invalid performance indicator: {exc}'
            ) from exc

        raw_coverage = lesson.get('indicator_coverage')
        if not isinstance(raw_coverage, list) or len(raw_coverage) != len(performance_indicators):
            raise ValueError(
                f'Lesson {index + 1} must map every performance indicator to a teaching activity and assessment question.'
            )
        normalized_coverage = []
        indicator_source_materials_by_code = indicator_source_materials_by_code or {}
        source_passages_by_code = source_passages_by_code or {}
        for coverage_index, coverage in enumerate(raw_coverage):
            if not isinstance(coverage, dict):
                raise ValueError(f'Lesson {index + 1} coverage item {coverage_index + 1} must be an object.')
            code = coverage.get('indicator_code')
            outcome = coverage.get('performance_indicator')
            if not isinstance(code, str) or code not in codes:
                raise ValueError(f'Lesson {index + 1} coverage item {coverage_index + 1} must name an assigned official indicator.')
            normalized_outcome = next((
                item for item in performance_indicators
                if isinstance(outcome, str)
                and item.strip().rstrip('.!?').casefold() == outcome.strip().rstrip('.!?').casefold()
            ), None)
            if normalized_outcome is None:
                raise ValueError(f'Lesson {index + 1} coverage item {coverage_index + 1} must match a lesson performance indicator.')
            activity_index = coverage.get('teaching_activity_index')
            if isinstance(activity_index, bool) or not isinstance(activity_index, int):
                activity_index = 1
            activity_index = min(max(activity_index, 1), len(main_steps))
            assessment_type = coverage.get('assessment_type')
            assessment_index = coverage.get('assessment_index')
            if assessment_type not in {'class_exercise', 'formative_question'}:
                assessment_type = 'class_exercise' if exercises else 'formative_question'
            assessment_items = exercises if assessment_type == 'class_exercise' else questions
            if isinstance(assessment_index, bool) or not isinstance(assessment_index, int):
                assessment_index = 1
            assessment_index = min(max(assessment_index, 1), len(assessment_items))
            assessment_evidence = coverage.get('assessment_evidence')
            expected_assessment = assessment_items[assessment_index - 1]
            # The assessment index is the source of truth. Models often return
            # a lightly paraphrased duplicate in `assessment_evidence`; store
            # the exact referenced prompt instead of rejecting an otherwise
            # complete lesson for a redundant text mismatch.
            source_evidence = coverage.get('source_evidence', [])
            if not isinstance(source_evidence, list) or len(source_evidence) > 3:
                raise ValueError(f'Lesson {index + 1} source evidence must be a list of no more than three excerpts.')
            normalized_source_evidence = []
            for source_index, source_item in enumerate(source_evidence):
                if not isinstance(source_item, dict):
                    raise ValueError(f'Lesson {index + 1} source evidence item {source_index + 1} must be an object.')
                source_file = source_item.get('source_file')
                excerpt = source_item.get('excerpt')
                source_id = source_item.get('source_id')
                planned_use = _normalize_source_planned_use(
                    source_item.get('planned_use'),
                )
                passage = source_passages_by_code.get(code, {}).get(source_id) if isinstance(source_id, str) else None
                if passage:
                    source_file = passage['source_file']
                    excerpt = passage['excerpt']
                elif source_id:
                    raise ValueError(f'Lesson {index + 1} source evidence item {source_index + 1} cites an unknown source passage.')
                if not all(isinstance(value, str) and value for value in (source_file, excerpt)):
                    raise ValueError(f'Lesson {index + 1} source evidence item {source_index + 1} is incomplete.')
                if planned_use not in {'explain', 'example', 'practice', 'assessment'}:
                    raise ValueError(f'Lesson {index + 1} source evidence item {source_index + 1} has an unsupported use.')
                source_material = indicator_source_materials_by_code.get(code)
                if indicator_source_materials_by_code:
                    if not source_material:
                        raise ValueError(f'Lesson {index + 1} cites source material not uploaded for {code}.')
                    if source_file not in source_material.get('files', []):
                        raise ValueError(f'Lesson {index + 1} cites an unknown source file for {code}.')
                    min_excerpt_len = 10 if source_material.get('mode') == 'teacher_provided' else 20
                    if not min_excerpt_len <= len(excerpt.strip()) <= 1000:
                        raise ValueError(f'Lesson {index + 1} source excerpts must contain {min_excerpt_len} to 1,000 characters.')
                    if not _source_excerpt_matches(excerpt, source_material.get('content', '')):
                        raise ValueError(f'Lesson {index + 1} source excerpt does not match the uploaded text for {code}.')
                normalized_source_evidence.append({
                    **({'source_id': source_id} if source_id else {}),
                    'source_file': source_file,
                    'excerpt': excerpt,
                    'planned_use': planned_use,
                    'included': True,
                })
            source_application = coverage.get('source_application', '')
            if not isinstance(source_application, str) or len(source_application) > 500:
                raise ValueError(f'Lesson {index + 1} source application must be text of at most 500 characters.')
            if normalized_source_evidence and len(source_application.strip()) < 12:
                raise ValueError(f'Lesson {index + 1} must explain how the uploaded source informs the learner task.')
            source_note = coverage.get('source_note', '')
            if not isinstance(source_note, str) or len(source_note) > 500:
                raise ValueError(f'Lesson {index + 1} source note must be text of at most 500 characters.')
            code_source = indicator_source_materials_by_code.get(code)
            has_code_source_text = bool(
                code_source
                and code_source.get('content')
                and (not source_passages_by_code or source_passages_by_code.get(code))
            )
            if has_code_source_text and not normalized_source_evidence and len(source_note.strip()) < 20:
                raise ValueError(f'Lesson {index + 1} must explain why no uploaded source excerpt supports {code}.')
            normalized_coverage.append({
                'indicator_code': code,
                'performance_indicator': normalized_outcome,
                'teaching_activity_index': activity_index,
                'assessment_type': assessment_type,
                'assessment_index': assessment_index,
                'assessment_evidence': expected_assessment,
                'source_evidence': normalized_source_evidence,
                'source_application': source_application.strip(),
                'source_note': source_note.strip(),
            })
        if len({item['performance_indicator'] for item in normalized_coverage}) != len(performance_indicators):
            raise ValueError(f'Lesson {index + 1} must provide one distinct coverage mapping for each performance indicator.')

        normalised_phases = {
            **phases,
            'phase_1_starter': starter_result,
            'phase_2_main_activities': normalised_steps,
            'class_exercises': exercises,
            'phase_3_reflection': reflection_result,
            'detailed_student_notes': normalise_note_blocks(notes),
        }
        lesson_items = [selected_by_code[code] for code in codes if code in selected_by_code]
        lesson_standards = list(dict.fromkeys(item.content_standard for item in lesson_items))
        raw_keywords = lesson.get('key_words')
        lesson_keywords = [
            kw.strip() for kw in (raw_keywords if isinstance(raw_keywords, list) else [])
            if isinstance(kw, str) and kw.strip()
        ]
        db_competencies = [
            comp
            for item in lesson_items
            for comp in (item.core_competencies or [])
        ]
        resolved_subject_name = subject_name
        resolved_level_name = level_name
        resolved_offering = offering
        if lesson_items:
            first_strand = getattr(
                getattr(lesson_items[0].content_standard, 'sub_strand', None),
                'strand',
                None,
            )
            if first_strand is not None:
                if not resolved_subject_name:
                    resolved_subject_name = getattr(getattr(first_strand, 'subject', None), 'name', '')
                if not resolved_level_name:
                    resolved_level_name = getattr(getattr(first_strand, 'level', None), 'name', '')
                if resolved_offering is None:
                    resolved_offering = getattr(first_strand, 'offering', None)
        resolved_competencies = resolve_lesson_core_competencies(
            ai_lesson_competencies=lesson.get('core_competencies'),
            phase2_steps=normalised_phases.get('phase_2_main_activities'),
            db_indicator_competencies=db_competencies,
            subject_name=resolved_subject_name,
            lesson_text=f"{title} {focus} {' '.join(performance_indicators)}",
        )
        lesson_reference = build_apa_curriculum_reference(
            resolved_subject_name,
            resolved_level_name,
            lesson_items,
            offering=resolved_offering,
            language_variant=language_variant,
        )

        return {
            'day_number': index + 1,
            'title': title,
            'focus': focus,
            'weekday': '',
            'duration': f'{planned_minutes} mins',
            'available_duration': f'{available_minutes} mins',
            'planned_duration_minutes': planned_minutes,
            'available_duration_minutes': available_minutes,
            'unallocated_minutes': available_minutes - planned_minutes,
            'duration_adjustment_minutes': duration_adjustment,
            'indicator_codes': codes,
            'official_indicators': [
                {
                    'code': item.code,
                    'description': item.description,
                    'source_page': getattr(item, 'source_page', '') or '',
                }
                for item in lesson_items
            ],
            'content_standards': [
                {'code': std.code, 'description': std.description}
                for std in lesson_standards
            ],
            'core_competencies': resolved_competencies,
            'reference': lesson_reference['formatted'],
            'reference_apa': lesson_reference,
            'key_words': lesson_keywords,
            'performance_indicators': performance_indicators,
            'indicator_coverage': normalized_coverage,
            'teaching_learning_materials': materials,
            'phases': normalised_phases,
            'differentiation': lesson.get('differentiation') or {},
        }

    def _weekly_missing_phases_with_reasons(self, lesson, index):
        phases = lesson.get('phases')
        phases = phases if isinstance(phases, dict) else {}
        missing = []
        reasons = {}

        try:
            starter = phases.get('phase_1_starter')
            if not isinstance(starter, dict):
                raise ValueError('Starter phase is missing.')
            minutes = self._weekly_minutes(
                starter.get('duration_minutes', starter.get('duration')),
            )
            if minutes is None or minutes < 1:
                raise ValueError('Starter duration is missing or invalid.')
            self._weekly_text(starter.get('teacher_activities'), f'Lesson {index + 1} Starter teacher activities')
            self._weekly_text(starter.get('learner_activities'), f'Lesson {index + 1} Starter learner activities')
        except ValueError as exc:
            missing.append('phase_1_starter')
            reasons['phase_1_starter'] = str(exc) or 'Starter phase is incomplete.'
            logger.warning('Weekly lesson %s phase_1_starter flagged missing: %s', index + 1, reasons['phase_1_starter'])

        try:
            steps = phases.get('phase_2_main_activities')
            if not isinstance(steps, list) or not 1 <= len(steps) <= 5:
                raise ValueError('Main activities must contain 1 to 5 steps.')
            for step_index, step in enumerate(steps):
                if not isinstance(step, dict):
                    raise ValueError(f'Main activity {step_index + 1} must be an object.')
                minutes = self._weekly_minutes(
                    step.get('duration_minutes', step.get('duration')),
                )
                if minutes is None or minutes < 1:
                    raise ValueError(f'Main activity {step_index + 1} duration is missing or invalid.')
                self._weekly_text(step.get('title'), f'Lesson {index + 1} Main activity {step_index + 1} title')
                self._weekly_text(step.get('teacher_activities'), f'Lesson {index + 1} Main activity teacher activities')
                self._weekly_text(step.get('learner_activities'), f'Lesson {index + 1} Main activity learner activities')
            notes = phases.get('detailed_student_notes')
            if not isinstance(notes, (str, dict)) or not notes:
                raise ValueError('Learner-facing board notes are missing.')
            self._weekly_list(
                phases.get('class_exercises'),
                f'Lesson {index + 1} class exercises',
                minimum=2,
                maximum=6,
            )
        except ValueError as exc:
            missing.append('phase_2_main_activities')
            reasons['phase_2_main_activities'] = str(exc) or 'Main activities phase is incomplete.'
            logger.warning('Weekly lesson %s phase_2_main_activities flagged missing: %s', index + 1, reasons['phase_2_main_activities'])

        try:
            reflection = phases.get('phase_3_reflection')
            if not isinstance(reflection, dict):
                raise ValueError('Reflection phase is missing.')
            minutes = self._weekly_minutes(
                reflection.get('duration_minutes', reflection.get('duration')),
            )
            if minutes is None or minutes < 1:
                raise ValueError('Reflection duration is missing or invalid.')
            self._weekly_text(reflection.get('summary_plenary'), f'Lesson {index + 1} Reflection summary')
            self._weekly_assessment_questions(
                reflection.get('formative_assessment_questions'),
                f'Lesson {index + 1} formative assessment questions',
                minimum=2,
                maximum=6,
            )
            self._weekly_list(
                reflection.get('homework_or_project'),
                f'Lesson {index + 1} compulsory homework',
                minimum=1,
                maximum=4,
            )
        except ValueError as exc:
            missing.append('phase_3_reflection')
            reasons['phase_3_reflection'] = str(exc) or 'Reflection phase is incomplete.'
            logger.warning('Weekly lesson %s phase_3_reflection flagged missing: %s', index + 1, reasons['phase_3_reflection'])
        return missing, reasons

    def _weekly_missing_phases(self, lesson, index):
        missing, _ = self._weekly_missing_phases_with_reasons(lesson, index)
        return missing

    def _validate_partial_weekly_lesson(
        self, lesson, index, selected_by_code, available_minutes,
        indicator_source_materials_by_code=None, source_passages_by_code=None,
        subject_name='', language_variant='',
    ):
        if not isinstance(lesson, dict):
            raise ValueError(f'Lesson {index + 1} must be an object.')
        lesson = self._coerce_weekly_lesson_fields(
            lesson, index, language_variant=language_variant,
        )
        self._validate_weekly_generated_text(lesson, path=f'Lesson {index + 1}')
        self._weekly_text(lesson.get('title'), f'Lesson {index + 1} title', max_length=160)
        self._weekly_text(lesson.get('focus'), f'Lesson {index + 1} focus', max_length=500)
        codes = lesson.get('indicator_codes')
        if (
            not isinstance(codes, list)
            or not codes
            or any(not isinstance(code, str) or code not in selected_by_code for code in codes)
        ):
            raise ValueError(f'Lesson {index + 1} must name only selected indicators.')
        self._weekly_list(
            lesson.get('teaching_learning_materials'),
            f'Lesson {index + 1} teaching and learning materials',
            minimum=1,
            maximum=12,
        )
        try:
            normalize_lesson_performance_indicators(
                lesson.get('performance_indicators'),
                maximum=4,
                subject_name=subject_name,
                language_variant=language_variant,
            )
        except ValueError as exc:
            raise ValueError(
                f'Lesson {index + 1} has an invalid performance indicator: {exc}'
            ) from exc
        missing, reasons = self._weekly_missing_phases_with_reasons(lesson, index)
        if not missing:
            return self._normalise_weekly_lesson(
                lesson, index, selected_by_code, available_minutes,
                indicator_source_materials_by_code=indicator_source_materials_by_code,
                source_passages_by_code=source_passages_by_code,
                subject_name=subject_name,
                language_variant=language_variant,
            )
        return {**lesson, 'missing_phases': missing, 'missing_phase_reasons': reasons}

    def _generate_weekly_plan(
        self, request, primary_indicator, subject, level, strand, sub_strand,
        week_number, week_number_defaulted, duration_minutes, class_size,
        teacher_notes,
    ):
        raw_codes = request.data.get('indicator_codes')
        if not isinstance(raw_codes, list) or not raw_codes:
            return validation_error_response(
                "'indicator_codes' must be a non-empty list for a weekly plan.",
                source_field='nacca_indicators',
            )
        if len(raw_codes) > MAX_WEEKLY_INDICATORS:
            return validation_error_response(
                f'A weekly plan can include at most {MAX_WEEKLY_INDICATORS} indicators. Select a smaller scope.',
                source_field='nacca_indicators',
            )
        if week_number is not None and not 1 <= int(week_number) <= 53:
            clamped_week = min(53, max(1, int(week_number)))
            return validation_error_response(
                'Week number must be between 1 and 53.',
                source_field='schedule',
                field_context={'field': 'week_number'},
                suggested_fix={'kind': 'set_week_number', 'week_number': clamped_week, 'label': f'Set week to Week {clamped_week}'},
            )
        if any(not isinstance(code, str) or not code.strip() for code in raw_codes):
            return validation_error_response(
                'Every selected indicator code must be non-empty text.',
                source_field='nacca_indicators',
            )
        codes = list(dict.fromkeys(code.strip() for code in raw_codes))
        if len(codes) != len(raw_codes) or codes[0] != primary_indicator.code:
            return validation_error_response(
                'Indicator codes must be unique, with the primary indicator first.',
                source_field='nacca_indicators',
            )
        indicator_based_sequence = request.data.get('artifact_type') == 'indicator_based_lesson'
        if request.data.get('artifact_type') not in (None, 'indicator_based_lesson'):
            return validation_error_response(
                'Weekly lesson sequencing supports indicator-based lessons only when an artifact type is supplied.',
                source_field='material_type',
            )
        if indicator_based_sequence and request.data.get('exemplar_scope') != 'single':
            return validation_error_response(
                "Indicator-based lesson sequences require exemplar_scope 'single'; official exemplars remain supporting references.",
                source_field='teaching_time',
                field_context={'field': 'exemplar_scope'},
            )
        if indicator_based_sequence and len(codes) != 1:
            return validation_error_response(
                'Indicator-based lesson sequencing requires exactly one official curriculum indicator.',
                source_field='nacca_indicators',
            )
        if not 30 <= int(duration_minutes) <= 120:
            clamped_dur = min(120, max(30, int(duration_minutes)))
            return validation_error_response(
                'Available minutes per lesson must be between 30 and 120.',
                source_field='teaching_time',
                field_context={'field': 'duration_minutes'},
                suggested_fix={'kind': 'set_duration', 'duration_minutes': clamped_dur, 'label': f'Set duration to {clamped_dur} minutes'},
            )
        if not 5 <= int(class_size) <= 100:
            clamped_size = min(100, max(5, int(class_size)))
            return validation_error_response(
                'Class size must be between 5 and 100 learners.',
                source_field='class_details',
                field_context={'field': 'class_size'},
                suggested_fix={'kind': 'set_class_size', 'class_size': clamped_size, 'label': f'Set class size to {clamped_size} learners'},
            )
        if teacher_notes is not None and not isinstance(teacher_notes, str):
            return validation_error_response(
                'Teacher guidance must be text.',
                source_field='class_details',
                field_context={'field': 'teacher_notes'},
            )
        if len(teacher_notes or '') > MAX_WEEKLY_TEACHER_NOTES:
            return validation_error_response(
                f'Teacher guidance cannot exceed {MAX_WEEKLY_TEACHER_NOTES} characters.',
                source_field='class_details',
                field_context={'field': 'teacher_notes', 'max_length': MAX_WEEKLY_TEACHER_NOTES},
                suggested_fix={'kind': 'trim_teacher_notes', 'max_length': MAX_WEEKLY_TEACHER_NOTES, 'label': f'Trim guidance to {MAX_WEEKLY_TEACHER_NOTES} characters'},
            )

        try:
            term = self._weekly_text(
                request.data.get('term', ''), 'term', required=False, max_length=80,
            )
        except ValueError as exc:
            return validation_error_response(str(exc), source_field='schedule', field_context={'field': 'term'})
        try:
            class_stream = self._weekly_text(
                request.data.get('class_stream', ''), 'class_stream',
                required=False, max_length=80,
            )
        except ValueError as exc:
            return validation_error_response(str(exc), source_field='class_subject', field_context={'field': 'class_stream'})
        try:
            date_range = self._weekly_date_range(request.data.get('date_range'))
        except ValueError as exc:
            return validation_error_response(str(exc), source_field='schedule', field_context={'field': 'date_range'})

        lesson_count_mode = request.data.get('lesson_count_mode', 'ai_decide')
        if lesson_count_mode not in {'ai_decide', 'teacher_selected'}:
            return validation_error_response(
                "lesson_count_mode must be 'ai_decide' or 'teacher_selected'.",
                source_field='teaching_time',
                field_context={'field': 'lesson_count_mode'},
            )
        requested_lesson_count = None
        if lesson_count_mode == 'teacher_selected':
            raw_lesson_count = request.data.get('lesson_count')
            if isinstance(raw_lesson_count, bool) or not str(raw_lesson_count or '').isdigit():
                return validation_error_response(
                    'lesson_count must be a whole number from 1 to 5.',
                    source_field='teaching_time',
                    field_context={'field': 'lesson_count'},
                )
            requested_lesson_count = int(raw_lesson_count)
            if not 1 <= requested_lesson_count <= MAX_WEEKLY_LESSONS:
                return validation_error_response(
                    f'lesson_count must be between 1 and {MAX_WEEKLY_LESSONS}.',
                    source_field='teaching_time',
                    field_context={'field': 'lesson_count'},
                )
        try:
            supplied_days = request.data.get('teaching_days', [])
            supplied_days = [] if supplied_days is None else supplied_days
            requested_teaching_days = self._weekly_list(
                supplied_days,
                'teaching_days',
                maximum=5,
                max_item_length=12,
            )
        except ValueError as exc:
            return validation_error_response(
                str(exc),
                source_field='teaching_time',
                field_context={'field': 'teaching_days'},
            )
        valid_weekdays = ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday')
        if any(day not in valid_weekdays for day in requested_teaching_days):
            return validation_error_response(
                'teaching_days may contain only Monday through Friday.',
                source_field='teaching_time',
                field_context={'field': 'teaching_days'},
            )
        if len(set(requested_teaching_days)) != len(requested_teaching_days):
            return validation_error_response(
                'teaching_days must not contain duplicate weekdays.',
                source_field='teaching_time',
                field_context={'field': 'teaching_days'},
            )
        requested_teaching_days = [
            day for day in valid_weekdays if day in requested_teaching_days
        ]
        if (
            lesson_count_mode == 'teacher_selected'
            and requested_teaching_days
            and len(requested_teaching_days) != requested_lesson_count
        ):
            return validation_error_response(
                'When teaching_days are supplied, their count must match lesson_count.',
                source_field='teaching_time',
                field_context={'field': 'teaching_days'},
                suggested_fix={
                    'kind': 'set_lesson_count',
                    'lesson_count': len(requested_teaching_days),
                    'label': f'Match lesson count to {len(requested_teaching_days)} selected {"day" if len(requested_teaching_days) == 1 else "days"}',
                },
            )
        expected_lesson_count = requested_lesson_count
        if expected_lesson_count is None and requested_teaching_days:
            expected_lesson_count = len(requested_teaching_days)
        lesson_count_instruction = (
            f'Create exactly {expected_lesson_count} lessons.'
            if expected_lesson_count is not None
            else f'Return between 1 and {MAX_WEEKLY_LESSONS} lessons.'
        )

        indicators = list(
            CurriculumIndicator.objects.select_related(
                'content_standard__sub_strand__strand__subject',
                'content_standard__sub_strand__strand__level',
            ).filter(
                code__in=codes,
                content_standard__sub_strand_id=sub_strand.id,
                content_standard__sub_strand__strand__subject=subject,
                content_standard__sub_strand__strand__level=level,
            )
        )
        by_code = {item.code: item for item in indicators}
        if len(by_code) != len(codes) or primary_indicator.code not in by_code:
            return validation_error_response(
                'All selected indicators must belong to the selected subject, level, and sub-strand.',
                source_field='curriculum_area',
            )
        indicators = [by_code[code] for code in codes]

        indicator_source_materials_by_code = {}
        raw_indicator_sources = request.data.get('indicator_source_materials_by_code', {})
        if raw_indicator_sources is not None:
            if not isinstance(raw_indicator_sources, dict):
                return validation_error_response(
                    'Indicator source materials must be grouped by selected curriculum code.',
                    source_field='source_material',
                    field_context={'scope': 'indicator_upload'},
                )
            unknown_source_codes = [code for code in raw_indicator_sources if code not in codes]
            if unknown_source_codes:
                return validation_error_response(
                    'Uploaded source material must belong to a selected curriculum indicator.',
                    source_field='source_material',
                    field_context={'indicator_code': unknown_source_codes[0], 'scope': 'indicator_upload'},
                )
            total_source_characters = 0
            for code, raw_source in raw_indicator_sources.items():
                try:
                    item = by_code[code]
                    standard = item.content_standard
                    normalized_source = normalize_indicator_source_material(
                        raw_source,
                        expected_identity={
                            'subject': subject.name,
                            'level': level.name,
                            'strand_code': item.content_standard.sub_strand.strand.code,
                            'sub_strand_code': item.content_standard.sub_strand.code,
                            'content_standard_code': standard.code,
                            'indicator_code': item.code,
                        },
                        poetry_context=has_poetry_source_context(item.description, item.exemplars),
                    )
                except (AttributeError, TypeError, ValueError) as exc:
                    return validation_error_response(
                        f'Invalid uploaded source for {code}: {exc}',
                        source_field='source_material',
                        field_context={'indicator_code': code, 'scope': 'indicator_upload'},
                    )
                total_source_characters += len(normalized_source['content'])
                indicator_source_materials_by_code[code] = normalized_source
            if total_source_characters > MAX_WEEKLY_SOURCE_CONTEXT_CHARS:
                return validation_error_response(
                    (
                        'The selected extracted source text is too large to map safely '
                        f'({MAX_WEEKLY_SOURCE_CONTEXT_CHARS:,} characters maximum across the selected indicators). '
                        'Remove unrelated pages or upload a shorter source.'
                    ),
                    source_field='source_material',
                    field_context={'scope': 'indicator_upload'},
                )

        source_passages_by_code = {
            code: {
                passage['source_id']: passage
                for passage in build_indicator_source_passages(source_material)
            }
            for code, source_material in indicator_source_materials_by_code.items()
        }
        source_passages_context = {
            code: {
                'identity': source_material['identity'],
                'passages': list(source_passages_by_code.get(code, {}).values()),
            }
            for code, source_material in indicator_source_materials_by_code.items()
            if source_passages_by_code.get(code)
        }

        contexts = []
        for item in indicators:
            standard = item.content_standard
            sub_strand = standard.sub_strand
            exemplars = list(item.exemplars or [])
            entry = {
                'indicator_code': item.code,
                'indicator_description': item.description,
                'content_standard_code': standard.code,
                'content_standard_description': standard.description,
                'core_competencies': normalise_nacca_core_competencies(item.core_competencies or []),
                'subject_specific_practices': item.subject_specific_practices or [],
                'official_exemplars': exemplars,
                'nb_alerts': item.nb_alerts or [],
                'projects': item.projects or [],
            }
            if getattr(sub_strand, 'teaching_resources', None):
                entry['teaching_resources'] = list(sub_strand.teaching_resources)[:8]
            raw_los = getattr(sub_strand, 'learning_outcomes', None) or []
            compact_los = [
                f"{lo.get('code')}: {lo.get('description')}" if lo.get('code') else str(lo.get('description'))
                for lo in raw_los
                if isinstance(lo, dict) and str(lo.get('description') or '').strip()
            ][:4]
            if compact_los:
                entry['learning_outcomes'] = compact_los
            assess = item.assessment if isinstance(item.assessment, dict) else {}
            if assess.get('primary_depth_of_knowledge'):
                entry['primary_depth_of_knowledge'] = list(assess['primary_depth_of_knowledge'])
            compact_tasks = [
                {
                    'dok_level': str(t.get('dok_level') or '').strip(),
                    'prompt': str(t.get('prompt') or '').strip()[:240],
                }
                for t in (assess.get('tasks') or [])[:2]
                if isinstance(t, dict) and str(t.get('prompt') or '').strip()
            ]
            if compact_tasks:
                entry['sample_assessment_tasks'] = compact_tasks
            contexts.append(entry)
        context_json = json.dumps(contexts, ensure_ascii=False)
        selected_indicators_json = json.dumps(
            [
                {'code': item.code, 'description': item.description}
                for item in indicators
            ],
            ensure_ascii=False,
        )
        if len(context_json) > MAX_WEEKLY_CONTEXT_CHARS:
            return validation_error_response(
                (
                    'The selected curriculum scope is too large for one safe weekly '
                    'generation. Select fewer indicators and try again.'
                ),
                source_field='nacca_indicators',
            )

        language_variant = str(request.data.get('language_variant') or '').strip()
        normalized_language_variant = (
            normalize_ghanaian_language_variant(language_variant)
            if is_ghanaian_language_subject(subject.name) else None
        )

        approved_indicators_by_code = {}
        raw_indicators_by_code = request.data.get(
            'approved_performance_indicators_by_code',
        )
        if isinstance(raw_indicators_by_code, dict):
            for code, values in raw_indicators_by_code.items():
                if code not in codes or not isinstance(values, list) or not values:
                    continue
                try:
                    approved_indicators_by_code[code] = (
                        normalize_lesson_performance_indicators(
                            values,
                            minimum=1,
                            maximum=5,
                            subject_name=subject.name,
                            language_variant=language_variant,
                        )
                    )
                except ValueError as exc:
                    field_ctx, fix = build_pi_error_metadata(exc, indicator_code=code)
                    return validation_error_response(
                        f'Invalid approved performance indicators for {code}: {exc}',
                        source_field='performance_indicators',
                        error_code='invalid_performance_indicator',
                        field_context=field_ctx,
                        suggested_fix=fix,
                    )

        if (
            indicator_based_sequence
            and codes[0] not in approved_indicators_by_code
            and isinstance(request.data.get('approved_performance_indicators'), list)
        ):
            try:
                approved_indicators_by_code[codes[0]] = normalize_lesson_performance_indicators(
                    request.data['approved_performance_indicators'],
                    minimum=1,
                    maximum=5,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                field_ctx, fix = build_pi_error_metadata(exc, indicator_code=codes[0])
                return validation_error_response(
                    f'Approve 1 to 5 performance indicators before sequencing this lesson. {exc}',
                    source_field='performance_indicators',
                    error_code='invalid_performance_indicator',
                    field_context=field_ctx,
                    suggested_fix=fix,
                )
        if indicator_based_sequence and not approved_indicators_by_code.get(codes[0]):
            return validation_error_response(
                'Add at least one approved performance indicator before generating an indicator-based lesson sequence.',
                source_field='performance_indicators',
                field_context={'indicator_code': codes[0]},
            )

        raw_approved_indicators = request.data.get(
            'approved_performance_indicators',
            [],
        )
        if not isinstance(raw_approved_indicators, list):
            raw_approved_indicators = []
        approved_indicators = []
        if (
            len(codes) == 1
            and codes[0] not in approved_indicators_by_code
            and raw_approved_indicators
        ):
            try:
                approved_indicators = normalize_lesson_performance_indicators(
                    raw_approved_indicators,
                    minimum=1,
                    maximum=5,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                field_ctx, fix = build_pi_error_metadata(exc, indicator_code=codes[0])
                return validation_error_response(
                    f'Invalid approved performance indicators: {exc}',
                    source_field='performance_indicators',
                    error_code='invalid_performance_indicator',
                    field_context=field_ctx,
                    suggested_fix=fix,
                )
            approved_indicators_by_code[codes[0]] = approved_indicators
        elif approved_indicators_by_code:
            approved_indicators = [
                outcome
                for code in codes
                for outcome in approved_indicators_by_code.get(code, [])
            ]
        total_approved_outcomes = len({
            (code, outcome.strip().rstrip('.!?').casefold())
            for code, outcomes in approved_indicators_by_code.items()
            for outcome in outcomes
        })
        max_capacity = (
            expected_lesson_count * 4
            if expected_lesson_count is not None
            else MAX_WEEKLY_LESSONS * 4
        )
        if total_approved_outcomes > max_capacity:
            min_lessons = math.ceil(total_approved_outcomes / 4)
            if expected_lesson_count is not None:
                return validation_error_response(
                    (
                        f'The {total_approved_outcomes} approved performance indicators require at least '
                        f'{min_lessons} lessons (maximum 4 per lesson), but {expected_lesson_count} '
                        f'{"lesson was" if expected_lesson_count == 1 else "lessons were"} requested. '
                        'Increase the lesson count or reduce the approved indicators.'
                    ),
                    source_field='teaching_time',
                    error_code='weekly_lesson_capacity_exceeded',
                    recovery_target='lesson_setup',
                    field_context={'field': 'lesson_count', 'min_lessons': min_lessons},
                    secondary_field='performance_indicators',
                    suggested_fix=(
                        {
                            'kind': 'set_lesson_count',
                            'lesson_count': min_lessons,
                            'label': f'Switch to {min_lessons} lessons',
                        }
                        if min_lessons <= MAX_WEEKLY_LESSONS else None
                    ),
                )
            return validation_error_response(
                (
                    f'The {total_approved_outcomes} approved performance indicators exceed the weekly '
                    f'maximum of {max_capacity} outcomes across {MAX_WEEKLY_LESSONS} lessons. '
                    'Reduce the selected indicators or approved outcomes.'
                ),
                source_field='performance_indicators',
                error_code='weekly_lesson_capacity_exceeded',
                recovery_target='lesson_setup',
                secondary_field='nacca_indicators',
            )
        teacher_indicators_context = json.dumps(
            approved_indicators_by_code, ensure_ascii=False,
        )
        approved_catalog_by_code, approved_outcome_by_id = (
            self._build_approved_outcome_catalog(codes, approved_indicators_by_code)
        )
        outline_teacher_indicators_context = json.dumps(
            approved_catalog_by_code, ensure_ascii=False,
        )
        poetry_source_context = has_poetry_source_context(
            contexts,
            approved_indicators_by_code,
            approved_indicators,
            teacher_notes,
        )
        try:
            teacher_source_material = normalize_teacher_source_material(
                request.data.get('teacher_source_material'),
                poetry_context=poetry_source_context,
            )
        except ValueError as exc:
            source_fix = (
                {'kind': 'set_source_type_poem', 'label': 'Switch material type to Poem'}
                if poetry_source_context and 'poem' in str(exc).lower()
                else {'kind': 'skip_source_material', 'label': 'Skip source for now'}
            )
            return validation_error_response(
                str(exc),
                source_field='source_material',
                field_context={'scope': 'teacher_source'},
                suggested_fix=source_fix,
            )
        teacher_source_directive = build_teacher_source_directive(
            teacher_source_material,
        )
        per_indicator_material_directive = build_indicator_material_policy_directive(
            indicator_source_materials_by_code,
        )
        if per_indicator_material_directive:
            teacher_source_directive = (
                f'{teacher_source_directive}\n\n{per_indicator_material_directive}'
            )

        phase_language_requirement = build_ghanaian_language_phase_reminder(
            subject.name,
            language_variant,
        )
        step = request.data.get('weekly_plan_step')
        if isinstance(step, str) and step in {'outline', 'lesson', 'phase'}:
            outline = None
            if step in {'lesson', 'phase'}:
                try:
                    raw_outline = request.data.get('weekly_outline')
                    self._apply_approved_weekly_indicators_to_outline(
                        raw_outline, approved_indicators_by_code,
                    )
                    outline = self._validate_weekly_outline(
                        raw_outline, codes,
                        expected_count=expected_lesson_count,
                        indicator_descriptions={
                            code: by_code[code].description for code in codes
                        },
                        approved_performance_indicators_by_code=approved_indicators_by_code,
                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                        source_passages_by_code=source_passages_by_code,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )
                    lesson_index = int(request.data.get('lesson_index'))
                except (TypeError, ValueError) as exc:
                    return Response(
                        {'error': f'Invalid weekly lesson request: {exc}'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if not 0 <= lesson_index < len(outline['lessons']):
                    return Response(
                        {'error': 'The requested lesson is not in the weekly outline.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if step == 'phase':
                    phase_name = request.data.get('phase_name')
                    if phase_name not in {
                        'phase_1_starter',
                        'phase_2_main_activities',
                        'phase_3_reflection',
                    }:
                        return Response(
                            {'error': 'The requested lesson phase is not supported.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    current_lesson = request.data.get('weekly_lesson')
                    try:
                        if set(current_lesson.get('indicator_codes', [])) != set(
                            outline['lessons'][lesson_index]['indicator_codes']
                        ):
                            raise ValueError('The lesson does not match its approved indicator assignment.')
                        missing_phases = self._weekly_missing_phases(current_lesson, lesson_index)
                        if phase_name not in missing_phases:
                            raise ValueError('The requested phase is not missing.')
                    except (AttributeError, TypeError, ValueError) as exc:
                        return Response(
                            {'error': f'Invalid weekly phase retry request: {exc}'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

            if step == 'outline':
                step_system = render_prompt(
                    'weekly_plan/outline/instructions.txt',
                    {
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'OFFICIAL_CURRICULUM_CONTEXT': context_json,
                        'SELECTED_INDICATORS': selected_indicators_json,
                        'TEACHER_APPROVED_PERFORMANCE_INDICATORS': outline_teacher_indicators_context,
                        'INDICATOR_SOURCE_MATERIALS': json.dumps(
                            source_passages_context,
                            ensure_ascii=False,
                        ),
                        'LESSON_COUNT_INSTRUCTION': lesson_count_instruction,
                        'DURATION_MINUTES': duration_minutes,
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                            subject.name,
                            str(self.request.data.get('language_variant') or '').strip(),
                        ),
                    },
                )
                step_system = f'{step_system}\n\n{teacher_source_directive}'
                weekly_context = [
                    f'Term: {term}' if term else '',
                    f'Class/stream: {class_stream}' if class_stream else '',
                    f'Date range: {date_range["start"]} to {date_range["end"]}' if date_range else '',
                    f'Teaching days: {", ".join(requested_teaching_days)}' if requested_teaching_days else '',
                ]
                step_prompt = render_prompt(
                    'weekly_plan/outline/request.txt',
                    {
                        'WEEK_NUMBER': week_number,
                        'WEEKLY_CONTEXT': '; '.join((item for item in weekly_context if item)),
                        'DURATION_MINUTES': duration_minutes,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'SELECTED_INDICATORS': selected_indicators_json,
                    },
                )
                result, error_response = self._weekly_ai_step(
                    prompt=step_prompt,
                    system_message=step_system,
                    indicator_code=primary_indicator.code,
                    subject_name=subject.name,
                    language_variant=str(self.request.data.get('language_variant') or '').strip(),
                )
                if error_response:
                    return error_response
                generated, provider = result
                self._sanitize_weekly_outline_text(generated)
                self._resolve_outline_approved_outcomes(
                    generated, approved_indicators_by_code, approved_outcome_by_id,
                )
                self._apply_approved_weekly_indicators_to_outline(
                    generated, approved_indicators_by_code,
                )
                self._repartition_overfull_outline_lessons(
                    generated, expected_count=expected_lesson_count,
                )
                if normalized_language_variant:
                    self._repair_ghanaian_language_outline_indicators(
                        generated,
                        subject_name=subject.name,
                        language_variant=language_variant,
                        approved_by_code=approved_indicators_by_code,
                        budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                    )
                try:
                    clean_outline = self._validate_weekly_outline(
                        generated, codes, expected_count=expected_lesson_count,
                        indicator_descriptions={
                            code: by_code[code].description for code in codes
                        },
                        repair_generated_verbs=True,
                        approved_performance_indicators_by_code=approved_indicators_by_code,
                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                        source_passages_by_code=source_passages_by_code,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )
                except ValueError as exc:
                    missing_codes = self._missing_weekly_outline_codes(generated, codes)
                    missing_approved_outcomes = self._missing_weekly_approved_outcomes(
                        generated, approved_indicators_by_code, approved_outcome_by_id,
                    )

                    repair_system = render_prompt(
                        'weekly_plan/outline/repair_instructions.txt',
                        {
                            'SELECTED_INDICATORS': selected_indicators_json,
                            'MISSING_INDICATOR_CODES': json.dumps(missing_codes),
                            'MISSING_APPROVED_OUTCOMES': json.dumps(
                                missing_approved_outcomes, ensure_ascii=False,
                            ),
                            'TEACHER_APPROVED_PERFORMANCE_INDICATORS': outline_teacher_indicators_context,
                            'INDICATOR_SOURCE_MATERIALS': json.dumps(
                                source_passages_context,
                                ensure_ascii=False,
                            ),
                            'EXPECTED_LESSON_COUNT': (
                                f'Create exactly {expected_lesson_count} lessons.'
                                if expected_lesson_count is not None
                                else (
                                    f'Choose the fewest workable count between 1 and '
                                    f'{MAX_WEEKLY_LESSONS} lessons based on the performance-indicator workload.'
                                )
                            ),
                            'OUTLINE_VALIDATION_ERROR': str(exc),
                        },
                    )
                    repair_system = f'{repair_system}\n\n{teacher_source_directive}'
                    repair_prompt = render_prompt(
                        'weekly_plan/outline/repair_request.txt',
                        {
                            'ORIGINAL_OUTLINE': json.dumps(generated, ensure_ascii=False),
                            'SELECTED_INDICATORS': selected_indicators_json,
                            'MISSING_INDICATOR_CODES': json.dumps(missing_codes),
                            'MISSING_APPROVED_OUTCOMES': json.dumps(
                                missing_approved_outcomes, ensure_ascii=False,
                            ),
                            'OUTLINE_VALIDATION_ERROR': str(exc),
                            'INDICATOR_SOURCE_MATERIALS': json.dumps(
                                source_passages_context,
                                ensure_ascii=False,
                            ),
                        },
                    )
                    repaired_result, repair_error = self._weekly_ai_step(
                        prompt=repair_prompt,
                        system_message=repair_system,
                        indicator_code=primary_indicator.code,
                        subject_name=subject.name,
                        language_variant=str(self.request.data.get('language_variant') or '').strip(),
                    )
                    if repair_error:
                        return Response(
                            {
                                'error': (
                                    'The generated weekly outline failed coverage validation '
                                    'and automatic repair failed. Retry the outline step.'
                                ),
                                'error_code': 'weekly_outline_validation_failed',
                                'retryable': False,
                                'recovery_target': 'retry_outline',
                                'missing_indicator_codes': missing_codes,
                                'missing_approved_outcomes': missing_approved_outcomes,
                            },
                            status=status.HTTP_502_BAD_GATEWAY,
                        )
                    repaired_outline, provider = repaired_result
                    self._sanitize_weekly_outline_text(repaired_outline)
                    self._resolve_outline_approved_outcomes(
                        repaired_outline, approved_indicators_by_code, approved_outcome_by_id,
                    )
                    self._apply_approved_weekly_indicators_to_outline(
                        repaired_outline, approved_indicators_by_code,
                    )
                    self._repartition_overfull_outline_lessons(
                        repaired_outline, expected_count=expected_lesson_count,
                    )
                    if normalized_language_variant:
                        self._repair_ghanaian_language_outline_indicators(
                            repaired_outline,
                            subject_name=subject.name,
                            language_variant=language_variant,
                            approved_by_code=approved_indicators_by_code,
                            budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                        )
                    try:
                        clean_outline = self._validate_weekly_outline(
                            repaired_outline, codes,
                            expected_count=expected_lesson_count,
                            indicator_descriptions={
                                code: by_code[code].description for code in codes
                            },
                            repair_generated_verbs=True,
                            approved_performance_indicators_by_code=approved_indicators_by_code,
                            indicator_source_materials_by_code=indicator_source_materials_by_code,
                            source_passages_by_code=source_passages_by_code,
                            subject_name=subject.name,
                            language_variant=language_variant,
                        )
                    except ValueError as repair_exc:
                        source_mismatch = 'source excerpt does not match the uploaded text' in str(repair_exc)
                        clean_outline = None
                        if not source_mismatch:
                            reconciled_count = self._reconcile_missing_approved_outcomes(
                                repaired_outline,
                                codes,
                                approved_indicators_by_code,
                                approved_outcome_by_id,
                                expected_count=expected_lesson_count,
                                indicator_source_materials_by_code=indicator_source_materials_by_code,
                            )
                            if reconciled_count > 0:
                                try:
                                    clean_outline = self._validate_weekly_outline(
                                        repaired_outline, codes,
                                        expected_count=expected_lesson_count,
                                        indicator_descriptions={
                                            code: by_code[code].description for code in codes
                                        },
                                        repair_generated_verbs=True,
                                        approved_performance_indicators_by_code=approved_indicators_by_code,
                                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                                        source_passages_by_code=source_passages_by_code,
                                        subject_name=subject.name,
                                        language_variant=language_variant,
                                    )
                                    logger.info(
                                        'Reconciled %s missing teacher-approved weekly outline outcome(s) for %s.',
                                        reconciled_count, primary_indicator.code,
                                    )
                                except ValueError as reconciled_exc:
                                    repair_exc = reconciled_exc
                                    source_mismatch = 'source excerpt does not match the uploaded text' in str(repair_exc)

                        if clean_outline is None:
                            remaining_missing_codes = self._missing_weekly_outline_codes(
                                repaired_outline, codes,
                            )
                            remaining_missing_outcomes = self._missing_weekly_approved_outcomes(
                                repaired_outline, approved_indicators_by_code, approved_outcome_by_id,
                            )
                            reason = 'source_citation_mismatch' if source_mismatch else 'outline_validation_failed'
                            diagnostic = {
                                'reason': reason,
                                'error': str(repair_exc),
                                'missing_indicator_codes': remaining_missing_codes,
                                'missing_approved_outcomes': remaining_missing_outcomes,
                                'lessons': [
                                    {
                                        'title': lesson.get('title'),
                                        'source_evidence': [
                                            {
                                                'indicator_code': coverage.get('indicator_code'),
                                                'performance_indicator': coverage.get('performance_indicator'),
                                                'source_file': evidence.get('source_file'),
                                                'excerpt': evidence.get('excerpt'),
                                                'planned_use': evidence.get('planned_use'),
                                            }
                                            for coverage in lesson.get('indicator_coverage', [])
                                            if isinstance(coverage, dict)
                                            for evidence in coverage.get('source_evidence', [])
                                            if isinstance(evidence, dict)
                                        ],
                                    }
                                    for lesson in (repaired_outline.get('lessons', []) if isinstance(repaired_outline, dict) else [])
                                    if isinstance(lesson, dict)
                                ],
                            }
                            if settings.DEBUG:
                                logger.warning(
                                    'Rejected weekly outline (reason=%s): %s',
                                    reason,
                                    json.dumps(diagnostic, ensure_ascii=False),
                                )
                            return Response(
                                {
                                    'error': (
                                        (
                                            'The lesson outline quoted text that does not match the uploaded source '
                                            'after one repair. Your setup is saved. Review or re-extract the source '
                                            'material, then retry generation. '
                                        ) if source_mismatch else (
                                            'The AI-generated lesson outline did not pass validation after one repair. '
                                            'Your setup is saved. Retry the outline step. '
                                        )
                                    ) + f'Detail: {repair_exc}',
                                    'error_code': 'weekly_outline_validation_failed',
                                    'retryable': False,
                                    'recovery_target': 'source_material' if source_mismatch else 'retry_outline',
                                    **({'source_field': 'source_material', 'field_context': {'scope': 'indicator_upload'}} if source_mismatch else {}),
                                    **({'debug_source_diagnostic': diagnostic} if settings.DEBUG else {}),
                                    'missing_indicator_codes': remaining_missing_codes,
                                    'missing_approved_outcomes': remaining_missing_outcomes,
                                },
                                status=status.HTTP_502_BAD_GATEWAY,
                            )

                try:
                    for index, outline_lesson in enumerate(clean_outline['lessons']):
                        outline_lesson['official_indicators'] = [
                            {
                                'code': code,
                                'description': by_code[code].description,
                            }
                            for code in outline_lesson['indicator_codes']
                        ]
                        if requested_teaching_days:
                            outline_lesson['weekday'] = requested_teaching_days[index]
                except ValueError as exc:
                    return Response(
                        {
                            'error': (
                                'The lesson outline could not be completed after validation. '
                                'Your setup is saved. Retry the outline step. '
                                f'Detail: {exc}'
                            ),
                            'error_code': 'weekly_outline_validation_failed',
                            'retryable': False,
                            'recovery_target': 'retry_outline',
                        },
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                return Response({
                    'weekly_plan': True,
                    'weekly_plan_step': 'outline',
                    'weekly_outline': clean_outline,
                    '_provider': provider,
                })

            selected_lesson = outline['lessons'][lesson_index]
            lesson_contexts = [
                context for context in contexts
                if context['indicator_code'] in selected_lesson['indicator_codes']
            ]
            if step == 'phase':
                phase_name = request.data['phase_name']
                weekly_lesson = request.data['weekly_lesson']
                current_phases = weekly_lesson.get('phases')
                current_phases = current_phases if isinstance(current_phases, dict) else {}
                preserve_class_exercises = False
                if phase_name == 'phase_2_main_activities':
                    try:
                        self._weekly_list(
                            current_phases.get('class_exercises'),
                            f'Lesson {lesson_index + 1} class exercises',
                            minimum=2,
                            maximum=6,
                        )
                        preserve_class_exercises = True
                    except ValueError:
                        pass
                phase_instructions = {
                    'phase_1_starter': (
                        'Return phase_1_starter with duration_minutes, teacher_activities, '
                        'and learner_activities.'
                    ),
                    'phase_2_main_activities': (
                        'Return phase_2_main_activities (one to five complete activities), '
                        'and detailed_student_notes. Keep existing class_exercises unchanged.'
                        if preserve_class_exercises else
                        'Return phase_2_main_activities (one to five complete activities), '
                        'detailed_student_notes, and class_exercises (at least two).'
                    ),
                    'phase_3_reflection': (
                        'Return phase_3_reflection with duration_minutes, summary_plenary, '
                        'at least two formative_assessment_questions, and homework_or_project.'
                    ),
                }[phase_name]
                phase_system = render_prompt(
                    'weekly_plan/phase_retry/instructions.txt',
                    {
                        'PHASE_NAME': phase_name,
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                        'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                        'CURRENT_LESSON_CONTENT': json.dumps(weekly_lesson, ensure_ascii=False),
                        'DURATION_MINUTES': duration_minutes,
                        'REQUESTED_PHASE_JSON_SHAPE': json.dumps({
                            'phase': {
                                phase_name: (
                                    ({
                                        'phase_2_main_activities': [{
                                            'title': (
                                                f'<{normalized_language_variant} activity title>'
                                                if normalized_language_variant
                                                else 'A complete main activity title'
                                            ),
                                            'duration_minutes': 20,
                                            'teacher_activities': (
                                                f'<100% {normalized_language_variant} teacher instructions>'
                                                if normalized_language_variant
                                                else '1. State the first teacher action. 2. Demonstrate the next action.'
                                            ),
                                            'learner_activities': (
                                                f'<100% {normalized_language_variant} learner instructions>'
                                                if normalized_language_variant
                                                else '1. Learners complete the first task. 2. Learners share their work.'
                                            ),
                                            'core_competencies_applied': ['Communication and collaboration'],
                                        }],
                                        'detailed_student_notes': {
                                            'title': (
                                                f'<{normalized_language_variant} board notes title>'
                                                if normalized_language_variant
                                                else 'Key concepts and vocabulary'
                                            ),
                                            'sections': [{
                                                'heading': (
                                                    f'<{normalized_language_variant} heading>'
                                                    if normalized_language_variant
                                                    else 'Key ideas'
                                                ),
                                                'kind': 'bullets',
                                                'points': [
                                                    f'<100% {normalized_language_variant} learner-facing note>'
                                                    if normalized_language_variant
                                                    else 'Complete learner-facing point.'
                                                ],
                                            }],
                                        },
                                    } | ({} if preserve_class_exercises else {
                                        'class_exercises': [
                                            f'<100% {normalized_language_variant} exercise 1>'
                                            if normalized_language_variant
                                            else 'Complete, answerable learner-facing exercise one.',
                                            f'<100% {normalized_language_variant} exercise 2>'
                                            if normalized_language_variant
                                            else 'Complete, answerable learner-facing exercise two.',
                                        ],
                                    })) if phase_name == 'phase_2_main_activities' else (
                                        {
                                            'duration_minutes': 10,
                                            'teacher_activities': (
                                                f'<100% {normalized_language_variant} starter teacher instructions>'
                                                if normalized_language_variant
                                                else '1. Introduce the lesson hook. 2. Connect to prior knowledge.'
                                            ),
                                            'learner_activities': (
                                                f'<100% {normalized_language_variant} starter learner instructions>'
                                                if normalized_language_variant
                                                else '1. Learners respond to the warm-up prompt. 2. Learners share ideas in pairs.'
                                            ),
                                        } if phase_name == 'phase_1_starter' else {
                                            'duration_minutes': 10,
                                            'summary_plenary': (
                                                f'<100% {normalized_language_variant} plenary summary>'
                                                if normalized_language_variant
                                                else 'Learners summarize the key ideas and share one takeaway from today.'
                                            ),
                                            'formative_assessment_questions': [
                                                f'<100% {normalized_language_variant} assessment question 1>'
                                                if normalized_language_variant
                                                else 'Complete learner-facing formative question 1.',
                                                f'<100% {normalized_language_variant} assessment question 2>'
                                                if normalized_language_variant
                                                else 'Complete learner-facing formative question 2.',
                                            ],
                                            'homework_or_project': [
                                                f'<100% {normalized_language_variant} homework task>'
                                                if normalized_language_variant
                                                else 'Complete, age-appropriate take-home practice task.',
                                            ],
                                        }
                                    )
                                )
                            }
                        }, ensure_ascii=False),
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                            subject.name,
                            language_variant,
                            require_phases_in_target_language=True,
                        ),
                    },
                )
                phase_system = f'{phase_system}\n\n{teacher_source_directive}'
                phase_prompt = render_prompt(
                    'weekly_plan/phase_retry/request.txt',
                    {
                        'LESSON_NUMBER': lesson_index + 1,
                        'TOTAL_LESSONS': len(outline['lessons']),
                        'WEEK_NUMBER': week_number,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'PHASE_NAME': phase_name,
                        'PHASE_REQUIREMENTS': phase_instructions,
                        'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
                    },
                )
                phase_keys = {
                    'phase_1_starter': {'phase_1_starter'},
                    'phase_2_main_activities': {
                        'phase_2_main_activities',
                        'detailed_student_notes',
                        *(() if preserve_class_exercises else ('class_exercises',)),
                    },
                    'phase_3_reflection': {'phase_3_reflection'},
                }[phase_name]
                validation_error = None
                provider = None
                phase_data = None
                for attempt in range(2):
                    result, error_response = self._weekly_ai_step(
                        prompt=phase_prompt,
                        system_message=phase_system,
                        indicator_code=primary_indicator.code,
                        subject_name=subject.name,
                        language_variant=str(self.request.data.get('language_variant') or '').strip(),
                    )
                    if error_response:
                        return error_response
                    generated, provider = result
                    phase_data = self._normalize_phase_retry_payload(generated, phase_name)
                    if not phase_data or not phase_keys.issubset(phase_data):
                        validation_error = 'The AI returned an incomplete phase.'
                        continue
                    try:
                        updated_lesson = dict(weekly_lesson)
                        current_phases = updated_lesson.get('phases')
                        updated_phases = dict(current_phases) if isinstance(current_phases, dict) else {}
                        updated_phases.update({
                            key: phase_data[key]
                            for key in phase_keys
                            if key in phase_data
                        })
                        updated_lesson['phases'] = updated_phases
                        self._sanitize_weekly_text(updated_lesson)
                        self._resolve_lesson_indicator_coverage(updated_lesson, selected_lesson)
                        updated_lesson = self._validate_partial_weekly_lesson(
                            updated_lesson, lesson_index, by_code, int(duration_minutes),
                            indicator_source_materials_by_code=indicator_source_materials_by_code,
                            source_passages_by_code=source_passages_by_code,
                            subject_name=subject.name,
                            language_variant=normalized_language_variant or language_variant,
                        )
                        remaining_phases = updated_lesson.get('missing_phases', [])
                        if phase_name in remaining_phases:
                            raise ValueError('The returned phase did not pass validation.')
                        if normalized_language_variant:
                            leaking = find_english_leaks_in_phases(
                                updated_lesson.get('phases'),
                                subject.name,
                                language_variant,
                            )
                            if phase_name in leaking:
                                raise ValueError(
                                    f'{phase_name} must be written entirely in '
                                    f'{normalized_language_variant}, not English.'
                                )
                        validation_error = None
                        break
                    except (TypeError, ValueError) as exc:
                        validation_error = str(exc)
                        logger.warning(
                            'Lesson %s %s AI output failed validation on attempt %s: %s',
                            lesson_index + 1, phase_name, attempt + 1, exc,
                        )

                if validation_error or not phase_data:
                    logger.warning(
                        'Lesson %s %s remained invalid after automatic repair; diagnostic: %s',
                        lesson_index + 1, phase_name, validation_error,
                    )
                    return Response(
                        {
                            'error': 'The lesson could not be completed. Please try generating this phase again.',
                            'error_code': 'ai_output_invalid',
                            'retryable': True,
                        },
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                return Response({
                    'weekly_plan': True,
                    'weekly_plan_step': 'phase',
                    'lesson_index': lesson_index,
                    'phase_name': phase_name,
                    'lesson': updated_lesson,
                    '_provider': provider,
                })

            step_system = render_prompt(
                'weekly_plan/lesson/instructions.txt',
                {
                    'SUBJECT_NAME': subject.name,
                    'LEVEL_NAME': level.name,
                    'SUB_STRAND_NAME': sub_strand.name,
                    'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                    'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                    'DURATION_MINUTES': duration_minutes,
                    'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                        subject.name,
                        language_variant,
                        require_phases_in_target_language=True,
                    ),
                },
            )
            step_system = f'{step_system}\n\n{teacher_source_directive}'
            step_prompt = render_prompt(
                'weekly_plan/lesson/request_schema.txt',
                {
                    'LESSON_NUMBER': lesson_index + 1,
                    'TOTAL_LESSONS': len(outline['lessons']),
                    'WEEK_NUMBER': week_number,
                    'CLASS_SIZE': class_size,
                    'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                    'DURATION_MINUTES': duration_minutes,
                    'SELECTED_INDICATOR_CODES': json.dumps(selected_lesson['indicator_codes']),
                    'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
                },
            )
            result, error_response = self._weekly_ai_step(
                prompt=step_prompt,
                system_message=step_system,
                indicator_code=primary_indicator.code,
                subject_name=subject.name,
                language_variant=language_variant,
            )
            if error_response:
                return error_response
            generated, provider = result
            lesson = generated.get('lesson')
            if lesson is None and {
                'title', 'focus', 'indicator_codes',
            }.issubset(generated):
                lesson = generated
            if not isinstance(lesson, dict):
                return Response(
                    {'error': f'Lesson {lesson_index + 1} was not returned. Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            remaining_language_leaks = []
            if isinstance(lesson.get('phases'), dict):
                def _weekly_repair_caller(*, prompt, system_message, temperature=0.1, budget_seconds=None):
                    del temperature, budget_seconds
                    repair_result, repair_error_response = self._weekly_ai_step(
                        prompt=prompt,
                        system_message=system_message,
                        indicator_code=primary_indicator.code,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )
                    if repair_error_response:
                        return None, 'repair_failed', None
                    repaired_payload, repaired_provider = repair_result
                    return repaired_payload, None, repaired_provider

                repaired_phases, remaining_language_leaks = self._repair_ghanaian_language_phases(
                    lesson['phases'],
                    subject_name=subject.name,
                    language_variant=language_variant,
                    ai_caller=_weekly_repair_caller,
                    budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                )
                lesson['phases'] = repaired_phases
            lesson['performance_indicators'] = selected_lesson['performance_indicators']
            self._sanitize_weekly_text(lesson)
            self._resolve_lesson_indicator_coverage(lesson, selected_lesson)
            try:
                normalised = self._validate_partial_weekly_lesson(
                    lesson, lesson_index, by_code, int(duration_minutes),
                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                    source_passages_by_code=source_passages_by_code,
                    subject_name=subject.name,
                    language_variant=normalized_language_variant or language_variant,
                )
            except ValueError as exc:
                logger.warning(
                    'Lesson %s failed validation after generation: %s',
                    lesson_index + 1, exc,
                )
                return Response(
                    {'error': f'Lesson {lesson_index + 1} was incomplete: {exc} Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            if remaining_language_leaks:
                existing_missing = list(normalised.get('missing_phases') or [])
                for leak_phase in remaining_language_leaks:
                    if leak_phase not in existing_missing:
                        existing_missing.append(leak_phase)
                normalised['missing_phases'] = existing_missing
            if set(normalised['indicator_codes']) != set(selected_lesson['indicator_codes']):
                return Response(
                    {'error': f'Lesson {lesson_index + 1} did not match the approved indicator assignment. Retry this lesson.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            def source_signature(evidence, code):
                """Resolve stable passage IDs before comparing approved citations."""
                source_id = evidence.get('source_id')
                passage = (
                    source_passages_by_code.get(code, {}).get(source_id)
                    if isinstance(source_id, str) else None
                )
                source_file = passage.get('source_file') if passage else evidence.get('source_file')
                excerpt = passage.get('excerpt') if passage else evidence.get('excerpt')
                planned_use = evidence.get('planned_use')
                if not all(isinstance(value, str) and value for value in (source_file, excerpt, planned_use)):
                    return None
                return source_file, excerpt, planned_use

            if not normalised.get('missing_phases') and indicator_source_materials_by_code:
                expected_source_by_outcome = {
                    item['performance_indicator'].strip().rstrip('.!?').casefold(): {
                        signature
                        for evidence in item.get('source_evidence', [])
                        if evidence.get('included') is True
                        for signature in [source_signature(evidence, item['indicator_code'])]
                        if signature is not None
                    }
                    for item in selected_lesson.get('indicator_coverage', [])
                }
                actual_source_by_outcome = {
                    item['performance_indicator'].strip().rstrip('.!?').casefold(): {
                        signature
                        for evidence in item.get('source_evidence', [])
                        for signature in [source_signature(evidence, item['indicator_code'])]
                        if signature is not None
                    }
                    for item in normalised.get('indicator_coverage', [])
                }
                if actual_source_by_outcome != expected_source_by_outcome:
                    return Response(
                        {'error': f'Lesson {lesson_index + 1} did not preserve the approved source-to-performance-indicator mapping. Retry this lesson.'},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
                expected_source_notes = {
                    item['performance_indicator'].strip().rstrip('.!?').casefold(): item.get('source_note', '').strip()
                    for item in selected_lesson.get('indicator_coverage', [])
                    if not item.get('source_evidence')
                }
                actual_source_notes = {
                    item['performance_indicator'].strip().rstrip('.!?').casefold(): item.get('source_note', '').strip()
                    for item in normalised.get('indicator_coverage', [])
                    if not item.get('source_evidence')
                }
                if actual_source_notes != expected_source_notes:
                    return Response(
                        {'error': f'Lesson {lesson_index + 1} did not preserve the source relevance notes from its approved outline. Retry this lesson.'},
                        status=status.HTTP_502_BAD_GATEWAY,
                    )
            lesson = normalised
            lesson['title'] = selected_lesson['title']
            lesson['focus'] = selected_lesson['focus']
            lesson['performance_indicators'] = selected_lesson['performance_indicators']
            return Response({
                'weekly_plan': True,
                'weekly_plan_step': 'lesson',
                'lesson_index': lesson_index,
                'lesson': lesson,
                '_provider': provider,
            })

        if step == 'finalize':
            try:
                raw_outline = request.data.get('weekly_outline')
                self._apply_approved_weekly_indicators_to_outline(
                    raw_outline, approved_indicators_by_code,
                )
                outline = self._validate_weekly_outline(
                    raw_outline, codes,
                    expected_count=expected_lesson_count,
                    indicator_descriptions={
                        code: by_code[code].description for code in codes
                    },
                    approved_performance_indicators_by_code=approved_indicators_by_code,
                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                    source_passages_by_code=source_passages_by_code,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
                for index, outline_lesson in enumerate(outline['lessons']):
                    if requested_teaching_days:
                        outline_lesson['weekday'] = requested_teaching_days[index]
                raw_lessons = request.data.get('weekly_lessons')
                if not isinstance(raw_lessons, list) or len(raw_lessons) != len(outline['lessons']):
                    raise ValueError('Every outlined lesson must be completed before finalizing.')
                teaching_days = [
                    self._normalise_weekly_lesson(
                        lesson, index, by_code, int(duration_minutes),
                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                        source_passages_by_code=source_passages_by_code,
                        subject_name=subject.name,
                        level_name=level.name,
                        offering=getattr(strand, 'offering', None),
                        language_variant=normalized_language_variant or language_variant,
                    )
                    for index, lesson in enumerate(raw_lessons)
                ]
                for index, lesson in enumerate(teaching_days):
                    if set(lesson['indicator_codes']) != set(outline['lessons'][index]['indicator_codes']):
                        raise ValueError(f'Lesson {index + 1} does not match its approved indicator assignment.')
                    if (
                        raw_lessons[index].get('title') != outline['lessons'][index]['title']
                        or raw_lessons[index].get('focus') != outline['lessons'][index]['focus']
                        or raw_lessons[index].get('performance_indicators')
                        != outline['lessons'][index]['performance_indicators']
                    ):
                        raise ValueError(f'Lesson {index + 1} does not match the approved outline.')
                    def coverage_signature(item, *, approved_outline=False):
                        source_evidence = item.get('source_evidence', [])
                        if approved_outline:
                            source_evidence = [
                                evidence for evidence in source_evidence
                                if evidence.get('included') is True
                            ]
                        code = item['indicator_code']
                        normalized_sources = []
                        for evidence in source_evidence:
                            source_id = evidence.get('source_id')
                            passage = (
                                source_passages_by_code.get(code, {}).get(source_id)
                                if isinstance(source_id, str) else None
                            )
                            source_file = passage.get('source_file') if passage else evidence.get('source_file')
                            excerpt = passage.get('excerpt') if passage else evidence.get('excerpt')
                            normalized_sources.append((
                                source_file,
                                excerpt,
                                evidence.get('planned_use'),
                            ))
                        return (
                            code,
                            item['performance_indicator'].strip().rstrip('.!?').casefold(),
                            tuple(sorted(normalized_sources)),
                            item.get('source_note', '') if not normalized_sources else '',
                        )

                    expected_coverage = {
                        coverage_signature(item, approved_outline=True)
                        for item in outline['lessons'][index]['indicator_coverage']
                    }
                    actual_coverage = {
                        coverage_signature(item)
                        for item in lesson['indicator_coverage']
                    }
                    if actual_coverage != expected_coverage:
                        raise ValueError(f'Lesson {index + 1} coverage map does not match the approved performance-indicator assignments.')
                    if requested_teaching_days:
                        lesson['weekday'] = requested_teaching_days[index]
                generated = {
                    'title': outline['title'],
                    'sequence_rationale': outline['sequence_rationale'],
                    'lessons': raw_lessons,
                }
                provider = 'multi-step'
            except (TypeError, ValueError) as exc:
                return Response(
                    {'error': f'The weekly plan cannot be finalized: {exc}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif step not in (None, '', 'complete'):
            return Response(
                {'error': "weekly_plan_step must be 'outline', 'lesson', 'phase', or 'finalize'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        system_prompt = render_prompt(
            'weekly_plan/complete/instructions.txt',
            {
                'SUBJECT_NAME': subject.name,
                'LEVEL_NAME': level.name,
                'SUB_STRAND_NAME': sub_strand.name,
                'OFFICIAL_CURRICULUM_CONTEXT': json.dumps(contexts, ensure_ascii=False),
                'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
                'INDICATOR_SOURCE_MATERIALS': json.dumps(
                    indicator_source_materials_by_code, ensure_ascii=False,
                ),
                'LESSON_COUNT_INSTRUCTION': lesson_count_instruction,
                'DURATION_MINUTES': duration_minutes,
                'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                    subject.name,
                    language_variant,
                    require_phases_in_target_language=True,
                ),
            },
        )
        system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'
        user_prompt = render_prompt(
            'weekly_plan/complete/request_schema.txt',
            {
                'WEEK_NUMBER': week_number,
                'DURATION_MINUTES': duration_minutes,
                'CLASS_SIZE': class_size,
                'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                'TEACHER_APPROVED_PERFORMANCE_INDICATORS': teacher_indicators_context,
                'INDICATOR_SOURCE_MATERIALS': json.dumps(
                    indicator_source_materials_by_code, ensure_ascii=False,
                ),
                'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
            },
        )

        if step != 'finalize':
            if not WEEKLY_GENERATION_LOCK.acquire(blocking=False):
                response = Response(
                    {
                        'error': 'A weekly lesson plan is already being generated. Please retry shortly.',
                        'retryable': True,
                        'retry_after_seconds': WEEKLY_STEP_BUDGET_SECONDS,
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
                response['Retry-After'] = str(WEEKLY_STEP_BUDGET_SECONDS)
                return response
            try:
                generated, error_msg, provider = self._weekly_ai_generate(
                    prompt=user_prompt,
                    system_message=system_prompt,
                    temperature=0.2,
                    budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                    subject_name=subject.name,
                    language_variant=str(self.request.data.get('language_variant') or '').strip(),
                )
            except Exception:
                logger.exception(
                    'Weekly lesson-plan generation raised an exception for %s.',
                    primary_indicator.code,
                )
                return Response(
                    {'error': 'Weekly lesson-plan generation failed. Please try again.'},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
            finally:
                WEEKLY_GENERATION_LOCK.release()
            if not isinstance(generated, dict):
                logger.warning(
                    'Weekly lesson-plan generation failed for %s: %s',
                    primary_indicator.code, error_msg,
                )
                rate_limit_response = ai_rate_limit_response(error_msg)
                if rate_limit_response is not None:
                    return rate_limit_response
                return Response(
                    {'error': 'The AI service could not generate this weekly plan. Please try again.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if isinstance(generated.get('lessons'), list):
                self._sanitize_weekly_text(generated)
                generated['lessons'] = [
                    self._coerce_weekly_lesson_fields(
                        generated_lesson, idx,
                        language_variant=normalized_language_variant or language_variant,
                    )
                    for idx, generated_lesson in enumerate(generated['lessons'])
                ]
                if normalized_language_variant:
                    self._repair_ghanaian_language_outline_indicators(
                        generated,
                        subject_name=subject.name,
                        language_variant=language_variant,
                        approved_by_code=approved_indicators_by_code,
                        budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                    )
                    for generated_lesson in generated['lessons']:
                        if isinstance(generated_lesson, dict) and isinstance(generated_lesson.get('phases'), dict):
                            repaired_phases, _ = self._repair_ghanaian_language_phases(
                                generated_lesson['phases'],
                                subject_name=subject.name,
                                language_variant=language_variant,
                                budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                            )
                            generated_lesson['phases'] = repaired_phases

        try:
            self._validate_weekly_generated_text(generated, path='Weekly plan')
        except ValueError as exc:
            logger.warning('Rejected weekly lesson-plan text for %s: %s', primary_indicator.code, exc)
            return Response(
                {'error': f'The generated weekly plan failed a text safety check: {exc} Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        sequence_rationale = generated.get('sequence_rationale')
        if not isinstance(sequence_rationale, str) or len(sequence_rationale.strip()) < 20:
            return Response(
                {'error': 'The generated weekly plan did not explain why its lesson count can teach and assess the selected performance indicators. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        raw_lessons = generated.get('lessons')
        if not isinstance(raw_lessons, list) or not 1 <= len(raw_lessons) <= MAX_WEEKLY_LESSONS:
            return Response(
                {'error': f'The generated plan must contain between 1 and {MAX_WEEKLY_LESSONS} complete lessons. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        for lesson in raw_lessons:
            self._apply_approved_weekly_indicators(
                lesson, approved_indicators_by_code,
            )
        if expected_lesson_count is not None and len(raw_lessons) != expected_lesson_count:
            return Response(
                {'error': f'The generated weekly plan must contain exactly {expected_lesson_count} lessons. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        try:
            teaching_days = [
                self._normalise_weekly_lesson(
                    lesson, index, by_code, int(duration_minutes),
                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                    source_passages_by_code=source_passages_by_code,
                    subject_name=subject.name,
                    level_name=level.name,
                    offering=getattr(strand, 'offering', None),
                    language_variant=normalized_language_variant or language_variant,
                )
                for index, lesson in enumerate(raw_lessons)
            ]
            if requested_teaching_days:
                for index, lesson in enumerate(teaching_days):
                    lesson['weekday'] = requested_teaching_days[index]
        except ValueError as exc:
            logger.warning(
                'Rejected invalid weekly lesson-plan response for %s: %s',
                primary_indicator.code, exc,
            )
            return Response(
                {'error': f'The generated weekly plan was incomplete or invalid: {exc} Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        covered_codes = {
            code for lesson in teaching_days for code in lesson['indicator_codes']
        }
        missing_codes = [code for code in codes if code not in covered_codes]
        if missing_codes:
            return Response(
                {
                    'error': (
                        'The generated plan did not cover every selected indicator '
                        f'({", ".join(missing_codes)}). Please retry.'
                    ),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        covered_outcomes = {
            (
                item['indicator_code'],
                item['performance_indicator'].strip().rstrip('.!?').casefold(),
            )
            for lesson in teaching_days
            for item in lesson.get('indicator_coverage', [])
        }
        missing_outcomes = [
            (code, outcome)
            for code, outcomes in approved_indicators_by_code.items()
            for outcome in outcomes
            if (code, outcome.strip().rstrip('.!?').casefold()) not in covered_outcomes
        ]
        if missing_outcomes:
            return Response(
                {'error': 'The generated weekly plan did not map every teacher-approved performance indicator to a lesson activity and assessment. Please retry.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        unique_standards = list(dict.fromkeys(item.content_standard for item in indicators))
        teacher_name = ''
        school_name = ''
        if request.user.is_authenticated:
            teacher_name = request.user.get_full_name().strip() or request.user.get_username()
            school = getattr(request.user, 'school', None)
            school_name = getattr(school, 'name', '') if school else ''
        plan_reference = build_apa_curriculum_reference(
            subject.name,
            level.name,
            indicators,
            offering=getattr(strand, 'offering', None),
            language_variant=normalized_language_variant or language_variant,
        )
        plan_core_competencies = list(dict.fromkeys(
            competency
            for lesson in teaching_days
            for competency in normalise_nacca_core_competencies(lesson.get('core_competencies'))
        ))
        if not plan_core_competencies:
            plan_core_competencies = resolve_lesson_core_competencies(
                db_indicator_competencies=[
                    competency
                    for item in indicators
                    for competency in (item.core_competencies or [])
                ],
                subject_name=subject.name,
                lesson_text=sub_strand.name,
            )

        metadata = {
            'artifact_type': 'indicator_based_lesson' if indicator_based_sequence else 'weekly_lesson_plan',
            'subject': subject.name,
            **(
                {'language_variant': normalized_language_variant or language_variant}
                if is_ghanaian_language_subject(subject.name) and language_variant
                else {}
            ),
            'level': level.name,
            'teacher_name': teacher_name,
            'school_name': school_name,
            'term': term,
            'class_stream': class_stream,
            'date_range': date_range,
            'teaching_days': requested_teaching_days,
            'lesson_count_mode': lesson_count_mode,
            'requested_lesson_count': requested_lesson_count,
            'strand_code': strand.code,
            'strand_name': strand.name,
            'sub_strand_code': sub_strand.code,
            'sub_strand_name': sub_strand.name,
            'content_standard_code': unique_standards[0].code if len(unique_standards) == 1 else '',
            'content_standard_description': (
                unique_standards[0].description if len(unique_standards) == 1 else ''
            ),
            'content_standards': [
                {'code': standard.code, 'description': standard.description}
                for standard in unique_standards
            ],
            'indicator_code': primary_indicator.code,
            'indicator_description': primary_indicator.description,
            'indicator_codes': codes,
            'indicators': [
                {
                    'code': item.code,
                    'description': item.description,
                    'content_standard_code': item.content_standard.code,
                    'core_competencies': normalise_nacca_core_competencies(item.core_competencies or []),
                    'subject_specific_practices': item.subject_specific_practices or [],
                    'nb_alerts': item.nb_alerts or [],
                    'projects': item.projects or [],
                    'source_page': getattr(item, 'source_page', '') or '',
                }
                for item in indicators
            ],
            'core_competencies': plan_core_competencies,
            'reference': plan_reference['formatted'],
            'reference_apa': plan_reference,
            'subject_specific_practices': list(dict.fromkeys(
                practice
                for item in indicators
                for practice in (item.subject_specific_practices or [])
            )),
            'exemplars': [
                exemplar
                for item in indicators
                for exemplar in (item.exemplars or [])
            ],
        }
        plan = enforce_nacca_core_competencies({
            'doc_type': GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
            'artifact_type': 'indicator_based_lesson' if indicator_based_sequence else 'weekly_lesson_plan',
            'weekly_plan': True,
            'weekly_plan_status': 'complete',
            'curriculum_metadata': metadata,
            'lesson_overview': {
                'subject': subject.name,
                'level': level.name,
                'term': term,
                'class_stream': class_stream,
                'date_range': date_range,
                'week': int(week_number) if week_number is not None else '',
                'sequence_rationale': sequence_rationale.strip(),
                'topic': sub_strand.name,
                'duration': f'{int(duration_minutes)} mins available per lesson',
                'session_count': len(teaching_days),
                'total_lessons': len(teaching_days),
                'core_competencies': plan_core_competencies,
                'performance_indicators': list(dict.fromkeys(
                    pi
                    for lesson in teaching_days
                    for pi in (lesson.get('performance_indicators') or [])
                )),
                'teaching_learning_materials': list(dict.fromkeys(
                    material
                    for lesson in teaching_days
                    for material in lesson['teaching_learning_materials']
                )),
                'key_words': list(dict.fromkeys(
                    kw
                    for lesson in teaching_days
                    for kw in (lesson.get('key_words') or [])
                    if isinstance(kw, str) and kw.strip()
                )),
            },
            'phases': {},
            'teaching_days': teaching_days,
            'class_size': int(class_size),
            '_ai_generated': True,
            '_provider': provider,
            '_week_number_defaulted': week_number_defaulted,
        })
        plan['_teacher_source_material'] = teacher_source_material
        apply_teacher_source_material_to_plan(plan, teacher_source_material)
        apply_indicator_source_materials_to_plan(plan, indicator_source_materials_by_code)
        title = generated.get('title')
        if isinstance(title, str) and title.strip():
            plan['lesson_overview']['weekly_title'] = title.strip()[:160]

        plan_record = None
        if self.persist:
            plan_record = GeneratedLessonPlan.objects.create(
                teacher=request.user,
                indicator=primary_indicator,
                doc_type=GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
                class_duration=int(duration_minutes),
                class_size=int(class_size),
                plan_data=plan,
            )
            plan['plan_id'] = plan_record.id
        else:
            plan['plan_id'] = None

        return Response(plan, status=status.HTTP_200_OK)

    @staticmethod
    def _weekly_ai_generate(*args, **kwargs):
        from portal.services.ai_service import AIService

        subject_name = kwargs.pop('subject_name', None)
        kwargs.pop('language_variant', None)
        if is_ghanaian_language_subject(subject_name):
            kwargs['provider_override'] = AIService.PROVIDER_OPENROUTER
            kwargs['model_overrides'] = {
                'openrouter': AIService.get_provider_config()['ghanaian_language_openrouter_models'],
            }
        else:
            kwargs['provider_override'] = AIService.PROVIDER_OPENROUTER
        return AIService.generate_chat_json(*args, **kwargs)
