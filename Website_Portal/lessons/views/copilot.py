import json
import logging

from django.db import DatabaseError
from django.db.models import F
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.throttling import AnonRateThrottle

from portal.services.ai_service import AIService
from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from ..models import CurriculumIndicator, GeneratedLessonPlan
from ..pedagogy import (
    build_ghanaian_language_outcome_override,
    normalize_ghanaian_language_variant,
)
from ..prompting import read_prompt_text, render_prompt
from ..richtext import normalise_note_blocks
from .constants import _env_seconds

logger = logging.getLogger('portal')


FIELD_HELP_ACTIONS = {
    'enrich_field', 'align_nacca', 'generate_example',
    'simplify', 'fix_grammar', 'regenerate_field',
}
NOTES_REFINE_ACTION = 'refine_study_notes'
NOTES_QUIZ_ACTION = 'generate_notes_quiz'
PUBLIC_COPILOT_ACTIONS = FIELD_HELP_ACTIONS | {NOTES_REFINE_ACTION, NOTES_QUIZ_ACTION}


class PublicQuickHelpThrottle(AnonRateThrottle):
    scope = 'public_quick_help'


class AILessonCopilotView(APIView):
    """
    AI Pedagogical Copilot view for targeted, structured additions & updates
    to GES/NaCCA lesson plans and study notes.

    Actions:
    - 'differentiate': Scaffolding & extension strategies for remedial/fast learners.
    - 'warmup_game': Interactive 5-minute Phase 1 starter game.
    - 'ghana_context': Authentic Ghanaian cultural, environmental, & industry context.
    - 'refine_study_notes': ChatGPT-style whole-note or single-section refinement.
    """
    permission_classes = [permissions.IsAuthenticated]

    def _is_public_copilot_request(self):
        return str(self.request.data.get('action') or '').strip().lower() in PUBLIC_COPILOT_ACTIONS

    def get_permissions(self):
        # Field-level suggestions and study-notes refinements only return JSON
        # for the browser to review; they never load or modify a saved school plan.
        # Permit these actions in the public planner while keeping plan-level
        # actions private.
        permission_classes = (
            [permissions.AllowAny]
            if self._is_public_copilot_request()
            else self.permission_classes
        )
        return [permission() for permission in permission_classes]

    def get_throttles(self):
        if self._is_public_copilot_request() and not self.request.user.is_authenticated:
            return [PublicQuickHelpThrottle()]
        return super().get_throttles()

    def _handle_refine_study_notes(self, request):
        instruction = str(request.data.get('instruction') or '').strip()
        if not instruction:
            return Response(
                {'error': 'Please enter an instruction for how to refine these notes.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(instruction) > 600:
            return Response(
                {'error': 'Instruction must be 600 characters or fewer.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_meta = request.data.get('curriculum_metadata')
        meta = raw_meta if isinstance(raw_meta, dict) else {}
        curriculum_context = {
            'subject': str(meta.get('subject') or '').strip(),
            'level': str(meta.get('level') or '').strip(),
            'indicator_code': str(meta.get('indicator_code') or '').strip(),
            'indicator_description': str(meta.get('indicator_description') or '').strip(),
        }

        section = request.data.get('section')
        section_index = request.data.get('section_index')
        if isinstance(section, dict) and section_index is not None:
            try:
                resolved_index = int(section_index)
            except (TypeError, ValueError):
                return Response(
                    {'error': "Invalid 'section_index'; must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            section_payload = {
                'heading': str(section.get('heading') or '').strip(),
                'points': list(section.get('points') or []) if isinstance(section.get('points'), list) else [],
            }
            system_message = (
                'You are a careful Ghanaian NaCCA curriculum assistant helping a teacher revise ONE section '
                'of their study notes. Keep the content accurate, age-appropriate, and aligned to the supplied '
                'NaCCA indicator. Do not mention JSON or formatting rules inside the reply. '
                'Return JSON only with shape: '
                '{"reply": "<1-2 sentence friendly confirmation>", "section": {"heading": "...", "points": ["..."]}}.'
            )
            prompt = json.dumps({
                'curriculum': curriculum_context,
                'instruction': instruction,
                'section': section_payload,
            }, ensure_ascii=False)
            try:
                parsed_data, err, _provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=system_message,
                    temperature=0.25,
                    max_tokens=2048,
                    budget_seconds=_env_seconds('AI_COPILOT_BUDGET_SECONDS', 45.0),
                    provider_override=AIService.PROVIDER_OPENROUTER,
                )
            except Exception:
                logger.exception('Study notes section refinement raised an exception.')
                parsed_data, err = None, 'exception'

            refined_section = parsed_data.get('section') if isinstance(parsed_data, dict) else None
            if (
                err
                or not isinstance(refined_section, dict)
                or not str(refined_section.get('heading') or '').strip()
                or not isinstance(refined_section.get('points'), list)
            ):
                logger.warning('Study notes section refinement failed: %s', err or 'invalid section payload')
                return Response({
                    'success': False,
                    'action': NOTES_REFINE_ACTION,
                    'detail': 'Could not refine this section right now. Your notes were not changed. Please try again.',
                }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            cleaned_section = {
                'heading': str(refined_section['heading']).strip(),
                'points': [str(p).strip() for p in refined_section['points'] if str(p).strip()],
            }
            reply = str(parsed_data.get('reply') or 'Updated this section based on your request.').strip()
            return Response({
                'success': True,
                'action': NOTES_REFINE_ACTION,
                'mode': 'section',
                'section_index': resolved_index,
                'section': cleaned_section,
                'reply': reply,
            }, status=status.HTTP_200_OK)

        study_notes = request.data.get('study_notes')
        if isinstance(study_notes, dict):
            compact_notes = {
                key: study_notes.get(key)
                for key in (
                    'topic', 'introduction', 'sections', 'key_words',
                    'examples', 'activity', 'summary', 'review_questions',
                )
                if key in study_notes
            }
            system_message = (
                'You are a careful Ghanaian NaCCA curriculum assistant helping a teacher refine their study notes. '
                'Apply the teacher instruction accurately while preserving curriculum alignment, clear structure, '
                'and all keys of the study_notes object (topic, introduction, sections, key_words, examples, '
                'activity, summary, review_questions). Each section must be {"heading": "...", "points": ["..."]}. '
                'Return JSON only with shape: '
                '{"reply": "<1-2 sentence friendly confirmation of what changed>", "study_notes": {...}}.'
            )
            prompt = json.dumps({
                'curriculum': curriculum_context,
                'instruction': instruction,
                'study_notes': compact_notes,
            }, ensure_ascii=False)
            try:
                parsed_data, err, _provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=system_message,
                    temperature=0.25,
                    max_tokens=6144,
                    budget_seconds=_env_seconds('AI_COPILOT_BUDGET_SECONDS', 60.0),
                    provider_override=AIService.PROVIDER_OPENROUTER,
                )
            except Exception:
                logger.exception('Study notes refinement raised an exception.')
                parsed_data, err = None, 'exception'

            refined_notes = parsed_data.get('study_notes') if isinstance(parsed_data, dict) else None
            if err or not isinstance(refined_notes, dict):
                logger.warning('Study notes refinement failed: %s', err or 'invalid study_notes payload')
                return Response({
                    'success': False,
                    'action': NOTES_REFINE_ACTION,
                    'detail': 'Could not refine these notes right now. Your current draft is unchanged. Please try again.',
                }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            merged_notes = dict(study_notes)
            for key, value in refined_notes.items():
                if value is not None:
                    merged_notes[key] = value
            reply = str(parsed_data.get('reply') or 'Updated your study notes based on your request.').strip()
            return Response({
                'success': True,
                'action': NOTES_REFINE_ACTION,
                'mode': 'full',
                'study_notes': merged_notes,
                'reply': reply,
            }, status=status.HTTP_200_OK)

        return Response(
            {'error': "Provide either 'study_notes' or both 'section' and 'section_index'."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    def _handle_generate_notes_quiz(self, request):
        study_notes = request.data.get('study_notes')
        if not isinstance(study_notes, dict) or not study_notes:
            return Response(
                {'error': "Please provide finalized 'study_notes' to generate a quiz."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_count = request.data.get('question_count', 5)
        try:
            question_count = max(3, min(10, int(raw_count)))
        except (TypeError, ValueError):
            question_count = 5

        raw_meta = request.data.get('curriculum_metadata')
        meta = raw_meta if isinstance(raw_meta, dict) else {}
        curriculum_context = {
            'subject': str(meta.get('subject') or '').strip(),
            'level': str(meta.get('level') or '').strip(),
            'indicator_code': str(meta.get('indicator_code') or '').strip(),
            'indicator_description': str(meta.get('indicator_description') or '').strip(),
        }
        compact_notes = {
            key: study_notes.get(key)
            for key in ('topic', 'introduction', 'sections', 'key_words', 'examples', 'activity', 'summary')
            if key in study_notes
        }
        system_message = (
            'You are a careful Ghanaian NaCCA curriculum assistant creating a short check-for-understanding '
            'quiz grounded strictly in the teacher\'s finalized study notes. '
            f'Generate exactly {question_count} age-appropriate questions spanning recall, explanation, '
            'comparison, and application, each paired with a concise expected answer. '
            'Return JSON only with shape: '
            '{"reply": "<1 sentence friendly confirmation>", '
            '"questions": [{"question": "...", "answer": "..."}]}.'
        )
        prompt = json.dumps({
            'curriculum': curriculum_context,
            'question_count': question_count,
            'study_notes': compact_notes,
        }, ensure_ascii=False)

        try:
            parsed_data, err, _provider = AIService.generate_chat_json(
                prompt=prompt,
                system_message=system_message,
                temperature=0.25,
                max_tokens=2048,
                budget_seconds=_env_seconds('AI_COPILOT_BUDGET_SECONDS', 45.0),
                provider_override=AIService.PROVIDER_OPENROUTER,
            )
        except Exception:
            logger.exception('Study notes quiz generation raised an exception.')
            parsed_data, err = None, 'exception'

        raw_questions = parsed_data.get('questions') if isinstance(parsed_data, dict) else None
        cleaned = []
        if isinstance(raw_questions, list):
            for item in raw_questions:
                if not isinstance(item, dict):
                    continue
                q_text = str(item.get('question') or '').strip()
                a_text = str(item.get('answer') or '').strip()
                if q_text:
                    cleaned.append({'question': q_text, 'answer': a_text})

        if err or not cleaned:
            logger.warning('Study notes quiz generation failed: %s', err or 'empty questions')
            return Response({
                'success': False,
                'action': NOTES_QUIZ_ACTION,
                'detail': 'Could not generate a quiz from these notes right now. Please try again.',
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        review_questions = [
            f"{item['question']} (Answer: {item['answer']})" if item['answer'] else item['question']
            for item in cleaned
        ]
        reply = str(parsed_data.get('reply') or f'Generated {len(cleaned)} check-for-understanding questions from your finalized notes.').strip()
        return Response({
            'success': True,
            'action': NOTES_QUIZ_ACTION,
            'questions': cleaned,
            'review_questions': review_questions,
            'reply': reply,
        }, status=status.HTTP_200_OK)

    def post(self, request, *args, **kwargs):
        action = str(request.data.get('action') or '').strip().lower()
        indicator_code = request.data.get('indicator_code')
        plan_id = request.data.get('plan_id')
        current_plan_data = request.data.get('current_plan_data') or {}

        valid_copilot_actions = {'differentiate', 'warmup_game', 'ghana_context'}
        field_help_actions = FIELD_HELP_ACTIONS
        all_valid_actions = valid_copilot_actions | PUBLIC_COPILOT_ACTIONS

        if action not in all_valid_actions:
            return Response(
                {"error": f"Invalid copilot action '{action}'. Must be one of: {', '.join(sorted(all_valid_actions))}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if action == NOTES_REFINE_ACTION:
            return self._handle_refine_study_notes(request)

        if action == NOTES_QUIZ_ACTION:
            return self._handle_generate_notes_quiz(request)

        # Handle field-level quick help actions
        if action in field_help_actions:
            current_text = str(request.data.get('current_text') or '').strip()
            section_label = str(request.data.get('section_label') or request.data.get('section_type') or 'Field').strip()
            subject_ctx = str(request.data.get('subject') or '').strip()
            language_variant_ctx = str(request.data.get('language_variant') or '').strip()

            action_instructions = {
                'enrich_field': read_prompt_text('quick_assist/actions/enrich_field.instructions.txt'),
                'regenerate_field': read_prompt_text('quick_assist/actions/regenerate_field.instructions.txt'),
                'align_nacca': read_prompt_text('quick_assist/actions/align_nacca.instructions.txt'),
                'generate_example': read_prompt_text('quick_assist/actions/generate_example.instructions.txt'),
                'simplify': read_prompt_text('quick_assist/actions/simplify.instructions.txt'),
                'fix_grammar': read_prompt_text('quick_assist/actions/fix_grammar.instructions.txt'),
            }
            system_message = read_prompt_text('quick_assist/instructions.txt')
            selected_action_instructions = action_instructions[action]
            normalized_variant_ctx = (
                normalize_ghanaian_language_variant(language_variant_ctx)
                if is_ghanaian_language_subject(subject_ctx) else None
            )
            if normalized_variant_ctx:
                override = build_ghanaian_language_outcome_override(
                    subject_ctx, normalized_variant_ctx,
                )
                selected_action_instructions = (
                    f'{selected_action_instructions}\n\n'
                    f'LANGUAGE PRESERVATION ({normalized_variant_ctx}): Keep the rewritten field '
                    f'100% in authentic {normalized_variant_ctx} with proper BGL Unicode orthography '
                    f'(never switch to English or insert English glosses). {override}'
                )
            prompt = render_prompt(
                'quick_assist/request.txt',
                {
                    'ACTION': action,
                    'SECTION_LABEL': section_label,
                    'CURRENT_FIELD_TEXT': current_text or '[empty field]',
                    'ACTION_INSTRUCTIONS': selected_action_instructions,
                },
            )

            parsed_data = None
            err = None
            try:
                parsed_data, err, _provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=system_message,
                    temperature=0.2,
                    budget_seconds=_env_seconds('AI_COPILOT_BUDGET_SECONDS', 120.0),
                )
            except Exception:
                logger.exception("Quick-help generation failed for action '%s'.", action)
                parsed_data = None

            result_text = ""
            if isinstance(parsed_data, dict) and not err:
                result_text = parsed_data.get('result_text')
            if not isinstance(result_text, str) or not result_text.strip():
                logger.warning(
                    "Quick-help action '%s' returned no usable suggestion: %s",
                    action, err or 'empty result_text',
                )
                return Response({
                    'success': False,
                    'action': action,
                    'detail': (
                        'Quick Assist could not create a suggestion this time. '
                        'Your text has not been changed. Please try again.'
                    ),
                }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            return Response({
                "success": True,
                "action": action,
                "result_text": result_text.strip(),
                "fallback_used": False,
                "message": f"Quick Assist completed {action.replace('_', ' ')}.",
            }, status=status.HTTP_200_OK)

        # Resolve indicator and plan instance if plan_id is supplied
        plan_instance = None
        expected_version = request.data.get('expected_version')
        if plan_id:
            try:
                plan_instance = GeneratedLessonPlan.objects.get(pk=plan_id)
                if not indicator_code:
                    indicator_code = plan_instance.indicator.code
                if not current_plan_data:
                    current_plan_data = plan_instance.plan_data or {}
            except (GeneratedLessonPlan.DoesNotExist, ValueError):
                pass
            if plan_instance and plan_instance.teacher_id != request.user.id:
                return Response(
                    {"error": "Only the teacher who generated this note can apply Copilot changes to it."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if plan_instance and (
                isinstance(expected_version, bool)
                or not isinstance(expected_version, int)
                or expected_version < 1
            ):
                return Response(
                    {"error": "'expected_version' must be a positive integer. Reload the plan and try again."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if plan_instance and plan_instance.version != expected_version:
                return Response(
                    {
                        "error": "This plan changed after you opened it. Reload the latest version before using Copilot.",
                        "code": "stale_plan",
                        "current_version": plan_instance.version,
                    },
                    status=status.HTTP_409_CONFLICT,
                )

        if not indicator_code:
            return Response(
                {"error": "Missing required 'indicator_code' or valid 'plan_id'."},
                status=status.HTTP_400_BAD_REQUEST
            )

        subject_name = str(request.data.get('subject') or '').strip()
        level_name = str(request.data.get('level') or '').strip()

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level'
        ).filter(code__iexact=str(indicator_code).strip())

        if subject_name:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_name)
        if level_name:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_name)

        indicator = qs.first()
        if not indicator:
            return Response(
                {"error": f"Curriculum indicator '{indicator_code}' not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        cs = indicator.content_standard
        sub_strand = cs.sub_strand
        strand = sub_strand.strand
        subject = strand.subject
        level = strand.level

        nacca_context = (
            f"Subject: {subject.name} ({level.name})\n"
            f"Strand: {strand.code} - {strand.name}\n"
            f"Sub-Strand: {sub_strand.code} - {sub_strand.name}\n"
            f"Content Standard: {cs.code} - {cs.description}\n"
            f"Indicator: {indicator.code} - {indicator.description}\n"
            f"Exemplars: {', '.join(indicator.exemplars) or 'None'}\n"
        )

        system_message = read_prompt_text('lesson_copilot/instructions.txt')

        # Build prompt & schema per action
        if action == 'differentiate':
            prompt = render_prompt(
                'lesson_copilot/differentiation.request_schema.txt',
                {
                    'NACCA_CONTEXT': nacca_context,
                },
            )
        elif action == 'warmup_game':
            prompt = render_prompt(
                'lesson_copilot/warmup.request_schema.txt',
                {
                    'NACCA_CONTEXT': nacca_context,
                },
            )
        elif action == 'ghana_context':
            prompt = render_prompt(
                'lesson_copilot/ghana_context.request_schema.txt',
                {
                    'NACCA_CONTEXT': nacca_context,
                },
            )
        parsed_data = None
        err = None
        fallback_used = False

        try:
            parsed_data, err, _provider = AIService.generate_chat_json(
                prompt=prompt,
                system_message=system_message,
                temperature=0.3
            )
        except Exception as exc:
            err = str(exc)
            logger.exception("Copilot generation failed for action '%s'.", action)

        # Fallback generator if AI service is unconfigured/offline
        if not parsed_data or err:
            fallback_used = True
            logger.warning("Using built-in copilot fallback for action '%s'.", action)
            if action == 'differentiate':
                parsed_data = {
                    "remedial_support": f"<b>Remedial Support:</b> Provide pre-labeled diagrams and pair struggling learners with peer buddies to review {indicator.code}.",
                    "extension_activities": f"<b>Extension Challenge:</b> Ask fast learners to research real-world applications of {indicator.code} and write a 3-sentence summary."
                }
            elif action == 'warmup_game':
                parsed_data = {
                    "heading": f"5-Min Warmup Game: Rapid Fire {indicator.code}",
                    "kind": "steps",
                    "points": [
                        "<b>Step 1 (Setup):</b> Teacher calls out key concepts related to the indicator.",
                        "<b>Step 2 (Action):</b> In pairs, learners have 30 seconds to name two relevant examples.",
                        "<b>Step 3 (Reflect):</b> Teacher selects two pairs to share responses before starting Phase 2."
                    ]
                }
            elif action == 'ghana_context':
                parsed_data = {
                    "heading": "Local Ghana Context & Community Examples",
                    "kind": "bullets",
                    "points": [
                        f"<b>Local Example:</b> Observation of {indicator.description} in local Ghanaian markets and communities.",
                        "<b>Community Impact:</b> How local artisans and households apply these principles daily across Ghana."
                    ]
                }
        # Merge into plan_data structure
        updated_plan_data = dict(current_plan_data or {})

        if action == 'differentiate':
            diff = updated_plan_data.setdefault('differentiation', {})
            diff['remedial_support'] = parsed_data.get('remedial_support', diff.get('remedial_support', ''))
            diff['extension_activities'] = parsed_data.get('extension_activities', diff.get('extension_activities', ''))

        elif action in ('warmup_game', 'ghana_context'):
            # Prepend/append section into detailed_student_notes (or study_notes)
            phases = updated_plan_data.setdefault('phases', {})
            raw_notes = phases.get('detailed_student_notes')
            notes_obj = normalise_note_blocks(raw_notes)
            phases['detailed_student_notes'] = notes_obj
            sections = notes_obj['sections']
            
            section_item = {
                "heading": parsed_data.get('heading', 'Copilot Addition'),
                "kind": parsed_data.get('kind', 'bullets'),
                "points": parsed_data.get('points', [])
            }
            if action == 'warmup_game':
                sections.insert(0, section_item)
            else:
                sections.append(section_item)

        # Persist to database if plan_instance exists
        response_version = None
        if plan_instance:
            now = timezone.now()
            try:
                updated = GeneratedLessonPlan.objects.filter(
                    pk=plan_instance.pk,
                    teacher=request.user,
                    version=expected_version,
                ).update(
                    plan_data=updated_plan_data,
                    updated_at=now,
                    version=F('version') + 1,
                )
            except DatabaseError:
                logger.exception("Could not save Copilot changes to lesson plan %s.", plan_instance.pk)
                return Response(
                    {"error": "Copilot content was generated but could not be saved. Reload the plan and retry."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            if not updated:
                current_version = GeneratedLessonPlan.objects.filter(
                    pk=plan_instance.pk, teacher=request.user,
                ).values_list('version', flat=True).first()
                return Response(
                    {
                        "error": "This plan changed while Copilot was working. Reload the latest version before applying.",
                        "code": "stale_plan",
                        "current_version": current_version,
                    },
                    status=status.HTTP_409_CONFLICT,
                )
            response_version = expected_version + 1

        return Response({
            "success": True,
            "action": action,
            "fallback_used": fallback_used,
            "message": (
                "AI suggestions are temporarily unavailable. This built-in content is a starting point; review it before using."
                if fallback_used
                else f"AI Copilot action '{action}' completed."
            ),
            "copilot_result": parsed_data,
            "updated_plan_data": updated_plan_data,
            "version": response_version,
        }, status=status.HTTP_200_OK)
