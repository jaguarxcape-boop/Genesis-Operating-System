import json
import logging
import re

from portal.services.ai_service import AIService
from ..pedagogy import (
    _bgl_orthography_hint,
    find_english_leaks_in_performance_indicators,
    find_english_leaks_in_phases,
    get_ghanaian_language_outcome_spec,
    normalize_ghanaian_language_variant,
)
from ..richtext import note_to_text
from .constants import (
    ASSESSMENT_GAP_NOTICE,
    LEARNER_NOTES_UNAVAILABLE,
)

logger = logging.getLogger('portal')

_LOCALIZED_HOMEWORK_FALLBACKS = {
    'Asante Twi': (
        'Kyerɛw ade titiriw baako a wosuaa no nnɛ adesua yi mu wɔ wo nwoma mu, '
        'na kyerɛ sɛnea wode bɛdi dwuma wɔ da biara asetena mu.'
    ),
    'Akuapem Twi': (
        'Kyerɛw ade titiriw biako a wusuaa no nnɛ adesua yi mu wɔ wo nhoma mu, '
        'na kyerɛ sɛnea wode bedi dwuma wɔ da biara asetena mu.'
    ),
    'Fante': (
        'Kyerɛw adze tsitsir kor a isuaa no ndɛ adzesua yi mu wɔ wo nwoma mu, '
        'na kyerɛ mbrɛ edze bedzi dwuma wɔ da biara asetsena mu.'
    ),
}


class PlanGuardsMixin:
    """
    Static post-processing guards that keep generated lesson plans honest.

    Each guard repairs a specific defect that — when left uncorrected — renders
    a visually complete document that is actually empty or misleading in a field
    a teacher relies on.
    """

    @staticmethod
    def _guard_learner_notes_block(plan, indicator=None):
        """
        Keeps the lesson plan's learner-notes block honest.

        Two defects are repaired here, both of which reached learners:

        * an empty notes body, which still prints a "DETAILED LEARNER NOTES"
          heading and so reads as a finished document;
        * a verbatim passthrough of ``indicator.exemplars``, which are classroom
          activity instructions ("Learners go outside...", "Engage learners
          to...") rather than anything a learner can revise from.

        In both cases the block is replaced with an explicit statement that the
        note has not been written yet, so the gap is visible to the teacher
        instead of being silently shipped as notes.
        """
        phases = plan.get('phases')
        if not isinstance(phases, dict):
            return plan

        # Rescue detailed_student_notes if AI placed it at plan root instead of in phases
        if (
            'detailed_student_notes' not in phases
            or not phases.get('detailed_student_notes')
        ) and plan.get('detailed_student_notes'):
            phases['detailed_student_notes'] = plan['detailed_student_notes']

        # The notes body may be the structured document or a legacy string; the
        # checks below ask about the *content* — "is it empty?" and "is it a
        # verbatim exemplar?" — so the container's repr must never be the subject.
        notes = note_to_text(phases.get('detailed_student_notes'))

        exemplars = getattr(indicator, 'exemplars', None) or []
        cleaned_notes = notes.strip().lower()
        solely_copied_exemplar = False
        for exemplar in exemplars:
            ex_clean = str(exemplar).strip().lower()
            if not ex_clean:
                continue
            if cleaned_notes == ex_clean or (ex_clean in cleaned_notes and len(cleaned_notes) < len(ex_clean) + 20):
                solely_copied_exemplar = True
                break

        if notes.strip() and solely_copied_exemplar:
            phases['detailed_student_notes'] = LEARNER_NOTES_UNAVAILABLE
            phases['notes_status'] = 'unavailable'

        return plan

    def _repair_ghanaian_language_phases(
        self,
        phases,
        *,
        subject_name,
        language_variant,
        ai_caller=None,
        budget_seconds=None,
    ):
        """
        Run one focused repair pass when a Ghanaian Language plan leaks English
        into Phase 1, Phase 2, or Phase 3.

        Returns ``(merged_phases, remaining_leaks)``. When no leaks are detected,
        returns ``(phases, [])`` immediately without making any AI call.
        """
        leaking_phases = find_english_leaks_in_phases(
            phases, subject_name, language_variant,
        )
        if not leaking_phases:
            return phases, []

        normalized = normalize_ghanaian_language_variant(language_variant)
        if not normalized:
            return phases, leaking_phases

        bgl_hint = _bgl_orthography_hint(normalized)
        system_message = (
            f'You are a native-level {normalized} curriculum editor for the Ghana '
            f'Education Service (GES) and NaCCA.\n'
            f'The following lesson-plan phase section(s) mistakenly contain English prose: '
            f'{", ".join(leaking_phases)}.\n'
            f'Rewrite EVERY prose string inside those phase section(s) into 100% authentic '
            f'{normalized} — NOT English.\n'
            f'{bgl_hint}\n'
            f'STRICT RULES:\n'
            f'- Rewrite teacher_activities, learner_activities, activity titles, '
            f'detailed_student_notes (title, headings, points), class_exercises, '
            f'summary_plenary, formative_assessment_questions, and homework_or_project '
            f'exclusively in {normalized}.\n'
            f'- Do NOT include English sentences, English instructions, or parenthetical '
            f'English translations/glosses anywhere in those phase sections.\n'
            f'- Preserve exact JSON keys, list lengths, step count, numeric/"X mins" '
            f'durations, and core_competencies_applied values unchanged.\n'
            f'- Never use the em dash character (U+2014).\n'
            f'- Return valid JSON only as {{"phases": {{...}}}} matching the input shape.'
        )
        prompt = (
            f'Current phases JSON (rewrite {", ".join(leaking_phases)} into 100% '
            f'{normalized} while keeping all schema keys, durations, step counts, and '
            f'core_competencies_applied unchanged):\n'
            f'{json.dumps(phases, ensure_ascii=False)}'
        )

        try:
            call_kwargs = {
                'prompt': prompt,
                'system_message': system_message,
                'temperature': 0.1,
            }
            if budget_seconds is not None:
                call_kwargs['budget_seconds'] = budget_seconds
            if ai_caller is not None:
                repaired, error_msg, _ = ai_caller(**call_kwargs)
            else:
                repaired, error_msg, _ = AIService.generate_chat_json(
                    provider_override=AIService.PROVIDER_OPENROUTER,
                    model_overrides={
                        'openrouter': 'google/gemini-3.1-flash-lite',
                    },
                    **call_kwargs,
                )
        except Exception as exc:
            logger.warning(
                'Ghanaian language phase repair failed for %s (%s): %s',
                normalized, ', '.join(leaking_phases), exc,
            )
            return phases, leaking_phases

        if not isinstance(repaired, dict):
            logger.warning(
                'Ghanaian language phase repair returned invalid payload for %s: %s',
                normalized, error_msg,
            )
            return phases, leaking_phases

        candidate = repaired.get('phases') if isinstance(repaired.get('phases'), dict) else repaired
        if not isinstance(candidate, dict):
            return phases, leaking_phases

        merged = dict(phases)

        if 'phase_1_starter' in leaking_phases and isinstance(candidate.get('phase_1_starter'), dict):
            orig_p1 = phases.get('phase_1_starter') if isinstance(phases.get('phase_1_starter'), dict) else {}
            new_p1 = dict(candidate['phase_1_starter'])
            for key in ('duration', 'duration_minutes'):
                if key in orig_p1:
                    new_p1[key] = orig_p1[key]
            merged['phase_1_starter'] = new_p1

        if 'phase_2_main_activities' in leaking_phases:
            orig_steps = phases.get('phase_2_main_activities')
            new_steps = candidate.get('phase_2_main_activities')
            if isinstance(orig_steps, list) and isinstance(new_steps, list) and len(new_steps) == len(orig_steps):
                repaired_steps = []
                for orig_step, new_step in zip(orig_steps, new_steps):
                    if not isinstance(orig_step, dict) or not isinstance(new_step, dict):
                        repaired_steps.append(orig_step)
                        continue
                    step_copy = dict(orig_step)
                    for prose_key in ('title', 'teacher_activities', 'learner_activities'):
                        if isinstance(new_step.get(prose_key), str) and new_step[prose_key].strip():
                            step_copy[prose_key] = new_step[prose_key]
                    repaired_steps.append(step_copy)
                merged['phase_2_main_activities'] = repaired_steps

            if candidate.get('detailed_student_notes') is not None and isinstance(
                candidate.get('detailed_student_notes'), (dict, str)
            ):
                new_notes = candidate['detailed_student_notes']
                if isinstance(new_notes, dict) and new_notes.get('sections'):
                    merged['detailed_student_notes'] = new_notes
                elif isinstance(new_notes, str) and new_notes.strip():
                    merged['detailed_student_notes'] = new_notes

            orig_exercises = phases.get('class_exercises')
            new_exercises = candidate.get('class_exercises')
            if (
                isinstance(orig_exercises, list)
                and isinstance(new_exercises, list)
                and len(new_exercises) == len(orig_exercises)
                and all(isinstance(item, str) and item.strip() for item in new_exercises)
            ):
                merged['class_exercises'] = list(new_exercises)

        if 'phase_3_reflection' in leaking_phases and isinstance(candidate.get('phase_3_reflection'), dict):
            orig_p3 = phases.get('phase_3_reflection') if isinstance(phases.get('phase_3_reflection'), dict) else {}
            new_p3 = dict(candidate['phase_3_reflection'])
            for key in ('duration', 'duration_minutes'):
                if key in orig_p3:
                    new_p3[key] = orig_p3[key]
            merged['phase_3_reflection'] = new_p3

        remaining_leaks = find_english_leaks_in_phases(
            merged, subject_name, language_variant,
        )
        return merged, remaining_leaks

    def _repair_ghanaian_language_performance_indicators(
        self,
        indicators,
        *,
        subject_name,
        language_variant,
        nacca_context='',
        ai_caller=None,
        budget_seconds=None,
    ):
        """
        Run one focused repair pass when AI-drafted Ghanaian Language performance
        indicators leak English framing ("Learners can"), English prose,
        parenthetical English glosses, or ASCII BGL substitutions.

        Returns ``(repaired_indicators, remaining_leaks)``. When no leaks are
        detected, returns ``(indicators, [])`` immediately without any AI call.
        """
        if not isinstance(indicators, list) or not indicators:
            return indicators, []

        leaks = find_english_leaks_in_performance_indicators(
            indicators, subject_name, language_variant,
        )
        if not leaks:
            return indicators, []

        normalized = normalize_ghanaian_language_variant(language_variant)
        if not normalized:
            return indicators, leaks

        bgl_hint = _bgl_orthography_hint(normalized)
        spec = get_ghanaian_language_outcome_spec(normalized) or {}
        starter_hint = (
            f'Start each sentence naturally in {normalized} (for example, '
            f'"{spec["starter_frame"]} ..." or another natural {normalized} learner opening).'
            if spec.get('starter_frame') else
            f'Write each indicator as one complete, natural {normalized} learner outcome sentence.'
        )
        leaking_indexes = [idx for idx, _, _ in leaks]
        leaking_items = [indicators[idx] for idx in leaking_indexes]

        system_message = (
            f'You are a native-level {normalized} curriculum editor for the Ghana '
            f'Education Service (GES) and NaCCA.\n'
            f'The performance indicators below mistakenly contain English phrasing, '
            f'"Learners can" framing, parenthetical English glosses, or ASCII orthography.\n'
            f'Rewrite EVERY listed performance indicator into 100% authentic {normalized} '
            f'— NOT English and NOT an English/{normalized} mix.\n'
            f'{bgl_hint}\n'
            f'STRICT RULES:\n'
            f'- {starter_hint}\n'
            f'- Use an observable {normalized} action verb matching the original curriculum intent.\n'
            f'- Write ZERO English words, ZERO "Learners can", and ZERO parenthetical English '
            f'translations/glosses such as "(landmarks)" or "(cradle songs)".\n'
            f'- Keep each indicator as exactly ONE concise, grammatically natural {normalized} sentence.\n'
            f'- Preserve the exact item count ({len(leaking_items)}) and exact curriculum meaning; '
            f'do not invent unsupported facts or mistranslate curriculum concepts.\n'
            f'- Never use the em dash character (U+2014).\n'
            f'- Return valid JSON only as {{"performance_indicators": [...]}}.'
        )
        context_block = (
            f'Curriculum context (for accurate meaning only — output must be 100% {normalized}):\n'
            f'{nacca_context[:2500]}\n\n'
            if nacca_context else ''
        )
        prompt = (
            f'{context_block}'
            f'Rewrite these {len(leaking_items)} performance indicator(s) into 100% authentic '
            f'{normalized}:\n'
            f'{json.dumps(leaking_items, ensure_ascii=False)}'
        )

        try:
            call_kwargs = {
                'prompt': prompt,
                'system_message': system_message,
                'temperature': 0.1,
            }
            if budget_seconds is not None:
                call_kwargs['budget_seconds'] = budget_seconds
            if ai_caller is not None:
                repaired, error_msg, _ = ai_caller(**call_kwargs)
            else:
                config = AIService.get_provider_config()
                repaired, error_msg, _ = AIService.generate_chat_json(
                    provider_override=AIService.PROVIDER_OPENROUTER,
                    model_overrides={
                        'openrouter': config['ghanaian_language_openrouter_models'],
                    },
                    **call_kwargs,
                )
        except Exception as exc:
            logger.warning(
                'Ghanaian language performance-indicator repair failed for %s: %s',
                normalized, exc,
            )
            return indicators, leaks

        candidate_list = (
            repaired.get('performance_indicators')
            if isinstance(repaired, dict) else None
        )
        if (
            not isinstance(candidate_list, list)
            or len(candidate_list) != len(leaking_items)
            or not all(isinstance(item, str) and item.strip() for item in candidate_list)
        ):
            logger.warning(
                'Ghanaian language performance-indicator repair returned invalid payload for %s: %s',
                normalized, error_msg,
            )
            return indicators, leaks

        merged = list(indicators)
        for target_idx, replacement in zip(leaking_indexes, candidate_list):
            merged[target_idx] = replacement.strip()

        remaining = find_english_leaks_in_performance_indicators(
            merged, subject_name, language_variant,
        )
        return merged, remaining

    def _repair_ghanaian_language_outline_indicators(
        self,
        outline,
        *,
        subject_name,
        language_variant,
        approved_by_code=None,
        ai_caller=None,
        budget_seconds=None,
    ):
        """Repair any AI-derived (non-teacher-approved) outline PIs leaking English."""
        if not isinstance(outline, dict) or not isinstance(outline.get('lessons'), list):
            return outline
        approved_norm = {
            outcome.strip().rstrip('.!?').casefold()
            for outcomes in (approved_by_code or {}).values()
            for outcome in (outcomes or [])
            if isinstance(outcome, str) and outcome.strip()
        }
        ai_slots = []
        ai_texts = []
        for lesson_idx, lesson in enumerate(outline['lessons']):
            if not isinstance(lesson, dict):
                continue
            outcomes = lesson.get('performance_indicators')
            if not isinstance(outcomes, list):
                continue
            for pi_idx, item in enumerate(outcomes):
                if not isinstance(item, str) or not item.strip():
                    continue
                if item.strip().rstrip('.!?').casefold() in approved_norm:
                    continue
                ai_slots.append((lesson_idx, pi_idx, item))
                ai_texts.append(item)

        if not ai_texts:
            return outline

        repaired_texts, _ = self._repair_ghanaian_language_performance_indicators(
            ai_texts,
            subject_name=subject_name,
            language_variant=language_variant,
            ai_caller=ai_caller,
            budget_seconds=budget_seconds,
        )
        if repaired_texts == ai_texts:
            return outline

        for (lesson_idx, pi_idx, old_text), new_text in zip(ai_slots, repaired_texts):
            if new_text == old_text:
                continue
            lesson = outline['lessons'][lesson_idx]
            lesson['performance_indicators'][pi_idx] = new_text
            old_key = old_text.strip().rstrip('.!?').casefold()
            for cov in lesson.get('indicator_coverage') or []:
                if (
                    isinstance(cov, dict)
                    and isinstance(cov.get('performance_indicator'), str)
                    and cov['performance_indicator'].strip().rstrip('.!?').casefold() == old_key
                ):
                    cov['performance_indicator'] = new_text
        return outline

    @staticmethod
    def _guard_assessment_and_pacing(plan, duration_minutes, language_variant=''):
        """
        Mirrors ``_guard_learner_notes_block`` for two fields that can look
        complete on the rendered document while actually being empty or
        internally inconsistent:

        * ``formative_assessment_questions`` (and, defensively,
          ``class_exercises``) returning empty still prints its section
          heading with nothing under it — the same failure mode that
          motivated the learner-notes guard above, on a different field.
        * Phase durations that don't sum to the lesson's actual
          ``duration_minutes`` — or a Phase 2 with no per-step duration at
          all — leave a teacher with no way to pace the lesson inside the
          period they actually have.

        Both are surfaced on the payload (``assessment_status`` /
        ``pacing_status``) rather than silently passed through.
        """
        phases = plan.get('phases')
        if not isinstance(phases, dict):
            return plan

        reflection = phases.get('phase_3_reflection')
        if not isinstance(reflection, dict):
            reflection = {}
            phases['phase_3_reflection'] = reflection

        questions = reflection.get('formative_assessment_questions')
        real_questions = [q for q in questions if str(q).strip()] if isinstance(questions, list) else []
        if len(real_questions) < 2:
            reflection['formative_assessment_questions'] = [ASSESSMENT_GAP_NOTICE]
            reflection['assessment_status'] = 'unavailable'
        else:
            reflection['assessment_status'] = 'ok'

        exercises = phases.get('class_exercises')
        real_exercises = [e for e in exercises if str(e).strip()] if isinstance(exercises, list) else []
        if not real_exercises:
            phases['class_exercises'] = [ASSESSMENT_GAP_NOTICE]

        homework = reflection.get('homework_or_project')
        real_homework = [
            task for task in homework
            if isinstance(task, str) and task.strip()
        ] if isinstance(homework, list) else []
        if not real_homework:
            normalized_variant = normalize_ghanaian_language_variant(language_variant)
            fallback_hw = _LOCALIZED_HOMEWORK_FALLBACKS.get(
                normalized_variant,
                "In your exercise book, write one important idea from today's lesson "
                "and explain how you could use it in a familiar situation.",
            )
            reflection['homework_or_project'] = [fallback_hw]

        def _minutes(value):
            match = re.search(r'\d+', str(value or ''))
            return int(match.group()) if match else None

        starter = phases.get('phase_1_starter') or {}
        steps = phases.get('phase_2_main_activities') or []

        starter_minutes = _minutes(starter.get('duration'))
        reflection_minutes = _minutes(reflection.get('duration'))
        step_minutes = [_minutes(step.get('duration')) for step in steps if isinstance(step, dict)]

        if (
            not steps
            or starter_minutes is None
            or reflection_minutes is None
            or any(m is None for m in step_minutes)
        ):
            phases['pacing_status'] = 'missing_step_timing'
            logger.warning(
                "Generated plan is missing per-step Phase 2 timing; a teacher "
                "cannot pace this lesson from the document as returned."
            )
        else:
            total = starter_minutes + reflection_minutes + sum(step_minutes)
            if total != int(duration_minutes):
                phases['pacing_status'] = f'mismatch: totals {total} mins, lesson is {duration_minutes} mins'
                logger.warning(
                    "Generated plan durations sum to %s minutes, expected %s.",
                    total, duration_minutes,
                )
            else:
                phases['pacing_status'] = 'ok'

        return plan
