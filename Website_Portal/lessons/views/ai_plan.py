import json
import logging
import re
import time
import uuid

from django.conf import settings
from django.db import DatabaseError
from django.db.models import F
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.throttling import AnonRateThrottle
from django.utils import timezone

from portal.services.ai_service import AIService
from ..curriculum import format_shs_curriculum_enrichment
from ..chat_security import issue_guest_chat_token
from ..models import (
    CurriculumIndicator,
    GeneratedLessonPlan,
    PublicPlanFeedback,
    PublicPlanGeneration,
)
from ..rate_limits import ai_rate_limit_response
from ..outcomes import (
    deduplicate_performance_indicators,
    normalize_lesson_performance_indicators,
    validate_performance_indicators_against_context,
)
from ..pedagogy import (
    build_ghanaian_language_outcome_override,
    build_ghanaian_language_phase_reminder,
    build_ghanaian_language_pi_directive,
    build_ghanaian_language_variant_directive,
    build_outcome_form_and_language_rules,
    build_outcome_json_example,
    build_outcome_structure_example,
    build_pedagogy_directive,
    normalize_ghanaian_language_variant,
    resolve_subject_domain,
)
from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from ..richtext import normalise_note_blocks
from ..prompting import render_prompt
from ..source_materials import (
    MAX_SOURCE_CONTENT_LENGTH,
    apply_indicator_source_materials_to_plan,
    apply_teacher_source_material_to_plan,
    build_indicator_material_policy_directive,
    build_indicator_source_context,
    build_learner_notes_source_directive,
    build_teacher_source_directive,
    normalize_indicator_source_material,
    normalize_teacher_source_material,
    has_poetry_source_context,
)
from ..references import build_apa_curriculum_reference
from .constants import (
    _coverage_plan_is_requested,
    enforce_nacca_core_competencies,
    normalise_nacca_core_competencies,
    resolve_lesson_core_competencies,
)
from .error_responses import build_pi_error_metadata, validation_error_response
from .guards import PlanGuardsMixin
from .fallbacks import DeterministicPlanMixin
from .coverage import ExemplarCoverageMixin
from .weekly import WeeklyPlanMixin

logger = logging.getLogger('portal')


def _ghanaian_language_ai_call_kwargs(subject_name):
    if not is_ghanaian_language_subject(subject_name):
        return {}
    config = AIService.get_provider_config()
    return {
        'provider_override': AIService.PROVIDER_OPENROUTER,
        'model_overrides': {
            'openrouter': config['ghanaian_language_openrouter_models'],
        },
    }


def _normalize_plan_performance_indicators(
    parsed_plan, *, cover_all_exemplars, maximum_overview_indicators=5,
    maximum_session_indicators=4, subject_name='', language_variant='',
):
    overview = parsed_plan.get('lesson_overview')
    if isinstance(overview, dict) and not cover_all_exemplars:
        overview['performance_indicators'] = normalize_lesson_performance_indicators(
            overview.get('performance_indicators'),
            maximum=maximum_overview_indicators,
            repair_generated_verbs=True,
            subject_name=subject_name,
            language_variant=language_variant,
        )

    for day_index, day in enumerate(parsed_plan.get('teaching_days', []), start=1):
        if isinstance(day, dict):
            try:
                day['performance_indicators'] = normalize_lesson_performance_indicators(
                    day.get('performance_indicators'),
                    maximum=maximum_session_indicators,
                    repair_generated_verbs=True,
                    subject_name=subject_name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                raise ValueError(f'Teaching session {day_index}: {exc}') from exc

    pending = parsed_plan.get('exemplars_pending') or []
    pending_indexes = {
        index for index in pending
        if isinstance(index, int) and not isinstance(index, bool)
    }
    for exemplar_index, exemplar_lesson in enumerate(
        parsed_plan.get('exemplar_lessons', []), start=1,
    ):
        if cover_all_exemplars and exemplar_index in pending_indexes:
            continue
        if isinstance(exemplar_lesson, dict):
            try:
                exemplar_lesson['performance_indicators'] = normalize_lesson_performance_indicators(
                    exemplar_lesson.get('performance_indicators'),
                    maximum=1,
                    repair_generated_verbs=True,
                    subject_name=subject_name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                raise ValueError(f'Exemplar lesson {exemplar_index}: {exc}') from exc

    if cover_all_exemplars:
        outcome_values = [
            outcome
            for lesson in parsed_plan.get('exemplar_lessons', [])
            if isinstance(lesson, dict)
            for outcome in lesson.get('performance_indicators', [])
            if isinstance(outcome, str)
        ]
    else:
        outcome_values = []
        if isinstance(overview, dict):
            outcome_values.extend(
                item for item in overview.get('performance_indicators', [])
                if isinstance(item, str)
            )
        outcome_values.extend(
            outcome
            for day in parsed_plan.get('teaching_days', [])
            if isinstance(day, dict)
            for outcome in day.get('performance_indicators', [])
            if isinstance(outcome, str)
        )
    distinct_outcomes = {
        re.sub(r'\s+', ' ', outcome.strip().rstrip('.!?')).casefold()
        for outcome in outcome_values if outcome.strip()
    }
    if len(distinct_outcomes) > maximum_overview_indicators:
        raise ValueError(
            'A curriculum indicator can have at most '
            f'{maximum_overview_indicators} distinct performance indicators.'
        )


class AILessonPlanView(WeeklyPlanMixin, PlanGuardsMixin, DeterministicPlanMixin, ExemplarCoverageMixin, APIView):
    """
    AI Generation Endpoint for curriculum-grounded NaCCA documents.

    Accepts an authoritative NaCCA indicator_code (e.g., 'B5.1.1.1.1'),
    fetches the full curriculum hierarchy from the database, injects
    the NaCCA metadata into the prompt as a strict guardrail, generates
    the requested artifact via AIService, and persists it to
    GeneratedLessonPlan.

    ``mode`` (a.k.a. ``doc_type``) selects the artifact:

    * ``lesson_plan`` (default) — the formal GES 3-phase weekly lesson plan.
    * ``learner_notes`` — learner-facing study notes for exercise books.
      The lesson-plan schema forces the model to emit Phase 1/2/3 teaching
      steps, which is the wrong artifact when a teacher asks for notes for
      the learners, so a separate prompt/schema is used here.
    """
    # A generated plan belongs to a SCHOOL, so the request must be attributable to
    # one: TenantAwareModel.save() takes the school id from the authenticated
    # user's tenant context. Anonymous access is therefore not merely undesirable
    # but unpersistable, and must fail as a clean 401 rather than a 500.
    permission_classes = [permissions.IsAuthenticated]
    persist = True

    # Accepted spellings mapped onto the persisted ``doc_type`` choices.
    LEARNER_NOTES_ALIASES = {
        'learner_notes', 'learner_note', 'learners_notes',
        'student_notes', 'notes', 'notes_for_learners',
    }

    @classmethod
    def _resolve_doc_type(cls, raw_value):
        """
        Normalises a loosely-specified client mode into a persisted doc_type.
        Unknown/blank values fall back to the GES lesson plan so older clients
        that never send ``mode`` keep their existing behaviour.
        """
        value = str(raw_value or '').strip().lower().replace('-', '_').replace(' ', '_')
        if value in cls.LEARNER_NOTES_ALIASES:
            return GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
        return GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN

    @staticmethod
    def _is_performance_indicator_request(data):
        return any(data.get(key) is True for key in (
            'prepare_performance_indicators',
            'suggest_performance_indicators',
            'prepare_learner_notes_indicators',
            'prepare_indicator_based_lesson_indicators',
        ))

    def post(self, request, *args, **kwargs):
        indicator_code = request.data.get('indicator_code')
        if not indicator_code or not str(indicator_code).strip():
            return validation_error_response(
                "Missing required field: 'indicator_code' (e.g. 'B5.1.1.1.1').",
                source_field='nacca_indicators',
            )

        indicator_code = str(indicator_code).strip()

        # 1. Fetch CurriculumIndicator instance with full hierarchy
        subject_name = str(request.data.get('subject') or '').strip()
        level_name = str(request.data.get('level') or '').strip()
        language_variant = str(request.data.get('language_variant') or '').strip()
        raw_indicator_id = request.data.get('indicator_id')
        indicator_id = None
        if raw_indicator_id is not None and str(raw_indicator_id).strip() != '':
            try:
                indicator_id = int(str(raw_indicator_id).strip())
            except (TypeError, ValueError):
                return Response(
                    {"error": "Invalid 'indicator_id'; must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # NaCCA indicator codes (e.g. B5.1.1.1.1) are reused across subjects at
        # the same level. Without subject+level the query is ambiguous and
        # .first() silently returns whichever row was seeded first — potentially
        # the wrong subject entirely.
        if indicator_id is None and (not subject_name or not level_name):
            logger.warning(
                "subject and/or level not supplied for indicator %s; the "
                "indicator code is shared across subjects and the result may "
                "belong to the wrong subject. Callers should always send both.",
                indicator_code,
            )

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
            'content_standard__sub_strand__strand__offering',
        ).filter(code__iexact=indicator_code)

        if subject_name:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_name)
        if level_name:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_name)
        if indicator_id is not None:
            qs = qs.filter(pk=indicator_id)

        # Guard against ambiguity: if the query still matches more than one
        # indicator (e.g. subject was missing or SHS reuses the same code across
        # multiple content standards within one subject+level), refuse rather than guess.
        match_count = qs.count()
        if match_count > 1:
            matched_subjects = list(
                qs.values_list(
                    'content_standard__sub_strand__strand__subject__name', flat=True
                ).distinct()
            )
            if len(matched_subjects) == 1:
                only_subject = matched_subjects[0]
                logger.error(
                    "Ambiguous indicator code %s matched %d rows inside subject %s (%s). "
                    "Refusing to guess — the client must send 'indicator_id'.",
                    indicator_code, match_count, only_subject, level_name or 'unspecified level',
                )
                return validation_error_response(
                    (
                        f"Indicator code '{indicator_code}' appears in {match_count} different "
                        f"strands or content standards in {only_subject}"
                        f"{f' ({level_name})' if level_name else ''}. "
                        f"Please include 'indicator_id' to select the exact indicator."
                    ),
                    source_field='nacca_indicators',
                )
            logger.error(
                "Ambiguous indicator code %s matched %d rows across subjects %s. "
                "Refusing to guess — the client must send 'subject' and 'level'.",
                indicator_code, match_count, matched_subjects,
            )
            return validation_error_response(
                (
                    f"Indicator code '{indicator_code}' exists in multiple subjects: "
                    f"{', '.join(matched_subjects)}. Please specify 'subject' and 'level' "
                    f"to select the correct one."
                ),
                source_field='class_subject',
            )

        indicator = qs.first()
        if not indicator:
            return validation_error_response(
                f"Curriculum indicator with code '{indicator_code}' was not found in the NaCCA database.",
                source_field='nacca_indicators',
                http_status=status.HTTP_404_NOT_FOUND,
                extra={"hint": "Ensure the database has been seeded using 'python manage.py seed_curriculum --auto'."},
            )

        # 2. Extract authoritative curriculum hierarchy
        content_standard = indicator.content_standard
        sub_strand = content_standard.sub_strand
        strand = sub_strand.strand
        subject = strand.subject
        level = strand.level

        # ``week_number`` silently defaulting to 1 previously let a caller who
        # forgot to pass it generate a "Week 1" document with nothing to flag
        # that it happened — exactly how a Week-2 lesson can end up labelled
        # Week 1 with no signal anywhere in the payload.
        week_number_provided = 'week_number' in request.data
        week_number = request.data.get('week_number') if week_number_provided else None
        if not week_number_provided:
            logger.warning(
                "week_number not supplied for indicator %s; leaving template metadata blank.",
                indicator.code,
            )

        duration_minutes = request.data.get('duration_minutes', 60)
        duration_minutes_int = int(duration_minutes) if str(duration_minutes).isdigit() else 60
        class_size = request.data.get('class_size', 35)
        teacher_notes = request.data.get('teacher_notes', '')
        lesson_number = request.data.get('lesson_number', 1)
        lesson_number_int = int(lesson_number) if str(lesson_number).isdigit() and int(lesson_number) > 0 else 1
        total_lessons = request.data.get('total_lessons', 1)
        total_lessons_int = int(total_lessons) if str(total_lessons).isdigit() and int(total_lessons) > 0 else 1
        target_performance_indicator = str(request.data.get('target_performance_indicator') or '').strip()
        approved_performance_indicators = request.data.get('approved_performance_indicators') or []
        doc_type = self._resolve_doc_type(
            request.data.get('mode') or request.data.get('doc_type')
        )
        if not isinstance(approved_performance_indicators, list):
            approved_performance_indicators = []
        requested_artifact_type = request.data.get('artifact_type')
        is_performance_indicator_request = self._is_performance_indicator_request(request.data)
        requires_approved_performance_indicators = (
            requested_artifact_type == 'indicator_based_lesson'
            or (
                doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
                and requested_artifact_type != 'coverage_plan'
                and request.data.get('weekly_plan') is not True
            )
        )
        if (
            not is_performance_indicator_request
            and requires_approved_performance_indicators
            and not approved_performance_indicators
        ):
            return validation_error_response(
                'Add at least one performance indicator before generating the lesson plan.',
                source_field='performance_indicators',
                field_context={'indicator_code': indicator.code},
            )
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
            or requires_approved_performance_indicators
        ) and approved_performance_indicators:
            try:
                approved_performance_indicators = normalize_lesson_performance_indicators(
                    approved_performance_indicators,
                    minimum=1,
                    maximum=5,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                field_ctx, fix = build_pi_error_metadata(exc, indicator_code=indicator.code)
                return validation_error_response(
                    str(exc),
                    source_field='performance_indicators',
                    error_code='invalid_performance_indicator',
                    field_context=field_ctx,
                    suggested_fix=fix,
                )

        if request.data.get('weekly_plan') is True:
            if doc_type != GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
                return validation_error_response(
                    'Weekly planning is available for lesson plans, not learner notes.',
                    source_field='material_type',
                )
            raw_duration = request.data.get('duration_minutes', 60)
            raw_class_size = request.data.get('class_size', 35)
            raw_week = request.data.get('week_number')
            if (
                not str(raw_duration).isdigit()
                or not str(raw_class_size).isdigit()
                or (raw_week is not None and not str(raw_week).isdigit())
            ):
                bad_field = (
                    'teaching_time'
                    if not str(raw_duration).isdigit()
                    else ('class_details' if not str(raw_class_size).isdigit() else 'schedule')
                )
                return validation_error_response(
                    'Week number, available lesson minutes, and class size must be whole numbers.',
                    source_field=bad_field,
                )
            week_number_int = int(raw_week) if raw_week is not None else None
            return self._generate_weekly_plan(
                request=request,
                primary_indicator=indicator,
                subject=subject,
                level=level,
                strand=strand,
                sub_strand=sub_strand,
                week_number=week_number_int,
                week_number_defaulted=not week_number_provided,
                duration_minutes=int(raw_duration),
                class_size=int(raw_class_size),
                teacher_notes=teacher_notes,
            )

        # Exemplar coverage is an explicit opt-in, separate from the default
        # indicator-based lesson path.
        # An indicator with a single exemplar has nothing to split, so it keeps
        # the ordinary single-lesson shape even if the client asks for coverage.
        exemplars = [
            str(ex).strip() for ex in (indicator.exemplars or []) if str(ex).strip()
        ]
        cover_all_exemplars = _coverage_plan_is_requested(
            request.data.get('exemplar_scope'), exemplars,
        )
        if cover_all_exemplars and len(exemplars) > 5:
            return Response(
                {'error': 'A single curriculum indicator can have at most 5 performance indicators. Select fewer exemplars or split this coverage plan.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        artifact_type = request.data.get('artifact_type')
        if artifact_type not in (None, 'coverage_plan', 'indicator_based_lesson'):
            return Response(
                {'error': "artifact_type must be 'coverage_plan' or 'indicator_based_lesson' when supplied."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if artifact_type == 'coverage_plan' and (
            doc_type != GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            or request.data.get('exemplar_scope') != 'all'
            or not exemplars
        ):
            return Response(
                {'error': 'Coverage Plans require lesson-plan mode and at least one official exemplar.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if artifact_type == 'indicator_based_lesson' and (
            doc_type != GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            or request.data.get('exemplar_scope') != 'single'
        ):
            return Response(
                {'error': "Indicator-based lessons require lesson-plan mode and exemplar_scope 'single'. Official exemplars may be present as supporting references."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if artifact_type == 'indicator_based_lesson' and not request.data.get('prepare_indicator_based_lesson_indicators'):
            try:
                approved_performance_indicators = normalize_lesson_performance_indicators(
                    approved_performance_indicators,
                    minimum=1,
                    maximum=5,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                field_ctx, fix = build_pi_error_metadata(exc, indicator_code=indicator.code)
                return validation_error_response(
                    f'Approve 1 to 5 performance indicators before generating this lesson. {exc}',
                    source_field='performance_indicators',
                    error_code='invalid_performance_indicator',
                    field_context=field_ctx,
                    suggested_fix=fix,
                )
        approved_performance_indicators_by_exemplar = []
        raw_exemplar_indicators = request.data.get('approved_performance_indicators_by_exemplar')
        if artifact_type == 'coverage_plan' and raw_exemplar_indicators is not None:
            if isinstance(raw_exemplar_indicators, list) and len(raw_exemplar_indicators) > 5:
                return validation_error_response(
                    'A curriculum indicator can have at most 5 performance indicators. Remove some exemplar outcomes before continuing.',
                    source_field='performance_indicators',
                    field_context={'indicator_code': indicator.code},
                )
            if not isinstance(raw_exemplar_indicators, list) or len(raw_exemplar_indicators) != len(exemplars):
                return validation_error_response(
                    'Provide exactly one performance indicator per official exemplar, in curriculum order, or clear them to have AI draft the outcomes.',
                    source_field='performance_indicators',
                    field_context={'indicator_code': indicator.code},
                )
            try:
                approved_performance_indicators_by_exemplar = [
                    normalize_lesson_performance_indicators(
                        [re.sub(
                            r'^(Learners\s+can)\s+be able to\b',
                            r'\1',
                            value.strip(),
                            flags=re.IGNORECASE,
                        ) if isinstance(value, str) else value],
                        minimum=1,
                        maximum=1,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )[0]
                    for value in raw_exemplar_indicators
                ]
            except ValueError as exc:
                field_ctx, fix = build_pi_error_metadata(exc, indicator_code=indicator.code)
                return validation_error_response(
                    f'Check the performance indicator for its matching exemplar: {exc}',
                    source_field='performance_indicators',
                    error_code='invalid_performance_indicator',
                    field_context=field_ctx,
                    suggested_fix=fix,
                )
            if len(exemplars) == 1:
                approved_performance_indicators = list(approved_performance_indicators_by_exemplar)
        regenerate_indexes = request.data.get('regenerate_indexes')
        coverage_plan_id = request.data.get('plan_id')
        raw_teacher_source_material = request.data.get('teacher_source_material')
        if (
            'teacher_source_material' not in request.data
            and coverage_plan_id
            and regenerate_indexes
        ):
            stored_source_plan = self._load_coverage_plan(coverage_plan_id, indicator)
            if stored_source_plan is not None:
                raw_teacher_source_material = (
                    (stored_source_plan.plan_data or {}).get('_teacher_source_material')
                )
        poetry_source_context = has_poetry_source_context(
            indicator.description,
            exemplars,
            target_performance_indicator,
            approved_performance_indicators,
            approved_performance_indicators_by_exemplar,
            teacher_notes,
        )
        try:
            teacher_source_material = normalize_teacher_source_material(
                raw_teacher_source_material,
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
        # Optional regeneration: rebuild only the requested exemplars of a stored
        # coverage plan and merge them back, leaving the rest of the document
        # untouched (see ``regenerate_indexes`` / ``plan_id`` in step 4).

        # 3. Format authoritative context block
        exemplars_formatted = "\n".join([f"  - {ex}" for ex in indicator.exemplars]) or "  - None specified"
        indicator_competencies = normalise_nacca_core_competencies(indicator.core_competencies)
        competencies_formatted = ", ".join(indicator_competencies) or "None specified"
        practices_formatted = ", ".join(indicator.subject_specific_practices) or "None specified"

        enrichment_block = format_shs_curriculum_enrichment(
            indicator, sub_strand=sub_strand, offering=strand.offering,
        )
        enrichment_section = f"\n{enrichment_block}" if enrichment_block else ""

        nacca_context = f"""
================ OFFICIAL NaCCA CURRICULUM CONTEXT (GROUND TRUTH) ================
Subject: {subject.name}
Level: {level.name}
Strand: {strand.code} - {strand.name}
Sub-Strand: {sub_strand.code} - {sub_strand.name}
Content Standard: {content_standard.code} - {content_standard.description}
Indicator: {indicator.code} - {indicator.description}
Core Competencies: {competencies_formatted}
Subject-Specific Practices: {practices_formatted}
Official Exemplars:
{exemplars_formatted}
Important curriculum alerts: {json.dumps(indicator.nb_alerts or [], ensure_ascii=False)}
Suggested curriculum projects: {json.dumps(indicator.projects or [], ensure_ascii=False)}{enrichment_section}
=================================================================================
"""

        suggest_indicators = (
            request.data.get('prepare_performance_indicators') is True
            or request.data.get('suggest_performance_indicators') is True
        )
        if 'indicator_source_material' in request.data and not suggest_indicators:
            return Response(
                {'error': 'Indicator source material can only be used to draft performance indicators.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        indicator_source_material = None
        if 'indicator_source_material' in request.data:
            try:
                indicator_source_material = normalize_indicator_source_material(
                    request.data.get('indicator_source_material'),
                    expected_identity={
                        'subject': subject.name,
                        'level': level.name,
                        'strand_code': strand.code,
                        'sub_strand_code': sub_strand.code,
                        'content_standard_code': content_standard.code,
                        'indicator_code': indicator.code,
                    },
                    poetry_context=poetry_source_context,
                )
            except ValueError as exc:
                return Response({'error': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            if not indicator_source_material.get('content'):
                indicator_source_material = None
        existing_performance_indicators = request.data.get(
            'existing_performance_indicators', [],
        )
        if existing_performance_indicators is None:
            existing_performance_indicators = []
        if (
            not isinstance(existing_performance_indicators, list)
            or len(existing_performance_indicators) > 5
            or any(
                not isinstance(item, str) or len(item.strip()) > 1000
                for item in existing_performance_indicators
            )
        ):
            return Response(
                {'error': 'Existing performance indicators must be a list of at most 5 text outcomes, each 1,000 characters or fewer.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        existing_performance_indicators = [
            re.sub(r'\s+', ' ', item.strip())
            for item in existing_performance_indicators
            if item.strip()
        ]
        if len(existing_performance_indicators) > 5:
            return Response(
                {'error': 'Each curriculum indicator can have at most 5 performance indicators. Remove some before generating more.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        max_additional_performance_indicators = request.data.get(
            'max_additional_performance_indicators', 5,
        )
        if (
            isinstance(max_additional_performance_indicators, bool)
            or not isinstance(max_additional_performance_indicators, int)
            or not 0 <= max_additional_performance_indicators <= 5
        ):
            return Response(
                {'error': 'The additional performance-indicator limit must be a whole number from 0 to 5.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        max_additional_performance_indicators = min(
            max_additional_performance_indicators,
            5 - len(existing_performance_indicators),
        )
        preparing_indicator_based_lesson = request.data.get('prepare_indicator_based_lesson_indicators') is True
        if suggest_indicators or request.data.get('prepare_learner_notes_indicators') is True or preparing_indicator_based_lesson:
            if max_additional_performance_indicators <= 0:
                return Response(
                    {'error': (
                        'This curriculum indicator already has 5 performance indicators. Remove some before generating more.'
                        if len(existing_performance_indicators) >= 5
                        else 'No additional performance indicators were requested.'
                    )},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not suggest_indicators:
                if preparing_indicator_based_lesson and (
                    artifact_type != 'indicator_based_lesson' or
                    doc_type != GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
                ):
                    return Response(
                        {'error': 'Performance indicators can be drafted here only for an indicator-based lesson.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if doc_type != GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
                    if not preparing_indicator_based_lesson:
                        return Response(
                            {'error': 'Performance indicators can be prepared here only for Learner Notes.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
            indicator_context = nacca_context
            if indicator_source_material:
                indicator_context = (
                    f'{nacca_context}\n\n'
                    f'{build_indicator_source_context(indicator_source_material)}'
                )
            prompt = render_prompt(
                'learner_notes/performance_indicators/request.txt',
                {
                    'NACCA_CONTEXT': indicator_context,
                    'LANGUAGE_VARIANT_DIRECTIVE': build_ghanaian_language_pi_directive(
                        subject.name,
                        language_variant,
                    ),
                    'MAX_ADDITIONAL_PERFORMANCE_INDICATORS': max_additional_performance_indicators,
                    'EXISTING_PERFORMANCE_INDICATORS': json.dumps(
                        existing_performance_indicators, ensure_ascii=False,
                    ),
                    'OUTCOME_JSON_EXAMPLE': build_outcome_json_example(
                        subject.name,
                        language_variant,
                    ),
                },
            )
            instructions = render_prompt(
                'learner_notes/performance_indicators/instructions.txt',
                {
                    'LEVEL_NAME': level.name,
                    'SUBJECT_NAME': subject.name,
                    'OUTCOME_FORM_AND_LANGUAGE_RULES': build_outcome_form_and_language_rules(
                        subject.name,
                        language_variant,
                    ),
                    'OUTCOME_STRUCTURE_EXAMPLE': build_outcome_structure_example(
                        subject.name,
                        language_variant,
                    ),
                },
            )
            try:
                draft, error, provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=instructions,
                    temperature=0.1,
                    **_ghanaian_language_ai_call_kwargs(subject.name),
                )
            except Exception as exc:
                logger.warning("Learner-note indicator drafting failed for %s: %s", indicator.code, exc)
                draft, error, provider = None, str(exc), None
            logger.info(
                "Performance-indicator AI reply received: indicator=%s subject=%s "
                "language_variant=%s provider=%s model=%s error=%s reply=%s",
                indicator.code,
                subject.name,
                language_variant or '',
                provider or '',
                'google/gemini-3.1-flash-lite' if is_ghanaian_language_subject(subject.name) else '',
                error or '',
                json.dumps(draft, ensure_ascii=False) if draft is not None else 'null',
            )
            rate_limit_response = ai_rate_limit_response(error)
            if rate_limit_response is not None:
                return rate_limit_response
            try:
                raw_draft_indicators = (draft or {}).get('performance_indicators')
                if (
                    isinstance(raw_draft_indicators, list)
                    and raw_draft_indicators
                    and is_ghanaian_language_subject(subject.name)
                    and normalize_ghanaian_language_variant(language_variant)
                ):
                    raw_draft_indicators, remaining_pi_leaks = (
                        self._repair_ghanaian_language_performance_indicators(
                            raw_draft_indicators,
                            subject_name=subject.name,
                            language_variant=language_variant,
                            nacca_context=indicator_context,
                        )
                    )
                    if remaining_pi_leaks:
                        logger.warning(
                            'Ghanaian language PI repair left English leaks for %s: %s',
                            indicator.code,
                            remaining_pi_leaks,
                        )
                performance_indicators = normalize_lesson_performance_indicators(
                    raw_draft_indicators,
                    minimum=0 if existing_performance_indicators else 1,
                    maximum=5,
                    repair_generated_verbs=True,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
                performance_indicators, duplicate_indicators_removed = (
                    deduplicate_performance_indicators(
                        performance_indicators,
                        existing=existing_performance_indicators,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )
                )
                if len(performance_indicators) > max_additional_performance_indicators:
                    overflow = performance_indicators[max_additional_performance_indicators:]
                    performance_indicators = performance_indicators[:max_additional_performance_indicators]
                    duplicate_indicators_removed.extend({
                        'indicator': item,
                        'kept_indicator': 'maximum additional indicator limit',
                    } for item in overflow)
                performance_indicators, rejected_indicators = validate_performance_indicators_against_context(
                    performance_indicators,
                    '\n'.join(filter(None, [
                        nacca_context,
                        indicator_source_material['content'] if indicator_source_material else '',
                    ])),
                    approved_names=(
                        [language_variant, normalize_ghanaian_language_variant(language_variant) or '']
                        if is_ghanaian_language_subject(subject.name) and language_variant
                        else []
                    ),
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
                if rejected_indicators:
                    logger.warning(
                        "AI suggested facts outside the official curriculum context: %s",
                        rejected_indicators,
                    )
                if not performance_indicators:
                    if existing_performance_indicators:
                        return Response(
                            {
                                'performance_indicators': [],
                                'duplicate_indicators_removed': duplicate_indicators_removed,
                                'message': 'The existing outcomes already cover the distinct learning targets supported by this curriculum indicator.',
                                'provider': provider,
                            },
                            status=status.HTTP_200_OK,
                        )
                    raise ValueError('No suggested indicators were supported by the official curriculum context.')
            except (ValueError, TypeError, AttributeError):
                logger.warning(
                    "Performance-indicator validation rejected the AI reply for %s "
                    "(provider=%s)",
                    indicator.code,
                    provider or 'unknown',
                )
                return Response(
                    {'error': 'Could not prepare suitable performance indicators. Please retry.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            return Response(
                {
                    'performance_indicators': performance_indicators,
                    'duplicate_indicators_removed': duplicate_indicators_removed,
                    'provider': provider,
                },
                status=status.HTTP_200_OK,
            )

        # Route the subject to its pedagogy domain so one engine can serve
        # Mathematics, Languages, the Sciences and the Humanities without any of
        # them receiving a generic, subject-blind document.
        pedagogy_domain = resolve_subject_domain(subject.name)
        pedagogy_directive = build_pedagogy_directive(subject.name)
        variant_directive = build_ghanaian_language_variant_directive(
            subject.name,
            language_variant,
            require_phases_in_target_language=(
                doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            ),
        )
        outcome_override = build_ghanaian_language_outcome_override(
            subject.name,
            language_variant,
        )
        if variant_directive:
            pedagogy_directive = f'{pedagogy_directive}\n\n{variant_directive}'
        if outcome_override:
            pedagogy_directive = f'{pedagogy_directive}\n\n{outcome_override}'
        logger.info(
            "Routed subject '%s' to pedagogy domain '%s' for indicator %s",
            subject.name, pedagogy_domain, indicator.code,
        )

        if cover_all_exemplars:
            if approved_performance_indicators_by_exemplar:
                coverage_outcome_directive = (
                    "The teacher supplied the performance indicator for this lesson in "
                    "the user prompt. It is the authoritative instructional target: keep "
                    "it verbatim and derive the title, learning sequence, activities, "
                    "practice, assessment, materials, homework, and differentiation from "
                    "it. Do not use the official exemplar to choose different lesson "
                    "content, add a second target, or replace the teacher's target. The "
                    "exemplar identifies the coverage slot only."
                )
            else:
                coverage_outcome_directive = (
                    "No teacher performance indicator was supplied. Derive exactly one "
                    "measurable lesson performance indicator from this lesson's official "
                    "NaCCA indicator and assigned exemplar, then build all lesson content "
                    "and assessment around that outcome."
                )
            lesson_scope_directive = (
                f"12. EXEMPLAR COVERAGE — ONE COMPLETE LESSON PER EXEMPLAR:\n"
                f"   - Return ONE complete lesson per exemplar listed in the task, in curriculum order, under the 'exemplar_lessons' array.\n"
                f"   - Each lesson covers exactly ONE exemplar, is paced to {duration_minutes} minutes, and names that exemplar verbatim in its 'exemplar' field.\n"
                f"   - Do NOT merge, summarise away, drop or repeat any exemplar: every listed exemplar must appear once as its own complete lesson.\n"
                f"   - {coverage_outcome_directive}\n"
                f"   - Each lesson's performance_indicators must contain exactly one concise sentence: use the teacher-supplied outcome verbatim when present; otherwise use 'Learners can' + one observable Bloom cognitive action verb + specific, assessable content derived from the assigned exemplar. Match a generated verb to the official indicator's thinking demand and keep the outcome achievable in {duration_minutes} minutes.\n"
            )
        else:
            lesson_scope_directive = (
                f"12. LESSON SCOPING & PERFORMANCE INDICATOR DISCIPLINE:\n"
                f"   - This plan is specifically for LESSON {lesson_number_int} OF {total_lessons_int} under indicator {indicator.code}.\n"
            )
            if target_performance_indicator:
                lesson_scope_directive += (
                    f"   - TARGET PERFORMANCE INDICATOR: \"{target_performance_indicator}\".\n"
                    f"   - The lesson MUST focus entirely on teaching and assessing this specific performance indicator.\n"
                )
            if artifact_type == 'indicator_based_lesson':
                approved_lines = "\n".join(f"   - {item}" for item in approved_performance_indicators)
                if exemplars:
                    lesson_scope_directive += (
                        "   - This is ONE indicator-based lesson. The teacher-approved performance indicators below define its scope. "
                        "Official exemplars are supporting references only: they do not determine lesson count, replace the teacher's targets, "
                        "or authorize extra targets. Do not split this lesson across exemplars.\n"
                    )
                else:
                    lesson_scope_directive += (
                        "   - NO OFFICIAL EXEMPLARS ARE LISTED for this NaCCA indicator. Do not invent or label any activity as an official exemplar.\n"
                    )
                lesson_scope_directive += (
                    "   - The teacher has reviewed and approved these specific lesson performance indicators; teach and assess each one:\n"
                    f"{approved_lines}\n"
                    "   - Keep these approved indicators verbatim in lesson_overview.performance_indicators. Build the lesson activities, board notes, and assessment directly around them.\n"
                )
            elif artifact_type == 'coverage_plan' and approved_performance_indicators:
                approved_lines = "\n".join(f"   - {item}" for item in approved_performance_indicators)
                lesson_scope_directive += (
                    "   - The teacher supplied these lesson performance indicators. They are the authoritative instructional targets: keep them verbatim and build the lesson title, activities, exercises, assessment, resources, and homework directly around them. Do not use official exemplars to choose different content or add another target:\n"
                    f"{approved_lines}\n"
                )
            elif artifact_type == 'coverage_plan':
                lesson_scope_directive += (
                    "   - No teacher performance indicator was supplied. Draft exactly ONE lesson performance indicator from the official NaCCA indicator and its official exemplar. Keep the lesson activities and assessment aligned to that outcome.\n"
                )
            elif total_lessons_int > 1:
                lesson_scope_directive += (
                    f"   - As Lesson {lesson_number_int} of {total_lessons_int}, focus specifically on Part {lesson_number_int} of the indicator's concepts and activities. "
                    f"Do not try to teach the entire indicator in this single {duration_minutes} minute period.\n"
                )
            lesson_scope_directive += (
                f"   - CRITICAL REQUIREMENT FOR PERFORMANCE INDICATORS: The 'performance_indicators' array in 'lesson_overview' "
                f"MUST contain ONLY the specific, measurable performance indicator achieved in THIS {duration_minutes}-minute lesson (Lesson {lesson_number_int} of {total_lessons_int}). "
                f"Each item MUST be exactly one concise sentence in the form 'Learners can' + one observable Bloom cognitive action verb + specific, assessable lesson content. "
                f"Match the verb to the official indicator's thinking demand (Remember: name/list/state; Understand: describe/explain/classify; Apply: use/calculate/demonstrate/determine; Analyse: compare/categorize/infer; Evaluate: judge/justify; Create: design/construct/propose). Use one main cognitive action and do not raise or lower the official thinking demand. "
                f"Do not use vague verbs such as understand, know, appreciate, learn or comprehend. "
                f"Never list multiple performance indicators if Phase 2 only covers the first one. All Phase 2 activities, detailed student notes, and exercises must focus 100% on this lesson's performance indicator."
            )

        system_prompt = render_prompt(
            'lesson_plan/instructions.txt',
            {
                'NACCA_CONTEXT': nacca_context,
                'INDICATOR_CODE': indicator.code,
                'CONTENT_STANDARD_CODE': content_standard.code,
                'COMPETENCIES_FORMATTED': competencies_formatted,
                'DURATION_MINUTES': duration_minutes,
                'CLASS_SIZE': class_size,
                'LEVEL_NAME': level.name,
                'LESSON_SCOPE_DIRECTIVE': lesson_scope_directive,
                'PEDAGOGY_DIRECTIVE': pedagogy_directive,
            },
        )

        target_pi_line = f"- Target Performance Indicator: {target_performance_indicator}\n" if target_performance_indicator else ""
        lesson_label_str = f"Lesson {lesson_number_int} of {total_lessons_int}" if total_lessons_int > 1 else "Lesson 1 of 1"

        phase_language_requirement = build_ghanaian_language_phase_reminder(
            subject.name,
            language_variant,
        )
        user_prompt = render_prompt(
            'lesson_plan/request_schema.txt',
            {
                'SUBJECT_NAME': subject.name,
                'LANGUAGE_VARIANT': (
                    language_variant
                    if subject.name.casefold() == 'ghanaian language'
                    else 'Not applicable'
                ),
                'LEVEL_NAME': level.name,
                'INDICATOR_CODE': indicator.code,
                'INDICATOR_DESCRIPTION': indicator.description,
                'WEEK_NUMBER': week_number,
                'LESSON_LABEL': lesson_label_str,
                'TARGET_PI_LINE': target_pi_line,
                'DURATION_MINUTES': duration_minutes,
                'CLASS_SIZE': class_size,
                'TEACHER_GUIDANCE': teacher_notes or 'Standard GES curriculum delivery',
                'STRAND_CODE': strand.code,
                'STRAND_NAME': strand.name,
                'SUB_STRAND_CODE': sub_strand.code,
                'SUB_STRAND_NAME': sub_strand.name,
                'CONTENT_STANDARD_CODE': content_standard.code,
                'CONTENT_STANDARD_DESCRIPTION': content_standard.description,
                'INDICATOR_CORE_COMPETENCIES': indicator_competencies,
                'INDICATOR_SUBJECT_SPECIFIC_PRACTICES': indicator.subject_specific_practices,
                'LESSON_NUMBER': lesson_number_int,
                'TOTAL_LESSONS': total_lessons_int,
                'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
            },
        )

        # 3b. Learner Notes mode replaces the GES lesson-plan prompts with a
        # learner-facing study-notes prompt. The lesson-plan schema above forces
        # the model to emit Phase 1/2/3 teaching steps, which is exactly the
        # wrong artifact when a teacher asks for notes for the learners.
        if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
            system_prompt, user_prompt = self._build_learner_notes_prompts(
                subject=subject,
                level=level,
                strand=strand,
                sub_strand=sub_strand,
                content_standard=content_standard,
                indicator=indicator,
                week_number=week_number,
                duration_minutes=duration_minutes,
                class_size=class_size,
                teacher_notes=teacher_notes,
                nacca_context=nacca_context,
                competencies_formatted=competencies_formatted,
                practices_formatted=practices_formatted,
                approved_performance_indicators=approved_performance_indicators,
            )
            study_notes_sources = []
            raw_by_code = request.data.get('indicator_source_materials_by_code')
            if isinstance(raw_by_code, dict):
                for entry in raw_by_code.values():
                    if not isinstance(entry, dict):
                        continue
                    content = str(entry.get('content') or '').strip()
                    if not content:
                        continue
                    if len(content) > MAX_SOURCE_CONTENT_LENGTH:
                        return Response(
                            {'error': f'Uploaded source content cannot exceed {MAX_SOURCE_CONTENT_LENGTH:,} characters.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    files = entry.get('files') if isinstance(entry.get('files'), list) else []
                    study_notes_sources.append({'files': files, 'content': content})
            notes_source_directive = build_learner_notes_source_directive(
                teacher_source_material,
                extra_sources=study_notes_sources,
            )
            system_prompt = f'{system_prompt}\n\n{notes_source_directive}'
        single_indicator_sources_by_code = {}
        if doc_type != GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
            raw_by_code = request.data.get('indicator_source_materials_by_code')
            if isinstance(raw_by_code, dict) and indicator.code in raw_by_code:
                try:
                    normalized_single_source = normalize_indicator_source_material(
                        raw_by_code[indicator.code],
                        expected_identity={
                            'subject': subject.name,
                            'level': level.name,
                            'strand_code': strand.code,
                            'sub_strand_code': sub_strand.code,
                            'content_standard_code': content_standard.code,
                            'indicator_code': indicator.code,
                        },
                        poetry_context=poetry_source_context,
                    )
                except ValueError as exc:
                    return validation_error_response(
                        str(exc),
                        source_field='source_material',
                        field_context={'indicator_code': indicator.code, 'scope': 'indicator_upload'},
                    )
                single_indicator_sources_by_code[indicator.code] = normalized_single_source
                if normalized_single_source.get('content'):
                    system_prompt = (
                        f'{system_prompt}\n\n'
                        f'{build_indicator_source_context(normalized_single_source)}'
                    )
                per_ind_policy = build_indicator_material_policy_directive(
                    single_indicator_sources_by_code,
                    codes=[indicator.code],
                )
                if per_ind_policy:
                    system_prompt = f'{system_prompt}\n\n{per_ind_policy}'
            system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'

        # 4. Generate AI lesson plan
        parsed_plan = None
        error_msg = None
        provider = None

        if cover_all_exemplars and doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            # One AI call per exemplar, assembled into a single coverage
            # document. The calls share one wall-clock budget; an exemplar whose
            # call fails or runs out of budget is rebuilt offline (step 5b) and
            # listed as pending so the client can regenerate just those.
            existing_entries = None
            existing_ai = False
            if coverage_plan_id and regenerate_indexes:
                stored = self._load_coverage_plan(coverage_plan_id, indicator)
                if stored is not None:
                    stored_data = stored.plan_data or {}
                    existing_entries = stored_data.get('exemplar_lessons') or []
                    existing_ai = bool(stored_data.get('_ai_generated'))
                elif (
                    not self.persist
                    and isinstance(coverage_plan_id, str)
                    and coverage_plan_id.startswith('local_')
                ):
                    # Public plans live in browser storage. Carry their untouched
                    # exemplar lessons through regeneration without treating the
                    # browser's local ID as a database primary key.
                    existing_entries = request.data.get('existing_exemplar_lessons')
                    existing_ai = bool(request.data.get('existing_plan_ai_generated'))
            parsed_plan, provider = self._generate_coverage_plan(
                indicator=indicator, exemplars=exemplars, subject=subject,
                level=level, sub_strand=sub_strand, week_number=week_number,
                period_minutes=duration_minutes_int, class_size=class_size,
                teacher_notes=teacher_notes, system_prompt=system_prompt,
                approved_performance_indicators_by_exemplar=approved_performance_indicators_by_exemplar,
                regenerate_indexes=regenerate_indexes,
                existing_entries=existing_entries, existing_ai=existing_ai,
                language_variant=language_variant,
            )
            rate_limit_response = ai_rate_limit_response(parsed_plan.pop('_rate_limit_error', None))
            if rate_limit_response is not None:
                return rate_limit_response
        else:
            try:
                language_call_kwargs = _ghanaian_language_ai_call_kwargs(subject.name)
                parsed_plan, error_msg, provider = AIService.generate_chat_json(
                    prompt=user_prompt,
                    system_message=system_prompt,
                    temperature=0.2,
                    max_tokens=8192 if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES else None,
                    **(
                        language_call_kwargs
                        if language_call_kwargs
                        else {'provider_override': AIService.PROVIDER_OPENROUTER}
                    ),
                )
            except Exception as exc:
                logger.warning("AI generation call raised exception: %s", exc)
                error_msg = str(exc)

            if parsed_plan and not isinstance(parsed_plan, dict):
                parsed_plan = None
                error_msg = error_msg or 'AI returned an invalid plan structure.'

            if parsed_plan and doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
                phases = parsed_plan.get('phases') if isinstance(parsed_plan, dict) else None
                phase_one = phases.get('phase_1_starter') if isinstance(phases, dict) else None
                phase_two = phases.get('phase_2_main_activities') if isinstance(phases, dict) else None
                phase_three = phases.get('phase_3_reflection') if isinstance(phases, dict) else None
                if not (
                    isinstance(parsed_plan.get('lesson_overview'), dict)
                    and isinstance(phase_one, dict)
                    and isinstance(phase_two, list)
                    and any(isinstance(step, dict) for step in phase_two)
                    and isinstance(phase_three, dict)
                ):
                    logger.warning(
                        "AI response for %s was missing required lesson-plan sections; "
                        "returning a blank template.",
                        indicator.code,
                    )
                    parsed_plan = None
                    error_msg = error_msg or 'AI returned an incomplete lesson-plan structure.'

            # 5. When generation is unavailable, return only a blank editable template.
            if not parsed_plan:
                rate_limit_response = ai_rate_limit_response(error_msg)
                if rate_limit_response is not None:
                    return rate_limit_response
                if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
                    logger.info("Returning blank learner-notes template for %s", indicator.code)
                    parsed_plan = self._build_deterministic_learner_notes(
                        subject=subject,
                        level=level,
                        strand=strand,
                        sub_strand=sub_strand,
                        content_standard=content_standard,
                        indicator=indicator,
                        week_number=week_number,
                        approved_performance_indicators=approved_performance_indicators,
                    )
                else:
                    logger.info("Returning blank lesson-plan template for %s", indicator.code)
                    parsed_plan = self._build_deterministic_plan(
                        subject=subject,
                        level=level,
                        strand=strand,
                        sub_strand=sub_strand,
                        content_standard=content_standard,
                        indicator=indicator,
                        week_number=week_number,
                        duration_minutes=duration_minutes_int,
                        lesson_number=lesson_number_int,
                        total_lessons=total_lessons_int,
                        target_performance_indicator=target_performance_indicator,
                    )
                parsed_plan['_ai_generated'] = False
                parsed_plan['_fallback_reason'] = (
                    "AI could not complete this document; a blank template was returned."
                )
            else:
                parsed_plan['_ai_generated'] = True
                parsed_plan['_provider'] = provider

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            overview = parsed_plan.get('lesson_overview')
            if not isinstance(overview, dict):
                overview = {}
                parsed_plan['lesson_overview'] = overview
            overview.setdefault('lesson_number', lesson_number_int)
            overview.setdefault('total_lessons', total_lessons_int)
            if total_lessons_int > 1 or lesson_number_int > 1:
                overview.setdefault('lesson_label', f"Lesson {lesson_number_int} of {total_lessons_int}")
            if approved_performance_indicators:
                overview['performance_indicators'] = list(approved_performance_indicators)
            elif target_performance_indicator:
                existing_pis = overview.get('performance_indicators')
                if not isinstance(existing_pis, list):
                    existing_pis = [existing_pis] if isinstance(existing_pis, str) and existing_pis.strip() else []
                target_items = [
                    item.strip()
                    for item in re.split(r'[\r\n]+', target_performance_indicator)
                    if item.strip()
                ]
                merged_items = []
                for item in target_items + [pi for pi in existing_pis if isinstance(pi, str) and pi.strip()]:
                    normalized_item = re.sub(r'\s+', ' ', item).strip()
                    if normalized_item and not any(
                        normalized_item.casefold() == str(existing).strip().casefold()
                        for existing in merged_items
                    ):
                        merged_items.append(normalized_item)
                overview['performance_indicators'] = merged_items
        parsed_plan['_teacher_source_material'] = teacher_source_material

        # Keep failed or unusable generation responses as blank manual-fill
        # templates. These content guards apply only to actual AI output.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            and parsed_plan.get('_ai_generated')
        ):
            if not cover_all_exemplars and isinstance(parsed_plan.get('phases'), dict):
                repaired_phases, _ = self._repair_ghanaian_language_phases(
                    parsed_plan['phases'],
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
                parsed_plan['phases'] = repaired_phases
            self._guard_learner_notes_block(parsed_plan, indicator)
            self._guard_assessment_and_pacing(
                parsed_plan,
                duration_minutes_int,
                language_variant=language_variant,
            )

        # Guard: in learner-notes mode the model must not return the lesson-plan
        # schema it was told to avoid. If it ignored the schema, return an empty
        # editable template rather than surfacing teaching steps.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
            and not isinstance(parsed_plan.get('study_notes'), dict)
        ):
            logger.warning(
                "AI response for %s was missing the learner-notes schema; returning a blank template.",
                indicator.code,
            )
            parsed_plan = self._build_deterministic_learner_notes(
                subject=subject,
                level=level,
                strand=strand,
                sub_strand=sub_strand,
                content_standard=content_standard,
                indicator=indicator,
                week_number=week_number,
                approved_performance_indicators=approved_performance_indicators,
            )
            parsed_plan['_ai_generated'] = False
            parsed_plan['_fallback_reason'] = (
                'AI returned an unexpected schema; blank learner-notes template returned.'
            )

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES and approved_performance_indicators:
            metadata = parsed_plan.setdefault('curriculum_metadata', {})
            if isinstance(metadata, dict):
                metadata['approved_performance_indicators'] = approved_performance_indicators

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES and isinstance(parsed_plan.get('study_notes'), dict):
            parsed_plan['study_notes']['review_questions'] = []
            structured = parsed_plan['study_notes'].get('structured_blocks')
            if isinstance(structured, dict) and 'self_test' in structured:
                structured['self_test'] = []

        # The board note is a structured document, whatever the model returned:
        # a structured response is validated, a legacy markdown string is parsed
        # with the reader's own rules, and anything unusable becomes an empty note
        # the sheet renders as guidance rather than as a broken block. The
        # "no reviewed notes" gap notice is an honesty statement rather than note
        # content, so it is left exactly as the guard wrote it.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            and parsed_plan.get('_ai_generated')
            and isinstance(parsed_plan.get('phases'), dict)
            and parsed_plan['phases'].get('notes_status') != 'unavailable'
        ):
            parsed_plan['phases']['detailed_student_notes'] = normalise_note_blocks(
                parsed_plan['phases'].get('detailed_student_notes')
            )

        # The regular lesson-plan schema remains compatible through `phases`.
        # When the AI identifies a genuine multi-session progression, expose its
        # additional complete lessons through one consistent session array.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
            and not cover_all_exemplars
            and isinstance(parsed_plan.get('phases'), dict)
        ):
            proposed_days = parsed_plan.pop('additional_teaching_days', [])
            teaching_days = [{
                "day_number": 1,
                "title": "Day 1",
                "focus": str(
                    (parsed_plan.get('lesson_overview') or {}).get('topic')
                    or sub_strand.name
                ),
                "weekday": "",
                "duration": (parsed_plan.get('lesson_overview') or {}).get(
                    'duration', f"{duration_minutes_int} mins"
                ),
                "performance_indicators": (parsed_plan.get('lesson_overview') or {}).get(
                    'performance_indicators', []
                ),
                "teaching_learning_materials": (parsed_plan.get('lesson_overview') or {}).get(
                    'teaching_learning_materials', []
                ),
                "phases": parsed_plan['phases'],
                "differentiation": parsed_plan.get('differentiation') or {},
            }]
            if isinstance(proposed_days, list):
                for proposed in proposed_days[:4]:
                    if not isinstance(proposed, dict):
                        continue
                    day_phases = proposed.get('phases')
                    phase_two = (
                        day_phases.get('phase_2_main_activities')
                        if isinstance(day_phases, dict)
                        else None
                    )
                    if (
                        not isinstance(day_phases, dict)
                        or not isinstance(day_phases.get('phase_1_starter'), dict)
                        or not isinstance(phase_two, list)
                        or not phase_two
                        or not all(isinstance(step, dict) for step in phase_two)
                        or not isinstance(day_phases.get('phase_3_reflection'), dict)
                    ):
                        logger.warning(
                            "Ignoring incomplete additional teaching day for %s.",
                            indicator.code,
                        )
                        continue
                    if parsed_plan.get('_ai_generated'):
                        repaired_day_phases, _ = self._repair_ghanaian_language_phases(
                            day_phases,
                            subject_name=subject.name,
                            language_variant=language_variant,
                        )
                        day_phases = repaired_day_phases
                    self._guard_learner_notes_block({"phases": day_phases}, indicator)
                    self._guard_assessment_and_pacing(
                        {"phases": day_phases},
                        duration_minutes_int,
                        language_variant=language_variant,
                    )
                    if day_phases.get('notes_status') != 'unavailable':
                        day_phases['detailed_student_notes'] = normalise_note_blocks(
                            day_phases.get('detailed_student_notes')
                        )
                    teaching_days.append({
                        "day_number": len(teaching_days) + 1,
                        "title": str(proposed.get('title') or f"Day {len(teaching_days) + 1}"),
                        "focus": str(proposed.get('focus') or ""),
                        "weekday": "",
                        "duration": str(proposed.get('duration') or f"{duration_minutes_int} mins"),
                        "performance_indicators": proposed.get('performance_indicators') or [],
                        "teaching_learning_materials": proposed.get('teaching_learning_materials') or [],
                        "phases": day_phases,
                        "differentiation": proposed.get('differentiation') or {},
                    })
            parsed_plan['teaching_days'] = teaching_days
            overview = parsed_plan.setdefault('lesson_overview', {})
            if isinstance(overview, dict):
                overview['session_count'] = len(teaching_days)

        if cover_all_exemplars:
            if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
                parsed_plan = self._apply_exemplar_coverage(
                    parsed_plan, indicator, exemplars, subject, level,
                    sub_strand, duration_minutes_int, class_size, week_number,
                    language_variant=language_variant,
                )
                if approved_performance_indicators_by_exemplar:
                    for index, lesson in enumerate(parsed_plan.get('exemplar_lessons', [])):
                        if index < len(approved_performance_indicators_by_exemplar):
                            lesson['performance_indicators'] = [
                                approved_performance_indicators_by_exemplar[index]
                            ]
                    overview = parsed_plan.setdefault('lesson_overview', {})
                    if isinstance(overview, dict):
                        overview['performance_indicators'] = list(
                            approved_performance_indicators_by_exemplar
                        )
            elif doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
                study_notes = parsed_plan.get('study_notes')
                if isinstance(study_notes, dict):
                    # Notes cover the indicator as a whole; one set per exemplar
                    # is not available, and fabricating it from classroom
                    # activities is exactly what must not happen.
                    study_notes['coverage_status'] = (
                        'partial — these notes cover the indicator as a whole; '
                        'one note per exemplar is not available.'
                    )

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            if (
                parsed_plan.get('_ai_generated')
                and is_ghanaian_language_subject(subject.name)
                and normalize_ghanaian_language_variant(language_variant)
                and not approved_performance_indicators
                and not approved_performance_indicators_by_exemplar
                and not cover_all_exemplars
                and isinstance(parsed_plan.get('lesson_overview'), dict)
                and isinstance(parsed_plan['lesson_overview'].get('performance_indicators'), list)
            ):
                repaired_overview_pis, _ = self._repair_ghanaian_language_performance_indicators(
                    parsed_plan['lesson_overview']['performance_indicators'],
                    subject_name=subject.name,
                    language_variant=language_variant,
                    nacca_context=nacca_context,
                )
                parsed_plan['lesson_overview']['performance_indicators'] = repaired_overview_pis
                if isinstance(parsed_plan.get('teaching_days'), list) and parsed_plan['teaching_days']:
                    parsed_plan['teaching_days'][0]['performance_indicators'] = list(repaired_overview_pis)
            try:
                _normalize_plan_performance_indicators(
                    parsed_plan,
                    cover_all_exemplars=cover_all_exemplars,
                    maximum_overview_indicators=1 if artifact_type == 'coverage_plan' else 5,
                    maximum_session_indicators=5 if artifact_type == 'indicator_based_lesson' else 4,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except ValueError as exc:
                logger.warning(
                    'Generated lesson performance indicator failed validation for %s: %s',
                    indicator.code,
                    exc,
                )
                return Response(
                    {
                        'error': (
                            f'The generated performance indicator needs correction: {exc} '
                            'Please retry the generation.'
                        ),
                    },
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        parsed_plan = enforce_nacca_core_competencies(parsed_plan)

        plan_reference = build_apa_curriculum_reference(
            subject.name,
            level.name,
            [indicator],
            offering=getattr(strand, 'offering', None),
            language_variant=language_variant,
        )

        # Guarantee non-empty, canonical Core Competencies across single plans,
        # multi-day teaching sessions, and exemplar coverage lessons.
        overview_block = parsed_plan.get('lesson_overview')
        if not isinstance(overview_block, dict):
            overview_block = {}
            parsed_plan['lesson_overview'] = overview_block
        ai_meta_competencies = (
            (parsed_plan.get('curriculum_metadata') or {}).get('core_competencies')
            if isinstance(parsed_plan.get('curriculum_metadata'), dict)
            else None
        )
        single_phases = parsed_plan.get('phases') if isinstance(parsed_plan.get('phases'), dict) else {}
        resolved_overview_competencies = resolve_lesson_core_competencies(
            ai_lesson_competencies=overview_block.get('core_competencies') or ai_meta_competencies,
            phase2_steps=single_phases.get('phase_2_main_activities'),
            db_indicator_competencies=indicator.core_competencies,
            subject_name=subject.name,
            lesson_text=f"{overview_block.get('topic', '')} {indicator.description}",
        )
        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            overview_block['core_competencies'] = resolved_overview_competencies
            overview_block.setdefault('reference', plan_reference['formatted'])
            overview_block.setdefault('reference_apa', plan_reference)

        all_resolved_competencies = list(resolved_overview_competencies)
        if isinstance(parsed_plan.get('teaching_days'), list):
            for day in parsed_plan['teaching_days']:
                if not isinstance(day, dict):
                    continue
                day_phases = day.get('phases') if isinstance(day.get('phases'), dict) else {}
                day_competencies = resolve_lesson_core_competencies(
                    ai_lesson_competencies=day.get('core_competencies') or overview_block.get('core_competencies'),
                    phase2_steps=day_phases.get('phase_2_main_activities'),
                    db_indicator_competencies=indicator.core_competencies,
                    subject_name=subject.name,
                    lesson_text=f"{day.get('focus', '')} {day.get('title', '')} {indicator.description}",
                )
                day['core_competencies'] = day_competencies
                day['reference'] = plan_reference['formatted']
                day['reference_apa'] = plan_reference
                for comp in day_competencies:
                    if comp not in all_resolved_competencies:
                        all_resolved_competencies.append(comp)
        if isinstance(parsed_plan.get('exemplar_lessons'), list):
            for ex_lesson in parsed_plan['exemplar_lessons']:
                if not isinstance(ex_lesson, dict):
                    continue
                ex_phases = ex_lesson.get('phases') if isinstance(ex_lesson.get('phases'), dict) else {}
                ex_competencies = resolve_lesson_core_competencies(
                    ai_lesson_competencies=ex_lesson.get('core_competencies'),
                    phase2_steps=ex_phases.get('phase_2_main_activities'),
                    db_indicator_competencies=indicator.core_competencies,
                    subject_name=subject.name,
                    lesson_text=f"{ex_lesson.get('title', '')} {ex_lesson.get('exemplar', '')} {indicator.description}",
                )
                ex_lesson['core_competencies'] = ex_competencies
                ex_lesson['reference'] = plan_reference['formatted']
                ex_lesson['reference_apa'] = plan_reference
                for comp in ex_competencies:
                    if comp not in all_resolved_competencies:
                        all_resolved_competencies.append(comp)

        if artifact_type == 'coverage_plan':
            has_teacher_indicators = bool(
                approved_performance_indicators_by_exemplar
                or approved_performance_indicators
            )
            parsed_plan['performance_indicators_source'] = (
                'teacher' if has_teacher_indicators else 'ai'
            )

        # The artifact type must travel with the payload so the viewer and the
        # saved-notes history can render the right document.
        parsed_plan['doc_type'] = doc_type
        if artifact_type in ('coverage_plan', 'indicator_based_lesson'):
            parsed_plan['artifact_type'] = artifact_type
        elif doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
            parsed_plan['artifact_type'] = 'single_indicator_learner_notes'
        else:
            parsed_plan['artifact_type'] = 'lesson_plan'
        parsed_plan['_week_number_defaulted'] = not week_number_provided

        # 6. Ensure authoritative curriculum metadata is strictly grounded in DB
        parsed_plan['curriculum_metadata'] = {
            "subject": subject.name,
            **(
                {
                    "language_variant": (
                        normalize_ghanaian_language_variant(language_variant)
                        or language_variant
                    )
                }
                if is_ghanaian_language_subject(subject.name) and language_variant
                else {}
            ),
            "level": level.name,
            "strand_code": strand.code,
            "strand_name": strand.name,
            "sub_strand_code": sub_strand.code,
            "sub_strand_name": sub_strand.name,
            "content_standard_code": content_standard.code,
            "content_standard_description": content_standard.description,
            "indicator_id": indicator.id,
            "indicator_code": indicator.code,
            "indicator_description": indicator.description,
            "indicator_source_page": getattr(indicator, 'source_page', '') or '',
            "reference": plan_reference['formatted'],
            "reference_apa": plan_reference,
            "core_competencies": all_resolved_competencies or indicator_competencies,
            "subject_specific_practices": indicator.subject_specific_practices,
            "exemplars": indicator.exemplars,
            "nb_alerts": indicator.nb_alerts,
            "projects": indicator.projects,
        }
        if artifact_type == 'indicator_based_lesson':
            parsed_plan['curriculum_metadata']['approved_performance_indicators'] = approved_performance_indicators
            parsed_plan['curriculum_metadata']['exemplar_note'] = (
                'Official exemplars are supporting references and do not determine lesson scope.'
                if exemplars else
                'No official exemplars are listed for this NaCCA indicator.'
            )

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            apply_teacher_source_material_to_plan(
                parsed_plan,
                teacher_source_material,
            )
            apply_indicator_source_materials_to_plan(
                parsed_plan,
                single_indicator_sources_by_code,
            )

        # 7. Persist to GeneratedLessonPlan (if enabled)
        # The record belongs to the SCHOOL: `school_id` is injected by
        # TenantAwareModel.save() from the authenticated user's tenant context, so
        # it is deliberately not set here. `teacher` records authorship only.
        if self.persist:
            parsed_class_size = int(class_size) if str(class_size).isdigit() else 35

            plan_record = None
            recovery_plan_id = None
            recovery_version = None
            try:
                if (
                    cover_all_exemplars
                    and doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
                    and coverage_plan_id
                    and regenerate_indexes
                ):
                    # Regenerating the leftovers rewrites the SAME document the teacher is
                    # looking at: rebuilt days replace the pending ones, untouched days and
                    # the teacher's own edits stay exactly where they were.
                    candidate = self._load_coverage_plan(coverage_plan_id, indicator)
                    if candidate is None:
                        return Response(
                            {
                                "error": (
                                    f"Coverage plan '{coverage_plan_id}' was not found for "
                                    f"indicator '{indicator.code}' in this school."
                                ),
                            },
                            status=status.HTTP_404_NOT_FOUND,
                        )
                    recovery_plan_id = candidate.pk
                    recovery_version = candidate.version
                    preserved_edits = (candidate.plan_data or {}).get('edits') or {}
                    if preserved_edits:
                        parsed_plan['edits'] = preserved_edits
                    updated = GeneratedLessonPlan.objects.filter(
                        pk=candidate.pk,
                        teacher=request.user,
                        version=candidate.version,
                    ).update(
                        plan_data=parsed_plan,
                        class_duration=duration_minutes_int,
                        class_size=parsed_class_size,
                        updated_at=timezone.now(),
                        version=F('version') + 1,
                    )
                    if not updated:
                        return Response(
                            {
                                "error": (
                                    "This coverage plan changed while its pending lessons "
                                    "were being regenerated. Reload it before retrying."
                                ),
                                "code": "stale_plan",
                            },
                            status=status.HTTP_409_CONFLICT,
                        )
                    candidate.refresh_from_db()
                    plan_record = candidate
                else:
                    plan_record = GeneratedLessonPlan.objects.create(
                        teacher=request.user,
                        indicator=indicator,
                        doc_type=doc_type,
                        class_duration=duration_minutes_int,
                        class_size=parsed_class_size,
                        plan_data=parsed_plan
                    )
            except DatabaseError:
                logger.exception(
                    "Generated lesson plan could not be persisted for indicator %s.",
                    indicator.code,
                )
                parsed_plan['_persistence_pending'] = True
                parsed_plan['_persistence_plan_id'] = recovery_plan_id
                parsed_plan['version'] = recovery_version
                parsed_plan['plan_id'] = None
                parsed_plan['persistence_message'] = (
                    "Your plan was generated, but it could not be saved to school history. "
                    "It is still available here; retry saving when the connection is available."
                )
            else:
                parsed_plan['plan_id'] = plan_record.id
                parsed_plan['version'] = plan_record.version
        else:
            parsed_plan['plan_id'] = None

        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
            and parsed_plan.get('plan_id') is None
            and isinstance(parsed_plan.get('study_notes'), dict)
        ):
            parsed_plan['_chat_token'] = issue_guest_chat_token(
                indicator_id=indicator.id,
                indicator_code=indicator.code,
                study_notes=parsed_plan['study_notes'],
                turns_used=0,
                language_variant=parsed_plan.get('curriculum_metadata', {}).get('language_variant', ''),
            )

        return Response(parsed_plan, status=status.HTTP_200_OK)


class PublicLessonPlanThrottle(AnonRateThrottle):
    scope = 'public_lesson_plan'


class PublicWeeklyPlanStepThrottle(AnonRateThrottle):
    scope = 'public_weekly_plan_steps'


class PublicAILessonPlanView(AILessonPlanView):
    """
    Public, unauthenticated AI generation endpoint for NaCCA documents.

    Allows anonymous users to generate Ghana Education Service (GES)
    lesson plans and study notes grounded in the official NaCCA taxonomy.
    Generation starts use the ``public_lesson_plan`` throttle scope
    (configurable via ``THROTTLE_PUBLIC_LESSON_PLAN``) when throttling is
    enabled. Weekly continuation steps use a separate
    ``public_weekly_plan_steps`` limit so one plan is not counted once per
    API call. Plans are returned directly to the client for local browser
    storage.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicLessonPlanThrottle]
    persist = False

    def get_throttles(self):
        if not settings.PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED:
            return []
        if self.request.data.get('weekly_plan') is True:
            step_throttles = [PublicWeeklyPlanStepThrottle()]
            if self.request.data.get('weekly_plan_step') == 'outline':
                step_throttles.append(PublicLessonPlanThrottle())
            return step_throttles
        return super().get_throttles()

    def post(self, request, *args, **kwargs):
        raw_visitor_id = request.data.get('visitor_id')
        weekly_step = request.data.get('weekly_plan_step')
        generation = None
        started_at = time.monotonic()

        if raw_visitor_id is not None:
            try:
                visitor_id = uuid.UUID(str(raw_visitor_id))
            except (ValueError, TypeError, AttributeError):
                return Response(
                    {"error": "The 'visitor_id' must be a valid UUID."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if weekly_step and weekly_step != 'outline':
                usage_id = request.data.get('usage_id')
                if usage_id is not None:
                    try:
                        generation = PublicPlanGeneration.objects.get(
                            pk=usage_id,
                            visitor_id=visitor_id,
                        )
                    except (PublicPlanGeneration.DoesNotExist, TypeError, ValueError):
                        return Response(
                            {'error': 'The public weekly-plan usage session was not found. Restart the outline step.'},
                            status=status.HTTP_404_NOT_FOUND,
                        )
                    except DatabaseError:
                        logger.exception("Could not load public generation metrics.")
                        generation = None
                    if generation:
                        generation.status = PublicPlanGeneration.STATUS_PENDING
                        generation.completed_at = None
                        try:
                            generation.save(update_fields=['status', 'completed_at'])
                        except DatabaseError:
                            logger.exception(
                                "Could not update public generation metrics %s.",
                                generation.pk,
                            )
                # Metrics are optional. Continue a weekly plan without a usage id
                # when the initial metrics write was unavailable.
            elif (
                request.data.get('prepare_learner_notes_indicators') is not True
                and request.data.get('prepare_indicator_based_lesson_indicators') is not True
                and request.data.get('prepare_performance_indicators') is not True
                and request.data.get('suggest_performance_indicators') is not True
            ):
                try:
                    generation = PublicPlanGeneration.objects.create(
                        visitor_id=visitor_id,
                        indicator_code=str(request.data.get('indicator_code') or '').strip()[:50],
                        subject=str(request.data.get('subject') or '').strip()[:100],
                        level=str(request.data.get('level') or '').strip()[:100],
                        doc_type=self._resolve_doc_type(
                            request.data.get('mode') or request.data.get('doc_type')
                        ),
                        is_regeneration=bool(
                            request.data.get('regenerate_indexes')
                            or request.data.get('plan_id')
                        ),
                    )
                except DatabaseError:
                    logger.exception("Could not create public generation metrics.")
                    generation = None

        response = None
        try:
            response = super().post(request, *args, **kwargs)
            if generation and response.status_code == status.HTTP_200_OK:
                response.data['usage_id'] = generation.pk
            return response
        finally:
            if generation:
                generation.duration_ms = (generation.duration_ms or 0) + max(
                    0, int((time.monotonic() - started_at) * 1000)
                )
                generation.http_status = response.status_code if response else None
                is_intermediate_weekly_step = (
                    isinstance(weekly_step, str)
                    and weekly_step in {'outline', 'lesson', 'phase'}
                    and response
                    and response.status_code == status.HTTP_200_OK
                )
                if is_intermediate_weekly_step:
                    generation.status = PublicPlanGeneration.STATUS_PENDING
                    generation.completed_at = None
                else:
                    generation.status = (
                        PublicPlanGeneration.STATUS_SUCCEEDED
                        if response and response.status_code == status.HTTP_200_OK
                        else PublicPlanGeneration.STATUS_FAILED
                    )
                    generation.completed_at = timezone.now()
                if (
                    response
                    and response.status_code == status.HTTP_200_OK
                    and weekly_step != 'outline'
                ):
                    generation.used_fallback = response.data.get('_ai_generated') is False
                try:
                    generation.save(update_fields=[
                        'duration_ms',
                        'http_status',
                        'status',
                        'completed_at',
                        'used_fallback',
                    ])
                except DatabaseError:
                    logger.exception(
                        "Could not record completion for public generation %s.",
                        generation.pk,
                    )


class PublicPlanFeedbackThrottle(AnonRateThrottle):
    scope = 'public_plan_feedback'


class PublicPlanFeedbackView(APIView):
    """Accepts one anonymous rating and optional detail for a generated plan."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicPlanFeedbackThrottle]

    def post(self, request, *args, **kwargs):
        raw_generation_id = request.data.get('generation_id')
        if (
            isinstance(raw_generation_id, bool)
            or not isinstance(raw_generation_id, (int, str))
            or (isinstance(raw_generation_id, str) and not raw_generation_id.isdecimal())
        ):
            return Response(
                {"error": "'generation_id' must be a positive integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        generation_id = int(raw_generation_id)
        if generation_id < 1:
            return Response(
                {"error": "'generation_id' must be a positive integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            visitor_id = uuid.UUID(str(request.data.get('visitor_id') or ''))
        except (ValueError, TypeError, AttributeError):
            return Response(
                {"error": "The 'visitor_id' must be a valid UUID."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        helpful = request.data.get('helpful')
        if not isinstance(helpful, bool):
            return Response(
                {"error": "'helpful' must be true or false."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reason = request.data.get('reason')
        if reason is None:
            reason = ''
        if not isinstance(reason, str):
            return Response(
                {"error": "'reason' must be text."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if reason not in dict(PublicPlanFeedback.REASON_CHOICES) and reason != '':
            return Response(
                {"error": "Select a valid feedback reason."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        comment = request.data.get('comment')
        if comment is None:
            comment = ''
        if not isinstance(comment, str):
            return Response(
                {"error": "'comment' must be text."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        comment = comment.strip()
        if len(comment) > 1000:
            return Response(
                {"error": "'comment' must be 1000 characters or fewer."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        generation = PublicPlanGeneration.objects.filter(
            pk=generation_id,
            visitor_id=visitor_id,
            status=PublicPlanGeneration.STATUS_SUCCEEDED,
        ).first()
        if generation is None:
            return Response(
                {"error": "Generated plan not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        _, created = PublicPlanFeedback.objects.update_or_create(
            generation=generation,
            defaults={
                'helpful': helpful,
                'reason': reason,
                'comment': comment,
            },
        )
        return Response(
            {"submitted": True},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
