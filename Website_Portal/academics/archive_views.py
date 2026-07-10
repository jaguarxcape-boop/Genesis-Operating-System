from rest_framework import generics, permissions, viewsets, status
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from rest_framework.decorators import action
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_page
from django.shortcuts import get_object_or_404
from django.db.models import Sum, Q
from django.db import transaction as db_transaction

from academics.models import AcademicYear, GradeResult, ArchiveAccessLog, ArchiveSavedFilter
from students.models import StudentEnrollment, StudentProfile
from finance.models import Transaction

from academics.archive_serializers import (
    ArchiveYearSerializer,
    ArchiveSummaryMetricsSerializer,
    ArchiveEnrollmentSerializer,
    ArchiveGradeSerializer,
    ArchiveTransactionSerializer,
    ArchivePivotGradesResponseSerializer,
)
from portal.api.permissions import IsAdminOrVPReadOnly


def log_archive_access(request, action, resource_type, year_id=None, resource_scope=None, student_id=None):
    """
    Non-blocking fire-and-forget access log helper.
    Called at the start of each archive view to record who accessed what.
    Silently swallows errors so it never disrupts the user-facing response.
    """
    try:
        year = AcademicYear.objects.filter(id=year_id).first() if year_id else None
        ip = (
            request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip()
            or request.META.get('REMOTE_ADDR')
        ) or None
        ArchiveAccessLog.objects.create(
            school=request.user.school,
            user=request.user,
            academic_year=year,
            action=action,
            resource_type=resource_type,
            resource_scope=resource_scope or {},
            student_id=student_id,
            ip_address=ip,
        )
    except Exception:
        pass  # Never let logging break the actual request


class ArchivePagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"


class ArchiveYearListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]
    serializer_class = ArchiveYearSerializer

    def get_queryset(self):
        return AcademicYear.objects.filter(
            school=self.request.user.school, year_status="ARCHIVED"
        ).order_by("-year")


class ArchiveSummaryMetricsView(generics.RetrieveAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, year_id, *args, **kwargs):
        year = get_object_or_404(AcademicYear, id=year_id, school=request.user.school)
        term_id = request.query_params.get("term_id")
        log_archive_access(request, 'VIEW', 'summary', year_id=year_id, resource_scope={'term_id': term_id or ''})

        total_students = StudentEnrollment.objects.filter(academic_year=year).count()
        total_terms = year.terms.filter(is_active=False).count()
        
        tx_query = Transaction.objects.filter(term__year=year)
        if term_id:
            tx_query = tx_query.filter(term_id=term_id)
            
        revenue = (
            tx_query.aggregate(total=Sum("amount"))[
                "total"
            ]
            or 0
        )

        data = {
            "total_students": total_students,
            "total_terms": total_terms,
            "total_revenue": revenue,
        }

        serializer = ArchiveSummaryMetricsSerializer(data)
        return Response(serializer.data)


class ArchiveEnrollmentListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]
    serializer_class = ArchiveEnrollmentSerializer
    pagination_class = ArchivePagination

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, *args, **kwargs):
        log_archive_access(
            request, 'VIEW', 'enrollment',
            year_id=self.kwargs.get('year_id'),
            resource_scope={'form_id': request.query_params.get('form_id', '')}
        )
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        year_id = self.kwargs["year_id"]
        get_object_or_404(AcademicYear, id=year_id, school=self.request.user.school)

        queryset = StudentEnrollment.objects.filter(
            school=self.request.user.school,
            academic_year_id=year_id,
        ).select_related("student__user", "form")

        search = self.request.query_params.get("search")
        if search:
            # Match either first name or last name
            queryset = queryset.filter(
                student__user__first_name__icontains=search
            ) | queryset.filter(student__user__last_name__icontains=search)

        form_id = self.request.query_params.get("form_id")
        if form_id:
            queryset = queryset.filter(form_id=form_id)

        status = self.request.query_params.get("status")
        if status:
            queryset = queryset.filter(status=status)

        # Safe ordering (server-side)
        ordering = self.request.query_params.get("ordering")
        direction = self.request.query_params.get("direction", "asc")
        if direction not in {"asc", "desc"}:
            direction = "asc"

        ordering_map = {
            # key -> ORM order_by expression (without leading '-')
            "student_name": "student__user__first_name",
            "admission_number": "student__admission_number",
            "enrollment_date": "created_at",
            "status": "status",
        }

        if ordering in ordering_map:
            field = ordering_map[ordering]
            prefix = "-" if direction == "desc" else ""

            # For student name, order by first then last for stable results
            if ordering == "student_name":
                queryset = queryset.order_by(
                    f"{prefix}student__user__first_name",
                    f"{prefix}student__user__last_name",
                )
            else:
                queryset = queryset.order_by(f"{prefix}{field}")
        else:
            # default
            queryset = queryset.order_by("-created_at")

        return queryset


class ArchiveGradesView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]
    serializer_class = ArchiveGradeSerializer
    pagination_class = ArchivePagination

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, *args, **kwargs):
        log_archive_access(
            request, 'VIEW', 'grades',
            year_id=self.kwargs.get('year_id'),
            resource_scope={
                'term_id': request.query_params.get('term_id', ''),
                'form_id': request.query_params.get('form_id', '')
            }
        )
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        year_id = self.kwargs["year_id"]
        get_object_or_404(AcademicYear, id=year_id, school=self.request.user.school)

        queryset = GradeResult.objects.filter(
            school=self.request.user.school,
            term__year_id=year_id,
        ).select_related("student__user", "subject", "term", "enrollment__form")

        term_id = self.request.query_params.get("term_id")
        if term_id:
            queryset = queryset.filter(term_id=term_id)

        form_id = self.request.query_params.get("form_id")
        if form_id:
            queryset = queryset.filter(enrollment__form_id=form_id)

        ordering = self.request.query_params.get("ordering")
        direction = self.request.query_params.get("direction", "asc")
        if direction not in {"asc", "desc"}:
            direction = "asc"

        ordering_map = {
            "student_name": "student__user__first_name",
            "admission_number": "student__admission_number",
            "total_score": "total_score",
            "grade_letter": "grade_letter",
        }

        if ordering in ordering_map:
            field = ordering_map[ordering]
            prefix = "-" if direction == "desc" else ""

            if ordering == "student_name":
                queryset = queryset.order_by(
                    f"{prefix}student__user__first_name",
                    f"{prefix}student__user__last_name",
                )
            else:
                queryset = queryset.order_by(f"{prefix}{field}")
        else:
            queryset = queryset.order_by("-term__starts_on", "-total_score")

        return queryset


class ArchivePivotGradesView(generics.ListAPIView):
    """
    Unpaginated mark-sheet style pivot for AcademicArchiveTab.
    Returns:
    {
      "subject_columns": [{subject_id, subject_name}, ...],
      "rows": [
        {
          "student_id", "student_name", "admission_number", "form_name",
          "average", "position",
          "subjects": [{subject_id, subject_name, score, grade_letter}, ...]
        }
      ]
    }
    """

    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]
    serializer_class = ArchivePivotGradesResponseSerializer

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, year_id, *args, **kwargs):
        from decimal import Decimal

        term_id = self.request.query_params.get("term_id")
        form_id = self.request.query_params.get("form_id")

        if not term_id or not form_id:
            return Response(
                {"detail": "term_id and form_id are required for pivot grades."},
                status=400,
            )

        get_object_or_404(AcademicYear, id=year_id, school=request.user.school)
        log_archive_access(request, 'VIEW', 'pivot_grades', year_id=year_id, resource_scope={'term_id': term_id, 'form_id': form_id})

        qs = GradeResult.objects.filter(
            school=request.user.school,
            term__year_id=year_id,
            term_id=term_id,
            enrollment__form_id=form_id,
            entry_status=GradeResult.EntryStatus.COMPLETE,
        ).select_related("student__user", "subject", "term", "enrollment__form")

        # Determine subject columns present in this dataset (stable ordering by subject name)
        subject_rows = (
            qs.values("subject_id", "subject__name")
            .distinct()
            .order_by("subject__name")
        )
        subject_columns = [
            {"subject_id": s["subject_id"], "subject_name": s["subject__name"]}
            for s in subject_rows
        ]
        subject_id_order = [s["subject_id"] for s in subject_columns]
        subject_name_by_id = {
            s["subject_id"]: s["subject_name"] for s in subject_columns
        }

        # Assemble per-student subject scores
        # Structure: student_id -> {student fields..., subject_score_map, avg_decimal}
        student_map = {}
        sums = {}  # student_id -> Decimal sum(total_score)
        counts = {}  # student_id -> int count

        for r in qs:
            sid = r.student_id
            if sid not in student_map:
                student_map[sid] = {
                    "student_id": sid,
                    "student_name": r.student.user.get_full_name(),
                    "admission_number": r.student.admission_number,
                    "form_name": r.enrollment.form.name,
                    "average": Decimal("0"),
                    "position": 0,
                    "subjects": [],  # filled after avg ranking
                }
                sums[sid] = Decimal("0")
                counts[sid] = 0

            score = (
                Decimal(str(r.total_score))
                if r.total_score is not None
                else Decimal("0")
            )
            sums[sid] += score
            counts[sid] += 1

            # We'll store per-subject score/grade in a temporary map on the student entry.
            student_map[sid].setdefault("_subject_map", {})[r.subject_id] = {
                "subject_id": r.subject_id,
                "subject_name": subject_name_by_id.get(r.subject_id, r.subject.name),
                "score": score,
                "grade_letter": r.grade_letter,
            }

        # Compute average
        averages_by_student = {}
        for sid, total in sums.items():
            c = counts.get(sid, 0) or 0
            avg = (total / Decimal(str(c))) if c else Decimal("0")
            averages_by_student[sid] = avg
            student_map[sid]["average"] = avg

        # Compute positions using standard competition ranking (1,2,2,4) with ties on average
        ranked_students = sorted(
            averages_by_student.items(),
            key=lambda kv: kv[1],
            reverse=True,
        )

        position_map = {}
        rank = 0
        last_avg = None
        display_rank = 0
        for sid, avg in ranked_students:
            rank += 1
            if last_avg is None or avg != last_avg:
                display_rank = rank
            last_avg = avg
            position_map[sid] = display_rank

        # Fill subjects array in subject-column order
        rows = []
        for sid in sorted(
            student_map.keys(), key=lambda x: student_map[x]["student_name"] or ""
        ):
            entry = student_map[sid]
            entry["position"] = position_map.get(sid, 0)

            subj_map = entry.pop("_subject_map", {}) or {}
            entry["subjects"] = [
                subj_map.get(
                    sub_id,
                    {
                        "subject_id": sub_id,
                        "subject_name": subject_name_by_id.get(sub_id, ""),
                        "score": Decimal("0"),
                        "grade_letter": "",
                    },
                )
                for sub_id in subject_id_order
            ]
            # ensure Decimal in average serialized properly
            rows.append(entry)

        data = {
            "subject_columns": subject_columns,
            "rows": rows,
        }
        serializer = self.get_serializer(data)
        return Response(serializer.data)


class ArchiveTransactionsView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]
    serializer_class = ArchiveTransactionSerializer
    pagination_class = ArchivePagination

    def get_queryset(self):
        year_id = self.kwargs["year_id"]
        year = get_object_or_404(
            AcademicYear, id=year_id, school=self.request.user.school
        )

        term_id = self.request.query_params.get("term_id")
        log_archive_access(self.request, 'VIEW', 'finance', year_id=year_id, resource_scope={'term_id': term_id or ''})

        qs = Transaction.objects.filter(
            school=self.request.user.school, term__year_id=year_id
        ).select_related("ledger__student__user", "term")
        
        if term_id:
            qs = qs.filter(term_id=term_id)
            
        return qs


class ArchiveStudentHistoryView(generics.RetrieveAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, student_id, *args, **kwargs):
        student = get_object_or_404(
            StudentProfile, id=student_id, school=request.user.school
        )
        log_archive_access(request, 'VIEW', 'student_history', student_id=student_id)

        grades = (
            GradeResult.objects.filter(
                student=student, term__year__year_status="ARCHIVED"
            )
            .select_related("subject", "term", "enrollment__form")
            .order_by("term__starts_on")
        )

        data = {
            "grades": ArchiveGradeSerializer(grades, many=True).data,
            "attendance": [],
        }

        return Response(data)


class ArchiveAttendanceView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]

    @method_decorator(cache_page(60 * 60 * 24))
    def get(self, request, year_id, *args, **kwargs):
        from django.db.models import Count, Q
        from attendance.models import StudentAttendanceRecord
        from academics.models import AcademicYear

        # Validate year exists for school
        get_object_or_404(AcademicYear, id=year_id, school=request.user.school)
        
        term_id = request.query_params.get("term_id")
        log_archive_access(request, 'VIEW', 'attendance', year_id=year_id, resource_scope={'term_id': term_id or ''})

        # Get attendance records group by student
        records = StudentAttendanceRecord.objects.filter(
            school=request.user.school,
            session__term__year_id=year_id
        )
        if term_id:
            records = records.filter(session__term_id=term_id)
            
        records = records.values(
            'student_id',
            'student__user__first_name',
            'student__user__last_name',
            'student__admission_number',
            'enrollment__form__name'
        ).annotate(
            total_days=Count('id'),
            present_days=Count('id', filter=Q(attendance_status='PRESENT')),
            absent_days=Count('id', filter=Q(attendance_status='ABSENT'))
        ).order_by('student__user__first_name')

        data = []
        for r in records:
            total = r['total_days']
            present = r['present_days']
            data.append({
                'student_id': r['student_id'],
                'student_name': f"{r['student__user__first_name']} {r['student__user__last_name']}",
                'admission_number': r['student__admission_number'],
                'form_name': r['enrollment__form__name'],
                'total_days': total,
                'present_days': present,
                'absent_days': r['absent_days'],
                'percentage': round((present / total * 100), 1) if total else 0.0
            })

        return Response(data)


# =============================================================================
# Phase 1 — Secretary-facing views
# =============================================================================

class ArchiveSearchView(generics.GenericAPIView):
    """
    Cross-year free-text search by student name or admission number.
    Returns every sealed year the matching student appears in.
    """
    permission_classes = [permissions.IsAuthenticated, IsAdminOrVPReadOnly]

    def get(self, request, *args, **kwargs):
        q = request.query_params.get('q', '').strip()
        if not q:
            return Response({'query': q, 'results': [], 'total_matches': 0})

        year_ids_param = request.query_params.get('year_ids', '')
        limit = min(int(request.query_params.get('limit', 25)), 100)

        school = request.user.school

        # Base enrollment queryset scoped to this school
        qs = StudentEnrollment.objects.filter(
            school=school,
            year__status='ARCHIVED',
        ).select_related('student__user', 'year', 'form')

        # Restrict to specific years if requested
        if year_ids_param:
            try:
                ids = [int(x) for x in year_ids_param.split(',') if x.strip()]
                qs = qs.filter(year_id__in=ids)
            except ValueError:
                pass

        # Filter by name or admission number
        qs = qs.filter(
            Q(student__user__first_name__icontains=q) |
            Q(student__user__last_name__icontains=q) |
            Q(student__admission_number__icontains=q)
        ).order_by('student_id', 'year__year')

        # Group results by student
        seen = {}
        for enroll in qs:
            sid = enroll.student_id
            if sid not in seen:
                seen[sid] = {
                    'student_id': sid,
                    'student_name': enroll.student.user.get_full_name(),
                    'admission_number': enroll.student.admission_number,
                    'years_present': [],
                }
            seen[sid]['years_present'].append({
                'year_id': enroll.year_id,
                'label': enroll.year.year,
                'form_name': enroll.form.name if enroll.form else None,
            })

        results = list(seen.values())[:limit]

        log_archive_access(request, 'VIEW', 'search', resource_scope={'q': q})

        return Response({
            'query': q,
            'results': results,
            'total_matches': len(seen),
        })


class ArchiveAccessLogListView(generics.ListAPIView):
    """
    Paginated, filterable list of ArchiveAccessLog records.
    Restricted to Admin / Headmaster roles.
    """
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = ArchivePagination

    def get_queryset(self):
        user = self.request.user
        if user.role not in ('ADMIN',):
            # VP access only if they have the right permission
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only administrators may view the access log.')

        qs = ArchiveAccessLog.objects.filter(school=user.school).select_related('user', 'academic_year')

        if year_id := self.request.query_params.get('year_id'):
            qs = qs.filter(academic_year_id=year_id)
        if action_filter := self.request.query_params.get('action'):
            qs = qs.filter(action=action_filter)
        if resource := self.request.query_params.get('resource_type'):
            qs = qs.filter(resource_type=resource)

        return qs

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        page = self.paginate_queryset(qs)
        data = [
            {
                'id': log.id,
                'user': log.user.get_full_name() or log.user.username_handle,
                'action': log.action,
                'action_display': log.get_action_display(),
                'resource_type': log.resource_type,
                'resource_scope': log.resource_scope,
                'student_id': log.student_id,
                'year_label': log.academic_year.year if log.academic_year else None,
                'ip_address': log.ip_address,
                'timestamp': log.timestamp.isoformat(),
            }
            for log in (page if page is not None else qs)
        ]
        if page is not None:
            return self.get_paginated_response(data)
        return Response(data)


class SavedFilterViewSet(viewsets.ViewSet):
    """
    CRUD for per-user, per-tab saved filter presets.
    Automatically enforces single default per user+tab via model.save().
    """
    permission_classes = [permissions.IsAuthenticated]

    def list(self, request):
        filters = ArchiveSavedFilter.objects.filter(
            school=request.user.school,
            user=request.user,
        )
        tab = request.query_params.get('tab')
        if tab:
            filters = filters.filter(tab=tab)
        data = [
            {
                'id': f.id,
                'name': f.name,
                'tab': f.tab,
                'filters': f.filters,
                'is_default': f.is_default,
                'created_at': f.created_at.isoformat(),
            }
            for f in filters
        ]
        return Response(data)

    def create(self, request):
        name = request.data.get('name', '').strip()
        tab = request.data.get('tab', '').strip()
        filters_data = request.data.get('filters', {})
        is_default = bool(request.data.get('is_default', False))

        if not name or not tab:
            return Response({'detail': 'name and tab are required.'}, status=400)

        obj, created = ArchiveSavedFilter.objects.get_or_create(
            school=request.user.school,
            user=request.user,
            name=name,
            defaults={'tab': tab, 'filters': filters_data, 'is_default': is_default},
        )
        if not created:
            obj.filters = filters_data
            obj.is_default = is_default
            obj.save()

        return Response({'id': obj.id, 'name': obj.name, 'tab': obj.tab, 'filters': obj.filters, 'is_default': obj.is_default}, status=201 if created else 200)

    def destroy(self, request, pk=None):
        obj = get_object_or_404(ArchiveSavedFilter, pk=pk, user=request.user, school=request.user.school)
        obj.delete()
        return Response(status=204)
