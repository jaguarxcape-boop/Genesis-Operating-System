import logging

from django.db import DatabaseError
from django.db.models import F
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from portal.services.ai_service import AIService
from ..models import CurriculumIndicator, GeneratedLessonPlan
from ..richtext import normalise_note_blocks

logger = logging.getLogger('portal')


class AILessonCopilotView(APIView):
    """
    AI Pedagogical Copilot view for targeted, structured additions & updates
    to GES/NaCCA lesson plans and study notes.

    Actions:
    - 'differentiate': Scaffolding & extension strategies for remedial/fast learners.
    - 'warmup_game': Interactive 5-minute Phase 1 starter game.
    - 'ghana_context': Authentic Ghanaian cultural, environmental, & industry context.
    - 'exit_tickets': Formative 3-question exit ticket check.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        action = str(request.data.get('action') or '').strip().lower()
        indicator_code = request.data.get('indicator_code')
        plan_id = request.data.get('plan_id')
        current_plan_data = request.data.get('current_plan_data') or {}

        valid_copilot_actions = {'differentiate', 'warmup_game', 'ghana_context', 'exit_tickets'}
        field_help_actions = {'enrich_field', 'align_nacca', 'generate_example', 'simplify', 'fix_grammar', 'regenerate_field'}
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

            system_message = (
                "You are an expert NaCCA / Ghana Education Service (GES) Pedagogical AI Assistant. "
                "Your job is to assist teachers by improving, enriching, or generating clear curriculum field content. "
                "Return ONLY a JSON object with key 'result_text'."
            )

            if action == 'enrich_field':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Current Text: '{current_text}'\n\n"
                    "Enrich and expand this instruction or question for Ghanaian basic school learners. "
                    "Make it clear, engaging, and pedagogical. Output 1-2 concise, polished sentences."
                )
            elif action == 'regenerate_field':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Current Text: '{current_text}'\n\n"
                    "Write a fresh alternative for this part of the teacher's lesson plan. "
                    "Keep the same curriculum meaning, subject, and learner level; do not refer to other sections. "
                    "Return only the replacement text, using a practical and teachable Ghanaian classroom example where appropriate."
                )
            elif action == 'align_nacca':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Current Text: '{current_text}'\n\n"
                    "Rephrase this text to align with NaCCA standards using Bloom's Taxonomy action verbs (e.g., Analyze, Evaluate, Demonstrate, Formulate)."
                )
            elif action == 'generate_example':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Topic Context: '{current_text}'\n\n"
                    "Generate a practical, high-quality sample exercise or question suitable for Ghanaian basic school learners for this section."
                )
            elif action == 'simplify':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Current Text: '{current_text}'\n\n"
                    "Simplify the wording of this text so it is crystal clear for basic school learners."
                )
            elif action == 'fix_grammar':
                prompt = (
                    f"Section: {section_label}\n"
                    f"Current Text: '{current_text}'\n\n"
                    "Correct any grammar, punctuation, or spelling mistakes while preserving the core meaning."
                )

            parsed_data = None
            err = None
            try:
                parsed_data, err, _provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=system_message,
                    temperature=0.3
                )
            except Exception:
                logger.exception("Quick-help generation failed for action '%s'.", action)
                parsed_data = None

            result_text = ""
            if isinstance(parsed_data, dict) and not err:
                result_text = parsed_data.get('result_text') or parsed_data.get('text') or ''
            fallback_used = not isinstance(result_text, str) or not result_text.strip()

            if fallback_used:
                logger.warning("Using built-in quick-help fallback for action '%s'.", action)
                if action == 'enrich_field':
                    result_text = (current_text + " Show all work clearly and explain your answer in two sentences.") if current_text else "Explain your answer clearly using examples from daily life."
                elif action == 'regenerate_field':
                    result_text = (
                        f"Revised {section_label.lower()}: {current_text}"
                        if current_text
                        else f"Add a clear, practical {section_label.lower()} connected to the lesson objective."
                    )
                elif action == 'align_nacca':
                    result_text = f"Analyze and demonstrate: {current_text}" if current_text else "Analyze the problem and evaluate your solution."
                elif action == 'generate_example':
                    result_text = "Use a number chart or model to solve this problem and verify your answer with a partner."
                elif action == 'simplify':
                    result_text = current_text.replace("in relation to", "compared to") if current_text else "Explain your steps in simple words."
                elif action == 'fix_grammar':
                    result_text = current_text or "Write your answer clearly."

            return Response({
                "success": True,
                "action": action,
                "result_text": result_text,
                "fallback_used": fallback_used,
                "message": (
                    "AI suggestions are temporarily unavailable. This built-in suggestion is a starting point; review it before applying."
                    if fallback_used
                    else f"Quick help action '{action}' completed."
                ),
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

        system_message = (
            "You are an expert NaCCA / Ghana Education Service (GES) Pedagogical AI Copilot. "
            "Your task is to generate rich, structured pedagogical content for teachers in Ghana. "
            "FORMATTING MANDATE: Output MUST be a valid JSON object. "
            "Never output unformatted raw blobs of text. Always include clear titles/headings, "
            "use <b>bolding</b> for key terms, step numbers, and labels, and format procedures into step or bullet arrays."
        )

        # Build prompt & schema per action
        if action == 'differentiate':
            prompt = (
                f"{nacca_context}\n"
                "Generate targeted differentiation strategies for this lesson standard.\n"
                "Return ONLY a JSON object with keys:\n"
                "{\n"
                '  "remedial_support": "<b>Remedial Strategy:</b> Structured step-by-step scaffolding for struggling learners...",\n'
                '  "extension_activities": "<b>Extension Activity:</b> Challenging synthesis or investigation task for fast learners..."\n'
                "}"
            )
        elif action == 'warmup_game':
            prompt = (
                f"{nacca_context}\n"
                "Generate an interactive, 5-minute Phase 1 starter warmup game suitable for Ghanaian basic school learners.\n"
                "Return ONLY a JSON object matching this section schema:\n"
                "{\n"
                '  "heading": "5-Minute Starter Game: [Creative Game Title]",\n'
                '  "kind": "steps",\n'
                '  "points": [\n'
                '    "<b>Step 1 (Setup):</b> Explain game objective clearly to learners.",\n'
                '    "<b>Step 2 (Gameplay):</b> Learners engage in pair or group rapid response...",\n'
                '    "<b>Step 3 (Debrief):</b> Connect the game outcome directly to today\'s learning indicator."\n'
                '  ]\n'
                "}"
            )
        elif action == 'ghana_context':
            prompt = (
                f"{nacca_context}\n"
                "Generate authentic Ghanaian cultural, agricultural, community, or local industry context and examples for this lesson.\n"
                "Return ONLY a JSON object matching this section schema:\n"
                "{\n"
                '  "heading": "Local Ghana Context & Real-World Community Examples",\n'
                '  "kind": "bullets",\n'
                '  "points": [\n'
                '    "<b>Local Community Application:</b> Example from local markets, farming, or daily life in Ghana...",\n'
                '    "<b>Ghanaian Industry Connection:</b> Connection to Ghanaian artisans, technology, or trade...",\n'
                '    "<b>Cultural Heritage:</b> Integration of Ghanaian traditions or local environmental practices..."\n'
                '  ]\n'
                "}"
            )
        elif action == 'exit_tickets':
            prompt = (
                f"{nacca_context}\n"
                "Generate 3 quick, formative Exit Ticket diagnostic questions with answer rubrics for the end of class.\n"
                "Return ONLY a JSON object matching this schema:\n"
                "{\n"
                '  "formative_assessment_questions": [\n'
                '    "<b>Exit Ticket 1 (Recall):</b> What is [Key Concept]? <i>(Sample Answer: ...)</i>",\n'
                '    "<b>Exit Ticket 2 (Application):</b> How would you use [Concept/Tool] to solve...? <i>(Sample Answer: ...)</i>",\n'
                '    "<b>Exit Ticket 3 (Reasoning):</b> Why is [Concept] important in daily life? <i>(Sample Answer: ...)</i>"\n'
                '  ]\n'
                "}"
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
            elif action == 'exit_tickets':
                parsed_data = {
                    "formative_assessment_questions": [
                        f"<b>Exit Ticket 1 (Core):</b> State the main principle behind {indicator.code}. <i>(Answer: Key concept from lesson note)</i>",
                        "<b>Exit Ticket 2 (Practical):</b> Give one real-life example observed in your school or community.",
                        "<b>Exit Ticket 3 (Reflection):</b> Explain why safety or precision is important when applying this knowledge."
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

        elif action == 'exit_tickets':
            phases = updated_plan_data.setdefault('phases', {})
            p3 = phases.setdefault('phase_3_reflection', {})
            p3['formative_assessment_questions'] = parsed_data.get('formative_assessment_questions', [])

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
