import json

from django.conf import settings
from rest_framework import permissions, status
from rest_framework.throttling import AnonRateThrottle
from rest_framework.response import Response
from rest_framework.views import APIView

from portal.services.ai_service import AIService
from ai_coach_questions.ghanaian_language import is_ghanaian_language_subject
from ..curriculum import format_shs_curriculum_enrichment
from ..models import GeneratedLessonPlan, LessonSupportNote
from ..prompting import read_prompt_text, render_prompt


def _text(value, limit=4000):
    if isinstance(value, list):
        value = "\n".join(str(item) for item in value)
    value = str(value or "").strip()
    return value[:limit]


def _ghanaian_language_provider_kwargs(subject_name):
    if not is_ghanaian_language_subject(subject_name):
        return {}
    return {
        'provider_override': AIService.PROVIDER_OPENROUTER,
        'model_overrides': {
            'openrouter': AIService.get_provider_config()['ghanaian_language_openrouter_models'],
        },
    }


def _lesson_context(plan, lesson_key='lesson-1'):
    data = plan.plan_data or {}
    lesson_number = 1
    if lesson_key.startswith("lesson-"):
        try:
            lesson_number = max(1, int(lesson_key.split("-", 1)[1]))
        except (TypeError, ValueError):
            lesson_number = 1

    lessons = data.get("exemplar_lessons")
    if not isinstance(lessons, list):
        lessons = data.get("teaching_days")
    if isinstance(lessons, list) and lessons:
        index = min(lesson_number - 1, len(lessons) - 1)
        selected = lessons[index]
        if isinstance(selected, dict):
            return {
                "metadata": data.get("curriculum_metadata", {}),
                "overview": selected.get("lesson_overview", data.get("lesson_overview", {})),
                "phases": selected.get("phases", {}),
                "differentiation": selected.get("differentiation", data.get("differentiation", {})),
            }
    return {
        "metadata": data.get("curriculum_metadata", {}),
        "overview": data.get("lesson_overview", {}),
        "phases": data.get("phases", {}),
        "differentiation": data.get("differentiation", {}),
    }


def _curriculum_context(plan):
    indicator = plan.indicator
    content_standard = indicator.content_standard
    sub_strand = content_standard.sub_strand
    strand = sub_strand.strand
    enrichment = format_shs_curriculum_enrichment(
        indicator, sub_strand=sub_strand, offering=strand.offering,
    )
    base = (
        f"Subject: {strand.subject.name}\n"
        f"Level: {strand.level.name}\n"
        f"Strand: {strand.code} - {strand.name}\n"
        f"Sub-strand: {sub_strand.code} - {sub_strand.name}\n"
        f"Content standard: {content_standard.code} - {content_standard.description}\n"
        f"Official indicator: {indicator.code} - {indicator.description}\n"
    )
    return f"{base}{enrichment}\n" if enrichment else base


def _teacher_context(payload):
    raw = payload if isinstance(payload, dict) else {}
    indicators = raw.get("performance_indicators", [])
    if not isinstance(indicators, list):
        indicators = []
    indicators = [_text(item, 500) for item in indicators if _text(item, 500)]
    return {
        "performance_indicators": indicators[:5],
        "emphasis": _text(raw.get("emphasis"), 2000),
        "constraints": _text(raw.get("constraints"), 2000),
        "learner_needs": _text(raw.get("learner_needs"), 2000),
    }


class LessonSupportNotesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _get_plan(self, plan_id):
        try:
            return GeneratedLessonPlan.objects.select_related(
                "indicator__content_standard__sub_strand__strand__subject",
                "indicator__content_standard__sub_strand__strand__level",
                "indicator__content_standard__sub_strand__strand__offering",
            ).get(pk=plan_id)
        except GeneratedLessonPlan.DoesNotExist:
            return None

    def get(self, request, plan_id, *args, **kwargs):
        plan = self._get_plan(plan_id)
        if plan is None:
            return Response({"error": "Lesson plan not found."}, status=status.HTTP_404_NOT_FOUND)
        notes = LessonSupportNote.objects.filter(lesson_plan=plan).order_by("lesson_key", "note_type")
        return Response({
            "source_version": plan.version,
            "notes": [
                self.serialize(note, source_version=plan.version)
                for note in notes
            ],
        })

    @staticmethod
    def serialize(note, source_version=None):
        return {
            "id": note.id,
            "lesson_key": note.lesson_key,
            "note_type": note.note_type,
            "content": note.content,
            "generation_context": note.generation_context,
            "source_version": note.source_version,
            "is_stale": source_version is not None and note.source_version != source_version,
            "version": note.version,
            "updated_at": note.updated_at.isoformat(),
        }

    def post(self, request, plan_id, *args, **kwargs):
        plan = self._get_plan(plan_id)
        if plan is None:
            return Response({"error": "Lesson plan not found."}, status=status.HTTP_404_NOT_FOUND)

        payload = request.data if isinstance(request.data, dict) else {}
        note_type = str(payload.get("note_type", "")).strip().lower()
        if note_type not in (LessonSupportNote.TYPE_TEACHER, LessonSupportNote.TYPE_LEARNER):
            return Response({"error": "note_type must be teacher or learner."}, status=status.HTTP_400_BAD_REQUEST)

        raw_teacher_context = payload.get("teacher_context", payload)
        raw_performance_indicators = (
            raw_teacher_context.get("performance_indicators", [])
            if isinstance(raw_teacher_context, dict) else []
        )
        if isinstance(raw_performance_indicators, list) and len(raw_performance_indicators) > 5:
            return Response(
                {"error": "A curriculum indicator can have at most 5 performance indicators. Remove some before continuing."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        lesson_key = _text(payload.get("lesson_key", "lesson-1"), 100) or "lesson-1"
        teacher_context = _teacher_context(raw_teacher_context)
        lesson_context = _lesson_context(plan, lesson_key)

        if note_type == LessonSupportNote.TYPE_TEACHER:
            system_prompt = read_prompt_text("support_notes/teacher_instructions.txt")
            user_prompt = render_prompt(
                "support_notes/teacher_request_schema.txt",
                {
                    "CURRICULUM_CONTEXT": _curriculum_context(plan),
                    "LESSON_CONTEXT": json.dumps(lesson_context, ensure_ascii=False, indent=2),
                    "LESSON_ACTIVITIES": json.dumps({
                        "starter": lesson_context["phases"].get("phase_1_starter", {}),
                        "main": lesson_context["phases"].get("phase_2_main_activities", []),
                        "reflection": lesson_context["phases"].get("phase_3_reflection", {}),
                    }, ensure_ascii=False, indent=2),
                    "TEACHER_CONTEXT": json.dumps(teacher_context, ensure_ascii=False, indent=2),
                },
            )
        else:
            system_prompt = read_prompt_text("support_notes/learner_instructions.txt")
            user_prompt = render_prompt(
                "support_notes/learner_request_schema.txt",
                {
                    "CURRICULUM_CONTEXT": _curriculum_context(plan),
                    "LESSON_CONTEXT": json.dumps({
                        "lesson": lesson_context,
                        "activities": {
                            "starter": lesson_context["phases"].get("phase_1_starter", {}),
                            "main": lesson_context["phases"].get("phase_2_main_activities", []),
                            "reflection": lesson_context["phases"].get("phase_3_reflection", {}),
                        },
                    }, ensure_ascii=False, indent=2),
                    "TEACHER_CONTEXT": json.dumps(teacher_context, ensure_ascii=False, indent=2),
                },
            )

        try:
            subject_name = plan.indicator.content_standard.sub_strand.strand.subject.name
            content, error, _provider = AIService.generate_chat_json(
                prompt=user_prompt,
                system_message=system_prompt,
                temperature=0.3,
                **_ghanaian_language_provider_kwargs(subject_name),
            )
        except Exception as exc:
            return Response({"error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        if error or not isinstance(content, dict):
            return Response(
                {"error": error or "The AI provider returned an invalid notes document."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        note, created = LessonSupportNote.objects.update_or_create(
            lesson_plan=plan,
            lesson_key=lesson_key,
            note_type=note_type,
            defaults={
                "school": plan.school,
                "content": content,
                "generation_context": {
                    "teacher_context": teacher_context,
                    "lesson_context": lesson_context,
                },
                "source_version": plan.version,
                "generated_by": request.user,
                "version": 1,
            },
        )
        if not created:
            note.version += 1
            note.save(update_fields=["content", "generation_context", "source_version", "generated_by", "version", "updated_at"])

        return Response(self.serialize(note, source_version=plan.version), status=status.HTTP_201_CREATED)


class PublicLessonSupportNotesThrottle(AnonRateThrottle):
    scope = "public_lesson_plan"


class PublicLessonSupportNotesView(APIView):
    """Generate teacher or learner notes for a lesson held in guest storage."""
    permission_classes = [permissions.AllowAny]
    throttle_classes = [PublicLessonSupportNotesThrottle]

    def get_throttles(self):
        return super().get_throttles() if settings.PUBLIC_AI_LESSON_PLAN_THROTTLING_ENABLED else []

    def post(self, request, *args, **kwargs):
        payload = request.data if isinstance(request.data, dict) else {}
        note_type = str(payload.get("note_type", "")).strip().lower()
        if note_type not in (LessonSupportNote.TYPE_TEACHER, LessonSupportNote.TYPE_LEARNER):
            return Response({"error": "note_type must be teacher or learner."}, status=status.HTTP_400_BAD_REQUEST)

        lesson = payload.get("lesson")
        if not isinstance(lesson, dict):
            return Response({"error": "A generated lesson is required to prepare notes."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            lesson_json = json.dumps(lesson, ensure_ascii=False)
        except (TypeError, ValueError):
            return Response({"error": "The lesson data is invalid."}, status=status.HTTP_400_BAD_REQUEST)
        if len(lesson_json) > 50000:
            return Response({"error": "This lesson is too large to prepare notes from. Shorten the lesson and retry."}, status=status.HTTP_400_BAD_REQUEST)

        curriculum = payload.get("curriculum") if isinstance(payload.get("curriculum"), dict) else {}
        teacher_context = _teacher_context(payload.get("teacher_context"))
        if len(teacher_context["performance_indicators"]) > 5:
            return Response({"error": "A curriculum indicator can have at most 5 performance indicators."}, status=status.HTTP_400_BAD_REQUEST)
        lesson_key = _text(payload.get("lesson_key", "lesson-1"), 100) or "lesson-1"
        curriculum_context = (
            f"Subject: {_text(curriculum.get('subject'), 120)}\n"
            f"Level: {_text(curriculum.get('level'), 120)}\n"
            f"Official indicator: {_text(curriculum.get('indicator_code'), 120)} - {_text(curriculum.get('indicator_description'), 1000)}\n"
            f"Content standard: {_text(curriculum.get('content_standard'), 1200)}\n"
        )
        phases = lesson.get("phases") if isinstance(lesson.get("phases"), dict) else {}
        lesson_context = {
            "metadata": curriculum,
            "overview": {
                "title": lesson.get("title", ""),
                "focus": lesson.get("focus", ""),
                "performance_indicators": lesson.get("performance_indicators", []),
                "indicator_coverage": lesson.get("indicator_coverage", []),
                "source_evidence": [
                    evidence
                    for item in lesson.get("indicator_coverage", []) if isinstance(item, dict)
                    for evidence in item.get("source_evidence", []) if isinstance(evidence, dict)
                ] if isinstance(lesson.get("indicator_coverage"), list) else [],
            },
            "phases": phases,
            "differentiation": lesson.get("differentiation", {}),
        }
        activities = {
            "starter": phases.get("phase_1_starter", {}),
            "main": phases.get("phase_2_main_activities", []),
            "reflection": phases.get("phase_3_reflection", {}),
        }
        if note_type == LessonSupportNote.TYPE_TEACHER:
            system_prompt = read_prompt_text("support_notes/teacher_instructions.txt")
            user_prompt = render_prompt(
                "support_notes/teacher_request_schema.txt",
                {
                    "CURRICULUM_CONTEXT": curriculum_context,
                    "LESSON_CONTEXT": json.dumps(lesson_context, ensure_ascii=False, indent=2),
                    "LESSON_ACTIVITIES": json.dumps(activities, ensure_ascii=False, indent=2),
                    "TEACHER_CONTEXT": json.dumps(teacher_context, ensure_ascii=False, indent=2),
                },
            )
        else:
            system_prompt = read_prompt_text("support_notes/learner_instructions.txt")
            user_prompt = render_prompt(
                "support_notes/learner_request_schema.txt",
                {
                    "CURRICULUM_CONTEXT": curriculum_context,
                    "LESSON_CONTEXT": json.dumps({"lesson": lesson_context, "activities": activities}, ensure_ascii=False, indent=2),
                    "TEACHER_CONTEXT": json.dumps(teacher_context, ensure_ascii=False, indent=2),
                },
            )
        try:
            content, error, provider = AIService.generate_chat_json(
                prompt=user_prompt, system_message=system_prompt, temperature=0.3,
                **_ghanaian_language_provider_kwargs(_text(curriculum.get("subject"), 120)),
            )
        except Exception:
            return Response({"error": "Notes could not be generated right now. Please retry once the service is available."}, status=status.HTTP_502_BAD_GATEWAY)
        if error or not isinstance(content, dict):
            return Response({"error": error or "The AI provider returned an invalid notes document."}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({
            "note_type": note_type,
            "lesson_key": lesson_key,
            "content": content,
            "generation_context": {"teacher_context": teacher_context, "lesson_context": lesson_context},
            "provider": provider,
            "is_stale": False,
            "version": 1,
        }, status=status.HTTP_201_CREATED)
