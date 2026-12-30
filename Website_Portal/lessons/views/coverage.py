import logging
import time

from portal.services.ai_service import AIService
from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from ..models import GeneratedLessonPlan
from ..outcomes import normalize_lesson_performance_indicators
from ..pedagogy import build_ghanaian_language_phase_reminder
from ..prompting import render_prompt
from ..references import build_apa_curriculum_reference
from .constants import (
    COVERAGE_AI_BUDGET_SECONDS,
    COVERAGE_MIN_CALL_SECONDS,
    _normalise_exemplar_text,
    resolve_lesson_core_competencies,
)

logger = logging.getLogger('portal')


class ExemplarCoverageMixin:
    """
    Mixin providing exemplar coverage methods for AILessonPlanView.

    Coverage mode keeps one editable lesson shell per selected curriculum
    exemplar. Failed or incomplete AI calls leave blank shells for teacher input.
    """

    @staticmethod
    def _coverage_lesson_is_complete(lesson):
        """
        True when an AI-supplied coverage lesson has all required sections.

        Missing or incomplete lesson content stays blank for the teacher.
        """
        if not isinstance(lesson, dict):
            return False
        phases = lesson.get('phases')
        if not isinstance(phases, dict):
            return False
        return bool(
            phases.get('phase_1_starter')
            and phases.get('phase_2_main_activities')
            and phases.get('phase_3_reflection')
            and isinstance(phases.get('phase_3_reflection'), dict)
            and isinstance(phases['phase_3_reflection'].get('homework_or_project'), list)
            and any(
                isinstance(task, str) and task.strip()
                for task in phases['phase_3_reflection']['homework_or_project']
            )
        )

    @staticmethod
    def _build_blank_coverage_lesson(index, count, period_minutes):
        """Build an editable lesson shell without converting exemplars to content."""
        return {
            "exemplar_index": index,
            "lesson_number": index,
            "lesson_label": f"Lesson {index} of {count}",
            "title": "",
            "duration": f"{period_minutes} mins",
            "performance_indicators": [],
            "teaching_learning_materials": [],
            "key_words": [],
            "phases": {
                "phase_1_starter": {"duration": "", "teacher_activities": "", "learner_activities": ""},
                "phase_2_main_activities": [],
                "phase_3_reflection": {
                    "duration": "", "summary_plenary": "",
                    "formative_assessment_questions": [], "homework_or_project": [],
                },
                "class_exercises": [],
                "detailed_student_notes": "",
            },
            "differentiation": {"remedial_support": "", "extension_activities": ""},
        }

    def _build_coverage_overview(self, exemplars, period_minutes, sub_strand, indicator):
        """Return an empty overview shell for manual completion."""
        return {
            "phase_1_starter": {
                "duration": "", "teacher_activities": "", "learner_activities": "",
            },
            "phase_2_main_activities": [],
            "phase_3_reflection": {
                "duration": "", "summary_plenary": "",
                "formative_assessment_questions": [], "homework_or_project": [],
            },
            "class_exercises": [],
            "detailed_student_notes": "",
        }

    def _load_coverage_plan(self, plan_id, indicator):
        """
        The stored coverage plan for ``plan_id`` that belongs to this indicator and
        school, or None. Regeneration uses this so a merge can never reach another
        school's document.
        """
        try:
            plan_pk = int(plan_id)
        except (TypeError, ValueError, OverflowError):
            return None

        try:
            plan = GeneratedLessonPlan.objects.select_related('indicator').get(pk=plan_pk)
        except GeneratedLessonPlan.DoesNotExist:
            return None
        if plan.indicator_id != indicator.id:
            return None
        return plan

    def _coverage_entry_from_response(self, response, exemplar, index):
        """
        Normalises one per-exemplar AI response into an ``exemplar_lessons`` entry.

        The per-exemplar prompt asks for an ``exemplar_lessons`` array of exactly
        one — and that call carries exactly one official exemplar — so whatever
        complete lesson the model returned belongs to the requested exemplar by
        construction. Text matching is only a tiebreak for a legacy multi-entry
        payload, and it never discards a complete lesson.

        Anything with no usable complete lesson returns None and becomes a blank
        editable template.
        """
        if not isinstance(response, dict):
            return None
        candidates = response.get('exemplar_lessons')
        if isinstance(candidates, list):
            dict_candidates = [item for item in candidates if isinstance(item, dict)]
            body = None
            if dict_candidates:
                # 1. Text match: the model named this exemplar's text (folded).
                body = next(
                    (
                        candidate for candidate in dict_candidates
                        if _normalise_exemplar_text(candidate.get('exemplar'))
                        == _normalise_exemplar_text(exemplar)
                    ),
                    None,
                )
                # 2. Positional acceptance: one requested exemplar, one entry —
                # it is this exemplar's lesson however the text was quoted. Any
                # further entries would belong to other exemplars, which
                # ``_apply_exemplar_coverage`` re-stamps from the taxonomy.
                if body is None and len(dict_candidates) == 1:
                    body = dict_candidates[0]
                # 3. Index tiebreak for legacy payloads carrying several lessons.
                if body is None:
                    index_target = next(
                        (
                            int(candidate.get('exemplar_index'))
                            for candidate in dict_candidates
                            if candidate.get('exemplar_index') is not None
                            and str(candidate.get('exemplar_index')).strip().lstrip('-').isdigit()
                        ),
                        None,
                    )
                    if index_target == index:
                        body = next(
                            (
                                candidate for candidate in dict_candidates
                                if str(candidate.get('exemplar_index')).strip() == str(index)
                            ),
                            None,
                        )
                if body is None:
                    logger.info(
                        'Coverage exemplar %s: model returned %s entr%s but none '
                        'matched this exemplar; leaving the lesson as a blank template.',
                        index, len(dict_candidates), 'y' if len(dict_candidates) == 1 else 'ies',
                    )
                    return None
        else:
            body = response
        entry = dict(body)
        entry['exemplar'] = exemplar
        entry['exemplar_index'] = index
        if not self._coverage_lesson_is_complete(entry):
            return None
        return entry

    def _generate_coverage_plan(self, *, indicator, exemplars, subject, level,
                                sub_strand, week_number, period_minutes, class_size,
                                teacher_notes, system_prompt,
                                approved_performance_indicators_by_exemplar=None,
                                regenerate_indexes=None, existing_entries=None,
                                existing_ai=False, language_variant=''):
        """
        One AI call per exemplar, assembled into one coverage document.

        Calls share a single wall-clock budget (``COVERAGE_AI_BUDGET_SECONDS``) so
        N exemplars cannot run the request past the worker's timeout, and each
        call gets an even slice of what is left. An exemplar whose call fails or
        expires is represented by an empty editable lesson template and marked
        pending in ``_apply_exemplar_coverage``.

        When ``regenerate_indexes`` is supplied, only those exemplars are called;
        the plan's other exemplars are carried over from ``existing_entries`` so a
        partial regeneration leaves the rest of the document intact.
        """
        count = len(exemplars)
        requested = None
        if regenerate_indexes is not None:
            requested = set()
            for raw in (regenerate_indexes or []):
                if raw is None:
                    continue
                if isinstance(raw, bool):
                    continue
                try:
                    value = int(raw)
                except (TypeError, ValueError):
                    continue
                if value >= 1:
                    requested.add(value)
        indexes = [i for i in range(1, count + 1) if requested is None or i in requested]
        approved_by_exemplar = approved_performance_indicators_by_exemplar or []

        # Carry over the exemplars we are NOT regenerating.
        by_index = {}
        if requested is not None and isinstance(existing_entries, list):
            for entry in existing_entries:
                if (isinstance(entry, dict)
                        and isinstance(entry.get('exemplar_index'), int)
                        and entry['exemplar_index'] not in requested):
                    by_index[entry['exemplar_index']] = entry

        deadline = time.monotonic() + COVERAGE_AI_BUDGET_SECONDS
        ai_engaged = bool(existing_ai) if requested is not None else False
        provider = None
        rate_limit_error = None
        left = len(indexes)

        for index in indexes:
            remaining = deadline - time.monotonic()
            left -= 1
            if remaining <= COVERAGE_MIN_CALL_SECONDS:
                continue
            exemplar = exemplars[index - 1]
            prompt = self._build_coverage_user_prompt(
                subject=subject, level=level, sub_strand=sub_strand,
                indicator=indicator, exemplars=[exemplar], week_number=week_number,
                period_minutes=period_minutes, class_size=class_size,
                teacher_notes=teacher_notes,
                approved_performance_indicator=(
                    approved_by_exemplar[index - 1]
                    if index <= len(approved_by_exemplar) else ''
                ),
                language_variant=language_variant,
            )
            per_call = max(COVERAGE_MIN_CALL_SECONDS, remaining / max(1, left + 1))
            response = None
            used_provider = None
            error = None
            try:
                if is_ghanaian_language_subject(subject.name):
                    coverage_provider_kwargs = {
                        'provider_override': AIService.PROVIDER_OPENROUTER,
                        'model_overrides': {
                            'openrouter': 'google/gemini-3.1-flash-lite',
                        },
                    }
                else:
                    coverage_provider_kwargs = {
                        'provider_override': AIService.PROVIDER_OPENROUTER,
                    }
                response, error, used_provider = AIService.generate_chat_json(
                    prompt=prompt, system_message=system_prompt, temperature=0.2,
                    budget_seconds=per_call,
                    **coverage_provider_kwargs,
                )
            except Exception as exc:
                logger.warning("Coverage AI call for exemplar %s failed: %s", index, exc)

            if AIService.rate_limit_details(error):
                # Stop the per-exemplar loop immediately; further calls would
                # only repeat the provider's active rate limit.
                rate_limit_error = error
                break

            if response is not None:
                ai_engaged = True
                provider = used_provider or provider

            entry = self._coverage_entry_from_response(response, exemplar, index)
            if entry is not None:
                if (
                    isinstance(entry.get('phases'), dict)
                    and (deadline - time.monotonic()) > COVERAGE_MIN_CALL_SECONDS
                ):
                    repair_budget = max(
                        COVERAGE_MIN_CALL_SECONDS,
                        deadline - time.monotonic(),
                    )
                    repaired_phases, _ = self._repair_ghanaian_language_phases(
                        entry['phases'],
                        subject_name=subject.name,
                        language_variant=language_variant,
                        budget_seconds=repair_budget,
                    )
                    entry['phases'] = repaired_phases
                if index <= len(approved_by_exemplar):
                    entry['performance_indicators'] = [approved_by_exemplar[index - 1]]
                elif (
                    isinstance(entry.get('performance_indicators'), list)
                    and entry['performance_indicators']
                    and (deadline - time.monotonic()) > COVERAGE_MIN_CALL_SECONDS
                ):
                    repaired_pis, _ = self._repair_ghanaian_language_performance_indicators(
                        entry['performance_indicators'],
                        subject_name=subject.name,
                        language_variant=language_variant,
                        budget_seconds=max(COVERAGE_MIN_CALL_SECONDS, deadline - time.monotonic()),
                    )
                    entry['performance_indicators'] = repaired_pis
                by_index[index] = entry

        plan = {
            'exemplar_lessons': [by_index[i] for i in sorted(by_index)],
            '_ai_generated': ai_engaged,
        }
        if provider:
            plan['_provider'] = provider
        if rate_limit_error:
            plan['_rate_limit_error'] = rate_limit_error
        return plan, provider

    def _build_coverage_user_prompt(self, subject, level, sub_strand, indicator,
                                    exemplars, week_number, period_minutes,
                                    class_size, teacher_notes,
                                    approved_performance_indicator='',
                                    language_variant=''):
        """
        The user prompt for a coverage document: one complete lesson per official
        exemplar. Kept separate from the single-lesson prompt so the model is
        actually asked for the per-exemplar shape the post-processor validates.
        """
        count = len(exemplars)
        total_minutes = period_minutes * count
        listing = "\n".join(
            f"  E{index}. {exemplar}" for index, exemplar in enumerate(exemplars, start=1)
        )
        return render_prompt(
            'exemplar_coverage/request_schema.txt',
            {
                'SUBJECT_NAME': subject.name,
                'LANGUAGE_VARIANT': (
                    language_variant
                    if is_ghanaian_language_subject(subject.name) and language_variant
                    else 'Not applicable'
                ),
                'LEVEL_NAME': level.name,
                'INDICATOR_CODE': indicator.code,
                'INDICATOR_DESCRIPTION': indicator.description,
                'WEEK_NUMBER': week_number,
                'PERIOD_MINUTES': period_minutes,
                'TOTAL_MINUTES': total_minutes,
                'CLASS_SIZE': class_size,
                'TEACHER_GUIDANCE': teacher_notes or 'Standard GES curriculum delivery',
                'COUNT': count,
                'LISTING': listing,
                'APPROVED_PERFORMANCE_INDICATOR': (
                    f"Teacher-approved performance indicator for this lesson (authoritative instructional target, use verbatim): {approved_performance_indicator}"
                    if approved_performance_indicator else
                    'No teacher-approved performance indicator was entered. Derive one from the official NaCCA indicator and this assigned exemplar; use that derived outcome as the lesson target.'
                ),
                'PHASE_LANGUAGE_REQUIREMENT': build_ghanaian_language_phase_reminder(
                    subject.name,
                    language_variant,
                ),
            },
        )

    def _apply_exemplar_coverage(self, plan, indicator, exemplars, subject, level,
                                 sub_strand, period_minutes, class_size, week_number,
                                 language_variant=''):
        """
        Re-stamps ``plan`` as a coverage document: one complete lesson per official
        in curriculum order, with the week overview and coverage status attached.

        Model-supplied lessons are kept only when complete and matched to the
        requested exemplar. Any missing lesson stays blank for manual completion.
        """
        count = len(exemplars)
        ai_generated = bool(plan.get('_ai_generated'))

        supplied = plan.get('exemplar_lessons')
        by_norm = {}
        if isinstance(supplied, list):
            for candidate in supplied:
                if not isinstance(candidate, dict):
                    continue
                key = _normalise_exemplar_text(candidate.get('exemplar'))
                if key and key not in by_norm:
                    by_norm[key] = candidate

        lessons = []
        pending = set()
        offering = getattr(getattr(sub_strand, 'strand', None), 'offering', None)
        plan_reference = build_apa_curriculum_reference(
            subject.name,
            level.name,
            [indicator],
            offering=offering,
        )
        all_competencies = []
        for index, exemplar in enumerate(exemplars, start=1):
            candidate = by_norm.get(_normalise_exemplar_text(exemplar))
            if candidate is not None and self._coverage_lesson_is_complete(candidate):
                lesson = dict(candidate)
                lesson['exemplar_index'] = index
                lesson['exemplar'] = exemplar
                phases = lesson.get('phases')
                if isinstance(phases, dict):
                    phases.setdefault('pacing_status', 'ok')
                try:
                    lesson['performance_indicators'] = normalize_lesson_performance_indicators(
                        lesson.get('performance_indicators'),
                        maximum=1,
                        repair_generated_verbs=True,
                        subject_name=subject.name,
                        language_variant=language_variant,
                    )
                except ValueError as exc:
                    lesson['performance_indicators'] = []
                    pending.add(index)
                    logger.warning(
                        'Coverage exemplar %s has an invalid performance indicator; '
                        'keeping its lesson content pending a targeted retry: %s',
                        index,
                        exc,
                    )
                lesson['core_competencies'] = resolve_lesson_core_competencies(
                    ai_lesson_competencies=lesson.get('core_competencies'),
                    phase2_steps=(phases or {}).get('phase_2_main_activities') if isinstance(phases, dict) else None,
                    db_indicator_competencies=getattr(indicator, 'core_competencies', None),
                    subject_name=subject.name,
                    lesson_text=f"{lesson.get('title', '')} {exemplar}",
                )
            else:
                lesson = self._build_blank_coverage_lesson(
                    index=index, count=count, period_minutes=period_minutes,
                )
                lesson['core_competencies'] = resolve_lesson_core_competencies(
                    db_indicator_competencies=getattr(indicator, 'core_competencies', None),
                    subject_name=subject.name,
                    lesson_text=exemplar,
                )
                pending.add(index)
            lesson['reference'] = plan_reference['formatted']
            lesson['reference_apa'] = plan_reference
            for comp in lesson.get('core_competencies') or []:
                if comp not in all_competencies:
                    all_competencies.append(comp)
            lessons.append(lesson)

        plan['exemplar_lessons'] = lessons
        plan['scheme'] = {
            'exemplar_count': count,
            'period_minutes': period_minutes,
            'total_minutes': period_minutes * count,
        }
        plan['phases'] = self._build_coverage_overview(
            exemplars, period_minutes, sub_strand, indicator,
        )
        plan['week_overview_status'] = 'ok'

        pending_indexes = sorted(pending)
        if not ai_generated:
            plan['exemplar_coverage_status'] = (
                "The AI service could not complete the plan. Blank lesson templates "
                "are ready for you to fill in, or you can retry generation."
            )
        elif pending_indexes:
            pending_labels = ', '.join(f'E{index}' for index in pending_indexes)
            plan['exemplar_coverage_status'] = (
                f"Exemplar lessons {pending_labels} are incomplete or need a "
                "performance indicator. Their generated content is preserved; "
                "retry only those lessons or complete them manually."
            )
        if not ai_generated or pending_indexes:
            plan['exemplars_pending'] = pending_indexes
        else:
            plan['exemplar_coverage_status'] = 'ok'
            plan['exemplars_pending'] = []

        overview = plan.get('lesson_overview')
        if not isinstance(overview, dict):
            overview = {}
        overview.setdefault('week', week_number)
        overview.setdefault('topic', sub_strand.name)
        overview['performance_indicators'] = next(
            (
                list(lesson.get('performance_indicators') or [])
                for lesson in lessons
                if lesson.get('performance_indicators')
            ),
            [],
        )
        overview['core_competencies'] = all_competencies or resolve_lesson_core_competencies(
            db_indicator_competencies=getattr(indicator, 'core_competencies', None),
            subject_name=subject.name,
            lesson_text=getattr(indicator, 'description', ''),
        )
        overview['reference'] = plan_reference['formatted']
        overview['reference_apa'] = plan_reference
        overview['lesson_number'] = 1
        overview['total_lessons'] = count
        overview['lesson_label'] = f"Week coverage — {count} exemplar lessons"
        overview['duration'] = f"{period_minutes * count} mins"
        plan['lesson_overview'] = overview

        return plan
