import logging

from django.db import DatabaseError
from django.db.models import F
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions

from ..models import CurriculumIndicator, GeneratedLessonPlan
from ..richtext import (
    RichTextEditError,
    editable_path_templates,
    sanitize_edits,
)

logger = logging.getLogger('portal')


def _performance_indicator_overflow(plan_data):
    """Return whether persisted plan data tries to store over five outcomes."""
    overflow_paths = []
    coverage_by_code = {}
    has_indicator_coverage = False

    def visit(value, path=''):
        nonlocal has_indicator_coverage
        if isinstance(value, dict):
            for key, child in value.items():
                child_path = f'{path}.{key}' if path else key
                if key == 'performance_indicators' and isinstance(child, list):
                    if len([item for item in child if isinstance(item, str) and item.strip()]) > 5:
                        overflow_paths.append(child_path)
                if key == 'indicator_coverage' and isinstance(child, list):
                    has_indicator_coverage = True
                    for item in child:
                        if not isinstance(item, dict):
                            continue
                        code = str(item.get('indicator_code') or '').strip()
                        outcome = str(item.get('performance_indicator') or '').strip()
                        if code and outcome:
                            coverage_by_code.setdefault(code, set()).add(' '.join(
                                outcome.rstrip('.!?').casefold().split(),
                            ))
                visit(child, child_path)
        elif isinstance(value, list):
            for index, child in enumerate(value):
                visit(child, f'{path}[{index}]')

    visit(plan_data)
    overflow_paths.extend(
        f'indicator_coverage[{code}]'
        for code, outcomes in coverage_by_code.items()
        if len(outcomes) > 5
    )
    if not has_indicator_coverage and isinstance(plan_data, dict):
        exemplar_lessons = plan_data.get('exemplar_lessons')
        if isinstance(exemplar_lessons, list):
            outcomes = {
                ' '.join(str(outcome).strip().rstrip('.!?').casefold().split())
                for lesson in exemplar_lessons if isinstance(lesson, dict)
                for outcome in lesson.get('performance_indicators', [])
                if isinstance(outcome, str) and outcome.strip()
            }
            if len(outcomes) > 5:
                overflow_paths.append('exemplar_lessons.performance_indicators')
        metadata = plan_data.get('curriculum_metadata')
        if isinstance(metadata, dict) and metadata.get('indicator_code'):
            outcomes = set()

            def collect_single_indicator_outcomes(value):
                if isinstance(value, dict):
                    for key, child in value.items():
                        if key == 'performance_indicators' and isinstance(child, list):
                            outcomes.update(
                                ' '.join(str(item).strip().rstrip('.!?').casefold().split())
                                for item in child
                                if isinstance(item, str) and item.strip()
                            )
                        else:
                            collect_single_indicator_outcomes(child)
                elif isinstance(value, list):
                    for child in value:
                        collect_single_indicator_outcomes(child)

            collect_single_indicator_outcomes(plan_data)
            if len(outcomes) > 5:
                overflow_paths.append(
                    f'curriculum_metadata.indicator_code[{metadata["indicator_code"]}]',
                )
    return overflow_paths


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
            "version": plan.version,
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
        expected_version = payload.get('expected_version')
        if (
            isinstance(expected_version, bool)
            or not isinstance(expected_version, int)
            or expected_version < 1
        ):
            return Response(
                {"error": "'expected_version' must be a positive integer. Reload the plan and try again."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if expected_version != plan.version:
            return Response(
                {
                    "error": "This plan changed after you opened it. Reload the latest version before saving.",
                    "code": "stale_plan",
                    "current_version": plan.version,
                },
                status=status.HTTP_409_CONFLICT,
            )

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

        now = timezone.now()
        try:
            updated = GeneratedLessonPlan.objects.filter(
                pk=plan.pk,
                teacher=request.user,
                version=expected_version,
            ).update(
                plan_data=plan_data,
                edited_by=request.user,
                edited_at=now,
                updated_at=now,
                version=F('version') + 1,
            )
        except DatabaseError:
            logger.exception("Failed to save edits for lesson plan %s.", plan.pk)
            return Response(
                {"error": "Your changes could not be saved. They are still in your editor; please retry."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        if not updated:
            current_version = GeneratedLessonPlan.objects.filter(
                pk=plan.pk, teacher=request.user,
            ).values_list('version', flat=True).first()
            return Response(
                {
                    "error": "This plan changed after you opened it. Reload the latest version before saving.",
                    "code": "stale_plan",
                    "current_version": current_version,
                },
                status=status.HTTP_409_CONFLICT,
            )
        plan.refresh_from_db()
        response = self._serialize_plan(plan)
        if rejected:
            # Reported, not fatal: the accepted fields were saved and the editor
            # is told which paths it may not write, so nothing disappears quietly.
            response['rejected_fields'] = rejected
        return Response(response, status=status.HTTP_200_OK)


class GeneratedLessonPlanListView(APIView):
    """
    GET /api/lessons/plans/
    POST /api/lessons/plans/ (persist a previously generated document)
    Lists recent generated lesson plans.

    The tenant manager already limits the queryset to the caller's school; the
    author filter then narrows the "Saved Lesson Notes" list to the signed-in
    teacher's own work.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, *args, **kwargs):
        """Persist a generated document retained by the client after a DB write failure."""
        payload = request.data if isinstance(request.data, dict) else {}
        plan_data = payload.get('plan_data')
        if not isinstance(plan_data, dict):
            return Response(
                {"error": "'plan_data' must be a lesson-plan object."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        indicator_overflows = _performance_indicator_overflow(plan_data)
        if indicator_overflows:
            return Response(
                {
                    'error': 'Each curriculum indicator can have at most 5 performance indicators. Remove some before saving.',
                    'rejected_fields': indicator_overflows,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if plan_data.get('_persistence_pending') is not True:
            return Response(
                {"error": "Only a generated document awaiting its first save can use this endpoint."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        metadata = plan_data.get('curriculum_metadata')
        if not isinstance(metadata, dict):
            return Response(
                {"error": "The document is missing its curriculum metadata."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        indicator_code = metadata.get('indicator_code')
        subject_name = metadata.get('subject')
        level_name = metadata.get('level')
        if not all(isinstance(value, str) and value.strip() for value in (
            indicator_code, subject_name, level_name,
        )):
            return Response(
                {"error": "The document must identify its curriculum indicator, subject, and level."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        doc_type = plan_data.get('doc_type')
        if doc_type not in dict(GeneratedLessonPlan.DOC_TYPE_CHOICES):
            return Response(
                {"error": "The document has an invalid type."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        def positive_integer(name, default, maximum):
            value = payload.get(name, default)
            if isinstance(value, bool) or not (
                isinstance(value, int) or isinstance(value, str) and value.isdecimal()
            ):
                return None
            value = int(value)
            return value if 1 <= value <= maximum else None

        class_duration = positive_integer('class_duration', 60, 600)
        class_size = positive_integer('class_size', 35, 1000)
        if class_duration is None or class_size is None:
            return Response(
                {"error": "Class duration and class size must be valid positive whole numbers."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        stored_plan_data = dict(plan_data)
        stored_plan_data.pop('_persistence_pending', None)
        stored_plan_data.pop('_persistence_plan_id', None)
        stored_plan_data.pop('persistence_message', None)
        stored_plan_data.pop('plan_id', None)
        stored_plan_data.pop('version', None)
        plan_id = payload.get('plan_id')

        try:
            if plan_id is not None:
                try:
                    plan = GeneratedLessonPlan.objects.get(
                        pk=plan_id, teacher=request.user,
                    )
                except (GeneratedLessonPlan.DoesNotExist, TypeError, ValueError):
                    return Response(
                        {"error": "The lesson plan to update was not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                expected_version = payload.get('expected_version')
                if (
                    isinstance(expected_version, bool)
                    or not isinstance(expected_version, int)
                    or expected_version != plan.version
                ):
                    return Response(
                        {
                            "error": "This plan changed after generation. Reload it before retrying the save.",
                            "code": "stale_plan",
                            "current_version": plan.version,
                        },
                        status=status.HTTP_409_CONFLICT,
                    )
                if plan.indicator.code.lower() != indicator_code.strip().lower():
                    return Response(
                        {"error": "The document indicator does not match the saved plan."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                updated = GeneratedLessonPlan.objects.filter(
                    pk=plan.pk,
                    teacher=request.user,
                    version=expected_version,
                ).update(
                    plan_data=stored_plan_data,
                    class_duration=class_duration,
                    class_size=class_size,
                    updated_at=timezone.now(),
                    version=F('version') + 1,
                )
                if not updated:
                    plan.refresh_from_db()
                    return Response(
                        {
                            "error": "This plan changed after generation. Reload it before retrying the save.",
                            "code": "stale_plan",
                            "current_version": plan.version,
                        },
                        status=status.HTTP_409_CONFLICT,
                    )
                plan.refresh_from_db()
            else:
                indicators = CurriculumIndicator.objects.select_related(
                    'content_standard__sub_strand__strand__subject',
                    'content_standard__sub_strand__strand__level',
                ).filter(
                    code__iexact=indicator_code.strip(),
                    content_standard__sub_strand__strand__subject__name__iexact=subject_name.strip(),
                    content_standard__sub_strand__strand__level__name__iexact=level_name.strip(),
                )
                if indicators.count() != 1:
                    return Response(
                        {"error": "The document's curriculum indicator could not be verified. Regenerate it and try again."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                plan = GeneratedLessonPlan.objects.create(
                    teacher=request.user,
                    indicator=indicators.first(),
                    doc_type=doc_type,
                    class_duration=class_duration,
                    class_size=class_size,
                    plan_data=stored_plan_data,
                )
        except DatabaseError:
            logger.exception(
                "Failed to persist retained lesson plan for user %s.",
                request.user.pk,
            )
            return Response(
                {"error": "The plan is still available, but could not be saved. Please retry."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        response = GeneratedLessonPlanDetailView._serialize_plan(plan)
        return Response(response, status=status.HTTP_201_CREATED)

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
                "version": p.version,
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
