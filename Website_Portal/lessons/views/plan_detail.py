from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from ..models import GeneratedLessonPlan
from ..richtext import (
    RichTextEditError,
    editable_path_templates,
    sanitize_edits,
)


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
            curriculum_metadata = plan_body.get('curriculum_metadata') or {}
            overview = plan_body.get('lesson_overview') or {}
            topic = (
                overview.get('topic')
                or (plan_body.get('study_notes') or {}).get('topic')
                or p.indicator.description[:50]
            )
            lesson_collection = plan_body.get('teaching_days') or plan_body.get('exemplar_lessons') or []
            lesson_count = len(lesson_collection) or overview.get('total_lessons') or overview.get('session_count') or 1
            plans.append({
                "id": p.id,
                "indicator_code": p.indicator.code,
                "doc_type": p.doc_type,
                "artifact_type": plan_body.get('artifact_type') or (
                    'single_indicator_learner_notes'
                    if p.doc_type == GeneratedLessonPlan.DOC_TYPE_LEARNER_NOTES
                    else 'lesson_plan'
                ),
                "topic": topic,
                "subject": curriculum_metadata.get('subject', ''),
                "level": curriculum_metadata.get('level', ''),
                "week": overview.get('week'),
                "lesson_count": lesson_count,
                "class_duration": p.class_duration,
                "class_size": p.class_size,
                "teacher": p.teacher.username if p.teacher else 'Anonymous',
                "created_at": p.created_at.isoformat(),
                "edited_at": p.edited_at.isoformat() if p.edited_at else None,
            })

        return Response(plans, status=status.HTTP_200_OK)
