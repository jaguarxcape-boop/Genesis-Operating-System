"""
SSE Streaming Views for NaCCA Study Notes (``learner_notes``).

Provides:
- ``POST /api/lessons/stream-notes/`` (authenticated, tenant-scoped persistence)
- ``POST /api/lessons/public/stream-notes/`` (anonymous, throttled, telemetry only)

Production safety guarantees:
- All validation, indicator resolution, feature-flag checks, and DRF throttling
  run BEFORE returning ``StreamingHttpResponse`` so errors return standard JSON
  HTTP statuses (400/401/403/404/429/503).
- ``close_old_connections()`` runs immediately before opening the upstream
  OpenRouter stream so no PostgreSQL connection is pinned while streaming.
- Tenant ``ContextVar`` (``school_id``) is captured before returning the
  streaming response and explicitly restored inside ``try / finally`` when
  persisting ``GeneratedLessonPlan`` (because ``TenantMiddleware`` clears its
  ``ContextVar`` as soon as the view returns ``StreamingHttpResponse``).
- ``CleanupStreamIterator.close()`` closes the upstream OpenRouter socket and
  marks incomplete ``PublicPlanGeneration`` rows as ``failed``.
"""

from __future__ import annotations

import json
import logging
import time
import uuid
from types import SimpleNamespace

from django.conf import settings
from django.db import DatabaseError, close_old_connections
from django.http import StreamingHttpResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.renderers import BaseRenderer, JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from portal.services.ai_service import (
    AIProviderPermanentError,
    AIProviderRateLimitError,
    AIService,
)
from portal.tenant_context import (
    clear_current_school_id,
    get_current_school_id,
    set_current_school_id,
)

from ..chat_security import issue_guest_chat_token
from ..curriculum import format_shs_curriculum_enrichment
from ..models import (
    CurriculumIndicator,
    GeneratedLessonPlan,
    PublicPlanGeneration,
)
from ..notes_stream_parser import StudyNotesStreamParser, VALID_BLOCK_KINDS
from ..pedagogy import (
    build_ghanaian_language_variant_directive,
    build_pedagogy_directive,
    normalize_ghanaian_language_variant,
)
from ..prompting import render_prompt
from ..references import build_apa_curriculum_reference
from ..source_materials import (
    MAX_SOURCE_CONTENT_LENGTH,
    build_learner_notes_source_directive,
    normalize_teacher_source_material,
)
from .ai_plan import PublicLessonPlanThrottle, _ghanaian_language_ai_call_kwargs
from .constants import _env_seconds, normalise_nacca_core_competencies
from .error_responses import validation_error_response
from .guards import PlanGuardsMixin

logger = logging.getLogger('portal')

MAX_CONTINUE_BLOCKS = 30
MAX_CONTINUE_TOTAL_CHARS = 60000
_CONTINUE_TAIL_CHARS = 1200


def _validate_continue_from(raw_continue_from) -> list[dict] | None:
    """
    Validate optional ``continue_from: {"blocks": [...]}`` resumption payload.
    Returns normalized blocks list, or ``None`` when omitted or empty.
    Raises ``ValueError`` with a user-safe detail message on invalid structure.
    """
    if raw_continue_from is None:
        return None
    if not isinstance(raw_continue_from, dict):
        raise ValueError("'continue_from' must be an object containing a 'blocks' list.")
    raw_blocks = raw_continue_from.get('blocks')
    if not isinstance(raw_blocks, list):
        raise ValueError("'continue_from.blocks' must be a list.")
    if not raw_blocks:
        return None
    if len(raw_blocks) > MAX_CONTINUE_BLOCKS:
        raise ValueError(f"'continue_from.blocks' cannot exceed {MAX_CONTINUE_BLOCKS} blocks.")

    validated: list[dict] = []
    total_chars = 0
    for idx, item in enumerate(raw_blocks):
        if not isinstance(item, dict):
            raise ValueError(f"continue_from.blocks[{idx}] must be an object.")
        kind = str(item.get('kind') or '').strip().lower()
        if kind not in VALID_BLOCK_KINDS:
            raise ValueError(f"Unsupported block kind '{kind}' in continue_from.blocks[{idx}].")

        raw_slot_id = item.get('slot_id')
        if raw_slot_id is not None and not isinstance(raw_slot_id, str):
            raise ValueError(f"continue_from.blocks[{idx}].slot_id must be a string.")
        slot_id = (raw_slot_id or '').strip()
        if len(slot_id) > 64:
            raise ValueError(f"continue_from.blocks[{idx}].slot_id is too long.")

        raw_title = item.get('title')
        if raw_title is not None and not isinstance(raw_title, str):
            raise ValueError(f"continue_from.blocks[{idx}].title must be a string.")
        title = (raw_title or '').strip()
        if len(title) > 300:
            raise ValueError(f"continue_from.blocks[{idx}].title is too long.")

        raw_text = item.get('text', '')
        if raw_text is not None and not isinstance(raw_text, str):
            raise ValueError(f"continue_from.blocks[{idx}].text must be a string.")
        text = raw_text or ''

        raw_closed = item.get('closed', True)
        if not isinstance(raw_closed, bool):
            raise ValueError(f"continue_from.blocks[{idx}].closed must be a boolean.")

        total_chars += len(text) + len(title) + len(slot_id)
        if total_chars > MAX_CONTINUE_TOTAL_CHARS:
            raise ValueError(
                f"Total 'continue_from' content cannot exceed {MAX_CONTINUE_TOTAL_CHARS:,} characters."
            )

        validated.append({
            'slot_id': slot_id,
            'kind': kind,
            'title': title,
            'text': text,
            'closed': raw_closed,
        })
    return validated


def _summarize_completed_block(block: dict) -> str:
    kind = block['kind']
    title = block['title']
    text = block['text'].strip()
    compact = ' '.join(text.split())
    preview = compact[:220] + ('...' if len(compact) > 220 else '')
    if kind == 'concept':
        heading = title or 'Untitled Concept'
        return f'- [concept] "{heading}": {preview or "(written)"}'
    if kind == 'misconceptions':
        bullet_count = sum(1 for line in text.splitlines() if line.strip())
        return f'- [misconceptions] ({bullet_count} lines written): {preview}'
    if kind == 'example':
        first_line = next((line.strip() for line in text.splitlines() if line.strip()), preview)
        return f'- [example] {first_line[:180]}'
    if kind == 'keywords':
        terms = []
        for line in text.splitlines():
            stripped = line.strip().lstrip('-*• ').strip()
            if ':' in stripped:
                terms.append(stripped.split(':', 1)[0].strip())
        term_list = ', '.join(terms[:15]) if terms else preview
        return f'- [keywords] Terms defined: {term_list}'
    label = f'{kind} ("{title}")' if title else kind
    return f'- [{label}] {preview or "(written)"}'


def _build_continuation_prompt_vars(continue_blocks: list[dict]) -> dict[str, str]:
    last_block = continue_blocks[-1]
    is_unclosed = not last_block['closed']
    completed_blocks = continue_blocks[:-1] if is_unclosed else continue_blocks

    if completed_blocks:
        already_written_summary = '\n'.join(
            _summarize_completed_block(block) for block in completed_blocks
        )
    else:
        already_written_summary = 'None yet (the first block was interrupted before finishing).'

    if is_unclosed:
        tail = last_block['text'][-_CONTINUE_TAIL_CHARS:]
        title_line = f' (title: "{last_block["title"]}")' if last_block['title'] else ''
        interrupted_instructions = (
            f"The last block (`{last_block['kind']}`{title_line}) was interrupted MID-STREAM and is STILL OPEN.\n"
            f"Exact end of text already delivered to the reader (continue IMMEDIATELY after the final character):\n"
            f"<<<TAIL_START>>>\n{tail}\n<<<TAIL_END>>>\n\n"
            f"CRITICAL RULES FOR THIS OPEN BLOCK:\n"
            f"- Begin your very first token immediately after the exact final character above.\n"
            f"- Do NOT repeat `<!-- block:{last_block['kind']} ... -->` or any already-delivered words.\n"
            f"- Finish this open block naturally, then emit a newline followed by the next `<!-- block:... -->` marker."
        )
    else:
        title_line = f' ("{last_block["title"]}")' if last_block['title'] else ''
        interrupted_instructions = (
            f"The last block (`{last_block['kind']}`{title_line}) finished cleanly and is CLOSED.\n"
            f"Begin your output IMMEDIATELY with the `<!-- block:... -->` marker for the first remaining section below."
        )

    present_kinds = {b['kind'] for b in continue_blocks}
    concept_count = sum(1 for b in continue_blocks if b['kind'] == 'concept')
    example_count = sum(1 for b in continue_blocks if b['kind'] == 'example')

    remaining_lines: list[str] = []
    if 'topic' not in present_kinds:
        remaining_lines.append('- `topic` (`<!-- block:topic -->`): concise topic title.')
    if 'overview' not in present_kinds:
        remaining_lines.append('- `overview` (`<!-- block:overview -->`): 5-8 complete sentences orienting the topic.')
    if concept_count < 4:
        needed_concepts = max(1, 4 - concept_count)
        remaining_lines.append(
            f'- `concept` (`<!-- block:concept title="..." -->`): write {needed_concepts} more distinct, '
            f'substantive concept section(s) not already covered above.'
        )
    if 'misconceptions' not in present_kinds:
        remaining_lines.append(
            '- `misconceptions` (`<!-- block:misconceptions -->`): common mistakes contrasted with accurate reasoning.'
        )
    if example_count < 4:
        needed_examples = max(1, 4 - example_count)
        remaining_lines.append(
            f'- `example` (`<!-- block:example -->`): write {needed_examples} more concrete worked example(s) '
            f'(each in its own block with `Question:`, `Steps:`, numbered steps, and `Answer:`).'
        )
    if 'activity' not in present_kinds:
        remaining_lines.append(
            '- `activity` (`<!-- block:activity -->`): one practical, no-special-equipment classroom/reflection activity.'
        )
    if 'keywords' not in present_kinds:
        remaining_lines.append(
            '- `keywords` (`<!-- block:keywords -->`): 8 to 12+ key terms with clear contextual definitions.'
        )
    if 'summary' not in present_kinds:
        remaining_lines.append(
            '- `summary` (`<!-- block:summary -->`): thorough 8-10 sentence synthesis of the core ideas and applications.'
        )

    if not remaining_lines:
        remaining_required_blocks = (
            'All required block kinds have already started. Finish the currently open block completely '
            'and stop without opening duplicate sections.'
        )
    else:
        remaining_required_blocks = '\n'.join(remaining_lines)

    return {
        'ALREADY_WRITTEN_SUMMARY': already_written_summary,
        'INTERRUPTED_BLOCK_INSTRUCTIONS': interrupted_instructions,
        'REMAINING_REQUIRED_BLOCKS': remaining_required_blocks,
    }


def _format_sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _is_complete_study_notes(study_notes: dict) -> bool:
    if not isinstance(study_notes, dict):
        return False
    intro = str(study_notes.get('introduction') or '').strip()
    sections = study_notes.get('sections') if isinstance(study_notes.get('sections'), list) else []
    key_words = study_notes.get('key_words') if isinstance(study_notes.get('key_words'), list) else []
    summary = str(study_notes.get('summary') or '').strip()
    return bool(intro) and len(sections) >= 2 and bool(key_words or summary)


class CleanupStreamIterator:
    """Guarantees ``on_close()`` runs idempotently on EOF or client abort."""

    def __init__(self, generator, on_close):
        self._generator = generator
        self._on_close = on_close
        self._closed = False

    def __iter__(self):
        return self

    def __next__(self):
        return next(self._generator)

    def close(self):
        if self._closed:
            return
        self._closed = True
        try:
            if hasattr(self._generator, 'close'):
                self._generator.close()
        finally:
            if self._on_close:
                self._on_close()


class EventStreamRenderer(BaseRenderer):
    """Allows DRF content negotiation to accept ``Accept: text/event-stream``."""

    media_type = 'text/event-stream'
    format = 'txt'
    charset = 'utf-8'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        if isinstance(data, (dict, list)):
            return json.dumps(data, ensure_ascii=False).encode(self.charset)
        return data


class StreamLearnerNotesView(APIView):
    """
    Authenticated SSE endpoint that streams delimiter-framed Markdown study notes
    and persists the compiled canonical ``study_notes`` JSON to PostgreSQL.
    """

    permission_classes = [permissions.IsAuthenticated]
    renderer_classes = [EventStreamRenderer, JSONRenderer]
    persist = True

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        # Keep pre-stream/DRF error payloads as application/json even when the
        # client requests Accept: text/event-stream; StreamingHttpResponse
        # bypasses DRF renderers entirely.
        if isinstance(response, Response):
            response.accepted_renderer = JSONRenderer()
            response.accepted_media_type = JSONRenderer.media_type
            response.renderer_context = self.get_renderer_context()
            if hasattr(response, 'headers') and 'Content-Type' in response.headers:
                del response.headers['Content-Type']
        return response

    def _start_stream(self, request, *, generation_pk: int | None = None):
        if not getattr(settings, 'STUDY_NOTES_STREAMING_ENABLED', False):
            return Response(
                {
                    'error': 'Live streaming for study notes is currently disabled.',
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

        try:
            continue_blocks = _validate_continue_from(request.data.get('continue_from'))
        except ValueError as exc:
            return Response(
                {'error': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        indicator_code = str(request.data.get('indicator_code') or '').strip()
        indicator_id = request.data.get('indicator_id')
        subject_name_filter = str(request.data.get('subject') or '').strip()
        level_name_filter = str(request.data.get('level') or '').strip()

        if not indicator_code and indicator_id is None:
            return validation_error_response(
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
        if subject_name_filter:
            qs = qs.filter(
                content_standard__sub_strand__strand__subject__name__iexact=subject_name_filter
            )
        if level_name_filter:
            qs = qs.filter(
                content_standard__sub_strand__strand__level__name__iexact=level_name_filter
            )
        if indicator_id is not None:
            try:
                qs = qs.filter(pk=int(indicator_id))
            except (TypeError, ValueError):
                return Response(
                    {'error': "'indicator_id' must be a valid integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        match_count = qs.count()
        if match_count > 1:
            matched_subjects = list(
                qs.values_list(
                    'content_standard__sub_strand__strand__subject__name', flat=True
                ).distinct()
            )
            return Response(
                {
                    'error': (
                        f"Indicator code '{indicator_code}' is ambiguous across "
                        f"{', '.join(matched_subjects)}. Include 'indicator_id', 'subject', and 'level'."
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        indicator = qs.first()
        if not indicator:
            return Response(
                {
                    'error': f"Curriculum indicator '{indicator_code or indicator_id}' was not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        content_standard = indicator.content_standard
        sub_strand = content_standard.sub_strand
        strand = sub_strand.strand
        subject = strand.subject
        level = strand.level

        raw_language_variant = str(request.data.get('language_variant') or '').strip()
        language_variant = ''
        if is_ghanaian_language_subject(subject.name):
            language_variant = normalize_ghanaian_language_variant(raw_language_variant)
            if not language_variant:
                return validation_error_response(
                    'Select a valid Ghanaian Language variety (Asante Twi, Akuapem Twi, or Fante).',
                    source_field='class_subject',
                    field_context={'field': 'language_variant'},
                )

        try:
            teacher_source_material = normalize_teacher_source_material(
                request.data.get('teacher_source_material')
            )
        except ValueError as exc:
            return validation_error_response(
                str(exc),
                source_field='source_material',
                field_context={'scope': 'teacher_source'},
                suggested_fix={'kind': 'skip_source_material', 'label': 'Continue without material'},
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

        # Build NaCCA context & streaming prompts
        exemplars = [str(ex).strip() for ex in (indicator.exemplars or []) if str(ex).strip()]
        exemplars_formatted = '\n'.join(f'- {ex}' for ex in exemplars) or 'None listed'
        indicator_competencies = normalise_nacca_core_competencies(indicator.core_competencies)
        competencies_formatted = ', '.join(indicator_competencies) or 'Critical Thinking, Communication'
        practices_formatted = ', '.join(indicator.subject_specific_practices or []) or 'Standard NaCCA Practices'

        nacca_context = (
            f"AUTHORITATIVE NaCCA CURRICULUM CONTEXT:\n"
            f"- Subject: {subject.name}\n"
            f"- Level: {level.name}\n"
            f"- Strand: {strand.code} - {strand.name}\n"
            f"- Sub-Strand: {sub_strand.code} - {sub_strand.name}\n"
            f"- Content Standard: {content_standard.code} - {content_standard.description}\n"
            f"- Indicator: {indicator.code} - {indicator.description}\n"
            f"- Official Exemplars:\n{exemplars_formatted}\n"
            f"- Core Competencies: {competencies_formatted}\n"
            f"- Subject Practices: {practices_formatted}"
        )
        shs_enrichment = format_shs_curriculum_enrichment(
            indicator,
            sub_strand=sub_strand,
            offering=strand.offering,
        )
        if shs_enrichment:
            nacca_context = f'{nacca_context}\n\n{shs_enrichment}'

        pedagogy_directive = build_pedagogy_directive(subject.name)
        variant_directive = build_ghanaian_language_variant_directive(
            subject.name,
            language_variant,
            require_phases_in_target_language=False,
        )
        if variant_directive:
            pedagogy_directive = f'{pedagogy_directive}\n\n{variant_directive}'

        teacher_notes = str(request.data.get('teacher_notes') or '').strip()
        system_prompt = render_prompt(
            'learner_notes/stream_instructions.txt',
            {
                'NACCA_CONTEXT': nacca_context,
                'LEVEL_NAME': level.name,
                'PRACTICES_FORMATTED': practices_formatted,
                'COMPETENCIES_FORMATTED': competencies_formatted,
                'PEDAGOGY_DIRECTIVE': pedagogy_directive,
            },
        )
        if notes_source_directive:
            system_prompt = f'{system_prompt}\n\n{notes_source_directive}'

        if continue_blocks:
            system_prompt = (
                f'{system_prompt}\n\n'
                'CONTINUATION MODE OVERRIDE (supersedes Rule 9 start-block instruction): '
                'You are RESUMING an interrupted study-notes stream. Do NOT restart from '
                '`<!-- block:topic -->` and do NOT repeat already-completed blocks. '
                'Follow the exact resumption instructions in the user message.'
            )
            cont_vars = _build_continuation_prompt_vars(continue_blocks)
            user_prompt = render_prompt(
                'learner_notes/stream_continue_request.txt',
                {
                    'SUBJECT_NAME': subject.name,
                    'LEVEL_NAME': level.name,
                    'INDICATOR_CODE': indicator.code,
                    'INDICATOR_DESCRIPTION': indicator.description,
                    'CONTENT_STANDARD_CODE': content_standard.code,
                    'CONTENT_STANDARD_DESCRIPTION': content_standard.description,
                    'TEACHER_GUIDANCE': teacher_notes or 'Standard GES curriculum coverage',
                    'STRAND_CODE': strand.code,
                    'STRAND_NAME': strand.name,
                    'SUB_STRAND_CODE': sub_strand.code,
                    'SUB_STRAND_NAME': sub_strand.name,
                    **cont_vars,
                },
            )
        else:
            user_prompt = render_prompt(
                'learner_notes/stream_request.txt',
                {
                    'SUBJECT_NAME': subject.name,
                    'LEVEL_NAME': level.name,
                    'INDICATOR_CODE': indicator.code,
                    'INDICATOR_DESCRIPTION': indicator.description,
                    'CONTENT_STANDARD_CODE': content_standard.code,
                    'CONTENT_STANDARD_DESCRIPTION': content_standard.description,
                    'TEACHER_GUIDANCE': teacher_notes or 'Standard GES curriculum coverage',
                    'STRAND_CODE': strand.code,
                    'STRAND_NAME': strand.name,
                    'SUB_STRAND_CODE': sub_strand.code,
                    'SUB_STRAND_NAME': sub_strand.name,
                },
            )

        # Preserve specialized Ghanaian Language model routing.
        lang_kwargs = _ghanaian_language_ai_call_kwargs(subject.name)
        if lang_kwargs.get('model_overrides', {}).get('openrouter'):
            models = list(lang_kwargs['model_overrides']['openrouter'])
        else:
            models = list(provider_config.get('openrouter_models') or [AIService.DEFAULT_OPENROUTER_MODEL])

        # Snapshot ORM & tenant context into plain values BEFORE returning StreamingHttpResponse.
        week_number_provided = 'week_number' in request.data
        raw_week = request.data.get('week_number') if week_number_provided else None
        week_number = int(raw_week) if raw_week is not None and str(raw_week).isdigit() else None
        raw_duration = request.data.get('duration_minutes', 60)
        duration_minutes_int = int(raw_duration) if str(raw_duration).isdigit() else 60
        raw_class_size = request.data.get('class_size', 35)
        parsed_class_size = int(raw_class_size) if str(raw_class_size).isdigit() else 35

        indicator_pk = indicator.pk
        subject_name = subject.name
        level_name = level.name
        strand_code = strand.code
        strand_name = strand.name
        sub_strand_code = sub_strand.code
        sub_strand_name = sub_strand.name
        cs_code = content_standard.code
        cs_desc = content_standard.description
        indicator_code_val = indicator.code
        indicator_desc = indicator.description
        source_page = getattr(indicator, 'source_page', '') or ''
        subject_specific_practices = list(indicator.subject_specific_practices or [])
        nb_alerts = list(indicator.nb_alerts or [])
        projects = list(indicator.projects or [])
        plan_reference = build_apa_curriculum_reference(
            subject.name,
            level.name,
            [indicator],
            offering=getattr(strand, 'offering', None),
            language_variant=language_variant,
        )
        indicator_stub = SimpleNamespace(exemplars=exemplars)

        should_persist = bool(self.persist)
        school_id = (
            get_current_school_id() or getattr(request.user, 'school_id', None)
            if should_persist
            else None
        )
        user_id = request.user.pk if request.user.is_authenticated else None
        budget_seconds = _env_seconds('AI_GENERATION_BUDGET_SECONDS', 120.0)

        # Free idle PostgreSQL connections before waiting on the upstream LLM stream.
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
            duration_ms = max(0, int((time.monotonic() - started_at) * 1000))
            try:
                PublicPlanGeneration.objects.filter(pk=generation_pk).update(
                    status=PublicPlanGeneration.STATUS_FAILED,
                    http_status=http_status,
                    duration_ms=duration_ms,
                    completed_at=timezone.now(),
                )
            except DatabaseError:
                logger.exception(
                    'Could not mark failed public streaming generation %s.',
                    generation_pk,
                )

        def on_close():
            close_fn = stream_state['close_upstream']
            stream_state['close_upstream'] = None
            if close_fn is not None:
                close_fn()
            if not stream_state['completed']:
                _finalize_public_failure(http_status=499)

        def event_generator():
            ttft_ms = None
            parser = StudyNotesStreamParser()
            if continue_blocks:
                parser.seed_existing_blocks(continue_blocks)
            try:
                yield _format_sse(
                    'thinking',
                    {
                        'stage': 'resuming_stream' if continue_blocks else 'curriculum_loaded',
                        'label': (
                            'Resuming study notes…'
                            if continue_blocks
                            else f'Loaded NaCCA indicator {indicator_code_val}'
                        ),
                    },
                )

                delta_iter, close_upstream_fn = AIService.stream_openrouter_text(
                    api_key=api_key,
                    prompt=user_prompt,
                    system_prompt=system_prompt,
                    temperature=0.2,
                    max_tokens=8192,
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
                        payload = {k: v for k, v in ev.items() if k != 'event'}
                        yield _format_sse(ev_type, payload)

                for ev in parser.finish():
                    ev_type = ev['event']
                    payload = {k: v for k, v in ev.items() if k != 'event'}
                    yield _format_sse(ev_type, payload)

                study_notes = parser.to_canonical_study_notes(fallback_topic=sub_strand_name)
                study_notes['week'] = week_number if week_number is not None else 1

                if not _is_complete_study_notes(study_notes):
                    logger.warning(
                        'Streaming study notes incomplete for %s (sections=%d, intro_len=%d).',
                        indicator_code_val,
                        len(study_notes.get('sections') or []),
                        len(str(study_notes.get('introduction') or '')),
                    )
                    _finalize_public_failure(http_status=503)
                    yield _format_sse(
                        'error',
                        {
                            'code': 'incomplete_notes',
                            'detail': 'The AI returned incomplete study notes. Please try generating again.',
                        },
                    )
                    return

                plan_data = {
                    'doc_type': GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES,
                    'artifact_type': 'single_indicator_learner_notes',
                    '_ai_generated': True,
                    '_week_number_defaulted': not week_number_provided,
                    'created_on': timezone.now().isoformat(),
                    'curriculum_metadata': {
                        'subject': subject_name,
                        **(
                            {'language_variant': language_variant}
                            if is_ghanaian_language_subject(subject_name) and language_variant
                            else {}
                        ),
                        'level': level_name,
                        'strand_code': strand_code,
                        'strand_name': strand_name,
                        'sub_strand_code': sub_strand_code,
                        'sub_strand_name': sub_strand_name,
                        'content_standard_code': cs_code,
                        'content_standard_description': cs_desc,
                        'indicator_id': indicator_pk,
                        'indicator_code': indicator_code_val,
                        'indicator_description': indicator_desc,
                        'indicator_source_page': source_page,
                        'reference': plan_reference['formatted'],
                        'reference_apa': plan_reference,
                        'core_competencies': indicator_competencies,
                        'subject_specific_practices': subject_specific_practices,
                        'exemplars': exemplars,
                        'nb_alerts': nb_alerts,
                        'projects': projects,
                    },
                    'study_notes': study_notes,
                }
                PlanGuardsMixin._guard_learner_notes_block(plan_data, indicator_stub)

                plan_id = None
                version = None
                if should_persist:
                    prev_school_id = get_current_school_id()
                    try:
                        if school_id is not None:
                            set_current_school_id(school_id)
                        plan_record = GeneratedLessonPlan.objects.create(
                            teacher_id=user_id,
                            indicator_id=indicator_pk,
                            doc_type=GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES,
                            class_duration=duration_minutes_int,
                            class_size=parsed_class_size,
                            plan_data=plan_data,
                        )
                        plan_id = plan_record.id
                        version = plan_record.version
                        plan_data['plan_id'] = plan_id
                        plan_data['version'] = version
                    except DatabaseError:
                        logger.exception(
                            'Streamed study notes could not be persisted for indicator %s.',
                            indicator_code_val,
                        )
                        plan_data['_persistence_pending'] = True
                        plan_data['plan_id'] = None
                        plan_data['version'] = None
                        plan_data['persistence_message'] = (
                            'Your study notes were generated, but could not be saved to school history. '
                            'They are still available here; retry saving when the connection is available.'
                        )
                    finally:
                        if prev_school_id is not None:
                            set_current_school_id(prev_school_id)
                        else:
                            clear_current_school_id()
                else:
                    plan_data['plan_id'] = None

                chat_session_token = None
                if plan_data.get('plan_id') is None and isinstance(plan_data.get('study_notes'), dict):
                    chat_session_token = issue_guest_chat_token(
                        indicator_id=indicator_pk,
                        indicator_code=indicator_code_val,
                        study_notes=plan_data['study_notes'],
                        turns_used=0,
                        language_variant=language_variant or '',
                    )
                    plan_data['_chat_token'] = chat_session_token

                duration_ms = max(0, int((time.monotonic() - started_at) * 1000))
                if generation_pk and not stream_state['public_finalized']:
                    stream_state['public_finalized'] = True
                    try:
                        PublicPlanGeneration.objects.filter(pk=generation_pk).update(
                            status=PublicPlanGeneration.STATUS_SUCCEEDED,
                            http_status=200,
                            duration_ms=duration_ms,
                            used_fallback=False,
                            completed_at=timezone.now(),
                        )
                    except DatabaseError:
                        logger.exception(
                            'Could not record completion for public streaming generation %s.',
                            generation_pk,
                        )

                stream_state['completed'] = True
                logger.info(
                    'study_notes_stream_complete indicator=%s ttft_ms=%s duration_ms=%d marker_fallback=%s persist=%s',
                    indicator_code_val,
                    ttft_ms,
                    duration_ms,
                    parser.used_heading_fallback,
                    should_persist,
                )
                yield _format_sse(
                    'complete',
                    {
                        'plan_id': plan_id,
                        'version': version,
                        'usage_id': generation_pk,
                        'chat_session_token': chat_session_token,
                        'plan_data': plan_data,
                        'stats': {
                            'duration_ms': duration_ms,
                            'ttft_ms': ttft_ms,
                            'marker_fallback_used': parser.used_heading_fallback,
                            'fallback_used': False,
                            'continued': bool(continue_blocks),
                        },
                    },
                )
            except AIProviderRateLimitError as exc:
                logger.warning('Study notes stream rate limited for %s: %s', indicator_code_val, exc)
                _finalize_public_failure(http_status=429)
                yield _format_sse(
                    'error',
                    {
                        'code': 'rate_limited',
                        'detail': 'AI service is temporarily busy. Please wait a moment and try again.',
                        'retry_after_seconds': exc.retry_after_seconds,
                    },
                )
            except (AIProviderPermanentError, Exception):
                logger.exception('Study notes stream failed for %s.', indicator_code_val)
                _finalize_public_failure(http_status=503)
                yield _format_sse(
                    'error',
                    {
                        'code': 'stream_failed',
                        'detail': 'Connection interrupted while generating study notes. Please regenerate.',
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
        # Prevent Django's GZipMiddleware from buffering the SSE stream inside
        # compress_sequence() until EOF and swallowing CleanupStreamIterator.close().
        response['Content-Encoding'] = 'identity'
        return response

    def post(self, request, *args, **kwargs):
        return self._start_stream(request, generation_pk=None)


class PublicStreamLearnerNotesView(StreamLearnerNotesView):
    """
    Public, unauthenticated SSE endpoint for streaming NaCCA study notes.
    Throttled via ``public_lesson_plan`` and logs telemetry metadata only.
    """

    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicLessonPlanThrottle]
    persist = False

    def get_throttles(self):
        if not settings.PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED:
            return []
        return super().get_throttles()

    def post(self, request, *args, **kwargs):
        raw_visitor_id = request.data.get('visitor_id')
        generation = None
        if raw_visitor_id is not None:
            try:
                visitor_id = uuid.UUID(str(raw_visitor_id))
            except (ValueError, TypeError, AttributeError):
                return Response(
                    {"error": "The 'visitor_id' must be a valid UUID."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                generation = PublicPlanGeneration.objects.create(
                    visitor_id=visitor_id,
                    indicator_code=str(request.data.get('indicator_code') or '').strip()[:50],
                    subject=str(request.data.get('subject') or '').strip()[:100],
                    level=str(request.data.get('level') or '').strip()[:100],
                    doc_type=GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES,
                    is_regeneration=bool(request.data.get('plan_id')),
                )
            except DatabaseError:
                logger.exception('Could not create public streaming generation metrics.')
                generation = None

        response = self._start_stream(
            request,
            generation_pk=generation.pk if generation else None,
        )
        # If pre-stream validation failed before opening SSE, finalize the pending telemetry row.
        if generation and not isinstance(response, StreamingHttpResponse):
            try:
                PublicPlanGeneration.objects.filter(pk=generation.pk).update(
                    status=PublicPlanGeneration.STATUS_FAILED,
                    http_status=response.status_code,
                    completed_at=timezone.now(),
                )
            except DatabaseError:
                logger.exception(
                    'Could not record pre-stream failure for public generation %s.',
                    generation.pk,
                )
        return response
