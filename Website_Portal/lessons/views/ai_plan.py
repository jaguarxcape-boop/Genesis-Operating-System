import json
import logging
import time
import uuid

from django.db import DatabaseError
from django.db.models import F
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework.throttling import AnonRateThrottle
from django.utils import timezone

from portal.services.ai_service import AIService
from ..models import (
    CurriculumIndicator,
    GeneratedLessonPlan,
    PublicPlanFeedback,
    PublicPlanGeneration,
)
from ..outcomes import normalize_lesson_performance_indicators
from ..pedagogy import build_pedagogy_directive, resolve_subject_domain
from ..richtext import normalise_note_blocks
from .constants import _coverage_plan_is_requested
from .guards import PlanGuardsMixin
from .fallbacks import DeterministicPlanMixin
from .coverage import ExemplarCoverageMixin
from .weekly import WeeklyPlanMixin

logger = logging.getLogger('portal')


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

    def post(self, request, *args, **kwargs):
        indicator_code = request.data.get('indicator_code')
        if not indicator_code or not str(indicator_code).strip():
            return Response(
                {"error": "Missing required field: 'indicator_code' (e.g. 'B5.1.1.1.1')."},
                status=status.HTTP_400_BAD_REQUEST
            )

        indicator_code = str(indicator_code).strip()

        # 1. Fetch CurriculumIndicator instance with full hierarchy
        subject_name = str(request.data.get('subject') or '').strip()
        level_name = str(request.data.get('level') or '').strip()

        # NaCCA indicator codes (e.g. B5.1.1.1.1) are reused across subjects at
        # the same level. Without subject+level the query is ambiguous and
        # .first() silently returns whichever row was seeded first — potentially
        # the wrong subject entirely.
        if not subject_name or not level_name:
            logger.warning(
                "subject and/or level not supplied for indicator %s; the "
                "indicator code is shared across subjects and the result may "
                "belong to the wrong subject. Callers should always send both.",
                indicator_code,
            )

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level'
        ).filter(code__iexact=indicator_code)

        if subject_name:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_name)
        if level_name:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_name)

        # Guard against ambiguity: if the query still matches more than one
        # indicator (e.g. subject was missing and the code exists in both
        # Science and Mathematics), refuse rather than guess.
        match_count = qs.count()
        if match_count > 1:
            matched_subjects = list(
                qs.values_list(
                    'content_standard__sub_strand__strand__subject__name', flat=True
                ).distinct()
            )
            logger.error(
                "Ambiguous indicator code %s matched %d rows across subjects %s. "
                "Refusing to guess — the client must send 'subject' and 'level'.",
                indicator_code, match_count, matched_subjects,
            )
            return Response(
                {
                    "error": (
                        f"Indicator code '{indicator_code}' exists in multiple subjects: "
                        f"{', '.join(matched_subjects)}. Please specify 'subject' and 'level' "
                        f"to select the correct one."
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        indicator = qs.first()
        if not indicator:
            return Response(
                {
                    "error": f"Curriculum indicator with code '{indicator_code}' was not found in the NaCCA database.",
                    "hint": "Ensure the database has been seeded using 'python manage.py seed_curriculum --auto'."
                },
                status=status.HTTP_404_NOT_FOUND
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
        week_number = request.data.get('week_number', 1)
        if not week_number_provided:
            logger.warning(
                "week_number not supplied for indicator %s; defaulting to 1. "
                "Confirm the intended week before this document is used.",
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
        doc_type = self._resolve_doc_type(
            request.data.get('mode') or request.data.get('doc_type')
        )

        if request.data.get('weekly_plan') is True:
            if doc_type != GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
                return Response(
                    {'error': 'Weekly planning is available for lesson plans, not learner notes.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            raw_duration = request.data.get('duration_minutes', 60)
            raw_class_size = request.data.get('class_size', 35)
            raw_week = request.data.get('week_number', 1)
            if (
                not str(raw_duration).isdigit()
                or not str(raw_class_size).isdigit()
                or not str(raw_week).isdigit()
            ):
                return Response(
                    {'error': 'Week number, available lesson minutes, and class size must be whole numbers.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            week_number_int = int(raw_week)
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

        # Coverage mode: the selector's "Single Lesson (all N exemplars)" option
        # asks for one complete lesson per official exemplar inside one document.
        # An indicator with a single exemplar has nothing to split, so it keeps
        # the ordinary single-lesson shape even if the client asks for coverage.
        exemplars = [
            str(ex).strip() for ex in (indicator.exemplars or []) if str(ex).strip()
        ]
        cover_all_exemplars = _coverage_plan_is_requested(
            request.data.get('exemplar_scope'), exemplars,
        )
        artifact_type = request.data.get('artifact_type')
        if artifact_type not in (None, 'coverage_plan'):
            return Response(
                {'error': "artifact_type must be 'coverage_plan' when supplied."},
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
        # Optional regeneration: rebuild only the requested exemplars of a stored
        # coverage plan and merge them back, leaving the rest of the document
        # untouched (see ``regenerate_indexes`` / ``plan_id`` in step 4).
        regenerate_indexes = request.data.get('regenerate_indexes')
        coverage_plan_id = request.data.get('plan_id')

        # 3. Format authoritative context block
        exemplars_formatted = "\n".join([f"  - {ex}" for ex in indicator.exemplars]) or "  - None specified"
        competencies_formatted = ", ".join(indicator.core_competencies) or "None specified"
        practices_formatted = ", ".join(indicator.subject_specific_practices) or "None specified"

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
Suggested curriculum projects: {json.dumps(indicator.projects or [], ensure_ascii=False)}
=================================================================================
"""

        # Route the subject to its pedagogy domain so one engine can serve
        # Mathematics, Languages, the Sciences and the Humanities without any of
        # them receiving a generic, subject-blind document.
        pedagogy_domain = resolve_subject_domain(subject.name)
        pedagogy_directive = build_pedagogy_directive(subject.name)
        logger.info(
            "Routed subject '%s' to pedagogy domain '%s' for indicator %s",
            subject.name, pedagogy_domain, indicator.code,
        )

        if cover_all_exemplars:
            lesson_scope_directive = (
                f"12. EXEMPLAR COVERAGE — ONE COMPLETE LESSON PER EXEMPLAR:\n"
                f"   - Return ONE complete lesson per exemplar listed in the task, in curriculum order, under the 'exemplar_lessons' array.\n"
                f"   - Each lesson covers exactly ONE exemplar, is paced to {duration_minutes} minutes, and names that exemplar verbatim in its 'exemplar' field.\n"
                f"   - Do NOT merge, summarise away, drop or repeat any exemplar: every listed exemplar must appear once as its own complete lesson.\n"
                f"   - Each lesson's performance_indicators must contain exactly one concise sentence beginning 'Learners can', followed by an observable, measurable action verb and specific exemplar content. Avoid abstract verbs and make the indicator achievable in {duration_minutes} minutes.\n"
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
            elif total_lessons_int > 1:
                lesson_scope_directive += (
                    f"   - As Lesson {lesson_number_int} of {total_lessons_int}, focus specifically on Part {lesson_number_int} of the indicator's concepts and activities. "
                    f"Do not try to teach the entire indicator in this single {duration_minutes} minute period.\n"
                )
            lesson_scope_directive += (
                f"   - CRITICAL REQUIREMENT FOR PERFORMANCE INDICATORS: The 'performance_indicators' array in 'lesson_overview' "
                f"MUST contain ONLY the specific, measurable performance indicator achieved in THIS {duration_minutes}-minute lesson (Lesson {lesson_number_int} of {total_lessons_int}). "
                f"Each item MUST be exactly one concise sentence in the form 'Learners can' + one observable, measurable action verb + specific lesson content. "
                f"Do not use abstract verbs such as understand, know, appreciate, learn or comprehend. "
                f"Never list multiple performance indicators if Phase 2 only covers the first one. All Phase 2 activities, detailed student notes, and exercises must focus 100% on this lesson's performance indicator."
            )

        system_prompt = f"""You are the official GenesisOs Ghana Education Service (GES) & NaCCA Lesson Planning Engine.
Your mission is to generate an authoritative, pedagogy-first weekly lesson note for Basic School teachers in Ghana.

{nacca_context}

CRITICAL ANTI-HALLUCINATION & COMPLIANCE GUARDRAILS:
1. You MUST adhere strictly to the NaCCA curriculum metadata provided above.
2. DO NOT invent, hallucinate, alter, or mix up indicator codes or content standard codes. You MUST output indicator code '{indicator.code}' and content standard '{content_standard.code}'.
3. Your teaching and learning activities MUST directly incorporate and build upon the Official Exemplars and Subject-Specific Practices listed above.
4. Cultivate the designated Core Competencies ({competencies_formatted}) within the classroom activities.
5. Structure your output strictly according to the official Ghana Education Service (GES) 3-phase lesson format:
   - Phase 1: Starter / Introduction (recap of prior knowledge, engagement hook, clear learning target)
   - Phase 2: Main Activities (scaffolded step-by-step group and hands-on activities directly based on the exemplars. Provide a detailed, comprehensive topic note for the teacher to write or distribute to learners for their exercise books. Include structured class exercises for learners to complete during the lesson.)
   - Phase 3: Plenary / Reflection & Assessment (formative check of understanding, evaluation questions, structured homework assignments/projects)
6. Output MUST be a valid JSON object matching the exact schema specified.
7. TIME BUDGET IS A HARD CONSTRAINT, NOT A FORMALITY. The lesson has exactly {duration_minutes} minutes total for a class of {class_size} learners. The Phase 1 duration, every individual Phase 2 step duration, and the Phase 3 duration MUST each be a whole-minute estimate of how long that activity genuinely takes {class_size} learners to do — distributing materials, doing hands-on work, building anything physical, presenting to the class — and MUST sum to exactly {duration_minutes} minutes. Do NOT default to round numbers like "10 mins" out of habit. If the activities you want to include do not fit in {duration_minutes} minutes for {class_size} learners, CUT activities (e.g. move presentations, posters, or written exercises to homework or a second period) rather than writing unrealistic time estimates to make them appear to fit.
8. NO FIELD MAY BE LEFT EMPTY. Every list in the schema (performance_indicators, teaching_learning_materials, key_words, class_exercises, formative_assessment_questions, homework_or_project) MUST contain real, specific items, at least the minimum count the schema asks for. Never return an empty array, an empty string, or a placeholder such as "N/A" for a required field — omission is not acceptable even under time or token pressure.
9. TERMINOLOGY MUST STAY CONSISTENT ACROSS SECTIONS. If you state a count of properties, categories, steps, or concepts anywhere in the document (e.g. "the four properties"), that exact count and the same list of items MUST be used everywhere else you refer to it — lesson_overview, detailed_student_notes, and class_exercises must never contradict each other about how many things learners are studying.
10. CONTENT SHAPE — FORMAT THE CONTENT, DO NOT DESCRIBE IT. "detailed_student_notes" is a document, not a paragraph. It MUST be an object with a short "title" and a "sections" array. Use "kind": "steps" for any procedure (experiment, demonstration, method, sequence of actions) — one action per point, in the order performed. Use "kind": "bullets" for facts or properties — one idea per point. Use "kind": "paragraph" only for flowing explanation that is neither a procedure nor a list. Each section gets a short "heading". A definition is one point of the form "Term - simple meaning". NEVER write "Step 1:", "Firstly,", "•" or "-" inside a point's text: the document numbers and bullets the lists for you, so prefixes inside the text print twice.
11. LEARNER STUDY NOTES (learner-facing, in addition to the board note). Produce a second, learner-facing document under "study_notes" that a learner copies into their exercise book. Write directly to the learner ("you"). This is study/revision material, NOT a lesson plan:
   - DO NOT include teacher instructions, teaching steps, "Phase 1/2/3", activity plans, materials lists, or time allocations.
   - DO NOT reproduce the Official Exemplars as the notes — those are classroom ACTIVITIES for the teacher. Explain the underlying SUBJECT CONTENT they point at in simple, factual language the learner can revise from.
   - Use short sentences and vocabulary appropriate to {level.name} learners, and ground every statement in the NaCCA content standard and indicator — do not invent facts.
   - Every field must be filled: a 2-4 sentence "introduction", a non-empty "sections" array (each with a "heading" and a "points" list of clear factual statements), "key_words" (term + simple meaning), "examples", a 3-5 sentence "summary", and at least 2 "review_questions".
12. LESSON PERFORMANCE INDICATORS. For every lesson performance_indicators item, output exactly one concise sentence in the form "Learners can" + one observable, measurable action verb + specific lesson content. Use active Bloom's/Depth of Knowledge verbs such as identify, list, state, explain, classify, compare, calculate, construct or solve. Never use abstract verbs such as "understand", "know", "appreciate", "learn" or "comprehend" as the action. Each indicator must be achievable within this {duration_minutes}-minute lesson. Keep official NaCCA indicator descriptions separate and verbatim.
{lesson_scope_directive}

{pedagogy_directive}
"""

        target_pi_line = f"- Target Performance Indicator: {target_performance_indicator}\n" if target_performance_indicator else ""
        lesson_label_str = f"Lesson {lesson_number_int} of {total_lessons_int}" if total_lessons_int > 1 else "Lesson 1 of 1"

        user_prompt = f"""Generate a comprehensive NaCCA lesson note for:
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Week: {week_number}
- Lesson: {lesson_label_str}
{target_pi_line}- Duration: {duration_minutes} minutes
- Estimated Class Size: {class_size}
- Teacher Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum delivery'}

Return ONLY a valid JSON object matching this schema:
{{
  "curriculum_metadata": {{
    "subject": "{subject.name}",
    "level": "{level.name}",
    "strand_code": "{strand.code}",
    "strand_name": "{strand.name}",
    "sub_strand_code": "{sub_strand.code}",
    "sub_strand_name": "{sub_strand.name}",
    "content_standard_code": "{content_standard.code}",
    "content_standard_description": "{content_standard.description}",
    "indicator_code": "{indicator.code}",
    "indicator_description": "{indicator.description}",
    "core_competencies": {indicator.core_competencies},
    "subject_specific_practices": {indicator.subject_specific_practices}
  }},
  "lesson_overview": {{
    "week": {week_number},
    "lesson_number": {lesson_number_int},
    "total_lessons": {total_lessons_int},
    "lesson_label": "{lesson_label_str}",
    "duration": "{duration_minutes} mins",
    "topic": "{sub_strand.name}",
    "performance_indicators": [
      "specific performance indicator achieved by learners by the end of THIS lesson ({lesson_label_str}) — required, 1-2 items maximum, must be fully taught in Phase 2"
    ],
    "teaching_learning_materials": [
      "list of materials/resources needed for the lesson"
    ],
    "key_words": [
      "keywords relevant to the indicator"
    ]
  }},
  "phases": {{
    "phase_1_starter": {{
      "duration": "whole-minute estimate as 'X mins' — this plus every Phase 2 step plus Phase 3 must sum to exactly {duration_minutes} mins",
      "teacher_activities": "description of teacher actions to hook and activate prior knowledge",
      "learner_activities": "description of learner actions"
    }},
    "phase_2_main_activities": [
      {{
        "step": "Step 1",
        "title": "short step title",
        "duration": "whole-minute estimate as 'X mins' for {class_size} learners to actually complete this step — REQUIRED, do not omit",
        "teacher_activities": "detailed teacher instructions incorporating NaCCA exemplars",
        "learner_activities": "hands-on learner actions",
        "core_competencies_applied": ["competency 1", "competency 2"]
      }},
      {{
        "step": "Step 2",
        "title": "short step title",
        "duration": "whole-minute estimate as 'X mins'",
        "teacher_activities": "further step instructions",
        "learner_activities": "learner group work or experiment",
        "core_competencies_applied": ["competency 1"]
      }}
    ],
    "detailed_student_notes": {{
      "title": "short title for the note as it should appear on the board",
      "sections": [
        {{
          "heading": "short section heading",
          "kind": "steps",
          "points": [
            "one action in the order performed — required, at least 2 points per section, never empty"
          ]
        }},
        {{
          "heading": "short section heading",
          "kind": "bullets",
          "points": [
            "one idea per point — definitions as 'Term - simple meaning'"
          ]
        }}
      ]
    }},
    "class_exercises": [
      "In-class exercise or practice question 1 for learners to solve during the lesson — required, minimum 2 items, never empty",
      "In-class exercise or practice question 2"
    ],
    "phase_3_reflection": {{
      "duration": "whole-minute estimate as 'X mins' — this is the remainder after Phase 1 and Phase 2, and must complete the sum to exactly {duration_minutes} mins",
      "summary_plenary": "how learning is reviewed and summarized",
      "formative_assessment_questions": [
        "diagnostic question 1 — REQUIRED, minimum 2 items, never return this array empty",
        "diagnostic question 2"
      ],
      "homework_or_project": [
        "Homework question/task 1 to be done at home",
        "Homework question/task 2"
      ]
    }}
  }},
  "additional_teaching_days": [
    {{
      "title": "Day 2: short, learner-friendly lesson title",
      "focus": "the learning focus for this session, distinct from the other days",
      "duration": "{duration_minutes} mins",
      "performance_indicators": ["what learners will demonstrate by the end of this session"],
      "teaching_learning_materials": ["materials needed for this session"],
      "phases": {{
        "phase_1_starter": {{
          "duration": "whole-minute estimate as 'X mins'",
          "teacher_activities": "teacher actions to connect to prior learning",
          "learner_activities": "learner actions"
        }},
        "phase_2_main_activities": [
          {{
            "step": "Step 1",
            "title": "short step title",
            "duration": "whole-minute estimate as 'X mins'",
            "teacher_activities": "detailed, practical teacher instructions",
            "learner_activities": "hands-on learner actions",
            "core_competencies_applied": ["competency 1"]
          }}
        ],
        "detailed_student_notes": {{
          "title": "short title",
          "sections": [{{"heading": "short heading", "kind": "bullets", "points": ["one clear idea"]}}]
        }},
        "class_exercises": ["practice question 1", "practice question 2"],
        "phase_3_reflection": {{
          "duration": "whole-minute estimate as 'X mins'",
          "summary_plenary": "how learning is reviewed",
          "formative_assessment_questions": ["question 1", "question 2"],
          "homework_or_project": ["optional follow-up task"]
        }}
      }},
      "differentiation": {{
        "remedial_support": "support for learners who need it",
        "extension_activities": "challenge for learners ready to go further"
      }}
    }}
  ],
  "differentiation": {{
    "remedial_support": "how struggling learners will be assisted — base this on the Teacher Focus / Custom Notes above; do not default to heavy step-by-step scaffolding (pre-filled tables, simplified cards) if the notes describe a class already working at standard pace",
    "extension_activities": "challenging tasks for fast learners"
  }},
  "study_notes": {{
    "topic": "{sub_strand.name}",
    "week": {week_number},
    "introduction": "2-4 short sentences introducing the topic to the learner",
    "sections": [
      {{
        "heading": "short section heading",
        "points": [
          "one clear factual statement the learner should know",
          "another clear factual statement the learner should know"
        ]
      }}
    ],
    "key_words": [
      {{ "term": "important word", "meaning": "simple meaning a learner at this level understands" }}
    ],
    "examples": [
      "a concrete, everyday example the learner can relate to"
    ],
    "summary": "3-5 sentence recap of the most important ideas",
    "review_questions": [
      "a question the learner can answer from these notes",
      "another revision question"
    ]
  }}
}}

Before returning your answer, verify all four of the following and correct anything that fails:
1. phase_1_starter.duration + every phase_2 step's duration + phase_3_reflection.duration add up to exactly {duration_minutes} minutes.
2. formative_assessment_questions and class_exercises each contain at least 2 real items — neither is empty.
3. Any count of properties, categories, or concepts you name is the same number, and refers to the same list, everywhere it appears in the document.
4. Every "kind": "steps" section is a procedure in the order performed, every point is a single action or a single idea with no "Step 1:" or bullet prefix inside it, and every section has a heading.
5. When this request is a single lesson ({lesson_label_str} is Lesson 1 of 1), decide whether the indicator can be taught well in one {duration_minutes}-minute session. If not, propose 1-4 additional sessions in "additional_teaching_days". Each additional session must have its own complete Phase 1, Phase 2, and Phase 3, teach a distinct progression of the indicator, and fit within one {duration_minutes}-minute period. Return an empty array when one session is sufficient. For a request that is already part of a lesson series, return an empty array; do not combine the existing series with these proposed sessions. Do not split solely to cover exemplars; every session must represent a meaningful learning progression."""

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
            )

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
                regenerate_indexes=regenerate_indexes,
                existing_entries=existing_entries, existing_ai=existing_ai,
            )
        else:
            try:
                parsed_plan, error_msg, provider = AIService.generate_chat_json(
                    prompt=user_prompt,
                    system_message=system_prompt,
                    temperature=0.2,
                )
            except Exception as exc:
                logger.warning("AI generation call raised exception: %s", exc)
                error_msg = str(exc)

            # 5. Fallback if AI service is offline / unconfigured / rate-limited
            if not parsed_plan:
                if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES:
                    logger.info("Using authoritative NaCCA fallback learner-notes generator for %s", indicator.code)
                    parsed_plan = self._build_deterministic_learner_notes(
                        subject=subject,
                        level=level,
                        strand=strand,
                        sub_strand=sub_strand,
                        content_standard=content_standard,
                        indicator=indicator,
                        week_number=week_number,
                    )
                else:
                    logger.info("Using authoritative NaCCA fallback template generator for %s", indicator.code)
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
                parsed_plan['_fallback_reason'] = error_msg or "AI service unavailable"
            else:
                parsed_plan['_ai_generated'] = True
                parsed_plan['_provider'] = provider

        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN and isinstance(parsed_plan.get('lesson_overview'), dict):
            parsed_plan['lesson_overview'].setdefault('lesson_number', lesson_number_int)
            parsed_plan['lesson_overview'].setdefault('total_lessons', total_lessons_int)
            if total_lessons_int > 1 or lesson_number_int > 1:
                parsed_plan['lesson_overview'].setdefault('lesson_label', f"Lesson {lesson_number_int} of {total_lessons_int}")
            if target_performance_indicator:
                existing_pis = parsed_plan['lesson_overview'].get('performance_indicators') or []
                if not any(target_performance_indicator.lower() in str(pi).lower() for pi in existing_pis):
                    parsed_plan['lesson_overview']['performance_indicators'] = [target_performance_indicator] + [
                        pi for pi in existing_pis if str(pi).strip()
                    ]

        # Guard: the lesson plan's learner-notes block is what the teacher writes
        # on the board or dictates into exercise books. It must never be empty and
        # must never be a passthrough of the NaCCA classroom exemplars.
        if doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN:
            self._guard_learner_notes_block(parsed_plan, indicator)
            self._guard_assessment_and_pacing(parsed_plan, duration_minutes_int)
            # The full learner-facing study notes ship with the lesson plan too,
            # alongside the board note. If the MODEL omitted the object, rebuild
            # it from the authoritative taxonomy rather than leaving the field
            # absent. A document produced entirely by the offline generator keeps
            # the lean GES shape instead — no study_notes — which is what the
            # client and the tests expect of the deterministic fallback.
            if (
                parsed_plan.get('_ai_generated')
                and not cover_all_exemplars
                and not isinstance(parsed_plan.get('study_notes'), dict)
            ):
                parsed_plan['study_notes'] = self._build_deterministic_learner_notes(
                    subject=subject,
                    level=level,
                    strand=strand,
                    sub_strand=sub_strand,
                    content_standard=content_standard,
                    indicator=indicator,
                    week_number=week_number,
                )['study_notes']

        # Guard: in learner-notes mode the model must not return the lesson-plan
        # schema it was told to avoid. If it ignored the schema, rebuild the notes
        # from the authoritative NaCCA taxonomy rather than surfacing teaching steps.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
            and not isinstance(parsed_plan.get('study_notes'), dict)
        ):
            logger.warning(
                "AI response for %s was missing the learner-notes schema; using deterministic notes.",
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
            )
            parsed_plan['_ai_generated'] = False
            parsed_plan['_fallback_reason'] = (
                'AI returned an unexpected schema; learner notes rebuilt from the NaCCA taxonomy.'
            )

        # The board note is a structured document, whatever the model returned:
        # a structured response is validated, a legacy markdown string is parsed
        # with the reader's own rules, and anything unusable becomes an empty note
        # the sheet renders as guidance rather than as a broken block. The
        # "no reviewed notes" gap notice is an honesty statement rather than note
        # content, so it is left exactly as the guard wrote it.
        if (
            doc_type == GeneratedLessonPlan.DOC_TYPE_LESSON_PLAN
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
                    self._guard_learner_notes_block({"phases": day_phases}, indicator)
                    self._guard_assessment_and_pacing(
                        {"phases": day_phases}, duration_minutes_int,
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
            try:
                overview = parsed_plan.get('lesson_overview')
                if isinstance(overview, dict):
                    overview['performance_indicators'] = normalize_lesson_performance_indicators(
                        overview.get('performance_indicators'),
                    )
                for day in parsed_plan.get('teaching_days', []):
                    if isinstance(day, dict):
                        day['performance_indicators'] = normalize_lesson_performance_indicators(
                            day.get('performance_indicators'),
                            maximum=4,
                        )
                for exemplar_lesson in parsed_plan.get('exemplar_lessons', []):
                    if isinstance(exemplar_lesson, dict):
                        exemplar_lesson['performance_indicators'] = normalize_lesson_performance_indicators(
                            exemplar_lesson.get('performance_indicators'),
                            maximum=1,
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
                            'The generated lesson performance indicator did not meet '
                            'the required measurable, lesson-sized format. Please retry.'
                        ),
                    },
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        # The artifact type must travel with the payload so the viewer and the
        # saved-notes history can render the right document.
        parsed_plan['doc_type'] = doc_type
        parsed_plan['artifact_type'] = (
            'coverage_plan'
            if artifact_type == 'coverage_plan'
            else (
                'single_indicator_learner_notes'
                if doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
                else 'lesson_plan'
            )
        )
        parsed_plan['_week_number_defaulted'] = not week_number_provided

        # 6. Ensure authoritative curriculum metadata is strictly grounded in DB
        parsed_plan['curriculum_metadata'] = {
            "subject": subject.name,
            "level": level.name,
            "strand_code": strand.code,
            "strand_name": strand.name,
            "sub_strand_code": sub_strand.code,
            "sub_strand_name": sub_strand.name,
            "content_standard_code": content_standard.code,
            "content_standard_description": content_standard.description,
            "indicator_code": indicator.code,
            "indicator_description": indicator.description,
            "core_competencies": indicator.core_competencies,
            "subject_specific_practices": indicator.subject_specific_practices,
            "exemplars": indicator.exemplars,
            "nb_alerts": indicator.nb_alerts,
            "projects": indicator.projects,
        }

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

        return Response(parsed_plan, status=status.HTTP_200_OK)


class PublicWeeklyPlanStepThrottle(AnonRateThrottle):
    scope = 'public_weekly_plan_steps'


class PublicAILessonPlanView(AILessonPlanView):
    """
    Public, unauthenticated AI generation endpoint for NaCCA documents.

    Allows anonymous users to generate Ghana Education Service (GES)
    lesson plans and study notes grounded in the official NaCCA taxonomy.
    Generation starts are throttled at 5 requests per hour per IP. Weekly
    continuation steps use a separate limit so one plan is not counted once per
    API call. Plans are returned directly to the client for local browser storage.
    """
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AnonRateThrottle]
    persist = False

    def get_throttles(self):
        if self.request.data.get('weekly_plan') is True:
            step_throttles = [PublicWeeklyPlanStepThrottle()]
            if self.request.data.get('weekly_plan_step') == 'outline':
                step_throttles.append(AnonRateThrottle())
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
            else:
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
