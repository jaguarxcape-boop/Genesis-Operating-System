import logging
import time

from portal.services.ai_service import AIService
from ..models import GeneratedLessonPlan
from .constants import (
    COVERAGE_AI_BUDGET_SECONDS,
    COVERAGE_MIN_CALL_SECONDS,
    LEARNER_NOTES_UNAVAILABLE,
    WEEK_OVERVIEW_NOTES_NOTICE,
    _normalise_exemplar_text,
)

logger = logging.getLogger('portal')


class ExemplarCoverageMixin:
    """
    Mixin providing exemplar coverage methods for AILessonPlanView.

    Coverage mode makes "one complete lesson per exemplar" an explicit, guarded
    contract: each official exemplar becomes its own complete lesson inside one
    document, and any exemplar the model failed to plan is rebuilt from the
    authoritative NaCCA taxonomy and disclosed rather than silently merged away.
    """

    @staticmethod
    def _coverage_lesson_is_complete(lesson):
        """
        True when a model-supplied exemplar lesson is a usable complete lesson.

        A merged document ("one lesson covering everything") or a stub with an
        empty ``phases`` object is not a per-exemplar lesson, so it is treated as
        missing and rebuilt from the authoritative taxonomy.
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
        )

    def _build_coverage_lesson(self, index, count, exemplar, subject, level,
                               sub_strand, indicator, period_minutes, class_size):
        """
        One complete GES lesson focused on a single official exemplar.

        Durations are computed here so Phase 1 + every Phase 2 step + Phase 3 sum
        to exactly ``period_minutes``; the lesson therefore paces to its own
        period regardless of what the model returned.
        """
        starter = max(5, period_minutes // 6)
        reflection = max(5, period_minutes // 6)
        if starter + reflection >= period_minutes:
            starter = max(1, period_minutes // 4)
            reflection = max(1, period_minutes // 4)
        remaining = max(0, period_minutes - starter - reflection)

        step_specs = [
            ("Demonstrate the expected outcome",
             f"Model for the class exactly what to do for exemplar {index}: {exemplar}"),
            ("Guided practice",
             f"Work through exemplar {index} with the class, step by step: {exemplar}"),
            ("Independent practice and recording",
             f"Learners carry out exemplar {index} on their own and record their findings: {exemplar}"),
        ]
        base, leftover = divmod(remaining, len(step_specs))
        main_steps = []
        for offset, (title, activity) in enumerate(step_specs):
            bonus = leftover if offset == len(step_specs) - 1 else 0
            main_steps.append({
                "step": f"Step {offset + 1}",
                "title": title,
                "duration": f"{base + bonus} mins",
                "teacher_activities": activity,
                "learner_activities": f"Learners participate and record their work for exemplar {index}.",
                "core_competencies_applied": list(indicator.core_competencies[:2]),
            })

        short = exemplar if len(exemplar) <= 60 else exemplar[:57].rstrip() + '…'
        return {
            "exemplar_index": index,
            "exemplar": exemplar,
            "lesson_number": index,
            "lesson_label": f"Lesson {index} of {count}",
            "title": f"{sub_strand.name}: {short}",
            "duration": f"{period_minutes} mins",
            "performance_indicators": [
                f"Learners can complete the classroom activity for {sub_strand.name} and record their observations.",
            ],
            "teaching_learning_materials": [
                f"Realia, charts or specimens for {sub_strand.name}",
                "Learner exercise books",
            ],
            "key_words": [sub_strand.name] + [
                str(comp).split()[0] for comp in indicator.core_competencies[:2] if str(comp).strip()
            ],
            "phases": {
                "phase_1_starter": {
                    "duration": f"{starter} mins",
                    "teacher_activities": f"Recap prior knowledge for {sub_strand.name} and introduce exemplar {index}.",
                    "learner_activities": "Respond to the recap and share what they already know.",
                },
                "phase_2_main_activities": main_steps,
                "phase_3_reflection": {
                    "duration": f"{reflection} mins",
                    "summary_plenary": f"Summarise the learning for exemplar {index} and check understanding.",
                    "formative_assessment_questions": [
                        f"What did you learn while working on exemplar {index}?",
                        f"Explain in your own words how exemplar {index} works.",
                    ],
                    "homework_or_project": [
                        "Complete any unfinished work from this lesson in your exercise book.",
                    ],
                },
                "class_exercises": [
                    f"Demonstrate exemplar {index} in your own words.",
                    f"Give one real-life example related to {sub_strand.name}.",
                ],
                "detailed_student_notes": LEARNER_NOTES_UNAVAILABLE,
                "notes_status": "unavailable",
                "pacing_status": "ok",
            },
            "differentiation": {
                "remedial_support": "Pair learners who need support with peers and provide concrete materials.",
                "extension_activities": "Ask advanced learners to extend the exemplar work with their own inquiry question.",
            },
        }

    def _build_coverage_overview(self, exemplars, period_minutes, sub_strand, indicator):
        """
        The week-overview ``phases`` block: one Phase 2 step per exemplar lesson.

        It is a MAP of periods rather than a single period's teaching sequence,
        so it deliberately states that it owns no learner note.
        """
        steps = []
        for index, exemplar in enumerate(exemplars, start=1):
            short = exemplar if len(exemplar) <= 60 else exemplar[:57].rstrip() + '…'
            steps.append({
                "step": f"Step {index}",
                "title": f"Lesson {index}: {short}",
                "duration": f"{period_minutes} mins",
                "teacher_activities": f"Teach the complete lesson built on exemplar {index}.",
                "learner_activities": f"Learners complete the activities for exemplar {index}.",
                "core_competencies_applied": list(indicator.core_competencies[:2]),
            })

        return {
            "phase_1_starter": {
                "duration": "5 mins",
                "teacher_activities": "Introduce the week's focus and activate prior knowledge.",
                "learner_activities": "Share prior knowledge about the week's topic.",
            },
            "phase_2_main_activities": steps,
            "phase_3_reflection": {
                "duration": "5 mins",
                "summary_plenary": "Review the week and consolidate the learning across all exemplars.",
                "formative_assessment_questions": [
                    "Which exemplar did you find easiest, and why?",
                    "Which exemplar did you find hardest, and why?",
                ],
                "homework_or_project": [
                    "Finish any exemplar work not completed in class.",
                ],
            },
            "class_exercises": [
                "Consolidation task drawing on the week's exemplar lessons.",
            ],
            "detailed_student_notes": WEEK_OVERVIEW_NOTES_NOTICE,
            "notes_status": "not_applicable",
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

        Anything with no usable complete lesson returns None and is rebuilt
        offline.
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
                        'named this exemplar; rebuilding from the taxonomy.',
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
                                regenerate_indexes=None, existing_entries=None,
                                existing_ai=False):
        """
        One AI call per exemplar, assembled into one coverage document.

        Calls share a single wall-clock budget (``COVERAGE_AI_BUDGET_SECONDS``) so
        N exemplars cannot run the request past the worker's timeout, and each
        call gets an even slice of what is left. An exemplar whose call fails or
        expires is omitted here and rebuilt from the authoritative taxonomy by
        ``_apply_exemplar_coverage``; the rebuilt set becomes ``exemplars_pending``.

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
            )
            per_call = max(COVERAGE_MIN_CALL_SECONDS, remaining / max(1, left + 1))
            response = None
            used_provider = None
            try:
                response, error, used_provider = AIService.generate_chat_json(
                    prompt=prompt, system_message=system_prompt, temperature=0.2,
                    budget_seconds=per_call,
                )
            except Exception as exc:
                logger.warning("Coverage AI call for exemplar %s failed: %s", index, exc)

            if response is not None:
                ai_engaged = True
                provider = used_provider or provider

            entry = self._coverage_entry_from_response(response, exemplar, index)
            if entry is not None:
                by_index[index] = entry

        plan = {
            'exemplar_lessons': [by_index[i] for i in sorted(by_index)],
            '_ai_generated': ai_engaged,
        }
        if provider:
            plan['_provider'] = provider
        return plan, provider

    def _build_coverage_user_prompt(self, subject, level, sub_strand, indicator,
                                    exemplars, week_number, period_minutes,
                                    class_size, teacher_notes):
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
        return f"""Generate a week-long NaCCA teaching document for:
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Week: {week_number}
- Duration: {period_minutes} minutes per exemplar lesson ({total_minutes} minutes across the week)
- Estimated Class Size: {class_size}
- Teacher Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum delivery'}

This indicator carries exactly {count} official exemplars. Each one becomes its OWN complete lesson, in curriculum order:
{listing}

Return ONLY a valid JSON object with EXACTLY this top-level key:
{{
  "exemplar_lessons": [
    {{
      "exemplar_index": 1,
      "exemplar": "<the official exemplar text, verbatim>",
      "title": "short lesson title naming the content THIS exemplar teaches",
      "duration": "{period_minutes} mins",
      "performance_indicators": ["Learners can [observable action verb] [specific exemplar content]."],
      "teaching_learning_materials": ["materials/resources needed for THIS exemplar's activities"],
      "key_words": ["keyword for THIS exemplar content"],
      "phases": {{
        "phase_1_starter": {{ "duration": "X mins", "teacher_activities": "...", "learner_activities": "..." }},
        "phase_2_main_activities": [
          {{ "step": "Step 1", "title": "short step title", "duration": "X mins", "teacher_activities": "...", "learner_activities": "...", "core_competencies_applied": ["..."] }}
        ],
        "phase_3_reflection": {{ "duration": "X mins", "summary_plenary": "...", "formative_assessment_questions": ["...", "..."], "homework_or_project": ["..."] }},
        "class_exercises": ["...", "..."]
      }},
      "differentiation": {{ "remedial_support": "...", "extension_activities": "..." }}
    }}
  ]
}}

Rules:
1. Return EXACTLY {count} entries in 'exemplar_lessons', exemplar_index 1..{count}, in curriculum order — never merge, drop or repeat an exemplar.
2. Every entry: phase_1_starter.duration + each phase_2 step's duration + phase_3_reflection.duration MUST sum to exactly {period_minutes} minutes.
3. Every entry has its OWN performance indicator (exactly 1), its own materials, key_words, at least 2 class_exercises and at least 2 formative_assessment_questions — none shared, none empty.
4. NEVER copy the Official Exemplar text as lesson content: transform each exemplar into your own teachable content.
5. Return valid JSON only — no prose before or after."""

    def _apply_exemplar_coverage(self, plan, indicator, exemplars, subject, level,
                                 sub_strand, period_minutes, class_size, week_number):
        """
        Re-stamps ``plan`` as a coverage document: one complete lesson per official
        exemplar, in curriculum order, with the week overview and the coverage
        status attached.

        Model-supplied lessons are kept only when they are complete AND match an
        official exemplar verbatim; every other exemplar is rebuilt from the
        authoritative taxonomy. When the model planned fewer exemplars than the
        indicator owns, ``exemplar_coverage_status`` discloses the shortfall
        instead of shipping the merged document.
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
        repaired = []
        for index, exemplar in enumerate(exemplars, start=1):
            candidate = by_norm.get(_normalise_exemplar_text(exemplar))
            if candidate is not None and self._coverage_lesson_is_complete(candidate):
                lesson = candidate
                lesson['exemplar_index'] = index
                lesson['exemplar'] = exemplar
                phases = lesson.get('phases')
                if isinstance(phases, dict):
                    phases.setdefault('pacing_status', 'ok')
            else:
                lesson = self._build_coverage_lesson(
                    index=index, count=count, exemplar=exemplar, subject=subject,
                    level=level, sub_strand=sub_strand, indicator=indicator,
                    period_minutes=period_minutes, class_size=class_size,
                )
                repaired.append(index)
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

        if not ai_generated:
            # No AI call succeeded, so every lesson is the offline template. The
            # days still exist — nothing is missing — but the document must say
            # so and every day stays pending for regeneration.
            plan['exemplar_coverage_status'] = (
                "shortfall — the AI service did not plan any day, so every lesson "
                "(" + ', '.join(f'E{index}' for index in repaired)
                + ") is written from the official NaCCA curriculum template. "
                "Regenerate the days to replace them with AI-planned lessons."
            )
            plan['exemplars_pending'] = list(repaired)
        elif repaired:
            plan['exemplar_coverage_status'] = (
                "shortfall — one complete lesson per exemplar is required; the "
                "model did not plan " + ', '.join(f'E{index}' for index in repaired)
                + " and those lessons were rebuilt from the official NaCCA curriculum."
            )
            # The exemplars the model did not plan, so the client can offer to
            # regenerate just those instead of the whole document.
            plan['exemplars_pending'] = list(repaired)
        else:
            plan['exemplar_coverage_status'] = 'ok'
            plan['exemplars_pending'] = []

        overview = plan.get('lesson_overview')
        if not isinstance(overview, dict):
            overview = {}
        overview.setdefault('week', week_number)
        overview.setdefault('topic', sub_strand.name)
        overview.setdefault(
            'performance_indicators',
            (plan.get('exemplar_lessons') or [{}])[0].get('performance_indicators', []),
        )
        overview['lesson_number'] = 1
        overview['total_lessons'] = count
        overview['lesson_label'] = f"Week coverage — {count} exemplar lessons"
        overview['duration'] = f"{period_minutes * count} mins"
        plan['lesson_overview'] = overview

        return plan
