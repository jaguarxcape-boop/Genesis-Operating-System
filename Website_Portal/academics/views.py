import logging
from django.db import IntegrityError, transaction
from django.db.models import Q, ProtectedError, Count
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from .models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria, 
    Timetable, GradeResult, GradeAuditLog, ClassTeacherRemark
)
from accounts.models import School, User
from .serializers import (
    AcademicYearSerializer, AcademicTermSerializer, DepartmentSerializer,
    SchoolFormSerializer, SubjectSerializer, GradingCriteriaSerializer,
    TimetableSerializer, GradeResultSerializer, GradeAuditLogSerializer,
    ClassTeacherRemarkSerializer
)
from staff.models import SubjectAssignmentToTeacher, FormAssignmentToTeacher
from students.models import StudentEnrollment
from portal.tenant_context import get_current_school_id
from portal.api.permissions import IsAdminOrViceOfficialPermission, IsAdminOrVPReadOnly, has_vp_permission

class IsTeacherOrAdminPermission(IsAuthenticated):
    """
    Allow access to both Administrators and Teachers.
    Tenant isolation is enforced by the model manager.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, 'role', '')
        return role in ['ADMIN', 'TEACHER']

class InternalAdminPermission(IsAuthenticated):
    """
    Strictly for Administrators.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, 'role', '') == 'ADMIN'


class IsAdminOrTeacherReadOnly(IsAuthenticated):
    """
    Allow GET/HEAD/OPTIONS for both Teachers and Admins, but restrict writes (POST/PUT/PATCH/DELETE) to Admins only.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, 'role', '')
        if role == 'ADMIN':
            return True
        if role == 'TEACHER' and request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
        return False


from rest_framework.decorators import action
from rest_framework.response import Response
from .engine import ResultAggregator, RankingManager
from .lifecycle import TermRolloverManager, YearRolloverManager


class _LifecycleStepError(Exception):
    """
    Internal sentinel used to force a transaction rollback when a multi-step
    lifecycle operation (e.g. seal_and_archive) fails partway through.
    Never returned to the client directly; callers catch this and translate
    it into a Response.
    """
    pass


class AcademicYearViewSet(viewsets.ModelViewSet):
    serializer_class = AcademicYearSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        queryset = AcademicYear.objects.all()
        # Detail-level actions (update, partial_update, retrieve, destroy,
        # validate_deactivation) must see ALL years regardless of is_active,
        # otherwise INACTIVE stubs return 404 when the wizard tries to PATCH
        # them to ACTIVE during setup/rollover.
        detail_actions = {'retrieve', 'update', 'partial_update', 'destroy', 'validate_deactivation'}
        if getattr(self, 'action', None) in detail_actions:
            return queryset.order_by('-year')
        # By default, hide all years except the active one to keep the UI clean.
        # Admins can explicitly request all years (e.g. for Lifecycle Management)
        if self.request.query_params.get('include_all') != 'true':
            queryset = queryset.filter(is_active=True)
        return queryset.order_by('-year')

    def create(self, request, *args, **kwargs):
        try:
            # Explicitly bind the school from the authenticated admin user for onboarding resilience
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save(school=request.user.school)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except IntegrityError:
            instance = AcademicYear.objects.get(
                school_id=request.user.school_id or get_current_school_id(), 
                year=request.data.get('year')
            )
            # Ensure activation if requested
            if request.data.get('is_active'):
                instance.is_active = True
                instance.year_status = 'ACTIVE'
                instance.save()
            
            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='validate-deactivation')
    def validate_deactivation(self, request, pk=None):
        year = self.get_object()
        checklist = YearRolloverManager.get_deactivation_checklist(year)
        return Response(checklist)

    def partial_update(self, request, *args, **kwargs):
        """
        Intercepts deactivation requests to enforce the institutional audit.
        """
        instance = self.get_object()
        new_active_status = request.data.get('is_active')

        # If we are trying to DEACTIVATE
        if instance.is_active and new_active_status is False:
            checklist = YearRolloverManager.get_deactivation_checklist(instance)
            if not checklist['is_safe']:
                return Response({
                    'detail': 'Institutional Audit Failed. Year cannot be closed yet.',
                    'blockers': checklist['blockers']
                }, status=status.HTTP_403_FORBIDDEN)

        return super().partial_update(request, *args, **kwargs)

class AcademicTermViewSet(viewsets.ModelViewSet):
    serializer_class = AcademicTermSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        queryset = AcademicTerm.objects.all()
        # Default to only showing active terms to prevent clutter
        if self.request.query_params.get('include_all') != 'true':
            queryset = queryset.filter(is_active=True)
        return queryset.order_by('-year__year', '-id')

    def create(self, request, *args, **kwargs):
        try:
            # Explicitly bind the school from the authenticated admin user for onboarding resilience
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save(school=request.user.school)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        except IntegrityError:
            instance = AcademicTerm.objects.get(
                year__school_id=request.user.school_id or get_current_school_id(),
                year_id=request.data.get('year'),
                term=request.data.get('term')
            )
            # Ensure activation if requested
            if request.data.get('is_active'):
                instance.is_active = True
                instance.save()

            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='generate-calendar-days')
    def generate_calendar_days(self, request, pk=None):
        from datetime import timedelta
        from attendance.models import SchoolCalendarDay
        
        term = self.get_object()
        if not term.starts_on or not term.ends_on:
            return Response({'detail': 'Term must have start and end dates defined.'}, status=400)

        # Safety: Prevent accidental generation when term dates equal the parent academic year's bounds
        year = term.year
        if getattr(year, 'starts_at', None) and getattr(year, 'ended_at', None):
            if term.starts_on == year.starts_at and term.ends_on == year.ended_at:
                return Response({
                    'detail': 'Term date range matches the academic year. Please verify term start/end dates before generating calendar days.'
                }, status=400)

        # Safety: Reject obviously oversized term ranges which likely indicate misconfiguration
        duration_days = (term.ends_on - term.starts_on).days + 1
        MAX_REASONABLE_TERM_DAYS = 200
        if duration_days > MAX_REASONABLE_TERM_DAYS:
            return Response({
                'detail': f'Term length ({duration_days} days) is unusually long. Verify term dates before generating calendar days.'
            }, status=400)
            
        current_date = term.starts_on
        created_count = 0
        skipped_count = 0
        
        while current_date <= term.ends_on:
            # Skip weekends (Saturday=5, Sunday=6)
            if current_date.weekday() < 5:
                # Check if day already exists
                exists = SchoolCalendarDay.unfiltered_objects.filter(
                    school=term.school,
                    term=term,
                    date=current_date
                ).exists()
                
                if not exists:
                    SchoolCalendarDay.objects.create(
                        school=term.school,
                        term=term,
                        date=current_date,
                        day_status=SchoolCalendarDay.DayStatus.OPEN
                    )
                    created_count += 1
                else:
                    skipped_count += 1
            current_date += timedelta(days=1)

        # Update term's total_attendance_possible based on OPEN days
        total_open = SchoolCalendarDay.objects.filter(term=term, day_status=SchoolCalendarDay.DayStatus.OPEN).count()
        term.total_attendance_possible = total_open
        term.save(update_fields=['total_attendance_possible'])

        return Response({
            'success': True,
            'detail': f'Generated {created_count} operational days. Skipped {skipped_count} existing days.',
            'total_open_days': total_open
        })

class DepartmentViewSet(viewsets.ModelViewSet):
    serializer_class = DepartmentSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        
        return Department.objects.all().annotate(
            student_count=Count(
                'forms__student_enrollments',
                filter=Q(forms__student_enrollments__is_current=True, forms__student_enrollments__is_deleted=False),
                distinct=True
            )
        )

    def destroy(self, request, *args, **kwargs):
        if getattr(request.user, 'role', '') != 'ADMIN' and not has_vp_permission(request.user, 'can_delete_academics'):
            return Response({'detail': 'You do not have permission to delete academic records.'}, status=status.HTTP_403_FORBIDDEN)
            
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response(
                {"detail": "Cannot delete this department because there are active classes or students assigned to it."},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(detail=True, methods=['get'], url_path='subject-matrix')
    def subject_matrix(self, request, pk=None):
        """
        Returns a matrix of subjects and forms for the department.
        Used to streamline the curriculum mapping process (assigning subjects to classes).
        """
        department = self.get_object()
        school = request.user.school

        # Get all forms and subjects within this specific department scope
        forms = SchoolForm.objects.filter(department=department, school=school).order_by('name')
        subjects = Subject.objects.filter(department=department, school=school).order_by('name')

        form_data = [{'id': f.id, 'name': f.name, 'code': f.code} for f in forms]
        subject_data = []

        for s in subjects:
            # Find which forms (within this department) are currently assigned this subject
            # Uses the M2M relationship 'forms' on the Subject model
            assigned_form_ids = list(s.forms.filter(department=department).values_list('id', flat=True))
            subject_data.append({
                'id': s.id,
                'name': s.name,
                'code': s.code,
                'assigned_form_ids': assigned_form_ids
            })

        return Response({
            'department_id': department.id,
            'department_name': department.get_name_display(),
            'forms': form_data,
            'subjects': subject_data
        })

    @action(detail=True, methods=['post'], url_path='bulk-assign-subjects')
    def bulk_assign_subjects(self, request, pk=None):
        """
        Atomic bulk update of subject-to-form mappings for a department.
        Reduces the 'tedious' nature of one-by-one assignments.
        Expects: { "matrix": { "subject_id": [form_id, ...], ... } }
        """
        department = self.get_object()
        matrix = request.data.get('matrix', {})

        if not isinstance(matrix, dict):
            return Response({'detail': 'Matrix must be a dictionary mapping subject IDs to lists of form IDs.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            for subject_id, form_ids in matrix.items():
                # Security: Ensure the subject belongs to the department context
                subject = get_object_or_404(Subject, pk=subject_id, department=department)
                
                # Filter form_ids to only include those that actually belong to this department
                # This prevents cross-department data corruption via malformed requests
                valid_forms = SchoolForm.objects.filter(department=department, id__in=form_ids)
                subject.forms.set(valid_forms)

        return Response({'success': True, 'detail': 'Curriculum matrix updated successfully.'})

    @action(detail=True, methods=['post'], url_path='clone-form-curriculum')
    def clone_form_curriculum(self, request, pk=None):
        """
        Copies all subject assignments from one form to another within the same department.
        """
        from_form_id = request.data.get('from_form_id')
        to_form_id = request.data.get('to_form_id')
        
        if not from_form_id or not to_form_id:
            return Response({'detail': 'Both from_form_id and to_form_id are required.'}, status=status.HTTP_400_BAD_REQUEST)
            
        department = self.get_object()
        from_form = get_object_or_404(SchoolForm, pk=from_form_id, department=department)
        to_form = get_object_or_404(SchoolForm, pk=to_form_id, department=department)
        
        with transaction.atomic():
            # Sync the M2M relationship
            to_form.subjects.set(from_form.subjects.all())
            
        return Response({
            'success': True, 
            'detail': f'Curriculum successfully cloned from {from_form.name} to {to_form.name}.'
        })

class SchoolFormViewSet(viewsets.ModelViewSet):
    serializer_class = SchoolFormSerializer
    permission_classes = [IsAdminOrVPReadOnly]

    def get_queryset(self):
        user = self.request.user
        queryset = SchoolForm.objects.all().annotate(
            student_count=Count(
                'student_enrollments',
                filter=Q(student_enrollments__is_current=True, student_enrollments__is_deleted=False),
                distinct=True
            )
        ).order_by('department', 'name')
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                q_filter = Q(id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(department=teacher_dept)
                queryset = queryset.filter(q_filter)
            except AttributeError:
                queryset = queryset.none()
        return queryset

    def destroy(self, request, *args, **kwargs):
        if getattr(request.user, 'role', '') != 'ADMIN' and not has_vp_permission(request.user, 'can_delete_academics'):
            return Response({'detail': 'You do not have permission to delete academic records.'}, status=status.HTTP_403_FORBIDDEN)
            
        instance = self.get_object()
        try:
            self.perform_destroy(instance)
            return Response(status=status.HTTP_204_NO_CONTENT)
        except ProtectedError:
            return Response(
                {"detail": "Cannot delete this class because there are students currently or previously enrolled in it."},
                status=status.HTTP_400_BAD_REQUEST
            )

class SubjectViewSet(viewsets.ModelViewSet):
    serializer_class = SubjectSerializer
    permission_classes = [IsAdminOrVPReadOnly]

    def get_queryset(self):
        user = self.request.user
        queryset = Subject.objects.all().order_by('department', 'name')
        if getattr(user, 'role', '') == 'TEACHER':
            try:
                teacher_profile = user.teacher_profile
                teacher_dept = teacher_profile.department
                assigned_forms = list(
                    teacher_profile.form_assignments.filter(is_active=True).values_list('form_id', flat=True)
                ) + list(
                    teacher_profile.subjectassignmenttoteacher_set.values_list('form_id', flat=True)
                )
                q_filter = Q(forms__id__in=assigned_forms)
                if teacher_dept:
                    q_filter |= Q(department=teacher_dept)
                queryset = queryset.filter(q_filter).distinct()
            except AttributeError:
                queryset = queryset.none()
        return queryset

class TimetableViewSet(viewsets.ModelViewSet):
    serializer_class = TimetableSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        return Timetable.objects.all().order_by('term', 'form', 'day_of_week', 'start_time')

class GradingCriteriaViewSet(viewsets.ModelViewSet):
    serializer_class = GradingCriteriaSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        return GradingCriteria.objects.all().order_by('-is_active', '-created_at')

class GradeResultViewSet(viewsets.ModelViewSet):
    serializer_class = GradeResultSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        return GradeResult.objects.all().order_by('term', 'subject', 'student')

class GradeAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = GradeAuditLogSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        return GradeAuditLog.objects.all().order_by('-changed_at')

class ClassTeacherRemarkViewSet(viewsets.ModelViewSet):
    serializer_class = ClassTeacherRemarkSerializer
    permission_classes = [IsAdminOrViceOfficialPermission]

    def get_queryset(self):
        return ClassTeacherRemark.objects.all().order_by('term', 'student')

class AcademicReportViewSet(viewsets.ViewSet):
    permission_classes = [IsAdminOrViceOfficialPermission]

    @action(detail=False, methods=['get'], url_path='student/(?P<student_id>[^/.]+)/term/(?P<term_id>[^/.]+)')
    def student_terminal_report(self, request, student_id=None, term_id=None):
        data = ResultAggregator.get_report_card_data(student_id, term_id)
        if not data:
            return Response({'detail': 'Report data could not be generated.'}, status=400)
        return Response(data)

class FormPerformanceViewSet(viewsets.ViewSet):
    permission_classes = [IsAdminOrViceOfficialPermission]

    @action(detail=False, methods=['get'], url_path='form/(?P<form_id>[^/.]+)/term/(?P<term_id>[^/.]+)/ranking')
    def class_ranking(self, request, form_id=None, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        form = SchoolForm.objects.get(pk=form_id)
        ranking = RankingManager.get_overall_form_ranking(term, form)
        return Response(ranking)

class AcademicLifecycleViewSet(viewsets.ViewSet):
    permission_classes = [IsAdminOrViceOfficialPermission]

    TERM_ORDER = ['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM']

    @action(detail=False, methods=['get'], url_path='status')
    def lifecycle_status(self, request):
        """
        GET /api/academics/lifecycle/status/
        Returns a full snapshot of the academic lifecycle for the End Cycle dashboard.
        Survives post-seal state by returning both active and last-sealed terms.
        """
        school = request.user.school
        if not school:
            return Response({'detail': 'No school context.'}, status=400)

        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(year__school=school, is_active=True).first()

        # Gather all terms for the active year (including sealed ones)
        year_terms = []
        last_sealed_term = None
        next_term_options = []

        if active_year:
            all_terms = AcademicTerm.unfiltered_objects.filter(year=active_year).order_by('id')
            for t in all_terms:
                year_terms.append({
                    'id': t.id,
                    'term': t.term,
                    'term_display': t.get_term_display(),
                    'is_active': t.is_active,
                    'is_locked': t.is_locked,
                    'starts_on': t.starts_on,
                    'ends_on': t.ends_on,
                    'ended_at': t.ended_at,
                    'results_released': t.results_released,
                    'report_cards_released': t.report_cards_released,
                })

            # Last sealed term = most recently locked term for this year
            last_sealed = all_terms.filter(is_locked=True).order_by('-ended_at', '-id').first()
            if last_sealed:
                last_sealed_term = {
                    'id': last_sealed.id,
                    'term': last_sealed.term,
                    'term_display': last_sealed.get_term_display(),
                    'ended_at': last_sealed.ended_at,
                }

            # Next term options = terms for this year that are not locked and not active
            for t in all_terms:
                if not t.is_locked and not t.is_active:
                    next_term_options.append({
                        'id': t.id,
                        'term': t.term,
                        'term_display': t.get_term_display(),
                    })

        # Check if ALL terms for the year are locked (for archive readiness)
        all_terms_locked = False
        if active_year:
            total_terms = AcademicTerm.unfiltered_objects.filter(year=active_year).count()
            locked_terms = AcademicTerm.unfiltered_objects.filter(year=active_year, is_locked=True).count()
            all_terms_locked = total_terms > 0 and total_terms == locked_terms

        # Determine lifecycle phase
        if active_term and not active_term.is_locked:
            phase = 'TERM_ACTIVE'
        elif active_year and not all_terms_locked:
            phase = 'TERM_SEALED'
        elif active_year and all_terms_locked:
            phase = 'YEAR_READY_TO_ARCHIVE'
        else:
            phase = 'NO_ACTIVE_SESSION'

        return Response({
            'phase': phase,
            'active_year': {
                'id': active_year.id,
                'year': active_year.year,
                'year_status': active_year.year_status,
                'starts_at': active_year.starts_at,
                'ended_at': active_year.ended_at,
            } if active_year else None,
            'active_term': {
                'id': active_term.id,
                'term': active_term.term,
                'term_display': active_term.get_term_display(),
                'is_active': active_term.is_active,
                'is_locked': active_term.is_locked,
                'starts_on': active_term.starts_on,
                'ends_on': active_term.ends_on,
                'ended_at': active_term.ended_at,
                'results_released': active_term.results_released,
                'report_cards_released': active_term.report_cards_released,
            } if active_term else None,
            'last_sealed_term': last_sealed_term,
            'year_terms': year_terms,
            'next_term_options': next_term_options,
            'all_terms_locked': all_terms_locked,
        })

    @action(detail=False, methods=['post'], url_path='activate-next-term')
    def activate_next_term(self, request):
        """
        POST /api/academics/lifecycle/activate-next-term/
        Activates a specific term by ID. Requires starts_on date.
        """
        term_id = request.data.get('term_id')
        starts_on = request.data.get('starts_on')

        if not term_id:
            return Response({'detail': 'term_id is required.'}, status=400)
        if not starts_on:
            return Response({'detail': 'starts_on date is required.'}, status=400)

        school = request.user.school
        try:
            term = AcademicTerm.unfiltered_objects.get(pk=term_id, school=school)
        except AcademicTerm.DoesNotExist:
            return Response({'detail': 'Term not found.'}, status=404)

        if term.is_locked:
            return Response({'detail': 'This term has already been locked and cannot be reactivated.'}, status=400)

        # Check no other term is currently active
        existing_active = AcademicTerm.objects.filter(school=school, is_active=True).exclude(pk=term.pk)
        if existing_active.exists():
            return Response({
                'detail': f'{existing_active.first().get_term_display()} is still active. Seal it first.'
            }, status=400)

        term.is_active = True
        term.starts_on = starts_on
        term.save()

        return Response({
            'success': True,
            'detail': f'{term.get_term_display()} has been activated successfully.'
        })

    @action(detail=False, methods=['get'], url_path='term/(?P<term_id>[^/.]+)/integrity')
    def integrity(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        school = request.user.school
        
        # 1. Grading Integrity
        from students.models import StudentEnrollment
        from staff.models import SubjectAssignmentToTeacher
        from .models import GradeResult

        # We only care about grading for forms that actually have students
        active_forms = StudentEnrollment.objects.filter(
            academic_year=term.year,
            status='ACTIVE'
        ).values_list('form_id', flat=True).distinct()

        assignments = SubjectAssignmentToTeacher.objects.filter(
            term=term,
            form_id__in=active_forms
        )
        total_assignments = assignments.count()
        completed_assignments = assignments.filter(
            pk__in=GradeResult.objects.filter(term=term, entry_status='COMPLETE').values_list('assignment_id', flat=True)
        ).distinct().count()
        
        grading_score = (completed_assignments / total_assignments * 100) if total_assignments > 0 else 100
        
        # 2. Attendance Health
        from attendance.models import SchoolCalendarDay, ClassAttendanceSession
        total_teaching_days = SchoolCalendarDay.objects.filter(term=term, day_status='OPEN').count()
        actual_sessions = ClassAttendanceSession.objects.filter(term=term).values('calendar_day').distinct().count()
        
        attendance_score = (actual_sessions / total_teaching_days * 100) if total_teaching_days > 0 else 0
        
        # 3. Sorting & Enrollment Integrity
        # Count students who have a profile (the real student population)
        from students.models import StudentProfile
        total_students = StudentProfile.objects.filter(
            school=school, is_active=True, user__is_active=True
        ).count()
        
        # Count active enrollments for this academic year
        enrolled_students = StudentEnrollment.objects.filter(
            school=school,
            academic_year=term.year, 
            status='ACTIVE'
        ).count()
        
        orphan_count = max(0, total_students - enrolled_students)
        sorting_score = (enrolled_students / total_students * 100) if total_students > 0 else 100
        
        # 4. Promotion Readiness
        from students.models import PromotionDecision
        promotions_total = total_students
        promotions_decided = PromotionDecision.objects.filter(is_applied=False).count()

        # 5. Financial Health (Term Collection Rate)
        from finance.models import Transaction
        from django.db.models import Sum
        
        term_invoiced = Transaction.objects.filter(
            school=school,
            term=term,
            transaction_type='INVOICE'
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        term_collected = Transaction.objects.filter(
            school=school,
            term=term,
            transaction_type='PAYMENT'
        ).aggregate(Sum('amount'))['amount__sum'] or 0
        
        finance_score = (float(term_collected) / float(term_invoiced) * 100) if term_invoiced > 0 else 0
        
        return Response({
            'term_id': term.id,
            'term_enum': term.term,
            'term_label': term.get_term_display(),
            'is_locked': term.is_locked,
            'grading': {
                'score': round(grading_score, 1),
                'completed': completed_assignments,
                'total': total_assignments,
                'status': 'HEALTHY' if grading_score > 90 else 'CRITICAL'
            },
            'attendance': {
                'score': round(attendance_score, 1),
                'days_active': actual_sessions,
                'total_days': total_teaching_days,
                'status': 'HEALTHY' if attendance_score > 80 else 'WARNING'
            },
            'sorting': {
                'score': round(sorting_score, 1),
                'orphans': orphan_count,
                'total': total_students,
                'status': 'HEALTHY' if orphan_count == 0 else 'CRITICAL'
            },
            'finance': {
                'score': round(finance_score, 1),
                'collected': float(term_collected),
                'invoiced': float(term_invoiced),
                'status': 'HEALTHY' if finance_score > 70 else 'WARNING'
            },
            'promotions': {
                'ready_count': promotions_decided,
                'total_candidates': promotions_total
            }
        })

    @action(detail=False, methods=['post'], url_path='term/(?P<term_id>[^/.]+)/close')
    def close_term(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        transition_date = request.data.get('ended_at')
        success, message = TermRolloverManager.close_term(term, request.user, transition_date)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'], url_path='term/(?P<term_id>[^/.]+)/seal-and-archive')
    def seal_and_archive(self, request, term_id=None):
        """
        POST /api/academics/lifecycle/term/<term_id>/seal-and-archive/
        Body: { "ended_at": "<date>" }  (optional override for term end date)

        Atomically closes the final term of an academic year AND archives the
        year in a single database transaction. If archiving fails after the
        term is sealed, the term closure is rolled back too — the operation
        either fully succeeds or leaves the system exactly as it was before
        the request. Use this instead of calling close_term + archive_year
        as two separate requests when sealing the last term of a year.
        """
        try:
            term = AcademicTerm.objects.select_related('year').get(pk=term_id)
        except AcademicTerm.DoesNotExist:
            return Response({'success': False, 'detail': 'Term not found.'}, status=404)

        year = term.year
        transition_date = request.data.get('ended_at')

        # --- Pre-flight validation (cheap checks before opening a transaction) ---

        if term.term != self.TERM_ORDER[-1]:
            return Response({
                'success': False,
                'detail': (
                    f'{term.get_term_display()} is not the final term of the academic year. '
                    f'Only the final term can trigger a combined seal-and-archive. '
                    f'Use the standard "close term" action instead.'
                )
            }, status=400)

        if term.is_locked:
            return Response({
                'success': False,
                'detail': f'{term.get_term_display()} is already sealed.'
            }, status=400)

        if not term.is_active:
            return Response({
                'success': False,
                'detail': f'{term.get_term_display()} is not the currently active term and cannot be sealed.'
            }, status=400)

        archive_blockers = []

        try:
            with transaction.atomic():
                # Lock the year row to prevent concurrent seal/archive/force-archive races
                year = AcademicYear.objects.select_for_update().get(pk=year.pk)

                if year.year_status == 'ARCHIVED':
                    raise _LifecycleStepError('This academic year has already been archived.')

                # --- Step 1: Close the term ---
                close_success, close_message = TermRolloverManager.close_term(
                    term, request.user, transition_date
                )
                if not close_success:
                    raise _LifecycleStepError(f'Term sealing failed: {close_message}')

                # --- Step 2: Confirm every term in the year is now locked ---
                total_terms = AcademicTerm.unfiltered_objects.filter(year=year).count()
                locked_terms = AcademicTerm.unfiltered_objects.filter(year=year, is_locked=True).count()

                if total_terms == 0 or total_terms != locked_terms:
                    raise _LifecycleStepError(
                        'Term was sealed, but other terms in this academic year are still open. '
                        'All terms must be sealed before the year can be archived.'
                    )

                # --- Step 3: Archive the year ---
                archive_success, archive_message, blockers = YearRolloverManager.archive_year(year)
                if not archive_success:
                    archive_blockers.extend(blockers or [])
                    raise _LifecycleStepError(f'Year archiving failed: {archive_message}')

        except _LifecycleStepError as e:
            # Transaction has been rolled back automatically by the `with` block
            # exiting via exception — the term lock from Step 1 is reverted too.
            return Response({
                'success': False,
                'detail': str(e),
                'blockers': archive_blockers,
            }, status=400)

        except Exception:
            logging.getLogger(__name__).exception(
                'Unexpected error during seal_and_archive for term %s', term_id
            )
            return Response({
                'success': False,
                'detail': 'An unexpected error occurred while sealing and archiving. No changes were made.',
            }, status=500)

        return Response({
            'success': True,
            'detail': f'{term.get_term_display()} sealed and academic year {year.year} archived successfully.',
            'term_id': term.id,
            'year_id': year.id,
        })

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/recommend-promotions')
    def recommend_promotions(self, request, year_id=None):
        """Generate promotion recommendations for all students in the given year."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message = YearRolloverManager.generate_recommendations(year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)

    @action(detail=False, methods=['get'], url_path='year/(?P<year_id>[^/.]+)/promotion-decisions')
    def get_promotion_decisions(self, request, year_id=None):
        """List all pending promotion decisions for the given year."""
        from students.models import PromotionDecision
        year = AcademicYear.objects.get(pk=year_id)
        # Find the next year these decisions point to
        next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
        if not next_year:
            return Response({'decisions': [], 'next_year': None})

        decisions = PromotionDecision.objects.filter(
            to_academic_year=next_year,
            from_enrollment__academic_year=year
        ).select_related(
            'student__user', 'from_form', 'to_form', 'to_academic_year'
        ).order_by('from_form__name', 'student__user__last_name')

        data = []
        for d in decisions:
            data.append({
                'id': d.id,
                'student_name': d.student.user.get_full_name(),
                'admission_number': d.student.admission_number,
                'from_form': d.from_form.name if d.from_form else '—',
                'to_form': d.to_form.name if d.to_form else 'Graduating',
                'decision': d.decision,
                'is_applied': d.is_applied,
                'remarks': d.remarks,
            })

        return Response({
            'decisions': data,
            'next_year': next_year.year,
            'pending_count': len([d for d in data if not d['is_applied']]),
            'total_count': len(data),
        })

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/apply-promotions')
    def apply_promotions(self, request, year_id=None):
        """Execute all pending promotion decisions, creating new enrollments."""
        year = AcademicYear.objects.get(pk=year_id)
        next_year = AcademicYear.objects.filter(year__gt=year.year).order_by('year').first()
        if not next_year:
            return Response({'success': False, 'detail': 'No incoming academic year found.'}, status=400)
        success, message = YearRolloverManager.apply_promotions(next_year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/archive')
    def archive_year(self, request, year_id=None):
        """Archive the year after validating all terms are locked."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message, blockers = YearRolloverManager.archive_year(year)
        if not success:
            return Response({
                'success': False,
                'detail': message,
                'blockers': blockers
            }, status=400)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'], url_path='year/(?P<year_id>[^/.]+)/force-archive')
    def force_archive(self, request, year_id=None):
        """Emergency Archival with auto-locking and auto-promotion."""
        year = AcademicYear.objects.get(pk=year_id)
        success, message = YearRolloverManager.force_archive(year)
        status_code = 200 if success else 400
        return Response({'success': success, 'detail': message}, status=status_code)

class OnboardingViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    def _get_school(self, request):
        school_id = get_current_school_id() or getattr(request.user, 'school_id', None)
        if not school_id:
            return None
        from accounts.models import School
        return School.objects.get(id=school_id)

    def list(self, request):
        """Default list action acts as an alias to the status endpoint."""
        return self.status(request)

    @action(detail=False, methods=['get'])
    def status(self, request):
        school = self._get_school(request)
        if not school:
             return Response({'detail': 'Institutional context missing.'}, status=400)
        
        # 1. Component Health Checks (Checklist)
        has_identity = bool(school.motto) # Branding exists. Logo is recommended but not mandatory for dashboard access.
        has_year = AcademicYear.unfiltered_objects.filter(school=school, is_active=True).exists()
        has_term = AcademicTerm.unfiltered_objects.filter(year__school=school, is_active=True).exists()
        
        has_depts = Department.unfiltered_objects.filter(school=school).exists()
        has_forms = SchoolForm.unfiltered_objects.filter(school=school).exists()
        has_subjects = Subject.unfiltered_objects.filter(school=school).exists()
        
        # 2. Population & Operational Metrics
        count_students = User.objects.filter(school=school, role='STUDENT').count()
        count_teachers = User.objects.filter(school=school, role='TEACHER').count()
        
        has_subject_assign = SubjectAssignmentToTeacher.objects.filter(school=school).exists()
        has_form_assign = FormAssignmentToTeacher.objects.filter(school=school).exists()
        
        from finance.models import FeeCategory, FeeStructure
        has_fee_cats = FeeCategory.objects.filter(school=school).exists()
        has_fee_structs = FeeStructure.objects.filter(school=school).exists()
        has_grading = GradingCriteria.objects.filter(school=school).exists()
        has_enrollments = StudentEnrollment.objects.filter(student__school=school).exists()
        has_hods = Department.unfiltered_objects.filter(school=school, head_of_department__isnull=False).exists()
        
        # 3. Granular Roadmap Synthesis
        roadmap = {
            'id_ready': has_identity,
            'logo_ready': bool(school.logo),
            'contact_ready': bool(school.phone_number or school.contact_email),
            'year_ready': has_year,
            'term_ready': has_term,
            'depts_ready': has_depts,
            'forms_ready': has_forms,
            'subjects_ready': has_subjects,
            'staff_ready': count_teachers > 0,
            
            # Advanced Configurations
            'tutors_ready': has_form_assign,
            'hods_ready': has_hods,
            'grading_ready': has_grading,
            'assignments_ready': has_subject_assign,
            'fee_cats_ready': has_fee_cats,
            'fee_structs_ready': has_fee_structs,
            'students_ready': count_students > 0,
            'enrollment_ready': has_enrollments,
            
            # Aggregates
            'identity_ready': has_identity,
            'temporal_ready': bool(has_year and has_term),
            'structural_ready': bool(has_depts and has_forms),
            'curriculum_ready': has_subjects,
            'population_ready': count_students > 0
        }
        
        # Structural components (depts/forms) are recommended but no longer mandatory 
        # for entering the command center if the user chose manual configuration.
        setup_complete = all([has_identity, has_year, has_term])
        
        # 4. Temporal Context Extraction
        active_year = AcademicYear.unfiltered_objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.unfiltered_objects.filter(year__school=school, is_active=True).first()
        
        return Response({
            'setup_complete': setup_complete,
            'roadmap': roadmap,
            'counts': {
                'total_students': count_students,
                'total_teachers': count_teachers,
                'total_forms': SchoolForm.objects.filter(school=school).count()
            },
            'checklist': {
                'identity': has_identity,
                'academic_year': has_year,
                'academic_term': has_term,
                'structure': bool(has_depts and has_forms)
            },
            'school_details': {
                'name': school.name,
                'motto': school.motto,
                'tagline': school.tagline,
                'phone_number': school.phone_number,
                'contact_email': school.contact_email,
                'address': school.address,
                'logo': school.logo.url if school.logo else None,
                'primary_color': school.primary_color,
                'secondary_color': school.secondary_color,
                'results_withholding_threshold': float(school.results_withholding_threshold)
            },
            'temporal_details': {
                'year_id': active_year.id if active_year else None,
                'year_label': active_year.year if active_year else None,
                'year_start': active_year.starts_at if active_year else None,
                'term_id': active_term.id if active_term else None,
                'term_label': active_term.get_term_display() if active_term else None,
                'term_enum': active_term.term if active_term else 'FIRST_TERM',
                'term_end': active_term.ends_on if active_term else None,
            }
        })

    @action(detail=False, methods=['post'])
    def setup(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        with transaction.atomic():
            # 1. Identity
            school.motto = request.data.get('motto', school.motto)
            school.phone_number = request.data.get('phone', school.phone_number)
            school.contact_email = request.data.get('email', school.contact_email)
            school.address = request.data.get('address', school.address)
            school.save()

            # 2. Temporal Infrastructure
            year_val = request.data.get('academic_year')
            if year_val:
                # Normalize year label
                year_val = AcademicYear.normalize_year_label(year_val)
                year_obj, _ = AcademicYear.unfiltered_objects.update_or_create(
                    school=school, year=year_val,
                    defaults={
                        'is_active': True,
                        'year_status': 'ACTIVE',
                        'starts_at': AcademicYear.infer_start_date(year_val)
                    }
                )
                
                term_val = request.data.get('academic_term')
                if term_val:
                    AcademicTerm.unfiltered_objects.update_or_create(
                        year=year_obj, term=term_val,
                        defaults={
                            'is_active': True,
                            'school': school
                        }
                    )

            # 3. Anchor Admin User
            if not request.user.school:
                request.user.school = school
                request.user.save()

        return Response({'success': True, 'detail': 'Institutional configuration synchronized.'})

    @action(detail=False, methods=['post'])
    def bypass(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        # Requirement: At least one academic year and term must exist
        # We check unfiltered_objects to see if ANY exist (even inactive ones)
        has_year = AcademicYear.unfiltered_objects.filter(school=school).exists()
        has_term = AcademicTerm.unfiltered_objects.filter(year__school=school).exists()

        if not has_year or not has_term:
            return Response({
                'success': False, 
                'detail': 'Bypass requires at least one Academic Year and Term to be defined in the system.'
            }, status=400)

        # Self-Healing: If records exist but none are active, activate the most recent ones
        if not AcademicYear.objects.filter(school=school, is_active=True).exists():
            latest_year = AcademicYear.unfiltered_objects.filter(school=school).order_by('-year').first()
            if latest_year:
                latest_year.is_active = True
                latest_year.year_status = 'ACTIVE'
                latest_year.save()
        
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        if active_year and not AcademicTerm.objects.filter(year=active_year, is_active=True).exists():
            latest_term = AcademicTerm.unfiltered_objects.filter(year=active_year).order_by('-id').first()
            if latest_term:
                latest_term.is_active = True
                latest_term.save()

        # Self-Healing: Fill in minimum required gaps
        # 1. Identity
        if not school.motto:
            school.motto = "Knowledge is Power"
            school.save()
        
        # 2. Ensure superuser is anchored
        if not request.user.school:
            request.user.school = school
            request.user.save()

        return Response({'success': True, 'detail': 'Institutional control resumed. Onboarding bypassed.'})

    @action(detail=False, methods=['post'])
    def update_identity(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'School context missing.'}, status=400)

        school.motto = request.data.get('motto', school.motto)
        school.tagline = request.data.get('tagline', school.tagline)
        school.primary_color = request.data.get('primary_color', school.primary_color)
        school.secondary_color = request.data.get('secondary_color', school.secondary_color)
        school.phone_number = request.data.get('phone_number', school.phone_number)
        school.contact_email = request.data.get('contact_email', school.contact_email)
        school.address = request.data.get('address', school.address)
        school.results_withholding_threshold = request.data.get('results_withholding_threshold', school.results_withholding_threshold)
        
        if 'logo' in request.FILES:
            school.logo = request.FILES['logo']
            
        school.save()

        # Self-Healing: If the admin user is not linked to this school yet, anchor them now
        if not request.user.school:
            print(f"AUTO-HEALING: Anchoring user {request.user.username} to school {school.name}")
            request.user.school = school
            request.user.save()

        return Response({'success': True})

    @action(detail=False, methods=['post'])
    def apply_template(self, request):
        school = self._get_school(request)
        if not school:
            return Response({'success': False, 'detail': 'No school associated with this administrator.'}, status=400)
            
        from .seed_data import apply_ges_template
        print(f"Applying template for: {school.name} (ID: {school.id})")
        success, message = apply_ges_template(school)
        return Response({'success': success, 'detail': message})

    @action(detail=False, methods=['post'])
    def sync_assignments(self, request):
        """
        Clones teacher-subject and teacher-form assignments from the previous session 
        to the currently active one.
        """
        school = self._get_school(request)
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(year=active_year, is_active=True).first()

        if not active_term:
            return Response({'detail': 'No active term found to sync into.'}, status=400)

        # 1. Identify Source Term
        source_term = None
        term_order = ['FIRST_TERM', 'SECOND_TERM', 'THIRD_TERM']
        
        try:
            curr_idx = term_order.index(active_term.term)
            if curr_idx > 0:
                # Same Year, previous term
                source_term = AcademicTerm.unfiltered_objects.filter(
                    year=active_year, 
                    term=term_order[curr_idx - 1]
                ).first()
            else:
                # New Year, find Third Term of previous year
                prev_year = AcademicYear.unfiltered_objects.filter(
                    school=school, 
                    year__lt=active_year.year
                ).order_by('-year').first()
                if prev_year:
                    source_term = AcademicTerm.unfiltered_objects.filter(
                        year=prev_year, 
                        term='THIRD_TERM'
                    ).first()
        except ValueError:
            pass

        if not source_term:
            return Response({'detail': 'No previous academic session found to synchronize from.'}, status=404)

        from staff.models import SubjectAssignmentToTeacher, FormAssignmentToTeacher
        
        counts = {'subjects': 0, 'classes': 0}
        
        with transaction.atomic():
            # 2. Sync Subject Assignments
            prev_subject_assignments = SubjectAssignmentToTeacher.objects.filter(term=source_term)
            for sa in prev_subject_assignments:
                # Check for existing to avoid duplicates
                if not SubjectAssignmentToTeacher.objects.filter(term=active_term, subject=sa.subject, form=sa.form).exists():
                    SubjectAssignmentToTeacher.objects.create(
                        school=school,
                        teacher=sa.teacher,
                        subject=sa.subject,
                        form=sa.form,
                        term=active_term
                    )
                    counts['subjects'] += 1

            # 3. Sync Form Assignments (Tutors)
            prev_form_assignments = FormAssignmentToTeacher.objects.filter(term=source_term, is_active=True)
            for fa in prev_form_assignments:
                if not FormAssignmentToTeacher.objects.filter(term=active_term, form=fa.form, is_active=True).exists():
                    FormAssignmentToTeacher.objects.create(
                        school=school,
                        teacher=fa.teacher,
                        form=fa.form,
                        term=active_term,
                        is_active=True
                    )
                    counts['classes'] += 1

        return Response({
            'success': True, 
            'detail': f"Synchronization complete. Carried forward {counts['subjects']} subject assignments and {counts['classes']} class tutors from {source_term}.",
            'counts': counts
        })