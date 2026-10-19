import logging
import re

from ..richtext import note_to_text
from .constants import (
    ASSESSMENT_GAP_NOTICE,
    LEARNER_NOTES_UNAVAILABLE,
)

logger = logging.getLogger('portal')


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

        if not notes.strip() or solely_copied_exemplar:
            phases['detailed_student_notes'] = LEARNER_NOTES_UNAVAILABLE
            phases['notes_status'] = 'unavailable'

        return plan

    @staticmethod
    def _guard_assessment_and_pacing(plan, duration_minutes):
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
            reflection['homework_or_project'] = [
                "In your exercise book, write one important idea from today's lesson "
                "and explain how you could use it in a familiar situation."
            ]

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
