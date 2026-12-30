"""
SSE Streaming Views for Weekly & Indicator-Based Teacher Lesson Plans.

Provides:
- ``POST /api/lessons/stream-plan/`` (authenticated staff)
- ``POST /api/lessons/public/stream-plan/`` (anonymous, throttled, telemetry only)

Supports ``weekly_plan_step`` in ``{'outline', 'lesson', 'phase'}``.
``finalize`` remains a fast synchronous validation + persistence call on
``AILessonPlanView`` / ``PublicAILessonPlanView`` since it makes zero AI calls.

Production safety guarantees (matching ``stream_notes.py``):
- All validation, feature-flag checks, indicator lookups, and DRF throttling
  run BEFORE returning ``StreamingHttpResponse`` so errors return standard JSON
  HTTP statuses (400/401/403/404/429/503).
- ``close_old_connections()`` runs before opening the upstream OpenRouter
  stream so no DB connection is pinned while streaming.
- No global ``WEEKLY_GENERATION_LOCK`` contention across concurrent threads.
- ``CleanupStreamIterator.close()`` closes the upstream OpenRouter socket
  immediately on client cancel/disconnect and updates ``PublicPlanGeneration``.
"""

from __future__ import annotations

import json
import logging
import math
import time
import uuid

from django.conf import settings
from django.db import DatabaseError, close_old_connections
from django.http import StreamingHttpResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from portal.services.ai_service import (
    AIProviderPermanentError,
    AIProviderRateLimitError,
    AIService,
)

from ..lesson_stream_parser import LessonPlanStreamParser, OutlineStreamParser
from ..models import (
    CurriculumIndicator,
    GeneratedLessonPlan,
    PublicPlanGeneration,
)
from ..outcomes import normalize_lesson_performance_indicators
from ..pedagogy import (
    build_ghanaian_language_phase_reminder,
    find_english_leaks_in_phases,
    normalize_ghanaian_language_variant,
)
from ..prompting import render_prompt
from ..source_materials import (
    apply_indicator_source_materials_to_plan,
    build_indicator_material_policy_directive,
    build_indicator_source_passages,
    build_teacher_source_directive,
    has_poetry_source_context,
    normalize_indicator_source_material,
    normalize_teacher_source_material,
)
from .ai_plan import (
    PublicLessonPlanThrottle,
    PublicWeeklyPlanStepThrottle,
    _ghanaian_language_ai_call_kwargs,
)
from .constants import _env_seconds, normalise_nacca_core_competencies
from .error_responses import build_pi_error_metadata, validation_error_response
from .guards import PlanGuardsMixin
from .stream_notes import CleanupStreamIterator, EventStreamRenderer, _format_sse
from .weekly import (
    MAX_WEEKLY_CONTEXT_CHARS,
    MAX_WEEKLY_INDICATORS,
    MAX_WEEKLY_LESSONS,
    MAX_WEEKLY_SOURCE_CONTEXT_CHARS,
    MAX_WEEKLY_TEACHER_NOTES,
    WEEKLY_STEP_BUDGET_SECONDS,
    WeeklyPlanMixin,
    build_subject_guidance,
)

logger = logging.getLogger('portal')

_PHASE_STREAM_SHAPES = {
    'phase_1_starter': (
        '<!-- block:starter_teacher duration="10" -->\n'
        '1. Concrete teacher action opening the lesson.\n'
        '<!-- block:starter_learner -->\n'
        '1. Concrete learner action during the starter.'
    ),
    'phase_2_main_activities': (
        '<!-- block:activity_teacher index="1" title="Clear activity title" duration="25" '
        'competencies="Critical Thinking and Problem Solving (CP)" -->\n'
        '1. Teacher modelling and facilitation steps.\n'
        '<!-- block:activity_learner index="1" -->\n'
        '1. Learner guided and independent practice.\n'
        '<!-- block:board_notes title="Key Notes for Learners" -->\n'
        '### Key Ideas\n'
        '- Concise learner-facing board note point.\n'
        '<!-- block:exercises -->\n'
        '1. Complete answerable class exercise 1.\n'
        '2. Complete answerable class exercise 2.'
    ),
    'phase_3_reflection': (
        '<!-- block:reflection_plenary duration="10" -->\n'
        'Concise plenary summary checking understanding.\n'
        '<!-- block:reflection_questions -->\n'
        '1. Complete formative assessment question 1.\n'
        '2. Complete formative assessment question 2.\n'
        '<!-- block:reflection_homework -->\n'
        '1. Short, feasible homework task.'
    ),
}


class StreamLessonPlanView(WeeklyPlanMixin, PlanGuardsMixin, APIView):
    """Authenticated SSE endpoint streaming weekly/indicator lesson plans."""

    permission_classes = [permissions.IsAuthenticated]
    renderer_classes = [EventStreamRenderer, JSONRenderer]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if isinstance(response, Response):
            response.accepted_renderer = JSONRenderer()
            response.accepted_media_type = JSONRenderer.media_type
            response.renderer_context = self.get_renderer_context()
            if hasattr(response, 'headers') and 'Content-Type' in response.headers:
                del response.headers['Content-Type']
        return response

    def _resolve_primary_indicator(self, request):
        indicator_code = str(request.data.get('indicator_code') or '').strip()
        indicator_id = request.data.get('indicator_id')
        subject_filter = str(request.data.get('subject') or '').strip()
        level_filter = str(request.data.get('level') or '').strip()

        if not indicator_code and indicator_id is None:
            raw_codes = request.data.get('indicator_codes')
            if isinstance(raw_codes, list) and raw_codes and isinstance(raw_codes[0], str):
                indicator_code = raw_codes[0].strip()

        if not indicator_code and indicator_id is None:
            return None, validation_error_response(
                "Missing required 'indicator_code'.",
                source_field='nacca_indicators',
            )

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level',
            'content_standard__sub_strand__strand__offering',
        )
        if indicator_code:
            qs = qs.filter(code__iexact=indicator_code)
        if subject_filter:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_filter)
        if level_filter:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_filter)
        if indicator_id is not None:
            try:
                qs = qs.filter(pk=int(indicator_id))
            except (TypeError, ValueError):
                return None, validation_error_response(
                    "'indicator_id' must be a valid integer.",
                    source_field='nacca_indicators',
                )

        if qs.count() > 1:
            matched_subjects = list(
                qs.values_list('content_standard__sub_strand__strand__subject__name', flat=True).distinct()
            )
            return None, validation_error_response(
                (
                    f"Indicator code '{indicator_code}' is ambiguous across "
                    f"{', '.join(matched_subjects)}. Include 'indicator_id', 'subject', and 'level'."
                ),
                source_field='class_subject',
            )

        indicator = qs.first()
        if not indicator:
            return None, validation_error_response(
                f"Curriculum indicator '{indicator_code or indicator_id}' was not found.",
                source_field='nacca_indicators',
                http_status=status.HTTP_404_NOT_FOUND,
            )
        return indicator, None

    def _start_stream(
        self,
        request,
        *,
        generation_pk: int | None = None,
        prior_duration_ms: int = 0,
    ):
        if not getattr(settings, 'LESSON_PLAN_STREAMING_ENABLED', False):
            return Response(
                {
                    'error': 'Live streaming for lesson plans is currently disabled.',
                    'code': 'streaming_disabled',
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        provider_config = AIService.get_provider_config()
        api_key = provider_config.get('openrouter_api_key')
        if not api_key:
            return Response(
                {
                    'error': 'AI streaming service is not configured.',
                    'code': 'ai_unconfigured',
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        step = str(request.data.get('weekly_plan_step') or '').strip()
        if step not in {'outline', 'lesson', 'phase'}:
            return Response(
                {'error': "weekly_plan_step must be 'outline', 'lesson', or 'phase' for streaming."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        primary_indicator, err_resp = self._resolve_primary_indicator(request)
        if err_resp is not None:
            return err_resp

        sub_strand = primary_indicator.content_standard.sub_strand
        strand = sub_strand.strand
        subject = strand.subject
        level = strand.level

        raw_codes = request.data.get('indicator_codes')
        if not isinstance(raw_codes, list) or not raw_codes:
            return validation_error_response(
                "'indicator_codes' must be a non-empty list for a weekly plan.",
                source_field='nacca_indicators',
            )
        if len(raw_codes) > MAX_WEEKLY_INDICATORS:
            return validation_error_response(
                f'A weekly plan can include at most {MAX_WEEKLY_INDICATORS} indicators.',
                source_field='nacca_indicators',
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

        raw_duration = request.data.get('duration_minutes', 60)
        try:
            duration_minutes = int(raw_duration)
        except (TypeError, ValueError):
            return validation_error_response(
                'Available minutes per lesson must be an integer between 30 and 120.',
                source_field='teaching_time',
                field_context={'field': 'duration_minutes'},
                suggested_fix={'kind': 'set_duration', 'duration_minutes': 60, 'label': 'Set duration to 60 minutes'},
            )
        if not 30 <= duration_minutes <= 120:
            clamped_dur = min(120, max(30, duration_minutes))
            return validation_error_response(
                'Available minutes per lesson must be between 30 and 120.',
                source_field='teaching_time',
                field_context={'field': 'duration_minutes'},
                suggested_fix={
                    'kind': 'set_duration',
                    'duration_minutes': clamped_dur,
                    'label': f'Set duration to {clamped_dur} minutes',
                },
            )

        raw_class_size = request.data.get('class_size', 35)
        try:
            class_size = int(raw_class_size)
        except (TypeError, ValueError):
            class_size = 35
        if not 5 <= class_size <= 100:
            clamped_size = min(100, max(5, class_size))
            return validation_error_response(
                'Class size must be between 5 and 100 learners.',
                source_field='class_details',
                field_context={'field': 'class_size'},
                suggested_fix={
                    'kind': 'set_class_size',
                    'class_size': clamped_size,
                    'label': f'Set class size to {clamped_size} learners',
                },
            )

        raw_week = request.data.get('week_number')
        week_number = int(raw_week) if raw_week is not None and str(raw_week).isdigit() else 1
        teacher_notes = str(request.data.get('teacher_notes') or '').strip()
        if len(teacher_notes) > MAX_WEEKLY_TEACHER_NOTES:
            return validation_error_response(
                f'Teacher guidance cannot exceed {MAX_WEEKLY_TEACHER_NOTES} characters.',
                source_field='class_details',
                field_context={'field': 'teacher_notes', 'max_length': MAX_WEEKLY_TEACHER_NOTES},
                suggested_fix={
                    'kind': 'trim_teacher_notes',
                    'max_length': MAX_WEEKLY_TEACHER_NOTES,
                    'label': f'Trim guidance to {MAX_WEEKLY_TEACHER_NOTES} characters',
                },
            )

        lesson_count_mode = request.data.get('lesson_count_mode', 'ai_decide')
        if lesson_count_mode not in {'ai_decide', 'teacher_selected'}:
            return validation_error_response(
                "lesson_count_mode must be 'ai_decide' or 'teacher_selected'.",
                source_field='teaching_time',
                field_context={'field': 'lesson_count_mode'},
            )
        requested_lesson_count = None
        if lesson_count_mode == 'teacher_selected':
            raw_lc = request.data.get('lesson_count')
            if isinstance(raw_lc, bool) or not str(raw_lc or '').isdigit():
                return validation_error_response(
                    'lesson_count must be a whole number from 1 to 5.',
                    source_field='teaching_time',
                    field_context={'field': 'lesson_count'},
                )
            requested_lesson_count = int(raw_lc)
            if not 1 <= requested_lesson_count <= MAX_WEEKLY_LESSONS:
                return validation_error_response(
                    f'lesson_count must be between 1 and {MAX_WEEKLY_LESSONS}.',
                    source_field='teaching_time',
                    field_context={'field': 'lesson_count'},
                )

        try:
            supplied_days = request.data.get('teaching_days') or []
            requested_teaching_days = self._weekly_list(
                supplied_days, 'teaching_days', maximum=5, max_item_length=12,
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
        requested_teaching_days = [day for day in valid_weekdays if day in requested_teaching_days]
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
                'content_standard__sub_strand__strand__offering',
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

        # Indicator source materials
        indicator_source_materials_by_code = {}
        raw_indicator_sources = request.data.get('indicator_source_materials_by_code', {})
        if raw_indicator_sources is not None:
            if not isinstance(raw_indicator_sources, dict):
                return validation_error_response(
                    'Indicator source materials must be grouped by selected curriculum code.',
                    source_field='source_material',
                )
            total_source_chars = 0
            for code, raw_source in raw_indicator_sources.items():
                if code not in codes:
                    return validation_error_response(
                        'Uploaded source material must belong to a selected curriculum indicator.',
                        source_field='source_material',
                        field_context={'indicator_code': code},
                    )
                try:
                    item = by_code[code]
                    standard = item.content_standard
                    normalized_source = normalize_indicator_source_material(
                        raw_source,
                        expected_identity={
                            'subject': subject.name,
                            'level': level.name,
                            'strand_code': strand.code,
                            'sub_strand_code': sub_strand.code,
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
                total_source_chars += len(normalized_source['content'])
                indicator_source_materials_by_code[code] = normalized_source
            if total_source_chars > MAX_WEEKLY_SOURCE_CONTEXT_CHARS:
                return validation_error_response(
                    'Uploaded source text exceeds the weekly streaming limit.',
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
            contexts.append({
                'indicator_code': item.code,
                'indicator_description': item.description,
                'content_standard_code': standard.code,
                'content_standard_description': standard.description,
                'core_competencies': normalise_nacca_core_competencies(item.core_competencies or []),
                'subject_specific_practices': item.subject_specific_practices or [],
                'official_exemplars': list(item.exemplars or []),
                'nb_alerts': item.nb_alerts or [],
                'projects': item.projects or [],
            })
        context_json = json.dumps(contexts, ensure_ascii=False)
        if len(context_json) > MAX_WEEKLY_CONTEXT_CHARS:
            return validation_error_response(
                'The selected curriculum scope is too large for one weekly generation.',
                source_field='nacca_indicators',
            )

        language_variant = str(request.data.get('language_variant') or '').strip()
        normalized_language_variant = (
            normalize_ghanaian_language_variant(language_variant)
            if is_ghanaian_language_subject(subject.name) else None
        )
        if is_ghanaian_language_subject(subject.name) and not normalized_language_variant:
            return validation_error_response(
                'Select a valid Ghanaian Language variety (Asante Twi, Akuapem Twi, or Fante).',
                source_field='class_subject',
                field_context={'field': 'language_variant'},
            )
        phase_language_requirement = build_ghanaian_language_phase_reminder(
            subject.name, language_variant,
        )

        approved_indicators_by_code = {}
        raw_indicators_by_code = request.data.get('approved_performance_indicators_by_code')
        if isinstance(raw_indicators_by_code, dict):
            for code, values in raw_indicators_by_code.items():
                if code not in codes or not isinstance(values, list) or not values:
                    continue
                try:
                    approved_indicators_by_code[code] = normalize_lesson_performance_indicators(
                        values,
                        minimum=1,
                        maximum=5,
                        subject_name=subject.name,
                        language_variant=language_variant,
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
        raw_approved_indicators = request.data.get('approved_performance_indicators') or []
        if len(codes) == 1 and codes[0] not in approved_indicators_by_code and isinstance(raw_approved_indicators, list) and raw_approved_indicators:
            try:
                approved_indicators_by_code[codes[0]] = normalize_lesson_performance_indicators(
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
            if expected_lesson_count is not None and min_lessons <= MAX_WEEKLY_LESSONS:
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
                    suggested_fix={
                        'kind': 'set_lesson_count',
                        'lesson_count': min_lessons,
                        'label': f'Switch to {min_lessons} lessons',
                    },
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

        approved_indicators = [
            outcome for code in codes for outcome in approved_indicators_by_code.get(code, [])
        ]
        approved_catalog_by_code, approved_outcome_by_id = self._build_approved_outcome_catalog(
            codes, approved_indicators_by_code,
        )
        poetry_source_context = has_poetry_source_context(
            contexts, approved_indicators_by_code, approved_indicators, teacher_notes,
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
        teacher_source_directive = build_teacher_source_directive(teacher_source_material)
        per_indicator_material_directive = build_indicator_material_policy_directive(
            indicator_source_materials_by_code,
        )
        if per_indicator_material_directive:
            teacher_source_directive = (
                f'{teacher_source_directive}\n\n{per_indicator_material_directive}'
            )

        # Step-specific validation & prompt preparation (all before StreamingHttpResponse)
        outline = None
        selected_lesson = None
        lesson_index = 0
        phase_name = ''
        weekly_lesson = None
        indicator_descriptions = {code: by_code[code].description for code in codes}
        selected_indicators_json = json.dumps(
            [{'code': item.code, 'description': item.description} for item in indicators],
            ensure_ascii=False,
        )
        outline_teacher_indicators_context = json.dumps(
            approved_catalog_by_code, ensure_ascii=False,
        )

        if step in {'lesson', 'phase'}:
            try:
                raw_outline = request.data.get('weekly_outline')
                self._apply_approved_weekly_indicators_to_outline(raw_outline, approved_indicators_by_code)
                outline = self._validate_weekly_outline(
                    raw_outline, codes,
                    expected_count=expected_lesson_count,
                    indicator_descriptions=indicator_descriptions,
                    approved_performance_indicators_by_code=approved_indicators_by_code,
                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                    source_passages_by_code=source_passages_by_code,
                    subject_name=subject.name,
                    language_variant=language_variant,
                )
            except (TypeError, ValueError) as exc:
                return Response({'error': f'Invalid weekly outline: {exc}'}, status=status.HTTP_400_BAD_REQUEST)

            raw_lesson_index = request.data.get('lesson_index')
            if isinstance(raw_lesson_index, bool) or not str(raw_lesson_index).isdigit():
                return Response({'error': 'lesson_index must be a valid outline index.'}, status=status.HTTP_400_BAD_REQUEST)
            lesson_index = int(raw_lesson_index)
            if not 0 <= lesson_index < len(outline['lessons']):
                return Response({'error': 'lesson_index is outside the weekly outline.'}, status=status.HTTP_400_BAD_REQUEST)
            selected_lesson = outline['lessons'][lesson_index]
            lesson_contexts = [
                ctx for ctx in contexts if ctx['indicator_code'] in selected_lesson['indicator_codes']
            ]

            if step == 'phase':
                phase_name = str(request.data.get('phase_name') or '').strip()
                if phase_name not in _PHASE_STREAM_SHAPES:
                    return Response(
                        {'error': 'phase_name must be phase_1_starter, phase_2_main_activities, or phase_3_reflection.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                weekly_lesson = request.data.get('weekly_lesson')
                if not isinstance(weekly_lesson, dict):
                    return Response({'error': 'weekly_lesson must be supplied when retrying a phase.'}, status=status.HTTP_400_BAD_REQUEST)
                phase_req_map = {
                    'phase_1_starter': 'Write Phase 1 Starter teacher and learner activities with realistic duration.',
                    'phase_2_main_activities': 'Write 1 to 4 Main Activities, clear learner board notes, and at least 2 complete class exercises.',
                    'phase_3_reflection': 'Write Reflection plenary summary, at least 2 formative assessment questions, and at least 1 feasible homework task.',
                }
                system_prompt = render_prompt(
                    'weekly_plan/phase_retry/stream_instructions.txt',
                    {
                        'PHASE_NAME': phase_name,
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                        'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                        'CURRENT_LESSON_CONTENT': json.dumps(weekly_lesson, ensure_ascii=False),
                        'DURATION_MINUTES': duration_minutes,
                        'PHASE_STREAM_SHAPE': _PHASE_STREAM_SHAPES[phase_name],
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                            subject.name, language_variant, require_phases_in_target_language=True,
                        ),
                    },
                )
                system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'
                user_prompt = render_prompt(
                    'weekly_plan/phase_retry/stream_request.txt',
                    {
                        'LESSON_NUMBER': lesson_index + 1,
                        'TOTAL_LESSONS': len(outline['lessons']),
                        'WEEK_NUMBER': week_number,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'PHASE_NAME': phase_name,
                        'PHASE_REQUIREMENTS': phase_req_map[phase_name],
                        'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
                    },
                )
            else:
                system_prompt = render_prompt(
                    'weekly_plan/lesson/stream_instructions.txt',
                    {
                        'SUBJECT_NAME': subject.name,
                        'LEVEL_NAME': level.name,
                        'SUB_STRAND_NAME': sub_strand.name,
                        'LESSON_CURRICULUM_CONTEXT': json.dumps(lesson_contexts, ensure_ascii=False),
                        'APPROVED_LESSON_OUTLINE': json.dumps(selected_lesson, ensure_ascii=False),
                        'DURATION_MINUTES': duration_minutes,
                        'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                            subject.name, language_variant, require_phases_in_target_language=True,
                        ),
                    },
                )
                system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'
                user_prompt = render_prompt(
                    'weekly_plan/lesson/stream_request.txt',
                    {
                        'LESSON_NUMBER': lesson_index + 1,
                        'TOTAL_LESSONS': len(outline['lessons']),
                        'WEEK_NUMBER': week_number,
                        'DURATION_MINUTES': duration_minutes,
                        'CLASS_SIZE': class_size,
                        'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                        'SELECTED_INDICATOR_CODES': ', '.join(selected_lesson['indicator_codes']),
                        'PHASE_LANGUAGE_REQUIREMENT': phase_language_requirement,
                    },
                )
        else:
            # step == 'outline'
            system_prompt = render_prompt(
                'weekly_plan/outline/stream_instructions.txt',
                {
                    'SUBJECT_NAME': subject.name,
                    'LEVEL_NAME': level.name,
                    'SUB_STRAND_NAME': sub_strand.name,
                    'OFFICIAL_CURRICULUM_CONTEXT': context_json,
                    'TEACHER_APPROVED_PERFORMANCE_INDICATORS': outline_teacher_indicators_context,
                    'INDICATOR_SOURCE_MATERIALS': json.dumps(source_passages_context, ensure_ascii=False),
                    'SELECTED_INDICATORS': selected_indicators_json,
                    'LESSON_COUNT_INSTRUCTION': lesson_count_instruction,
                    'DURATION_MINUTES': duration_minutes,
                    'SUBJECT_PEDAGOGY_GUIDANCE': build_subject_guidance(
                        subject.name, language_variant, require_phases_in_target_language=False,
                    ),
                },
            )
            system_prompt = f'{system_prompt}\n\n{teacher_source_directive}'
            user_prompt = render_prompt(
                'weekly_plan/outline/stream_request.txt',
                {
                    'WEEK_NUMBER': week_number,
                    'DURATION_MINUTES': duration_minutes,
                    'CLASS_SIZE': class_size,
                    'TEACHER_GUIDANCE': teacher_notes or 'None provided.',
                },
            )

        lang_kwargs = _ghanaian_language_ai_call_kwargs(subject.name)
        if lang_kwargs.get('model_overrides', {}).get('openrouter'):
            models = list(lang_kwargs['model_overrides']['openrouter'])
        else:
            models = list(provider_config.get('openrouter_models') or [AIService.DEFAULT_OPENROUTER_MODEL])

        subject_name = subject.name
        level_name = level.name
        offering = getattr(strand, 'offering', None)
        primary_code = primary_indicator.code
        budget_seconds = _env_seconds('AI_GENERATION_BUDGET_SECONDS', 90.0)

        # Free idle PostgreSQL connections before waiting on upstream LLM stream.
        close_old_connections()

        started_at = time.monotonic()
        stream_state = {
            'close_upstream': None,
            'completed': False,
            'public_finalized': False,
        }

        def _finalize_public_failure(http_status: int = 503):
            if not generation_pk or stream_state['public_finalized']:
                return
            stream_state['public_finalized'] = True
            duration_ms = prior_duration_ms + max(0, int((time.monotonic() - started_at) * 1000))
            try:
                PublicPlanGeneration.objects.filter(pk=generation_pk).update(
                    status=PublicPlanGeneration.STATUS_FAILED,
                    http_status=http_status,
                    duration_ms=duration_ms,
                    completed_at=timezone.now(),
                )
            except DatabaseError:
                logger.exception('Could not mark failed public lesson stream %s.', generation_pk)

        def _finalize_public_success():
            if not generation_pk or stream_state['public_finalized']:
                return
            stream_state['public_finalized'] = True
            duration_ms = prior_duration_ms + max(0, int((time.monotonic() - started_at) * 1000))
            try:
                # Mirror PublicAILessonPlanView: intermediate weekly steps stay pending
                # until the final synchronous finalize step marks the session succeeded.
                PublicPlanGeneration.objects.filter(pk=generation_pk).update(
                    status=PublicPlanGeneration.STATUS_PENDING,
                    http_status=200,
                    duration_ms=duration_ms,
                    used_fallback=False,
                    completed_at=None,
                )
            except DatabaseError:
                logger.exception('Could not update succeeded public lesson stream %s.', generation_pk)

        def on_close():
            close_fn = stream_state['close_upstream']
            stream_state['close_upstream'] = None
            if close_fn is not None:
                close_fn()
            if not stream_state['completed']:
                _finalize_public_failure(http_status=499)

        def event_generator():
            ttft_ms = None
            parser = OutlineStreamParser() if step == 'outline' else LessonPlanStreamParser()
            thinking_labels = {
                'outline': f'Mapping NaCCA outcomes for {subject_name} ({level_name})…',
                'lesson': f'Drafting Lesson {lesson_index + 1} for {subject_name} ({level_name})…',
                'phase': f'Completing {phase_name.replace("_", " ")} for Lesson {lesson_index + 1}…',
            }
            try:
                yield _format_sse(
                    'thinking',
                    {
                        'stage': f'{step}_started',
                        'label': thinking_labels[step],
                        'step': step,
                        **({'lesson_index': lesson_index} if step != 'outline' else {}),
                    },
                )

                delta_iter, close_upstream_fn = AIService.stream_openrouter_text(
                    api_key=api_key,
                    prompt=user_prompt,
                    system_prompt=system_prompt,
                    temperature=0.2,
                    max_tokens=6144,
                    models=models,
                    deadline=time.monotonic() + budget_seconds,
                )
                stream_state['close_upstream'] = close_upstream_fn

                for chunk in delta_iter:
                    if not chunk:
                        continue
                    if ttft_ms is None:
                        ttft_ms = max(0, int((time.monotonic() - started_at) * 1000))
                    for ev in parser.feed(chunk):
                        ev_type = ev['event']
                        ev_payload = {k: v for k, v in ev.items() if k != 'event'}
                        yield _format_sse(ev_type, ev_payload)

                for ev in parser.finish():
                    ev_type = ev['event']
                    ev_payload = {k: v for k, v in ev.items() if k != 'event'}
                    yield _format_sse(ev_type, ev_payload)

                if not parser.saw_marker:
                    _finalize_public_failure(http_status=502)
                    yield _format_sse(
                        'error',
                        {
                            'code': 'unstructured_stream',
                            'detail': 'The AI stream did not follow the lesson block structure.',
                        },
                    )
                    return

                yield _format_sse(
                    'thinking',
                    {
                        'stage': 'validating',
                        'label': 'Checking timing, outcomes, and curriculum alignment…',
                        'step': step,
                    },
                )

                if step == 'outline':
                    compiled_outline = parser.to_canonical_outline(codes)
                    self._sanitize_weekly_outline_text(compiled_outline)
                    self._resolve_outline_approved_outcomes(
                        compiled_outline, approved_indicators_by_code, approved_outcome_by_id,
                    )
                    self._apply_approved_weekly_indicators_to_outline(
                        compiled_outline, approved_indicators_by_code,
                    )
                    self._repartition_overfull_outline_lessons(
                        compiled_outline, expected_count=expected_lesson_count,
                    )
                    if normalized_language_variant:
                        self._repair_ghanaian_language_outline_indicators(
                            compiled_outline,
                            subject_name=subject_name,
                            language_variant=language_variant,
                            approved_by_code=approved_indicators_by_code,
                            budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                        )
                    validated_outline = None
                    validation_exc = None
                    try:
                        validated_outline = self._validate_weekly_outline(
                            compiled_outline, codes,
                            expected_count=expected_lesson_count,
                            indicator_descriptions=indicator_descriptions,
                            repair_generated_verbs=True,
                            approved_performance_indicators_by_code=approved_indicators_by_code,
                            indicator_source_materials_by_code=indicator_source_materials_by_code,
                            source_passages_by_code=source_passages_by_code,
                            subject_name=subject_name,
                            language_variant=language_variant,
                        )
                    except ValueError as exc:
                        validation_exc = exc
                        source_mismatch = (
                            'source excerpt does not match the uploaded text' in str(exc)
                        )
                        if not source_mismatch:
                            reconciled_count = self._reconcile_missing_approved_outcomes(
                                compiled_outline,
                                codes,
                                approved_indicators_by_code,
                                approved_outcome_by_id,
                                expected_count=expected_lesson_count,
                                indicator_source_materials_by_code=indicator_source_materials_by_code,
                            )
                            if reconciled_count > 0:
                                try:
                                    validated_outline = self._validate_weekly_outline(
                                        compiled_outline, codes,
                                        expected_count=expected_lesson_count,
                                        indicator_descriptions=indicator_descriptions,
                                        repair_generated_verbs=True,
                                        approved_performance_indicators_by_code=approved_indicators_by_code,
                                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                                        source_passages_by_code=source_passages_by_code,
                                        subject_name=subject_name,
                                        language_variant=language_variant,
                                    )
                                    logger.info(
                                        'Reconciled %s missing teacher-approved streamed outline outcome(s) for %s.',
                                        reconciled_count, primary_code,
                                    )
                                except ValueError as reconciled_exc:
                                    validation_exc = reconciled_exc

                    if validated_outline is None:
                        yield _format_sse(
                            'thinking',
                            {
                                'stage': 'repairing_outline',
                                'label': 'Reconciling coverage and repairing lesson sequence…',
                                'step': step,
                            },
                        )
                        missing_codes = self._missing_weekly_outline_codes(compiled_outline, codes)
                        missing_approved_outcomes = self._missing_weekly_approved_outcomes(
                            compiled_outline, approved_indicators_by_code, approved_outcome_by_id,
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
                                    source_passages_context, ensure_ascii=False,
                                ),
                                'EXPECTED_LESSON_COUNT': (
                                    f'Create exactly {expected_lesson_count} lessons.'
                                    if expected_lesson_count is not None
                                    else (
                                        f'Choose the fewest workable count between 1 and '
                                        f'{MAX_WEEKLY_LESSONS} lessons based on the performance-indicator workload.'
                                    )
                                ),
                                'OUTLINE_VALIDATION_ERROR': str(validation_exc),
                            },
                        )
                        repair_system = f'{repair_system}\n\n{teacher_source_directive}'
                        repair_prompt = render_prompt(
                            'weekly_plan/outline/repair_request.txt',
                            {
                                'ORIGINAL_OUTLINE': json.dumps(compiled_outline, ensure_ascii=False),
                                'SELECTED_INDICATORS': selected_indicators_json,
                                'MISSING_INDICATOR_CODES': json.dumps(missing_codes),
                                'MISSING_APPROVED_OUTCOMES': json.dumps(
                                    missing_approved_outcomes, ensure_ascii=False,
                                ),
                                'OUTLINE_VALIDATION_ERROR': str(validation_exc),
                                'INDICATOR_SOURCE_MATERIALS': json.dumps(
                                    source_passages_context, ensure_ascii=False,
                                ),
                            },
                        )
                        repaired_outline, _repair_err, _repair_provider = self._weekly_ai_generate(
                            prompt=repair_prompt,
                            system_message=repair_system,
                            temperature=0.2,
                            budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                            subject_name=subject_name,
                            language_variant=language_variant,
                        )
                        if not isinstance(repaired_outline, dict):
                            raise validation_exc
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
                                subject_name=subject_name,
                                language_variant=language_variant,
                                approved_by_code=approved_indicators_by_code,
                                budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                            )
                        try:
                            validated_outline = self._validate_weekly_outline(
                                repaired_outline, codes,
                                expected_count=expected_lesson_count,
                                indicator_descriptions=indicator_descriptions,
                                repair_generated_verbs=True,
                                approved_performance_indicators_by_code=approved_indicators_by_code,
                                indicator_source_materials_by_code=indicator_source_materials_by_code,
                                source_passages_by_code=source_passages_by_code,
                                subject_name=subject_name,
                                language_variant=language_variant,
                            )
                        except ValueError as repair_exc:
                            repair_source_mismatch = (
                                'source excerpt does not match the uploaded text' in str(repair_exc)
                            )
                            if not repair_source_mismatch:
                                reconciled_after_repair = self._reconcile_missing_approved_outcomes(
                                    repaired_outline,
                                    codes,
                                    approved_indicators_by_code,
                                    approved_outcome_by_id,
                                    expected_count=expected_lesson_count,
                                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                                )
                                if reconciled_after_repair > 0:
                                    validated_outline = self._validate_weekly_outline(
                                        repaired_outline, codes,
                                        expected_count=expected_lesson_count,
                                        indicator_descriptions=indicator_descriptions,
                                        repair_generated_verbs=True,
                                        approved_performance_indicators_by_code=approved_indicators_by_code,
                                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                                        source_passages_by_code=source_passages_by_code,
                                        subject_name=subject_name,
                                        language_variant=language_variant,
                                    )
                                    logger.info(
                                        'Reconciled %s missing teacher-approved outline outcome(s) after repair for %s.',
                                        reconciled_after_repair, primary_code,
                                    )
                            if validated_outline is None:
                                raise repair_exc

                    for idx, outline_lesson in enumerate(validated_outline['lessons']):
                        outline_lesson['official_indicators'] = [
                            {
                                'code': code,
                                'description': by_code[code].description,
                            }
                            for code in outline_lesson['indicator_codes']
                        ]
                        if requested_teaching_days and idx < len(requested_teaching_days):
                            outline_lesson['weekday'] = requested_teaching_days[idx]
                    duration_ms = max(0, int((time.monotonic() - started_at) * 1000))
                    _finalize_public_success()
                    stream_state['completed'] = True
                    yield _format_sse(
                        'complete',
                        {
                            'weekly_plan': True,
                            'weekly_plan_step': 'outline',
                            'weekly_outline': validated_outline,
                            'usage_id': generation_pk,
                            'stats': {'duration_ms': duration_ms, 'ttft_ms': ttft_ms},
                        },
                    )
                    return

                if step == 'lesson':
                    compiled_lesson = parser.to_canonical_lesson(
                        selected_lesson, duration_minutes=duration_minutes,
                    )
                    remaining_leaks = []
                    if normalized_language_variant and isinstance(compiled_lesson.get('phases'), dict):
                        leaking = find_english_leaks_in_phases(
                            compiled_lesson['phases'], subject_name, language_variant,
                        )
                        if leaking:
                            yield _format_sse(
                                'thinking',
                                {
                                    'stage': 'language_repair',
                                    'label': f'Checking {normalized_language_variant} phase accuracy…',
                                    'step': step,
                                },
                            )
                            repaired_phases, remaining_leaks = self._repair_ghanaian_language_phases(
                                compiled_lesson['phases'],
                                subject_name=subject_name,
                                language_variant=language_variant,
                                budget_seconds=WEEKLY_STEP_BUDGET_SECONDS,
                            )
                            compiled_lesson['phases'] = repaired_phases

                    self._sanitize_weekly_text(compiled_lesson)
                    self._resolve_lesson_indicator_coverage(compiled_lesson, selected_lesson)
                    normalised = self._validate_partial_weekly_lesson(
                        compiled_lesson,
                        lesson_index,
                        by_code,
                        duration_minutes,
                        indicator_source_materials_by_code=indicator_source_materials_by_code,
                        source_passages_by_code=source_passages_by_code,
                        subject_name=subject_name,
                        language_variant=normalized_language_variant or language_variant,
                    )
                    if remaining_leaks:
                        existing_missing = list(normalised.get('missing_phases') or [])
                        for leak_phase in remaining_leaks:
                            if leak_phase not in existing_missing:
                                existing_missing.append(leak_phase)
                        normalised['missing_phases'] = existing_missing
                    normalised['title'] = selected_lesson['title']
                    normalised['focus'] = selected_lesson['focus']
                    normalised['performance_indicators'] = selected_lesson['performance_indicators']
                    apply_indicator_source_materials_to_plan(
                        {'teaching_days': [normalised]},
                        indicator_source_materials_by_code,
                    )

                    duration_ms = max(0, int((time.monotonic() - started_at) * 1000))
                    _finalize_public_success()
                    stream_state['completed'] = True
                    yield _format_sse(
                        'complete',
                        {
                            'weekly_plan': True,
                            'weekly_plan_step': 'lesson',
                            'lesson_index': lesson_index,
                            'lesson': normalised,
                            'usage_id': generation_pk,
                            'stats': {'duration_ms': duration_ms, 'ttft_ms': ttft_ms},
                        },
                    )
                    return

                # step == 'phase'
                bundle = parser.to_phase_bundle(phase_name, duration_minutes=duration_minutes)
                if not bundle:
                    raise ValueError('The AI stream did not return the requested phase.')
                updated_lesson = dict(weekly_lesson)
                current_phases = updated_lesson.get('phases')
                updated_phases = dict(current_phases) if isinstance(current_phases, dict) else {}
                updated_phases.update(bundle)
                updated_lesson['phases'] = updated_phases
                self._sanitize_weekly_text(updated_lesson)
                self._resolve_lesson_indicator_coverage(updated_lesson, selected_lesson)
                updated_lesson = self._validate_partial_weekly_lesson(
                    updated_lesson,
                    lesson_index,
                    by_code,
                    duration_minutes,
                    indicator_source_materials_by_code=indicator_source_materials_by_code,
                    source_passages_by_code=source_passages_by_code,
                    subject_name=subject_name,
                    language_variant=normalized_language_variant or language_variant,
                )
                if phase_name in (updated_lesson.get('missing_phases') or []):
                    raise ValueError('The regenerated phase is still incomplete.')
                if normalized_language_variant:
                    leaking = find_english_leaks_in_phases(
                        updated_lesson.get('phases'), subject_name, language_variant,
                    )
                    if phase_name in leaking:
                        raise ValueError(
                            f'{phase_name} must be written entirely in {normalized_language_variant}.'
                        )

                duration_ms = max(0, int((time.monotonic() - started_at) * 1000))
                _finalize_public_success()
                stream_state['completed'] = True
                yield _format_sse(
                    'complete',
                    {
                        'weekly_plan': True,
                        'weekly_plan_step': 'phase',
                        'lesson_index': lesson_index,
                        'phase_name': phase_name,
                        'lesson': updated_lesson,
                        'usage_id': generation_pk,
                        'stats': {'duration_ms': duration_ms, 'ttft_ms': ttft_ms},
                    },
                )
            except AIProviderRateLimitError as exc:
                logger.warning('Lesson plan stream rate limited for %s: %s', primary_code, exc)
                _finalize_public_failure(http_status=429)
                yield _format_sse(
                    'error',
                    {
                        'code': 'rate_limited',
                        'detail': 'AI service is temporarily busy. Please wait a moment and try again.',
                        'retry_after_seconds': exc.retry_after_seconds,
                    },
                )
            except ValueError as exc:
                logger.warning('Lesson plan stream validation failed for %s (%s): %s', primary_code, step, exc)
                _finalize_public_failure(http_status=502)
                yield _format_sse(
                    'error',
                    {
                        'code': 'validation_failed',
                        'detail': f'Generated {step} did not pass validation: {exc}',
                    },
                )
            except (AIProviderPermanentError, Exception):
                logger.exception('Lesson plan stream failed for %s (%s).', primary_code, step)
                _finalize_public_failure(http_status=503)
                yield _format_sse(
                    'error',
                    {
                        'code': 'stream_failed',
                        'detail': 'Connection interrupted while generating the lesson plan. Please retry.',
                    },
                )

        response = StreamingHttpResponse(
            CleanupStreamIterator(event_generator(), on_close),
            content_type='text/event-stream; charset=utf-8',
            status=status.HTTP_200_OK,
        )
        response['Cache-Control'] = 'no-cache, no-transform'
        response['X-Accel-Buffering'] = 'no'
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Encoding'] = 'identity'
        return response

    def post(self, request, *args, **kwargs):
        return self._start_stream(request, generation_pk=None)


class PublicStreamLessonPlanView(StreamLessonPlanView):
    """Public, unauthenticated SSE endpoint for streaming weekly/indicator lesson plans."""

    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicLessonPlanThrottle]

    def get_throttles(self):
        if not settings.PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED:
            return []
        weekly_step = str(self.request.data.get('weekly_plan_step') or '').strip()
        if weekly_step in {'lesson', 'phase'}:
            return [PublicWeeklyPlanStepThrottle()]
        if weekly_step == 'outline':
            return [PublicWeeklyPlanStepThrottle(), PublicLessonPlanThrottle()]
        return super().get_throttles()

    def post(self, request, *args, **kwargs):
        raw_visitor_id = request.data.get('visitor_id')
        weekly_step = str(request.data.get('weekly_plan_step') or '').strip()
        generation = None
        if raw_visitor_id is not None:
            try:
                visitor_id = uuid.UUID(str(raw_visitor_id))
            except (ValueError, TypeError, AttributeError):
                return Response(
                    {"error": "The 'visitor_id' must be a valid UUID."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            usage_id = request.data.get('usage_id')
            if weekly_step and weekly_step != 'outline' and usage_id is not None:
                try:
                    generation = PublicPlanGeneration.objects.get(
                        pk=usage_id,
                        visitor_id=visitor_id,
                    )
                except (PublicPlanGeneration.DoesNotExist, TypeError, ValueError):
                    return Response(
                        {
                            'error': (
                                'The public weekly-plan usage session was not found. '
                                'Restart the outline step.'
                            ),
                        },
                        status=status.HTTP_404_NOT_FOUND,
                    )
                except DatabaseError:
                    logger.exception('Could not load public lesson streaming generation metrics.')
                    generation = None
                if generation:
                    generation.status = PublicPlanGeneration.STATUS_PENDING
                    generation.completed_at = None
                    try:
                        generation.save(update_fields=['status', 'completed_at'])
                    except DatabaseError:
                        logger.exception(
                            'Could not update public lesson streaming generation %s.',
                            generation.pk,
                        )
            else:
                try:
                    generation = PublicPlanGeneration.objects.create(
                        visitor_id=visitor_id,
                        indicator_code=str(request.data.get('indicator_code') or '').strip()[:50],
                        subject=str(request.data.get('subject') or '').strip()[:100],
                        level=str(request.data.get('level') or '').strip()[:100],
                        doc_type=GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN,
                        is_regeneration=bool(
                            request.data.get('regenerate_indexes')
                            or request.data.get('plan_id')
                        ),
                    )
                except DatabaseError:
                    logger.exception('Could not create public lesson streaming generation metrics.')
                    generation = None

        response = self._start_stream(
            request,
            generation_pk=generation.pk if generation else None,
            prior_duration_ms=(generation.duration_ms or 0) if generation else 0,
        )
        if generation and not isinstance(response, StreamingHttpResponse):
            try:
                PublicPlanGeneration.objects.filter(pk=generation.pk).update(
                    status=PublicPlanGeneration.STATUS_FAILED,
                    http_status=response.status_code,
                    completed_at=timezone.now(),
                )
            except DatabaseError:
                logger.exception(
                    'Could not record pre-stream failure for public lesson generation %s.',
                    generation.pk,
                )
        return response
