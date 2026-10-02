import json
import logging
import re
from django.db.models import Prefetch
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from portal.services.ai_service import AIService
from .curriculum import (
    CONTENT_STATUS_DRAFT,
    CONTENT_STATUS_REVIEWED,
    DEFAULT_NOTES_MODE,
)
from .models import (
    CurriculumSubject,
    CurriculumLevel,
    CurriculumStrand,
    CurriculumSubStrand,
    CurriculumContentStandard,
    CurriculumIndicator,
    GeneratedLessonPlan,
)
from .pedagogy import build_pedagogy_directive, resolve_subject_domain
from .richtext import (
    RichTextEditError,
    editable_path_templates,
    normalise_note_blocks,
    note_to_text,
    sanitize_edits,
)

logger = logging.getLogger('portal')


# ---------------------------------------------------------------------------
# Learner-notes honesty guard
# ---------------------------------------------------------------------------
# ``indicator.exemplars`` are NaCCA *classroom activities* ("Learners go outside
# the classroom...", "Engage learners to..."). Rendering them under a
# "DETAILED LEARNER NOTES (FOR LEARNERS' EXERCISE BOOKS)" heading sent a
# to-do list home as revision material: no definitions, no criteria, nothing a
# learner can revise from. Until reviewed learner content exists per indicator,
# the engine must refuse to pass activity text off as notes and say so plainly.
LEARNER_NOTES_UNAVAILABLE = (
    "Reviewed learner notes are not yet available for this indicator. Activity "
    "instructions are not revision material, so develop the note from the "
    "activities above in your own words before learners copy it into their "
    "exercise books."
)

# Which content may be served as notes. Reviewed content only: a draft has not
# been read by a teacher, so it must not print as if it had been. Flip this to
# True only to pilot a subject before review, and the documents will say so.
SERVE_DRAFT_NOTES = False


# ---------------------------------------------------------------------------
# Assessment / pacing honesty guard
# ---------------------------------------------------------------------------
# Same failure mode as the learner-notes gap above, on two different fields:
# a blank ``formative_assessment_questions`` array still prints a "Formative
# Assessment Questions:" heading with nothing under it, and a Phase 2 with no
# per-step ``duration`` still renders a full page of activities with no way
# for the teacher to pace them inside the lesson's actual minutes. Both are
# made visible on the payload rather than silently shipped as finished.
ASSESSMENT_GAP_NOTICE = (
    "Formative assessment questions were not generated for this lesson. "
    "Write two or three questions here that check the indicator directly "
    "before this document is used in class."
)


# ---------------------------------------------------------------------------
# Exemplar coverage mode ("one complete lesson per exemplar")
# ---------------------------------------------------------------------------
# An indicator can carry several NaCCA exemplars (B5.1.1.1.1 carries five). The
# selector's "Single Lesson" option used to hand that whole set to the model as
# context with no scoping instruction at all, and a model told to fit ONE
# 60-minute period while keeping ``performance_indicators`` to 1-2 items
# correctly answered by summarising every exemplar into a single thin lesson.
# When a teacher asks for full coverage, each exemplar must instead become its
# OWN complete lesson inside one document, so nothing is merged away.
#
# Absent or unknown scopes keep the previous behaviour exactly, so an older
# client keeps the document shape it already understands.
EXEMPLAR_SCOPE_AUTO = 'auto'
EXEMPLAR_SCOPE_ALL_ALIASES = frozenset({
    'all', 'all_exemplars', 'every_exemplar', 'cover_all', 'full',
})


def _normalise_exemplar_text(value):
    """
    Whitespace- and case-insensitive form of an exemplar, used to match what the
    model returned against the authoritative NaCCA list without being defeated by
    a re-wrapped line or a trailing full stop.
    """
    text = re.sub(r'\s+', ' ', str(value or '')).strip().lower()
    return text.rstrip('.')


def _coverage_plan_is_requested(exemplar_scope, exemplars):
    """
    True when this request must produce one complete lesson per exemplar.

    A single-exemplar indicator has nothing to split, so it keeps the ordinary
    single-lesson shape even when the client asks for full coverage.
    """
    scope = str(exemplar_scope or '').strip().lower().replace('-', '_').replace(' ', '_')
    return scope in EXEMPLAR_SCOPE_ALL_ALIASES and len(exemplars) > 1


def _served_content_status(indicator):
    """
    Returns the learner-content status worth serving for an indicator, or ''.

    Kept in one place because three surfaces ask the same question: the lesson
    plan's notes block, the standalone notes sheet, and the plan listing.
    """
    status = getattr(indicator, 'content_status', '') or ''
    if status == CONTENT_STATUS_REVIEWED:
        return CONTENT_STATUS_REVIEWED
    if status == CONTENT_STATUS_DRAFT and SERVE_DRAFT_NOTES:
        return CONTENT_STATUS_DRAFT
    return ''


class CurriculumCatalogView(APIView):
    """
    GET /api/lessons/catalog/
    Lists every seeded (subject, level) pair with indicator counts, so the
    frontend can offer subject/level dropdowns instead of hardcoding one pair.

    Derived from CurriculumStrand (one row per subject+level that actually has
    strands), with the canonical subject/level names and the strand/sub-strand/
    indicator counts per pair. Sorted by level, then subject for stable menus.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, *args, **kwargs):
        from django.db.models import Count

        # Group cleanly by subject and level without OuterRef('id') subqueries
        # that force CurriculumStrand.id into the SQL GROUP BY.
        rows = (
            CurriculumStrand.objects
            .values('subject__name', 'level__name',
                    'subject__country', 'subject__framework')
            .annotate(
                strands_count=Count('id', distinct=True),
                sub_strands_count=Count('sub_strands', distinct=True),
                indicators_count=Count('sub_strands__content_standards__indicators', distinct=True),
            )
            .order_by('level__name', 'subject__name')
        )

        pairs = [
            {
                'subject': row['subject__name'],
                'level': row['level__name'],
                'country': row['subject__country'],
                'framework': row['subject__framework'],
                'meta': {
                    'strands_count': row['strands_count'],
                    'sub_strands_count': row['sub_strands_count'],
                    'indicators_count': row['indicators_count'],
                },
            }
            for row in rows
        ]

        subjects = sorted({pair['subject'] for pair in pairs})
        levels = sorted({pair['level'] for pair in pairs})

        return Response({
            'pairs': pairs,
            'subjects': subjects,
            'levels': levels,
        }, status=status.HTTP_200_OK)


class CurriculumTreeView(APIView):
    """
    GET /api/lessons/tree/?subject=Science&level=Basic 5
    Returns the complete, authoritative cascading tree of the Ghana NaCCA
    curriculum for any (subject, level) pair:
    Strand -> Sub-strand -> Content Standard -> Indicators.
    Optimized with prefetch_related for instantaneous frontend selector rendering.

    Defaults to Science / Basic 5 so older clients that call the endpoint with
    no params keep working. Unknown pairs return an empty tree (with meta
    counts of 0) rather than a 404, so the selector can render "no content
    seeded yet" instead of an error state.
    """
    permission_classes = [permissions.AllowAny]

    DEFAULT_SUBJECT = 'Science'
    DEFAULT_LEVEL = 'Basic 5'

    def get(self, request, *args, **kwargs):
        subject_name = (request.query_params.get('subject') or self.DEFAULT_SUBJECT).strip()
        level_name = (request.query_params.get('level') or self.DEFAULT_LEVEL).strip()

        # Resolve the canonical names so the response echoes what is actually
        # in the DB (e.g. "Mathematics" even if the caller sent "mathematics").
        subject = CurriculumSubject.objects.filter(name__iexact=subject_name).first()
        level = CurriculumLevel.objects.filter(name__iexact=level_name).first()
        subject_label = subject.name if subject else (subject_name or self.DEFAULT_SUBJECT)
        level_label = level.name if level else (level_name or self.DEFAULT_LEVEL)
        country = subject.country if subject else 'Ghana'
        framework = subject.framework if subject else 'NaCCA 2019'

        # 1. Query strands for the requested subject / level with deeply prefetched hierarchy
        strands = CurriculumStrand.objects.filter(
            subject__name__iexact=subject_label,
            level__name__iexact=level_label
        ).prefetch_related(
            Prefetch(
                'sub_strands',
                queryset=CurriculumSubStrand.objects.order_by('code').prefetch_related(
                    Prefetch(
                        'content_standards',
                        queryset=CurriculumContentStandard.objects.order_by('code').prefetch_related(
                            Prefetch(
                                'indicators',
                                queryset=CurriculumIndicator.objects.order_by('code')
                            )
                        )
                    )
                )
            )
        ).order_by('code')

        tree = []
        total_sub_strands = 0
        total_content_standards = 0
        total_indicators = 0

        for strand in strands:
            strand_node = {
                "id": strand.id,
                "code": strand.code,
                "name": strand.name,
                "sub_strands": []
            }
            for sub in strand.sub_strands.all():
                total_sub_strands += 1
                sub_node = {
                    "id": sub.id,
                    "code": sub.code,
                    "name": sub.name,
                    "content_standards": []
                }
                for cs in sub.content_standards.all():
                    total_content_standards += 1
                    cs_node = {
                        "id": cs.id,
                        "code": cs.code,
                        "description": cs.description,
                        "indicators": []
                    }
                    for ind in cs.indicators.all():
                        total_indicators += 1
                        cs_node["indicators"].append({
                            "id": ind.id,
                            "code": ind.code,
                            "description": ind.description,
                            "core_competencies": ind.core_competencies,
                            "subject_specific_practices": ind.subject_specific_practices,
                            "exemplars": ind.exemplars,
                        })
                    sub_node["content_standards"].append(cs_node)
                strand_node["sub_strands"].append(sub_node)
            tree.append(strand_node)

        return Response({
            "subject": subject_label,
            "level": level_label,
            "country": country,
            "curriculum_framework": framework,
            "meta": {
                "strands_count": len(tree),
                "sub_strands_count": total_sub_strands,
                "content_standards_count": total_content_standards,
                "indicators_count": total_indicators,
            },
            "strands": tree
        }, status=status.HTTP_200_OK)


class B5ScienceCurriculumTreeView(CurriculumTreeView):
    """Backwards-compatible alias: GET /api/lessons/b5-science/tree/.

    Older clients (and the regression tests) call this path with no params.
    It serves the Science / Basic 5 tree through the generic implementation,
    so there is exactly one tree builder to maintain.
    """

    def get(self, request, *args, **kwargs):
        query_params = request.query_params.copy()
        query_params.setdefault('subject', self.DEFAULT_SUBJECT)
        query_params.setdefault('level', self.DEFAULT_LEVEL)
        request._request.GET = query_params
        return super().get(request, *args, **kwargs)


class AILessonPlanView(APIView):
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

        # 2b. Coverage mode — "one complete lesson per exemplar".
        # The selector's Single Lesson option requests this explicitly rather than
        # leaving the exemplar set to be inferred, because an absent instruction is
        # what made the engine summarise every exemplar into one thin lesson.
        exemplars = [str(ex).strip() for ex in (indicator.exemplars or []) if str(ex).strip()]
        cover_all_exemplars = _coverage_plan_is_requested(
            request.data.get('exemplar_scope'), exemplars
        )
        # In coverage mode the submitted duration is the minutes for ONE exemplar's
        # lesson, and the document spans one period per exemplar, so the pacing and
        # coverage guards are told both numbers.
        period_minutes = duration_minutes_int
        total_minutes = (
            period_minutes * len(exemplars) if cover_all_exemplars else duration_minutes_int
        )

        # 3. Format authoritative context block
        if cover_all_exemplars:
            # Numbered so the prompt, the schema and the coverage guard can all
            # address the same exemplar (E1..En) without a paraphrase losing it.
            exemplars_formatted = "\n".join(
                f"  - E{index}: {ex}" for index, ex in enumerate(exemplars, start=1)
            )
        else:
            exemplars_formatted = "\n".join([f"  - {ex}" for ex in exemplars]) or "  - None specified"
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
            exemplar_count = len(exemplars)
            lesson_scope_directive = (
                f"12. COVERAGE MODE — ONE COMPLETE LESSON PER EXEMPLAR (HARD REQUIREMENT):\n"
                f"   - Indicator {indicator.code} carries exactly {exemplar_count} official NaCCA "
                f"exemplars (E1–E{exemplar_count}). This document must teach ALL of them, as "
                f"{exemplar_count} separate lessons, in curriculum order.\n"
                f"   - Return EXACTLY {exemplar_count} entries in 'exemplar_lessons' — one per exemplar, "
                f"in the order E1..E{exemplar_count}. Each entry is a COMPLETE lesson of its own: its own "
                f"Starter (Phase 1), its own Main Activities (Phase 2), its own Reflection and assessment "
                f"(Phase 3), its own learner note and its own class exercises. A teacher reading this "
                f"document must be able to teach E1 on day 1 and E{exemplar_count} on day {exemplar_count}.\n"
                f"   - NEVER merge two exemplars into one lesson, never drop an exemplar, and never "
                f"summarise the exemplar set as a whole. Omitting an exemplar is a failure, not a "
                f"simplification.\n"
                f"   - Copy each exemplar's official wording verbatim into that lesson's 'exemplar' field, "
                f"together with its 'exemplar_index' (1..{exemplar_count}). Transform the activity into "
                f"teachable content of your own; never print the exemplar wording as the lesson content.\n"
                f"   - TIME: each exemplar lesson lasts exactly {period_minutes} minutes for {class_size} "
                f"learners, so that lesson's own Phase 1 + every one of its Phase 2 steps + its Phase 3 "
                f"MUST sum to exactly {period_minutes} minutes. The document as a whole therefore covers "
                f"{total_minutes} minutes ({exemplar_count} × {period_minutes}).\n"
                f"   - The top-level 'phases' block is the WEEK OVERVIEW, not another lesson: it holds the "
                f"opening orientation, one Phase 2 step per exemplar lesson (each lasting {period_minutes} "
                f"minutes and naming the exemplar it introduces), and the closing consolidation. Its "
                f"durations MUST sum to exactly {total_minutes} minutes.\n"
                f"   - CRITICAL REQUIREMENT FOR PERFORMANCE INDICATORS: inside EVERY exemplar lesson, the "
                f"'performance_indicators' array MUST contain ONLY the one specific, measurable indicator "
                f"achieved in that {period_minutes}-minute lesson. All of that lesson's Phase 2 activities, "
                f"detailed student notes and exercises must focus 100% on it. The usual 1-2 item limit "
                f"applies per lesson, not across the document, so the document may legitimately carry "
                f"{exemplar_count} indicators in total.\n"
            )
        else:
            lesson_scope_directive = (
                f"12. LESSON SCOPING & PERFORMANCE INDICATOR DISCIPLINE:\n"
                f"   - This plan is specifically for LESSON {lesson_number_int} OF {total_lessons_int} under indicator {indicator.code}.\n"
            )
        if not cover_all_exemplars:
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
                f"Never list multiple performance indicators if Phase 2 only covers the first one. All Phase 2 activities, detailed student notes, and exercises must focus 100% on this lesson's performance indicator."
            )

        # Rule 7 and the pre-return check each state ONE time budget. In coverage
        # mode that budget is the minutes for a single exemplar lesson; the week
        # overview's own sum is stated in the coverage directive above.
        time_budget_minutes = period_minutes if cover_all_exemplars else duration_minutes_int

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
7. TIME BUDGET IS A HARD CONSTRAINT, NOT A FORMALITY. The lesson has exactly {time_budget_minutes} minutes total for a class of {class_size} learners. The Phase 1 duration, every individual Phase 2 step duration, and the Phase 3 duration MUST each be a whole-minute estimate of how long that activity genuinely takes {class_size} learners to do — distributing materials, doing hands-on work, building anything physical, presenting to the class — and MUST sum to exactly {time_budget_minutes} minutes. Do NOT default to round numbers like "10 mins" out of habit. If the activities you want to include do not fit in {duration_minutes} minutes for {class_size} learners, CUT activities (e.g. move presentations, posters, or written exercises to homework or a second period) rather than writing unrealistic time estimates to make them appear to fit.
8. NO FIELD MAY BE LEFT EMPTY. Every list in the schema (performance_indicators, teaching_learning_materials, key_words, class_exercises, formative_assessment_questions, homework_or_project) MUST contain real, specific items, at least the minimum count the schema asks for. Never return an empty array, an empty string, or a placeholder such as "N/A" for a required field — omission is not acceptable even under time or token pressure.
9. TERMINOLOGY MUST STAY CONSISTENT ACROSS SECTIONS. If you state a count of properties, categories, steps, or concepts anywhere in the document (e.g. "the four properties"), that exact count and the same list of items MUST be used everywhere else you refer to it — lesson_overview, detailed_student_notes, and class_exercises must never contradict each other about how many things learners are studying.
10. CONTENT SHAPE — FORMAT THE CONTENT, DO NOT DESCRIBE IT. "detailed_student_notes" is a document, not a paragraph. It MUST be an object with a short "title" and a "sections" array. Use "kind": "steps" for any procedure (experiment, demonstration, method, sequence of actions) — one action per point, in the order performed. Use "kind": "bullets" for facts or properties — one idea per point. Use "kind": "paragraph" only for flowing explanation that is neither a procedure nor a list. Each section gets a short "heading". A definition is one point of the form "Term - simple meaning". NEVER write "Step 1:", "Firstly,", "•" or "-" inside a point's text: the document numbers and bullets the lists for you, so prefixes inside the text print twice.
11. LEARNER STUDY NOTES (learner-facing, in addition to the board note). Produce a second, learner-facing document under "study_notes" that a learner copies into their exercise book. Write directly to the learner ("you"). This is study/revision material, NOT a lesson plan:
   - DO NOT include teacher instructions, teaching steps, "Phase 1/2/3", activity plans, materials lists, or time allocations.
   - DO NOT reproduce the Official Exemplars as the notes — those are classroom ACTIVITIES for the teacher. Explain the underlying SUBJECT CONTENT they point at in simple, factual language the learner can revise from.
   - Use short sentences and vocabulary appropriate to {level.name} learners, and ground every statement in the NaCCA content standard and indicator — do not invent facts.
   - Every field must be filled: a 2-4 sentence "introduction", a non-empty "sections" array (each with a "heading" and a "points" list of clear factual statements), "key_words" (term + simple meaning), "examples", a 3-5 sentence "summary", and at least 2 "review_questions".
{lesson_scope_directive}

{pedagogy_directive}
"""

        target_pi_line = f"- Target Performance Indicator: {target_performance_indicator}\n" if target_performance_indicator else ""
        lesson_label_str = f"Lesson {lesson_number_int} of {total_lessons_int}" if total_lessons_int > 1 else "Lesson 1 of 1"

        # In coverage mode the model re-checks one extra property before answering:
        # every official exemplar reappears exactly once as its own lesson section.
        coverage_verification = ""
        if cover_all_exemplars:
            coverage_verification = (
                f" Also confirm 'exemplar_lessons' holds EXACTLY {len(exemplars)} entries with "
                f"exemplar_index 1..{len(exemplars)} in order, no exemplar is merged or dropped, "
                f"each lesson's own phase durations sum to exactly {period_minutes} minutes, "
                f"and the week-overview 'phases' durations sum to exactly {total_minutes} minutes."
            )

        schema_header = "Return ONLY a valid JSON object matching this schema:"
        phases_schema = self._phase_schema_block(
            level_name=level.name,
            lesson_minutes=time_budget_minutes,
            class_size=class_size,
        )
        study_notes_schema = self._study_notes_schema_block(
            level_name=level.name,
            sub_strand_name=sub_strand.name,
            week_number=week_number,
        )

        coverage_user_prompt = None
        if cover_all_exemplars:
            exemplar_count = len(exemplars)
            exemplar_lessons_hint = ",\n    ".join(
                f'{{"exemplar_index": {index}, "exemplar": {json.dumps(ex)}}}'
                for index, ex in enumerate(exemplars, start=1)
            )
            coverage_lesson_label = (
                f"Lesson 1 of 1 — Week-long coverage ({exemplar_count} exemplar lessons)"
            )
            coverage_user_prompt = (
                f"Generate a week-long NaCCA teaching document for:\n"
                f"- Subject: {subject.name}\n"
                f"- Level: {level.name}\n"
                f"- Indicator Code: {indicator.code} ({indicator.description})\n"
                f"- Week: {week_number}\n"
                f"- Lesson: {coverage_lesson_label}\n"
                f"- Duration: {period_minutes} minutes per exemplar lesson ({total_minutes} minutes in total across the week)\n"
                f"- Estimated Class Size: {class_size}\n"
                f"- Teacher Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum delivery'}\n"
                "\n"
                f"The indicator carries exactly these {exemplar_count} official exemplars, and each one becomes its own\n"
                "complete lesson below, in curriculum order:\n"
                f"    {exemplar_lessons_hint}\n"
                "\n"
                f"{schema_header}\n"
                "{\n"
                '  "curriculum_metadata": {\n'
                f'    "subject": "{subject.name}",\n'
                f'    "level": "{level.name}",\n'
                f'    "strand_code": "{strand.code}",\n'
                f'    "strand_name": "{strand.name}",\n'
                f'    "sub_strand_code": "{sub_strand.code}",\n'
                f'    "sub_strand_name": "{sub_strand.name}",\n'
                f'    "content_standard_code": "{content_standard.code}",\n'
                f'    "content_standard_description": "{content_standard.description}",\n'
                f'    "indicator_code": "{indicator.code}",\n'
                f'    "indicator_description": "{indicator.description}",\n'
                f'    "core_competencies": {indicator.core_competencies},\n'
                f'    "subject_specific_practices": {indicator.subject_specific_practices}\n'
                "  },\n"
                '  "lesson_overview": {\n'
                f'    "week": {week_number},\n'
                '    "lesson_number": 1,\n'
                '    "total_lessons": 1,\n'
                f'    "lesson_label": "{coverage_lesson_label}",\n'
                f'    "duration": "{total_minutes} mins",\n'
                f'    "topic": "{sub_strand.name}",\n'
                '    "performance_indicators": [\n'
                f'      "{exemplar_count} items — exactly one measurable indicator per exemplar lesson, in E1..E{exemplar_count} order"\n'
                "    ],\n"
                '    "teaching_learning_materials": [\n'
                '      "list of materials/resources needed across the week"\n'
                "    ],\n"
                '    "key_words": [\n'
                '      "keywords relevant to the indicator"\n'
                "    ]\n"
                "  },\n"
                '  "scheme": {\n'
                f'    "exemplar_count": {exemplar_count},\n'
                f'    "period_minutes": {period_minutes},\n'
                f'    "total_minutes": {total_minutes}\n'
                "  },\n"
                '  "exemplar_lessons": [\n'
                + self._coverage_lesson_entry_hint(
                    exemplar_index=1,
                    exemplar_count=exemplar_count,
                    sub_strand_name=sub_strand.name,
                    period_minutes=period_minutes,
                    class_size=class_size,
                    level_name=level.name,
                )
                + "\n"
                "  ],\n"
                f"{phases_schema}\n"
                f"{study_notes_schema}\n"
                "}\n"
                "\n"
                + self._coverage_verification_block(
                    exemplar_count=exemplar_count,
                    period_minutes=period_minutes,
                    total_minutes=total_minutes,
                )
            )

            coverage_user_prompt if coverage_user_prompt is not None else "Generate a comprehensive NaCCA lesson note for:<<<STANDARD_PROMPT_INLINE_BELOW>>>"
                f"""Generate a comprehensive NaCCA lesson note for:
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Week: {week_number}
- Lesson: {lesson_label_str}
{target_pi_line}- Duration: {time_budget_minutes} minutes
- Estimated Class Size: {class_size}
- Teacher Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum delivery'}

{schema_header}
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
    "duration": "{time_budget_minutes} mins",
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
{phases_schema.rstrip()}
  ,
  "differentiation": {{
    "remedial_support": "how struggling learners will be assisted — base this on the Teacher Focus / Custom Notes above; do not default to heavy step-by-step scaffolding (pre-filled tables, simplified cards) if the notes describe a class already working at standard pace",
    "extension_activities": "challenging tasks for fast learners"
  }},
{study_notes_schema.rstrip()}
}}

Before returning your answer, verify all five of the following and correct anything that fails:
1. phase_1_starter.duration + every phase_2 step's duration + phase_3_reflection.duration add up to exactly {time_budget_minutes} minutes.{coverage_verification}
2. formative_assessment_questions and class_exercises each contain at least 2 real items — neither is empty.
3. Any count of properties, categories, or concepts you name is the same number, and refers to the same list, everywhere it appears in the document.
4. Every "kind": "steps" section is a procedure in the order performed, every point is a single action or a single idea with no "Step 1:" or bullet prefix inside it, and every section has a heading.
5. study_notes is present and complete: introduction, sections, key_words, examples, summary, and review_questions are all filled with real learner-facing content — never empty and never a copy of the Official Exemplars."""
            )
        )


# ---------------------------------------------------------------------------
# CLEAN SLATE REWRITE ANCHOR — everything below this marker up to the
# "3b. Learner Notes mode" comment is replaced by the generated prompt code.
# ---------------------------------------------------------------------------
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Week: {week_number}
- Lesson: {lesson_label_str}
{target_pi_line}- Duration: {time_budget_minutes} minutes
- Estimated Class Size: {class_size}
- Teacher Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum delivery'}

{schema_header}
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
    "duration": "{time_budget_minutes} mins",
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
{phases_schema.rstrip()}
  ,
  "differentiation": {{
    "remedial_support": "how struggling learners will be assisted — base this on the Teacher Focus / Custom Notes above; do not default to heavy step-by-step scaffolding (pre-filled tables, simplified cards) if the notes describe a class already working at standard pace",
    "extension_activities": "challenging tasks for fast learners"
  }},
{study_notes_schema.rstrip()}
}}

Before returning your answer, verify all five of the following and correct anything that fails:
1. phase_1_starter.duration + every phase_2 step's duration + phase_3_reflection.duration add up to exactly {time_budget_minutes} minutes.{coverage_verification}
2. formative_assessment_questions and class_exercises each contain at least 2 real items — neither is empty.
3. Any count of properties, categories, or concepts you name is the same number, and refers to the same list, everywhere it appears in the document.
4. Every "kind": "steps" section is a procedure in the order performed, every point is a single action or a single idea with no "Step 1:" or bullet prefix inside it, and every section has a heading.
5. study_notes is present and complete: introduction, sections, key_words, examples, summary, and review_questions are all filled with real learner-facing content — never empty and never a copy of the Official Exemplars."""
        )
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Week: {week_number}
- Lesson: {lesson_label_str}
{target_pi_line}- Duration: {time_budget_minutes} minutes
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
    "duration": "{time_budget_minutes} mins",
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
      "duration": "whole-minute estimate as 'X mins' — this plus every Phase 2 step plus Phase 3 must sum to exactly {time_budget_minutes} mins",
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
      "duration": "whole-minute estimate as 'X mins' — this is the remainder after Phase 1 and Phase 2, and must complete the sum to exactly {time_budget_minutes} mins",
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

Before returning your answer, verify all five of the following and correct anything that fails:
1. phase_1_starter.duration + every phase_2 step's duration + phase_3_reflection.duration add up to exactly {time_budget_minutes} minutes.{coverage_verification}
2. formative_assessment_questions and class_exercises each contain at least 2 real items — neither is empty.
3. Any count of properties, categories, or concepts you name is the same number, and refers to the same list, everywhere it appears in the document.
4. Every "kind": "steps" section is a procedure in the order performed, every point is a single action or a single idea with no "Step 1:" or bullet prefix inside it, and every section has a heading.
5. study_notes is present and complete: introduction, sections, key_words, examples, summary, and review_questions are all filled with real learner-facing content — never empty and never a copy of the Official Exemplars."""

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

        try:
            parsed_plan, error_msg, provider = AIService.generate_chat_json(
                prompt=user_prompt,
                system_message=system_prompt,
                temperature=0.2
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
            # alongside the board note. If the model omitted the object, rebuild it
            # from the authoritative taxonomy rather than leaving the field absent.
            if not isinstance(parsed_plan.get('study_notes'), dict):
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

        # The artifact type must travel with the payload so the viewer and the
        # saved-notes history can render the right document.
        parsed_plan['doc_type'] = doc_type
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
        }

        # 7. Persist to GeneratedLessonPlan
        # The record belongs to the SCHOOL: `school_id` is injected by
        # TenantAwareModel.save() from the authenticated user's tenant context, so
        # it is deliberately not set here. `teacher` records authorship only.
        parsed_class_size = int(class_size) if str(class_size).isdigit() else 35

        plan_record = GeneratedLessonPlan.objects.create(
            teacher=request.user,
            indicator=indicator,
            doc_type=doc_type,
            class_duration=duration_minutes_int,
            class_size=parsed_class_size,
            plan_data=parsed_plan
        )

        parsed_plan['plan_id'] = plan_record.id

        return Response(parsed_plan, status=status.HTTP_200_OK)

    # ------------------------------------------------------------------
    # Coverage-mode schema fragments
    # ------------------------------------------------------------------
    # These builders return literal schema prose, so they deliberately use
    # plain (non-f) triple-quoted strings with __TOKENS__ instead of f-strings:
    # inside the giant prompt f-strings every brace would otherwise need
    # manual double-escaping, which is exactly how a schema block silently
    # renders ``{{`` and stops being valid JSON-looking guidance.
    @staticmethod
    def _phase_schema_block(level_name, lesson_minutes, class_size):
        """
        The GES 3-phase JSON-schema body, shared by the standard lesson-plan
        prompt, each per-exemplar lesson in coverage mode, and the week
        overview — so the three can never drift apart.
        """
        template = '''
  "phases": {
    "phase_1_starter": {
      "duration": "whole-minute estimate as 'X mins' — this plus every Phase 2 step plus Phase 3 must sum to exactly __LESSON_MINUTES__ mins",
      "teacher_activities": "description of teacher actions to hook and activate prior knowledge",
      "learner_activities": "description of learner actions"
    },
    "phase_2_main_activities": [
      {
        "step": "Step 1",
        "title": "short step title",
        "duration": "whole-minute estimate as 'X mins' for __CLASS_SIZE__ learners to actually complete this step — REQUIRED, do not omit",
        "teacher_activities": "detailed teacher instructions incorporating NaCCA exemplars",
        "learner_activities": "hands-on learner actions",
        "core_competencies_applied": ["competency 1", "competency 2"]
      },
      {
        "step": "Step 2",
        "title": "short step title",
        "duration": "whole-minute estimate as 'X mins'",
        "teacher_activities": "further step instructions",
        "learner_activities": "learner group work or experiment",
        "core_competencies_applied": ["competency 1"]
      }
    ],
    "detailed_student_notes": {
      "title": "short title for the note as it should appear on the board",
      "sections": [
        {
          "heading": "short section heading",
          "kind": "steps",
          "points": [
            "one action in the order performed — required, at least 2 points per section, never empty"
          ]
        },
        {
          "heading": "short section heading",
          "kind": "bullets",
          "points": [
            "one idea per point — definitions as 'Term - simple meaning'"
          ]
        }
      ]
    },
    "class_exercises": [
      "In-class exercise or practice question 1 for learners to solve during the lesson — required, minimum 2 items, never empty",
      "In-class exercise or practice question 2"
    ],
    "phase_3_reflection": {
      "duration": "whole-minute estimate as 'X mins' — this is the remainder after Phase 1 and Phase 2, and must complete the sum to exactly __LESSON_MINUTES__ mins",
      "summary_plenary": "how learning is reviewed and summarized",
      "formative_assessment_questions": [
        "diagnostic question 1 — REQUIRED, minimum 2 items, never return this array empty",
        "diagnostic question 2"
      ],
      "homework_or_project": [
        "Homework question/task 1 to be done at home",
        "Homework question/task 2"
      ]
    }
  },
'''
        return (
            template
            .replace('__LESSON_MINUTES__', str(lesson_minutes))
            .replace('__CLASS_SIZE__', str(class_size))
        )

    @staticmethod
    def _study_notes_schema_block(level_name, sub_strand_name, week_number):
        """
        The learner-facing ``study_notes`` schema body, shared by the standard
        and coverage prompts for the same single-source reason.
        """
        template = '''
  "study_notes": {
    "topic": "__SUB_STRAND__",
    "week": __WEEK__,
    "introduction": "2-4 short sentences introducing the topic to the learner",
    "sections": [
      {
        "heading": "short section heading",
        "points": [
          "one clear factual statement the learner should know",
          "another clear factual statement the learner should know"
        ]
      }
    ],
    "key_words": [
      { "term": "important word", "meaning": "simple meaning a learner at this level understands" }
    ],
    "examples": [
      "a concrete, everyday example the learner can relate to"
    ],
    "summary": "3-5 sentence recap of the most important ideas",
    "review_questions": [
      "a question the learner can answer from these notes",
      "another revision question"
    ]
  }
'''
        return (
            template
            .replace('__SUB_STRAND__', str(sub_strand_name))
            .replace('__WEEK__', str(week_number))
        )

    @staticmethod
    def _coverage_lesson_entry_hint(exemplar_index, exemplar_count, sub_strand_name,
                                    period_minutes, class_size, level_name):
        """
        The schema shape of ONE entry of ``exemplar_lessons`` (the coverage
        prompt shows entry 1 as the worked example and orders the model to
        repeat it once per exemplar). The model copies the entry and only
        changes the exemplar-specific values — the phase schema comes from
        ``_phase_schema_block`` so it cannot go stale here.
        """
        phases_fragment = AILessonPlanView._phase_schema_block(
            level_name=level_name,
            lesson_minutes=period_minutes,
            class_size=class_size,
        ).strip('\n')
        entry = (
            '    {\n'
            f'      "exemplar_index": {exemplar_index},\n'
            '      "exemplar": "copy exemplar E' + str(exemplar_index) + ' official wording verbatim here '
            f'(repeat this whole entry for E2..E{exemplar_count} with their own wording)",\n'
            f'      "lesson_number": {exemplar_index},\n'
            f'      "lesson_label": "Lesson {exemplar_index} of {exemplar_count}",\n'
            '      "title": "short lesson title naming the content THIS exemplar teaches",\n'
            f'      "duration": "{period_minutes} mins",\n'
            '      "performance_indicators": [\n'
            '        "the ONE specific, measurable indicator achieved by learners by the end of THIS '
            f'{period_minutes}-minute lesson — required, exactly 1 item, fully taught in this lesson Phase 2"\n'
            '      ],\n'
            '      "teaching_learning_materials": [\n'
            '        "materials/resources needed for THIS exemplar activities"\n'
            '      ],\n'
            '      "key_words": [\n'
            '        "keywords for THIS exemplar content"\n'
            '      ],\n'
        )
        return entry + phases_fragment + '\n      "differentiation": {\n        "remedial_support": "how struggling learners are assisted in THIS lesson",\n        "extension_activities": "challenging tasks for fast learners in THIS lesson"\n      }\n    }'

    @staticmethod
    def _coverage_verification_block(exemplar_count, period_minutes, total_minutes):
        """
        The pre-return checklist for a coverage-mode document: every official
        exemplar reappears exactly once, each lesson paces to one period, and
        the week overview paces to the whole week.
        """
        return (
            "Before returning your answer, verify all of the following and correct anything that fails:\n"
            f"1. 'exemplar_lessons' holds EXACTLY {exemplar_count} entries with exemplar_index "
            f"1..{exemplar_count} in curriculum order — no exemplar merged, dropped or repeated.\n"
            f"2. Inside EVERY exemplar lesson, phase_1_starter.duration + every phase_2 step's duration + "
            f"phase_3_reflection.duration add up to exactly {period_minutes} minutes.\n"
            "3. EVERY exemplar lesson has exactly 1 performance indicator, its own non-empty "
            "teaching_learning_materials, its own class_exercises (at least 2 items) and its own "
            "formative_assessment_questions (at least 2 items) — none shared, none empty.\n"
            "4. The top-level week-overview 'phases' holds one Phase 2 step per exemplar lesson and its "
            f"phase_1_starter.duration + every phase_2 step's duration + phase_3_reflection.duration add "
            f"up to exactly {total_minutes} minutes.\n"
            "5. No 'exemplar' wording is printed as lesson content anywhere: activities are transformed "
            "into your own teachable content, and study_notes explains the underlying subject content.\n"
            "6. study_notes is present and complete for the whole indicator: introduction, sections, "
            "key_words, examples, summary, and review_questions are all filled with real learner-facing "
            "content — never empty and never a copy of the Official Exemplars."
        )

    def _build_learner_notes_prompts(self, subject, level, strand, sub_strand,
                                     content_standard, indicator, week_number,
                                     duration_minutes, class_size, teacher_notes,
                                     nacca_context, competencies_formatted,
                                     practices_formatted):
        """
        Builds the (system, user) prompt pair for learner-facing study notes.

        Deliberately separate from the lesson-plan prompt: that schema forces the
        model to emit Phase 1/2/3 teaching steps, which is the wrong artifact when
        a teacher asks for notes for the learners.
        """
        # Same subject routing as the lesson plan, but the directive is scoped to
        # the SUBJECT CONTENT so it can never turn notes back into a lesson plan.
        pedagogy_directive = build_pedagogy_directive(subject.name)

        system_prompt = f"""You are the official GenesisOS Ghana NaCCA Learner Notes Engine.
Your mission is to write clear, accurate STUDY NOTES that a learner copies into their exercise book.
Write directly to the learner ("you"). This is a study/revision document, NOT a lesson plan.

{nacca_context}

CRITICAL RULES:
1. This document is FOR LEARNERS. It is NOT a lesson plan and NOT a scheme of work.
2. DO NOT include teacher instructions, teaching steps, "Phase 1/2/3" or "Step 1" labels,
   activity plans, classroom management notes, materials lists, time allocations, or any
   "the teacher should..." / "guide learners to..." text.
3. DO NOT reproduce the Official Exemplars above as the notes. Those are classroom ACTIVITIES
   for the teacher. Instead explain the underlying SUBJECT CONTENT they point at in simple,
   factual language the learner can revise from.
4. Use short sentences and vocabulary appropriate to {level.name} learners.
5. Ground every statement in the NaCCA content standard and indicator above. Do not invent facts.
6. Reflect the subject practices ({practices_formatted}) and core competencies
   ({competencies_formatted}) through the ideas and examples you present.
7. Output MUST be a valid JSON object matching the exact schema specified.

{pedagogy_directive}

The pedagogy directive above shapes the SUBJECT CONTENT only. It never overrides
rules 1-3: this document remains learner-facing study notes, never a lesson plan.
"""

        user_prompt = f"""Write learner study notes for:
- Subject: {subject.name}
- Level: {level.name}
- Indicator Code: {indicator.code} ({indicator.description})
- Content Standard: {content_standard.code} ({content_standard.description})
- Week: {week_number}
- Duration: {duration_minutes} minutes
- Class Size: {class_size}
- Teacher's Focus / Custom Notes: {teacher_notes or 'Standard GES curriculum coverage'}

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
    "indicator_description": "{indicator.description}"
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
}}"""

        return system_prompt, user_prompt

    def _build_deterministic_learner_notes(self, subject, level, strand, sub_strand,
                                           content_standard, indicator, week_number):
        """
        Builds learner-facing study notes directly from the persisted NaCCA
        taxonomy when the external LLM is offline or unconfigured.

        The lesson-plan fallback reuses ``indicator.exemplars``, but those are
        classroom teaching activities ("Learners go outside...", "Engage
        learners to..."), so they are deliberately NOT reused here.
        """
        sections = [
            {
                "heading": indicator.description,
                "points": [content_standard.description],
            },
        ]
        if indicator.subject_specific_practices:
            sections.append({
                "heading": "Skills You Will Practise",
                "points": list(indicator.subject_specific_practices),
            })

        key_words = []
        for term in [sub_strand.name, strand.name] + list(indicator.core_competencies[:2]):
            term = str(term or '').strip()
            if term and all(term.lower() != existing['term'].lower() for existing in key_words):
                key_words.append({
                    "term": term,
                    "meaning": f"An important idea in {sub_strand.name}.",
                })

        return {
            "curriculum_metadata": {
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
            },
            "study_notes": {
                "topic": sub_strand.name,
                "week": week_number,
                "introduction": indicator.description,
                "sections": sections,
                "key_words": key_words,
                "examples": [],
                "summary": f"You have learnt about {sub_strand.name} as part of {strand.name}.",
                "review_questions": [
                    f"What is {sub_strand.name}?",
                    f"Explain two important ideas about {sub_strand.name}.",
                ],
            },
        }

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

    def _build_deterministic_plan(
        self, subject, level, strand, sub_strand, content_standard, indicator,
        week_number, duration_minutes, lesson_number=1, total_lessons=1,
        target_performance_indicator=None
    ):
        """
        Builds an authoritative, GES-standard lesson note directly from the
        persisted NaCCA taxonomy when the external LLM is offline or unconfigured.
        Partitions exemplars across lessons when total_lessons > 1.
        """
        all_exemplars = list(indicator.exemplars) if indicator.exemplars else ["Guide learners through direct observation and inquiry."]
        
        # Partition exemplars across lessons if this indicator spans multiple lessons
        if total_lessons > 1 and len(all_exemplars) > 1:
            n = len(all_exemplars)
            slice_start = min((lesson_number - 1) * n // total_lessons, n - 1)
            slice_end = max(lesson_number * n // total_lessons, slice_start + 1)
            active_exemplars = all_exemplars[slice_start:slice_end]
        else:
            active_exemplars = all_exemplars

        first_exemplar = active_exemplars[0]
        other_exemplars = active_exemplars[1:] if len(active_exemplars) > 1 else [first_exemplar]

        main_steps = []
        for i, ex in enumerate(other_exemplars, start=1):
            main_steps.append({
                "step": f"Step {i}",
                "title": f"Investigation and Practical Exploration {i}",
                "teacher_activities": f"Facilitate and guide learner inquiry: {ex}",
                "learner_activities": f"Engage in hands-on observation, discussion, and recording: {ex}",
                "core_competencies_applied": indicator.core_competencies[:2]
            })

        if not main_steps:
            main_steps.append({
                "step": "Step 1",
                "title": "Core Investigation",
                "teacher_activities": f"Demonstrate and guide learners through: {first_exemplar}",
                "learner_activities": "Observe, discuss in pairs, and record findings in science exercise books.",
                "core_competencies_applied": indicator.core_competencies[:2]
            })

        # Distribute whatever time is left after the fixed 10-minute starter
        # and 10-minute reflection across the Phase 2 steps, in whole minutes,
        # so the fallback plan never ships without per-step timing either.
        remaining_minutes = max(duration_minutes - 20, len(main_steps) * 5)
        per_step, leftover = divmod(remaining_minutes, len(main_steps))
        for i, step in enumerate(main_steps):
            bonus = leftover if i == len(main_steps) - 1 else 0
            step["duration"] = f"{per_step + bonus} mins"

        if target_performance_indicator:
            performance_indicators = [target_performance_indicator]
        elif total_lessons > 1:
            performance_indicators = [
                f"Learners will be able to demonstrate understanding of {indicator.description.lower()} (Lesson {lesson_number} of {total_lessons})."
            ]
        else:
            performance_indicators = [
                f"Learners will be able to demonstrate understanding of {indicator.description.lower()}."
            ]

        lesson_label = f"Lesson {lesson_number} of {total_lessons}" if total_lessons > 1 else "Lesson 1 of 1"

        return {
            "curriculum_metadata": {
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
            },
            "lesson_overview": {
                "week": week_number,
                "lesson_number": lesson_number,
                "total_lessons": total_lessons,
                "lesson_label": lesson_label,
                "duration": f"{duration_minutes} mins",
                "topic": sub_strand.name,
                "performance_indicators": performance_indicators,
                "teaching_learning_materials": [
                    "Charts and realia related to " + sub_strand.name,
                    "Learner science workbooks",
                    "Classroom specimen and display materials"
                ],
                "key_words": [sub_strand.name, strand.name] + [comp.split()[0] for comp in indicator.core_competencies[:3]]
            },
            "phases": {
                "phase_1_starter": {
                    "duration": "10 mins",
                    "teacher_activities": f"Review prior knowledge related to {strand.name}. Guide learners with opening prompt: {first_exemplar}",
                    "learner_activities": "Respond to questions, participate in class brainstorming, and state expected lesson goals."
                },
                "phase_2_main_activities": main_steps,
                # Activity instructions are deliberately NOT rendered as notes
                # here (see LEARNER_NOTES_UNAVAILABLE). The block still appears
                # so the teacher knows where the note belongs, but it states
                # plainly that the note has to be written.
                "detailed_student_notes": LEARNER_NOTES_UNAVAILABLE,
                "notes_status": "unavailable",
                "class_exercises": [
                    f"Explain in your own words what {sub_strand.name} means.",
                    f"List two real-world examples related to {indicator.description.lower()}."
                ],
                "phase_3_reflection": {
                    "duration": "10 mins",
                    "summary_plenary": f"Summarize key learnings regarding {indicator.description}. Let learners share insights.",
                    "formative_assessment_questions": [
                        f"State the primary concept of {sub_strand.name}.",
                        f"Explain how {indicator.description.lower()} applies to our daily environment."
                    ],
                    "homework_or_project": [
                        indicator.exemplars[-1] if indicator.exemplars else "Write a short summary in exercise books.",
                        f"Identify three applications of {sub_strand.name} around your home."
                    ]
                }
            },
            "differentiation": {
                "remedial_support": "Pair struggling learners with peers for collaborative tasks and provide concrete realia.",
                "extension_activities": "Encourage advanced learners to formulate additional inquiry questions and lead mini-group demonstrations."
            }
        }
        

class GeneratedLessonPlanDetailView(APIView):
    """
    GET   /api/lessons/plans/<int:pk>/
    PATCH /api/lessons/plans/<int:pk>/

    Retrieves a persisted document, and stores a teacher's edits to it.
    """
    # School isolation is enforced by TenantAwareManager: a plan belonging to
    # another school resolves to DoesNotExist below and returns 404, so one
    # school can never read — or edit — another's teaching record.
    permission_classes = [permissions.IsAuthenticated]

    @staticmethod
    def _serialize_plan(plan):
        """
        One envelope for GET and PATCH, so the viewer never has to reconcile two
        subtly different payloads after a save.
        """
        plan_data = plan.plan_data or {}
        return {
            "id": plan.id,
            "indicator_code": plan.indicator.code,
            "doc_type": plan.doc_type,
            "class_duration": plan.class_duration,
            "class_size": plan.class_size,
            "teacher": plan.teacher.username if plan.teacher else None,
            "created_at": plan.created_at.isoformat(),
            "updated_at": plan.updated_at.isoformat(),
            "plan_data": plan_data,
            # Teacher rewording, stored apart from the engine's own text so the
            # two can be told apart on the sheet and in the record.
            "edits": plan_data.get('edits') or {},
            # The field paths this endpoint accepts, so the editor offers exactly
            # what the server will store instead of duplicating the whitelist.
            "editable_paths": list(editable_path_templates()),
            "edited_by": plan.edited_by.username if plan.edited_by else None,
            "edited_at": plan.edited_at.isoformat() if plan.edited_at else None,
        }

    @staticmethod
    def _may_edit(user, plan):
        """
        Only a note's own author may edit it.

        The row is school-owned, so any teacher at the school can *read* a
        colleague's note. An edit rewrites what the sheet claims and is attributed
        to the editor, so accepting a colleague's rewrite would misreport
        authorship on a document that goes to a headteacher for vetting. A school
        that wants head-teacher correction can widen this to
        ``plan.school_id == user.school_id`` without touching anything else.
        """
        return plan.teacher_id is not None and plan.teacher_id == user.id

    def _load(self, pk):
        try:
            return GeneratedLessonPlan.objects.select_related(
                'indicator', 'teacher', 'edited_by'
            ).get(pk=pk)
        except GeneratedLessonPlan.DoesNotExist:
            return None

    def get(self, request, pk, *args, **kwargs):
        plan = self._load(pk)
        if plan is None:
            return Response(
                {"error": f"Lesson plan #{pk} not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        return Response(self._serialize_plan(plan), status=status.HTTP_200_OK)

    def patch(self, request, pk, *args, **kwargs):
        """
        Stores a teacher's edits to the document body.

        The submitted map is the editor's whole draft, not a diff: fields whose
        text still matches the engine's own are dropped by
        :func:`lessons.richtext.sanitize_edits`, so what is persisted is exactly
        what the teacher changed — which is what the printed provenance line
        reports, and what makes "revert to the AI version" exact.
        """
        plan = self._load(pk)
        if plan is None:
            return Response(
                {"error": f"Lesson plan #{pk} not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        if not self._may_edit(request.user, plan):
            return Response(
                {"error": "Only the teacher who generated this note can edit it."},
                status=status.HTTP_403_FORBIDDEN
            )

        payload = request.data if isinstance(request.data, dict) else {}
        plan_data = dict(plan.plan_data or {})
        previous_edits = plan_data.get('edits') or {}

        try:
            edits, rejected = sanitize_edits(
                payload.get('edits'),
                plan_data=plan_data,
                replace=payload.get('replace', True) is not False,
                existing=previous_edits,
            )
        except RichTextEditError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if edits == previous_edits:
            # A re-save of an untouched draft. Stamping a provenance line onto a
            # document the teacher did not actually change would claim an edit
            # that never happened.
            response = self._serialize_plan(plan)
            if rejected:
                response['rejected_fields'] = rejected
            return Response(response, status=status.HTTP_200_OK)

        if edits:
            plan_data['edits'] = edits
        else:
            # An empty map means no teacher text is left: the document reverts to
            # the engine's wording, so the key is removed rather than stored empty.
            plan_data.pop('edits', None)

        plan.plan_data = plan_data
        plan.edited_by = request.user
        plan.edited_at = timezone.now()
        plan.save(update_fields=['plan_data', 'edited_by', 'edited_at', 'updated_at'])

        response = self._serialize_plan(plan)
        if rejected:
            # Reported, not fatal: the accepted fields were saved and the editor
            # is told which paths it may not write, so nothing disappears quietly.
            response['rejected_fields'] = rejected
        return Response(response, status=status.HTTP_200_OK)


class GeneratedLessonPlanListView(APIView):
    """
    GET /api/lessons/plans/
    Lists recent generated lesson plans.

    The tenant manager already limits the queryset to the caller's school; the
    author filter then narrows the "Saved Lesson Notes" list to the signed-in
    teacher's own work.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):
        qs = GeneratedLessonPlan.objects.select_related('indicator', 'teacher')
        qs = qs.filter(teacher=request.user)

        plans = []
        for p in qs[:50]:
            plan_body = p.plan_data or {}
            topic = (
                plan_body.get('lesson_overview', {}).get('topic')
                or plan_body.get('study_notes', {}).get('topic')
                or p.indicator.description[:50]
            )
            plans.append({
                "id": p.id,
                "indicator_code": p.indicator.code,
                "doc_type": p.doc_type,
                "topic": topic,
                "class_duration": p.class_duration,
                "class_size": p.class_size,
                "teacher": p.teacher.username if p.teacher else 'Anonymous',
                "created_at": p.created_at.isoformat(),
            })

        return Response(plans, status=status.HTTP_200_OK)


class CurriculumIndicatorDetailView(APIView):
    """
    Direct lookup endpoint for NaCCA Curriculum Indicators.
    GET /api/lessons/indicators/<str:code>/
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, code, *args, **kwargs):
        subject_name = str(request.query_params.get('subject') or '').strip()
        level_name = str(request.query_params.get('level') or '').strip()

        qs = CurriculumIndicator.objects.select_related(
            'content_standard__sub_strand__strand__subject',
            'content_standard__sub_strand__strand__level'
        ).filter(code__iexact=code.strip())

        if subject_name:
            qs = qs.filter(content_standard__sub_strand__strand__subject__name__iexact=subject_name)
        if level_name:
            qs = qs.filter(content_standard__sub_strand__strand__level__name__iexact=level_name)

        indicator = qs.first()
        if not indicator:
            return Response(
                {"error": f"Indicator '{code}' not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        cs = indicator.content_standard
        sub_strand = cs.sub_strand
        strand = sub_strand.strand

        return Response({
            "subject": strand.subject.name,
            "level": strand.level.name,
            "strand": {
                "code": strand.code,
                "name": strand.name
            },
            "sub_strand": {
                "code": sub_strand.code,
                "name": sub_strand.name
            },
            "content_standard": {
                "code": cs.code,
                "description": cs.description
            },
            "indicator": {
                "code": indicator.code,
                "description": indicator.description,
                "core_competencies": indicator.core_competencies,
                "subject_specific_practices": indicator.subject_specific_practices,
                "exemplars": indicator.exemplars
            }
        }, status=status.HTTP_200_OK)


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
        field_help_actions = {'enrich_field', 'align_nacca', 'generate_example', 'simplify', 'fix_grammar'}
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
            try:
                parsed_data, err, _provider = AIService.generate_chat_json(
                    prompt=prompt,
                    system_message=system_message,
                    temperature=0.3
                )
            except Exception:
                parsed_data = None

            result_text = ""
            if parsed_data and isinstance(parsed_data, dict):
                result_text = parsed_data.get('result_text') or parsed_data.get('text') or ''

            if not result_text:
                if action == 'enrich_field':
                    result_text = (current_text + " Show all work clearly and explain your answer in two sentences.") if current_text else "Explain your answer clearly using examples from daily life."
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
                "message": f"Quick help action '{action}' executed successfully."
            }, status=status.HTTP_200_OK)

        # Resolve indicator and plan instance if plan_id is supplied
        plan_instance = None
        if plan_id:
            try:
                plan_instance = GeneratedLessonPlan.objects.get(pk=plan_id)
                if not indicator_code:
                    indicator_code = plan_instance.indicator.code
                if not current_plan_data:
                    current_plan_data = plan_instance.plan_data or {}
            except (GeneratedLessonPlan.DoesNotExist, ValueError):
                pass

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

        try:
            parsed_data, err, _provider = AIService.generate_chat_json(
                prompt=prompt,
                system_message=system_message,
                temperature=0.3
            )
        except Exception as exc:
            err = str(exc)

        # Fallback generator if AI service is unconfigured/offline
        if not parsed_data or err:
            logger.info("Using fallback copilot payload for action '%s'", action)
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
        if plan_instance:
            plan_instance.plan_data = updated_plan_data
            plan_instance.save(update_fields=['plan_data', 'updated_at'])

        return Response({
            "success": True,
            "action": action,
            "message": f"AI Copilot action '{action}' executed successfully.",
            "copilot_result": parsed_data,
            "updated_plan_data": updated_plan_data
        }, status=status.HTTP_200_OK)