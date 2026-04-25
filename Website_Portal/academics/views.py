from django.db import IntegrityError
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


from rest_framework.decorators import action
from rest_framework.response import Response
from .engine import ResultAggregator, RankingManager
from .lifecycle import TermRolloverManager, YearRolloverManager

class AcademicYearViewSet(viewsets.ModelViewSet):
    serializer_class = AcademicYearSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return AcademicYear.objects.all().order_by('-year')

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
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return AcademicTerm.objects.all().order_by('-year__year', '-id')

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
                instance.term_status = 'ACTIVE'
                instance.save()

            serializer = self.get_serializer(instance)
            return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='validate-deactivation')
    def validate_deactivation(self, request, pk=None):
        term = self.get_object()
        checklist = TermRolloverManager.get_deactivation_checklist(term)
        return Response(checklist)

class DepartmentViewSet(viewsets.ModelViewSet):
    serializer_class = DepartmentSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return Department.objects.all()

class SchoolFormViewSet(viewsets.ModelViewSet):
    serializer_class = SchoolFormSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return SchoolForm.objects.all().order_by('department', 'name')

class SubjectViewSet(viewsets.ModelViewSet):
    serializer_class = SubjectSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return Subject.objects.all().order_by('department', 'name')

class TimetableViewSet(viewsets.ModelViewSet):
    serializer_class = TimetableSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return Timetable.objects.all().order_by('term', 'form', 'day_of_week', 'start_time')

class GradingCriteriaViewSet(viewsets.ModelViewSet):
    serializer_class = GradingCriteriaSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return GradingCriteria.objects.all().order_by('-is_active', '-created_at')

class GradeResultViewSet(viewsets.ModelViewSet):
    serializer_class = GradeResultSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return GradeResult.objects.all().order_by('term', 'subject', 'student')

class GradeAuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = GradeAuditLogSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return GradeAuditLog.objects.all().order_by('-changed_at')

class ClassTeacherRemarkViewSet(viewsets.ModelViewSet):
    serializer_class = ClassTeacherRemarkSerializer
    permission_classes = [InternalAdminPermission]

    def get_queryset(self):
        return ClassTeacherRemark.objects.all().order_by('term', 'student')

class AcademicReportViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    @action(detail=False, methods=['get'], url_path='student/(?P<student_id>[^/.]+)/term/(?P<term_id>[^/.]+)')
    def student_terminal_report(self, request, student_id=None, term_id=None):
        data = ResultAggregator.get_report_card_data(student_id, term_id)
        if not data:
            return Response({'detail': 'Report data could not be generated.'}, status=400)
        return Response(data)

class FormPerformanceViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    @action(detail=False, methods=['get'], url_path='form/(?P<form_id>[^/.]+)/term/(?P<term_id>[^/.]+)/ranking')
    def class_ranking(self, request, form_id=None, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        form = SchoolForm.objects.get(pk=form_id)
        ranking = RankingManager.get_overall_form_ranking(term, form)
        return Response(ranking)

class AcademicLifecycleViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    @action(detail=False, methods=['get'], url_path='term/(?P<term_id>[^/.]+)/integrity')
    def integrity(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        school = request.user.school
        
        # 1. Grading Integrity
        assignments = SubjectAssignmentToTeacher.objects.filter(term=term)
        total_assignments = assignments.count()
        completed_assignments = assignments.filter(
            pk__in=GradeResult.objects.filter(term=term, entry_status='COMPLETE').values_list('assignment_id', flat=True)
        ).distinct().count()
        
        grading_score = (completed_assignments / total_assignments * 100) if total_assignments > 0 else 100
        
        # 2. Attendance Health
        from .models import SchoolCalendarDay, ClassAttendanceSession
        total_teaching_days = SchoolCalendarDay.objects.filter(term=term, day_status='OPEN').count()
        actual_sessions = ClassAttendanceSession.objects.filter(term=term).dates('date', 'day').count()
        
        attendance_score = (actual_sessions / total_teaching_days * 100) if total_teaching_days > 0 else 0
        
        # 3. Sorting & Enrollment Integrity
        students = User.objects.filter(school=school, role='STUDENT')
        total_students = students.count()
        enrolled_students = StudentEnrollment.objects.filter(
            academic_year=term.year, 
            is_current=True
        ).count()
        
        orphan_count = max(0, total_students - enrolled_students)
        sorting_score = (enrolled_students / total_students * 100) if total_students > 0 else 100
        
        # 4. Promotion Readiness
        from students.models import PromotionDecision
        promotions_total = students.count()
        promotions_decided = PromotionDecision.objects.filter(is_applied=False).count() # Pending for next cycle
        
        return Response({
            'term_label': term.get_term_display(),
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
            'promotions': {
                'ready_count': promotions_decided,
                'total_candidates': promotions_total
            }
        })

    @action(detail=False, methods=['post'], url_path='term/(?P<term_id>[^/.]+)/close')
    def close_term(self, request, term_id=None):
        term = AcademicTerm.objects.get(pk=term_id)
        success, message = TermRolloverManager.close_term(term, request.user)
        return Response({'success': success, 'detail': message})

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
        # Safety: all terms for this year must be locked
        unlocked_terms = AcademicTerm.objects.filter(year=year, is_locked=False)
        if unlocked_terms.exists():
            names = ', '.join([t.get_term_display() for t in unlocked_terms])
            return Response({
                'success': False,
                'detail': f'Cannot archive: the following terms are still unlocked: {names}.'
            }, status=400)
        success, message = YearRolloverManager.archive_year(year)
        return Response({'success': success, 'detail': message})

class OnboardingViewSet(viewsets.ViewSet):
    permission_classes = [InternalAdminPermission]

    def _get_school(self, request):
        school_id = get_current_school_id() or getattr(request.user, 'school_id', None)
        if not school_id:
            return None
        from accounts.models import School
        return School.objects.get(id=school_id)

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
        
        # 3. Granular Roadmap Synthesis
        roadmap = {
            'identity_ready': has_identity,
            'temporal_ready': bool(has_year and has_term),
            'structural_ready': bool(has_depts and has_forms),
            'curriculum_ready': has_subjects,
            'staff_ready': count_teachers > 0,
            'deployment_ready': bool(has_subject_assign and has_form_assign),
            'population_ready': count_students > 0
        }
        
        setup_complete = all([has_identity, has_year, has_term, has_depts, has_forms])
        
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
                'logo': school.logo.url if school.logo else None,
                'primary_color': school.primary_color,
                'secondary_color': school.secondary_color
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
                latest_term.term_status = 'ACTIVE'
                latest_term.save()

        # Self-Healing: Fill in minimum required gaps
        # 1. Identity
        if not school.motto:
            school.motto = "Knowledge is Power"
            school.save()
        
        # 2. Structure (Department & Form)
        # Check if any exist
        if not Department.unfiltered_objects.filter(school=school).exists():
            Department.objects.create(name="General Education", school=school)
        
        if not SchoolForm.unfiltered_objects.filter(school=school).exists():
            dept = Department.objects.filter(school=school).first()
            SchoolForm.objects.create(name="Basic 1", school=school, department=dept)

        # 3. Ensure superuser is anchored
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

