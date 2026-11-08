import logging

from django.db import DatabaseError
from django.db.models import F
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.throttling import AnonRateThrottle

from portal.services.ai_service import AIService
from ..models import CurriculumIndicator, GeneratedLessonPlan
from ..prompting import read_prompt_text, render_prompt
from ..richtext import normalise_note_blocks
from .constants import _env_seconds

logger = logging.getLogger('portal')


FIELD_HELP_ACTIONS = {
    'enrich_field', 'align_nacca', 'generate_example',
    'simplify', 'fix_grammar', 'regenerate_field',
}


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
    """
    permission_classes = [permissions.IsAuthenticated]

    def _is_field_help_request(self):
        return str(self.request.data.get('action') or '').strip().lower() in FIELD_HELP_ACTIONS

    def get_permissions(self):
        # Field-level suggestions only return text for the browser to review;
        # they never load or modify a saved school plan. Permit these six
        # actions in the public planner while keeping plan-level actions private.
        permission_classes = (
            [permissions.AllowAny]
            if self._is_field_help_request()
            else self.permission_classes
        )
        return [permission() for permission in permission_classes]

    def get_throttles(self):
        if self._is_field_help_request() and not self.request.user.is_authenticated:
            return [PublicQuickHelpThrottle()]
        return super().get_throttles()

    def post(self, request, *args, **kwargs):
        action = str(request.data.get('action') or '').strip().lower()
        indicator_code = request.data.get('indicator_code')
        plan_id = request.data.get('plan_id')
        current_plan_data = request.data.get('current_plan_data') or {}

        valid_copilot_actions = {'differentiate', 'warmup_game', 'ghana_context'}
        field_help_actions = FIELD_HELP_ACTIONS
        all_valid_actions = valid_copilot_actions | field_help_actions

        if action not in all_valid_actions:
            return Response(
                {"error": f"Invalid copilot action '{action}'. Must be one of: {', '.join(sorted(all_valid_actions))}."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Handle field-level quick help actions
        if action in field_help_actions:
            current_text = str(request.data.get('current_text') or '').strip()
            section_label = str(request.data.get('section_label') or request.data.get('section_type') or 'Field').strip()

            action_instructions = {
                'enrich_field': read_prompt_text('quick_assist/actions/enrich_field.instructions.txt'),
                'regenerate_field': read_prompt_text('quick_assist/actions/regenerate_field.instructions.txt'),
                'align_nacca': read_prompt_text('quick_assist/actions/align_nacca.instructions.txt'),
                'generate_example': read_prompt_text('quick_assist/actions/generate_example.instructions.txt'),
                'simplify': read_prompt_text('quick_assist/actions/simplify.instructions.txt'),
                'fix_grammar': read_prompt_text('quick_assist/actions/fix_grammar.instructions.txt'),
            }
            system_message = read_prompt_text('quick_assist/instructions.txt')
            prompt = render_prompt(
                'quick_assist/request.txt',
                {
                    'ACTION': action,
                    'SECTION_LABEL': section_label,
                    'CURRENT_FIELD_TEXT': current_text or '[empty field]',
                    'ACTION_INSTRUCTIONS': action_instructions[action],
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
