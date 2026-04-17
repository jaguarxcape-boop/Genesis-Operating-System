from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
import datetime
from django.utils import timezone
from django.db.models import Q

# ...existing code...

# --- Student Feature API Stubs ---
from ..models import (
    GradeResult, StudentProfile, TeacherProfile, AcademicYear, AcademicTerm, 
    StudentEnrollment, StudentAttendanceRecord, ClassTeacherRemark, 
    SubjectAssignmentToTeacher, SchoolForm, FormAssignmentToTeacher,
    ClassAttendanceSession, SchoolCalendarDay, Department, GradeAuditLog,
    GradingCriteria
)
from ..audit import create_grade_audit_log
from django.contrib.auth import update_session_auth_hash

# Attendance & Register Logic
from ..class_teacher_context import build_class_attendance_context
from ..attendance import bulk_mark_present, save_class_attendance_register

class StudentSubjectsView(APIView):
    """
    GET /api/subjects/
    Returns a list of subjects assigned to the student's current form for the active term.
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        
        student = user.student_profile
        
        # 1. Resolve Active Context
        active_year = AcademicYear.objects.filter(is_active=True).first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).first() if active_year else None
        
        if not active_term:
            return Response({'subjects': [], 'message': 'No active term set.'})

        # 2. Get Current Enrollment
        current_enrollment = StudentEnrollment.objects.filter(
            student=student,
            is_current=True
        ).select_related('form').first()
        
        if not current_enrollment:
            return Response({'subjects': [], 'message': 'No current enrollment found.'})

        # 3. Fetch Subjects from Teacher Assignments
        # This matches the logic that subjects show up when a teacher is assigned.
        assignments = SubjectAssignmentToTeacher.objects.filter(
            form=current_enrollment.form,
            term=active_term
        ).select_related('subject')
        
        # Use a list to maintain order and uniqueness
        subjects_list = []
        seen = set()
        for a in assignments:
            if a.subject and a.subject.name not in seen:
                subjects_list.append(a.subject.name)
                seen.add(a.subject.name)
        
        return Response({
            'subjects': subjects_list,
            'form': current_enrollment.form.name,
            'term': active_term.get_term_display()
        })

class StudentGradesView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile
        active_year = AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None
        grades = GradeResult.objects.filter(student=student, term=active_term)
        grade_list = [
            {
                'subject': g.subject.name if g.subject else None,
                'score': g.total_score,
                'term': g.term.get_term_display() if g.term else None,
                'status': g.get_entry_status_display() if hasattr(g, 'get_entry_status_display') else None,
            }
            for g in grades
        ]
        return Response({'grades': grade_list})

class StudentResultsView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile
        # Results grouped by Year -> Term
        all_grades = GradeResult.objects.filter(student=student, entry_status=GradeResult.EntryStatus.COMPLETE).select_related('term__year', 'subject', 'assignment__teacher__user').order_by('-term__year__year', '-term__id', 'subject__name')
        
        years_dict = {}
        for g in all_grades:
            year_val = g.term.year.year if g.term and g.term.year else "Unknown Year"
            if year_val not in years_dict:
                years_dict[year_val] = {'year': year_val, 'terms': {}}
            
            term_id = g.term.id if g.term else 0
            term_name = g.term.get_term_display() if g.term else "Unknown Term"
            
            if term_id not in years_dict[year_val]['terms']:
                years_dict[year_val]['terms'][term_id] = {
                    'term_id': term_id,
                    'term_name': term_name,
                    'results': []
                }
            
            years_dict[year_val]['terms'][term_id]['results'].append({
                'subject': g.subject.name if g.subject else "N/A",
                'teacher': g.assignment.teacher.user.get_full_name() if g.assignment and g.assignment.teacher else "N/A",
                'total': float(g.total_score) if g.total_score else 0,
                'grade': g.grade_letter or "N/A"
            })
            
        # Convert dicts to lists for JSON stability
        years_list = []
        for y_key in sorted(years_dict.keys(), reverse=True):
            y_data = years_dict[y_key]
            terms_list = []
            for t_key in sorted(y_data['terms'].keys(), reverse=True):
                terms_list.append(y_data['terms'][t_key])
            y_data['terms'] = terms_list
            years_list.append(y_data)

        return Response({'years': years_list})

class StudentAttendanceView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile
        records = StudentAttendanceRecord.objects.filter(student=student)
        attendance = [
            {
                'date': r.session.date if hasattr(r, 'session') and r.session else None,
                'status': r.get_attendance_status_display() if hasattr(r, 'get_attendance_status_display') else r.attendance_status,
            }
            for r in records
        ]
        return Response({'attendance': attendance})

class StudentRemarksView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile
        remarks = ClassTeacherRemark.objects.filter(student=student)
        remark_list = [
            {
                'term': r.term.get_term_display() if r.term else None,
                'remark': r.remark,
                'teacher': r.form_assignment.teacher.user.get_full_name() if r.form_assignment and r.form_assignment.teacher and r.form_assignment.teacher.user else None,
            }
            for r in remarks
        ]
        return Response({'remarks': remark_list})

from ..views_student import get_report_card_context

class StudentReportCardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, term_id=None):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        
        student = user.student_profile
        
        # If term_id is not provided, use active term
        if term_id is None:
            active_year = AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()
            active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None
            if not active_term:
                return Response({'detail': 'No active term found.'}, status=404)
            term_id = active_term.id

        term = get_object_or_404(AcademicTerm.objects.select_related('year'), pk=term_id)

        # Resolve enrollment for this term's academic year
        enrollment = (
            student.enrollments
            .select_related('form__department', 'department', 'academic_year')
            .filter(academic_year=term.year)
            .order_by('-is_current', '-updated_at', '-pk')
            .first()
        )

        if enrollment is None:
            return Response({'detail': 'No enrollment found for this term.'}, status=404)

        context = get_report_card_context(student, term, enrollment)
        return Response(context)


# --- Student Profile API ---
from .api_serializers import StudentProfileSummarySerializer

from ..models import AcademicYear, AcademicTerm, StudentEnrollment, FormAssignmentToTeacher, ClassTeacherRemark, StudentAttendanceRecord, SchoolCalendarDay

class StudentProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile

        # Helper functions (copied from views_student.py)
        def _active_year():
            return AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()

        def _active_term(active_year):
            if active_year is None:
                return None
            return (
                AcademicTerm.objects.select_related('year')
                .filter(is_active=True, year=active_year)
                .order_by('-updated_at', '-pk')
                .first()
            )

        def _resolve_enrollment(student_profile, active_year=None):
            enrollments = student_profile.enrollments.select_related('academic_year', 'form__department', 'department')
            if active_year is not None:
                active_enrollment = enrollments.filter(academic_year=active_year).order_by('-is_current', '-updated_at', '-pk').first()
                if active_enrollment is not None:
                    return active_enrollment
            return enrollments.order_by('-is_current', '-updated_at', '-pk').first()

        def _current_form_teacher(enrollment, active_term):
            if enrollment is None or active_term is None:
                return None
            return (
                FormAssignmentToTeacher.objects.select_related('teacher__user', 'form__department', 'term__year')
                .filter(form=enrollment.form, term=active_term, is_active=True)
                .first()
            )

        def _attendance_summary(student_profile, active_term, enrollment):
            if active_term is None or enrollment is None:
                return None
            records = StudentAttendanceRecord.objects.filter(
                session__term=active_term,
                student=student_profile,
                enrollment=enrollment,
                is_current=True,
            )
            present = records.filter(attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT).count()
            late = records.filter(attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE).count()
            absent = records.filter(attendance_status=StudentAttendanceRecord.AttendanceStatus.ABSENT).count()
            
            # Total possible days for the term
            total_possible = SchoolCalendarDay.objects.filter(
                term=active_term,
                day_status=SchoolCalendarDay.DayStatus.OPEN
            ).count()

            attended = present + late
            rate = (attended / total_possible * 100) if total_possible > 0 else 0

            return {
                'present': present,
                'absent': absent,
                'late': late,
                'rate': round(rate, 1),
                'total_possible': total_possible
            }

        def _current_remark(student_profile, active_term):
            if active_term is None:
                return None
            remark = (
                ClassTeacherRemark.objects.select_related('form_assignment__teacher__user', 'term__year')
                .filter(student=student_profile, term=active_term)
                .first()
            )
            return remark.remark if remark else None

        active_year = _active_year()
        active_term = _active_term(active_year)
        current_enrollment = _resolve_enrollment(student, active_year)
        form_teacher_assignment = _current_form_teacher(current_enrollment, active_term)
        attendance_summary = _attendance_summary(student, active_term, current_enrollment)
        current_remark = _current_remark(student, active_term)

        # Enrollment History
        enrollment_history = []
        all_enrollments = student.enrollments.select_related('academic_year', 'form', 'department').order_by('-academic_year__year', '-is_current')
        for enr in all_enrollments:
            enrollment_history.append({
                'year': enr.academic_year.year if enr.academic_year else 'N/A',
                'form': enr.form.name if enr.form else 'N/A',
                'department': enr.department.name if enr.department else 'N/A',
                'status': 'Current' if enr.is_current else 'Previous'
            })

        # Form Teacher Details
        teacher_data = None
        if form_teacher_assignment:
            teacher = form_teacher_assignment.teacher
            teacher_data = {
                'name': teacher.user.get_full_name(),
                'email': teacher.user.email,
                'phone': getattr(teacher, 'phone_number', 'N/A'),
                'profile_picture': teacher.profile_picture.url if teacher.profile_picture else None
            }

        data = {
            'student': {
                'id': student.id,
                'admission_number': student.admission_number,
                'full_name': user.get_full_name(),
                'email': user.email,
                'admission_date': student.admission_date,
                'gender': student.get_gender_display(),
                'nationality': student.get_nationality_display(),
                'religion': student.get_religion_display(),
                'residential_address': student.residential_address,
                'guardian_name': student.guardian_name,
                'guardian_phone': student.guardian_phone,
                'guardian_email': student.guardian_email,
                'profile_picture': student.profile_picture.url if student.profile_picture else None,
            },
            'active_year': getattr(active_year, 'year', None),
            'active_term': getattr(active_term, 'term', None),
            'current_enrollment': {
                'form': getattr(current_enrollment.form, 'name', None) if current_enrollment else None,
                'department': getattr(current_enrollment.department, 'name', None) if current_enrollment and current_enrollment.department else None,
            } if current_enrollment else None,
            'form_teacher': teacher_data,
            'enrollment_history': enrollment_history,
            'attendance_summary': attendance_summary,
            'current_remark': current_remark,
        }
        return Response(data)
"""
Auth API Views for the St. Francis Portal REST API.

Endpoints provided:
  GET  /api/auth/me/           → Returns the logged-in user's profile + role-specific details
  POST /api/auth/logout/       → Blacklists the refresh token (client should discard access token)
  GET  /api/student/dashboard/ → Returns student dashboard data (grades, attendance, etc.)
"""
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework import status
from django.db.models import Avg, Q
from datetime import datetime, timedelta
from rest_framework_simplejwt.tokens import RefreshToken
from .api_serializers import MeSerializer
from ..models import (
    StudentProfile, GradeResult, AttendanceAuditLog, 
    StudentEnrollment, AcademicYear, AcademicTerm, FormAssignmentToTeacher,
    StudentAttendanceRecord
)


class MeView(APIView):
    """
    GET /api/auth/me/

    Returns the authenticated user's profile including their role-specific
    profile (student or teacher) if one exists.

    The frontend uses this after login to determine:
      - Which dashboard to show (student / teacher / admin)
      - What the user's name and details are
      - Whether the account is approved
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = MeSerializer(request.user)
        return Response(serializer.data)


class LogoutView(APIView):
    """
    POST /api/auth/logout/

    Accepts the refresh token in the request body and invalidates it.
    The client is responsible for discarding the access token from local storage.

    Request body:
        { "refresh": "<refresh_token>" }

    Response:
        204 No Content on success
        400 Bad Request if token is missing or already invalid
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get('refresh')
        if not refresh_token:
            return Response(
                {'detail': 'Refresh token is required.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            
            token = RefreshToken(refresh_token)
            token.blacklist()
        except Exception:
            # Token already expired or invalid — treat as successful logout
            pass

        return Response(status=status.HTTP_204_NO_CONTENT)


class DashboardView(APIView):
    """
    GET /api/dashboard/

    Returns dashboard data based on user role:
      - STUDENT: Returns student dashboard (grades, attendance, etc.)
      - TEACHER: Returns teacher dashboard (classes, students, pending work, etc.)
      - ADMIN: Returns admin dashboard (placeholder)

    Dynamically serves different data based on the authenticated user's role.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user_role = request.user.role

        if user_role == 'STUDENT':
            return self._get_student_dashboard(request.user)
        elif user_role == 'TEACHER':
            return self._get_teacher_dashboard(request.user)
        elif user_role == 'ADMIN':
            return self._get_admin_dashboard(request.user)
        else:
            return Response(
                {'detail': f'Unknown role: {user_role}'},
                status=status.HTTP_400_BAD_REQUEST
            )

    def _get_student_dashboard(self, user):
        """Build student dashboard data using current system models"""
        try:
            student = StudentProfile.objects.get(user=user)
        except StudentProfile.DoesNotExist:
            return Response({'detail': 'Student profile not found.'}, status=404)

        # 1. Resolve Active Context
        active_year = AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None
        
        # 2. Get Current Enrollment
        current_enrollment = StudentEnrollment.objects.filter(
            student=student,
            is_current=True
        ).select_related('form', 'academic_year').first()
        
        if not current_enrollment:
            current_form = 'Not Enrolled'
            form_teacher_name = 'N/A'
        else:
            current_form = current_enrollment.form.name if current_enrollment.form else 'N/A'
            # Find class teacher for this form and term
            teacher_assignment = FormAssignmentToTeacher.objects.filter(
                form=current_enrollment.form,
                term=active_term,
                is_active=True
            ).select_related('teacher__user').first()
            form_teacher_name = teacher_assignment.teacher.user.get_full_name() if teacher_assignment else 'Not Assigned'

        # 3. Stats Calculations
        # Average grade (using latest results)
        avg_grade = GradeResult.objects.filter(
            student=student,
            term=active_term,
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).aggregate(avg=Avg('total_score'))['avg'] or 0.0

        # Attendance Percentage
        attendance_records = StudentAttendanceRecord.objects.filter(
            student=student,
            session__term=active_term,
            is_current=True
        )
        total_sessions = attendance_records.count()
        attended_count = attendance_records.filter(
            attendance_status__in=[
                StudentAttendanceRecord.AttendanceStatus.PRESENT,
                StudentAttendanceRecord.AttendanceStatus.LATE,
                StudentAttendanceRecord.AttendanceStatus.MEDICAL
            ]
        ).count()
        attendance_percentage = (attended_count / total_sessions * 100) if total_sessions > 0 else 0

        # Subjects count and status
        grade_results = GradeResult.objects.filter(
            student=student,
            term=active_term
        )
        subjects_recorded = grade_results.count()
        subjects_completed = grade_results.filter(entry_status=GradeResult.EntryStatus.COMPLETE).count()
        wip_count = subjects_recorded - subjects_completed

        # Total assigned subjects for this form
        total_assigned = 0
        academic_level = "Scholar"
        if current_enrollment and active_term:
            total_assigned = SubjectAssignmentToTeacher.objects.filter(
                form=current_enrollment.form,
                term=active_term
            ).count()
            if current_enrollment.form.department:
                academic_level = current_enrollment.form.department.name
            elif "JHS" in current_enrollment.form.name.upper():
                academic_level = "Junior High School"
            elif "Primary" in current_enrollment.form.name.upper() or "Class" in current_enrollment.form.name.upper():
                academic_level = "Primary School"

        # Class teacher remark
        remark_obj = ClassTeacherRemark.objects.filter(
            student=student,
            term=active_term
        ).first()
        term_remark = remark_obj.remark if remark_obj else None

        # Recent grades (last 5)
        recent_grades_qs = GradeResult.objects.filter(
            student=student,
            entry_status=GradeResult.EntryStatus.COMPLETE
        ).select_related('term', 'subject').order_by('-term__year__year', '-term__id', '-id')[:5]
        
        recent_grades = [
            {
                'subject': g.subject.name if g.subject else 'N/A',
                'score': float(g.total_score) if g.total_score else 0,
                'term': g.term.get_term_display() if g.term else 'N/A',
            }
            for g in recent_grades_qs
        ]

        return Response({
            'role': 'STUDENT',
            'active_year': active_year.year if active_year else 'N/A',
            'active_term': active_term.get_term_display() if active_term else 'N/A',
            'current_form': current_form,
            'academic_level': academic_level,
            'form_teacher': form_teacher_name,
            'avg_grade': round(float(avg_grade), 1),
            'attendance_percentage': round(float(attendance_percentage), 1),
            'subjects_completed': subjects_completed,
            'subjects_total': total_assigned or subjects_recorded,
            'work_in_progress_count': wip_count,
            'recent_grades': recent_grades,
            'term_remark': term_remark,
            'attendance_summary': {
                'present': attended_count,
                'absent': total_sessions - attended_count,
            }
        })

    def _get_teacher_dashboard(self, user):
        """Build teacher dashboard data using current system models"""
        try:
            teacher_profile = user.teacher_profile
        except AttributeError:
            return Response(
                {'detail': 'Teacher profile not found.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # 1. Resolve Active Context
        active_year = AcademicYear.objects.filter(is_active=True).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None
        
        if not active_term:
            return Response({'detail': 'No active term set.'}, status=400)

        # 2. Form Tutor Assignments
        form_assignments = FormAssignmentToTeacher.objects.filter(
            teacher=teacher_profile,
            term=active_term,
            is_active=True
        ).select_related('form')
        
        form_tutor_data = [
            {'id': fa.id, 'form_id': fa.form_id, 'name': fa.form.name} 
            for fa in form_assignments
        ]

        # 3. Subject Teacher Assignments
        subject_assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher_profile,
            term=active_term
        ).select_related('subject', 'form')
        
        # 4. Stats Calculations
        # Total unique students reachable (in assigned forms or subject classes)
        tutor_student_ids = set(StudentEnrollment.objects.filter(
            form_id__in=[f['form_id'] for f in form_tutor_data],
            academic_year=active_year,
            is_current=True
        ).values_list('student_id', flat=True))
        
        subject_form_ids = [sa.form_id for sa in subject_assignments]
        subject_student_ids = set(StudentEnrollment.objects.filter(
            form_id__in=subject_form_ids,
            academic_year=active_year,
            is_current=True
        ).values_list('student_id', flat=True))
        
        total_students = len(tutor_student_ids.union(subject_student_ids))

        # Pending Grades (Grade results where some components are missing)
        # Logic: Find GradeResults for this teacher's subject assignments that aren't COMPLETE
        pending_grades_count = GradeResult.objects.filter(
            assignment__in=subject_assignments,
            term=active_term
        ).exclude(entry_status=GradeResult.EntryStatus.COMPLETE).count()

        # Compile teacher dashboard data
        dashboard_data = {
            'role': 'TEACHER',
            'active_year': active_year.year if active_year else 'N/A',
            'active_term': active_term.get_term_display() if active_term else 'N/A',
            'classes_count': len(form_tutor_data),
            'subjects_count': subject_assignments.count(),
            'students_count': total_students,
            'pending_corrections': pending_grades_count,
            'form_tutor_assignments': [
                {
                    'id': fa.id,
                    'name': fa.form.name,
                    'department': fa.form.department.name if fa.form.department else 'N/A',
                    'active_students': StudentEnrollment.objects.filter(
                        form=fa.form, 
                        academic_year=active_year, 
                        is_current=True
                    ).count(),
                    'subjects_this_term': SubjectAssignmentToTeacher.objects.filter(
                        form=fa.form, 
                        term=active_term
                    ).count(),
                    'marks_stats': {
                        'finalized': GradeResult.objects.filter(
                            enrollment__form=fa.form, 
                            term=active_term, 
                            entry_status=GradeResult.EntryStatus.COMPLETE
                        ).count(),
                        'draft': GradeResult.objects.filter(
                            enrollment__form=fa.form, 
                            term=active_term, 
                            entry_status=GradeResult.EntryStatus.IN_PROGRESS
                        ).count(),
                        'pending': GradeResult.objects.filter(
                            enrollment__form=fa.form, 
                            term=active_term, 
                            entry_status=GradeResult.EntryStatus.EMPTY
                        ).count(),
                    },
                    'missing_guardian_count': StudentEnrollment.objects.filter(
                        form=fa.form, 
                        academic_year=active_year, 
                        is_current=True
                    ).filter(
                        Q(student__guardian_name__isnull=True) | Q(student__guardian_name='') |
                        Q(student__guardian_phone__isnull=True) | Q(student__guardian_phone='')
                    ).count(),
                    'today_attendance_marked': ClassAttendanceSession.objects.filter(
                        form_assignment=fa,
                        calendar_day__date=timezone.now().date()
                    ).filter(is_submitted=True).exists()
                } for fa in form_assignments
            ],
            'subject_assignments': [
                {
                    'id': sa.id,
                    'subject': sa.subject.name,
                    'form': sa.form.name
                } for sa in subject_assignments
            ]
        }

        return Response(dashboard_data)

    def _get_admin_dashboard(self, user):
        """Build admin dashboard data"""
        dashboard_data = {
            'role': 'ADMIN',
            'message': 'Admin dashboard - coming soon',
            'total_students': 0,
            'total_teachers': 0,
            'total_forms': 0,
        }

        return Response(dashboard_data)


# --- Teacher Portal API Views ---

class TeacherAssignmentsView(APIView):
    """
    GET /api/teacher/assignments/
    Returns all subjects and forms assigned to the teacher for the active term.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != 'TEACHER':
            return Response({'detail': 'Teacher access only.'}, status=403)
            
        teacher = request.user.teacher_profile
        active_year = AcademicYear.objects.filter(is_active=True).first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).first()
        
        if not active_term:
            return Response({'detail': 'No active term found.'}, status=400)

        # Subject Assignments
        subjects = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term
        ).select_related('subject', 'form')
        
        # Form Tutor Assignments
        forms = FormAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term, is_active=True
        ).select_related('form')

        data = {
            'term': active_term.get_term_display(),
            'subjects': [
                {
                    'id': s.id,
                    'subject_name': s.subject.name,
                    'form_name': s.form.name,
                    'student_count': StudentEnrollment.objects.filter(
                        form=s.form, 
                        academic_year=active_year,
                        is_current=True
                    ).count()
                } for s in subjects
            ],
            'forms': [
                {
                    'id': f.id, # Use Assignment PK
                    'form_name': f.form.name,
                    'student_count': StudentEnrollment.objects.filter(
                        form=f.form, 
                        academic_year=active_year,
                        is_current=True
                    ).count()
                } for f in forms
            ]
        }
        return Response(data)

class TeacherClassStudentsView(APIView):
    """
    GET /api/teacher/class-students/
    Returns list of students for a specific assignment (Subject or Form Tutor).
    Query Params: assignment_id, type (SUBJECT|FORM)
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        assign_id = request.query_params.get('assignment_id')
        assign_type = request.query_params.get('type') # 'SUBJECT' or 'FORM'
        
        if not assign_id or not assign_type:
            return Response({'detail': 'Missing parameters.'}, status=400)

        students_data = []
        teacher = request.user.teacher_profile
        active_year = AcademicYear.objects.filter(is_active=True).first()
        active_term = AcademicTerm.objects.filter(is_active=True, year=active_year).first() if active_year else None
        
        if assign_type == 'SUBJECT':
            # 1. Fetch assignment and context
            assignment = get_object_or_404(SubjectAssignmentToTeacher, pk=assign_id, teacher=teacher)
            term = assignment.term
            year = term.year
            form = assignment.form

            # 2. Get students enrolled in this form for this SPECIFIC year (prevents validation mismatch)
            enrollments = StudentEnrollment.objects.filter(
                form=form, 
                academic_year=year,
                is_current=True
            ).select_related('student__user')
            
            for enr in enrollments:
                # 3. Find or Create Grade Record for this specific term
                # We use get_or_create with (student, subject, term) which is unique.
                # However, we must ensure 'assignment' and 'enrollment' are linked if they are currently null.
                grade, created = GradeResult.objects.get_or_create(
                    student=enr.student,
                    subject=assignment.subject,
                    term=term,
                    defaults={
                        'assignment': assignment,
                        'enrollment': enr
                    }
                )
                
                # Critical Fix: If record already existed but lacked assignment/enrollment, link them now.
                # This ensures the TeacherGradeSubmitView (which filters by assignment) can find these records.
                needs_save = False
                if not grade.assignment:
                    grade.assignment = assignment
                    needs_save = True
                if not grade.enrollment:
                    grade.enrollment = enr
                    needs_save = True
                if needs_save:
                    grade.save()

                students_data.append({
                    'id': enr.student.id,
                    'admission_number': enr.student.admission_number,
                    'name': enr.student.user.get_full_name(),
                    'grade_id': grade.id,
                    'scores': {
                        'test_1': float(grade.test_1) if grade.test_1 is not None else None,
                        'test_2': float(grade.test_2) if grade.test_2 is not None else None,
                        'group_work': float(grade.group_work) if grade.group_work is not None else None,
                        'project_work': float(grade.project_work) if grade.project_work is not None else None,
                        'exam_score': float(grade.exam_score) if grade.exam_score is not None else None,
                    },
                    'status': grade.entry_status,
                    'total': float(grade.total_score) if grade.total_score else 0,
                    'is_complete': grade.is_complete,
                    'can_edit': not term.is_locked
                })
        
        elif assign_type == 'FORM':
            # 1. Fetch form assignment and context
            # NOTE: assign_id is the ID of the FormAssignmentToTeacher, not the SchoolForm
            form_assignment = get_object_or_404(FormAssignmentToTeacher, pk=assign_id, teacher=teacher, is_active=True)
            form = form_assignment.form
            term = form_assignment.term
            year = term.year
                
            # 2. Get students in this form for this SPECIFIC year
            enrollments = StudentEnrollment.objects.filter(
                form=form, 
                academic_year=year,
                is_current=True
            ).select_related('student__user')
            
            for enr in enrollments:
                # 3. Find or Create Remark Record for this specific term/assignment
                remark_obj, _ = ClassTeacherRemark.objects.get_or_create(
                    student=enr.student,
                    term=term,
                    defaults={
                        'enrollment': enr,
                        'form_assignment': form_assignment
                    }
                )
                students_data.append({
                    'id': enr.student.id,
                    'admission_number': enr.student.admission_number,
                    'name': enr.student.user.get_full_name(),
                    'guardian_name': enr.student.guardian_name,
                    'guardian_phone': enr.student.guardian_phone,
                    'remark_id': remark_obj.id,
                    'remark': remark_obj.remark,
                    'conduct': remark_obj.conduct_rating,
                    'interest': remark_obj.interest
                })
        
        # Fetch criteria (Priority: Term-specific -> Global Active -> Default)
        # Note: If assign_type is SUBJECT, 'term' is defined. If FORM, we use active_term.
        target_term = term if assign_type == 'SUBJECT' else active_term
        criteria = target_term.grading_criteria if target_term and target_term.grading_criteria else GradingCriteria.objects.filter(is_active=True).first()
        
        criteria_data = {
            'name': criteria.name if criteria else 'Standard Scheme',
            'test_1_max': float(criteria.test_1_max) if criteria else 15.0,
            'test_2_max': float(criteria.test_2_max) if criteria else 15.0,
            'group_work_max': float(criteria.group_work_max) if criteria else 15.0,
            'project_work_max': float(criteria.project_work_max) if criteria else 15.0,
            'exam_max': float(criteria.exam_max) if criteria else 100.0,
            'ca_weightage': float(criteria.ca_weightage) if criteria else 50.0,
            'exam_weightage': float(criteria.exam_weightage) if criteria else 50.0,
        }

        return Response({
            'students': students_data,
            'is_locked': target_term.is_locked if target_term else False,
            'criteria': criteria_data
        })

class TeacherAssignmentDetailView(APIView):
    """
    GET /api/teacher/assignment-detail/<assignment_id>/
    Returns assignment statistics and grade distributions.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, assignment_id):
        if request.user.role != 'TEACHER':
            return Response({'detail': 'Teacher access only.'}, status=403)
            
        teacher = request.user.teacher_profile
        assignment = get_object_or_404(SubjectAssignmentToTeacher, pk=assignment_id, teacher=teacher)
        
        grades = GradeResult.objects.filter(assignment=assignment).select_related('student__user')
        
        grade_distribution = {}
        ca_total = exam_total = overall_total = 0
        count = 0
        
        student_list = []
        for g in grades:
            if g.is_complete:
                letter = g.grade_letter
                grade_distribution[letter] = grade_distribution.get(letter, 0) + 1
                ca_total += g.ca_subtotal
                exam_total += (g.exam_score or 0)
                overall_total += (g.total_score or 0)
                count += 1
            
            student_list.append({
                'name': g.student.user.get_full_name(),
                'admission_number': g.student.admission_number,
                'total_score': g.total_score,
                'grade': g.grade_letter,
                'status': g.entry_status,
                'completion': g.completion_percentage
            })
            
        data = {
            'subject': assignment.subject.name,
            'form': assignment.form.name,
            'term': assignment.term.get_term_display(),
            'analytics': {
                'ca_average': round(ca_total / count, 2) if count > 0 else 0,
                'exam_average': round(exam_total / count, 2) if count > 0 else 0,
                'overall_average': round(overall_total / count, 2) if count > 0 else 0,
                'grade_distribution': grade_distribution,
                'total_students': grades.count(),
                'completed_count': count
            },
            'students': student_list
        }
        return Response(data)

class TeacherGradeSubmitView(APIView):
    """
    POST /api/teacher/submit-grades/
    Handles saving grades (individual or bulk).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        grades_data = request.data.get('grades', []) # Expect array of {grade_id: X, scores: {test_1: Y, ...}}
        
        updated_count = 0
        error_count = 0
        
        teacher = request.user.teacher_profile
        
        for item in grades_data:
            grade_id = item.get('grade_id')
            scores = item.get('scores', {})
            
            if not grade_id:
                continue
                
            try:
                # Ensure teacher owns this grade result through the assignment
                grade = GradeResult.objects.select_related('assignment', 'term').get(
                    pk=grade_id, 
                    assignment__teacher=teacher
                )
                
                # Capture old values for auditing
                initial_values = {}
                for field in GradeResult.RAW_SCORE_FIELDS:
                    initial_values[field] = getattr(grade, field)

                # Update scores
                changed_fields = []
                for field in GradeResult.RAW_SCORE_FIELDS:
                    if field not in scores: # Skip fields not sent in payload
                        continue
                        
                    val = scores.get(field)
                    # Convert to Decimal/None for comparison (Model uses DecimalField)
                    from decimal import Decimal, InvalidOperation
                    try:
                        new_val = None if (val == "" or val is None) else Decimal(str(val))
                    except (InvalidOperation, ValueError):
                        continue # Skip invalid numeric inputs

                    old_val = initial_values[field]
                    
                    if new_val != old_val:
                        setattr(grade, field, new_val)
                        changed_fields.append((field, old_val, new_val))
                
                if changed_fields:
                    # grade.save() triggers recalculate_totals which also calls full_clean()
                    grade.save() 
                    
                    # Create audit logs
                    for field, old_v, new_v in changed_fields:
                        create_grade_audit_log(
                            grade_result=grade,
                            assignment=grade.assignment,
                            term=grade.term,
                            teacher=teacher,
                            field_name=field,
                            old_value=float(old_v) if old_v is not None else None,
                            new_value=float(new_v) if new_v is not None else None,
                            ip_address=request.META.get('REMOTE_ADDR'),
                            user_agent=request.META.get('HTTP_USER_AGENT')
                        )
                    updated_count += 1
            except (GradeResult.DoesNotExist, Exception) as e:
                # Log specific errors if needed, but continue bulk operation
                error_count += 1
                continue
                
        return Response({
            'success': True, 
            'updated_count': updated_count,
            'error_count': error_count
        })

class TeacherAttendanceSubmitView(APIView):
    """
    POST /api/teacher/submit-attendance/
    Records attendance for a form on a specific date.
    Body: { form_id: X, date: 'YYYY-MM-DD', records: [{ student_id: Y, status: 'PRESENT'|'ABSENT'|... }] }
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        
        form_id = request.data.get('form_id')
        date_str = request.data.get('date')
        records = request.data.get('records', [])
        
        if not all([form_id, date_str, records]):
            return Response({'detail': 'Missing data.'}, status=400)
            
        teacher = request.user.teacher_profile
        # Obtain context from the FormAssignment record
        # Note: form_id from request is actually the FormAssignmentToTeacher ID
        form_assign = get_object_or_404(FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True)
        active_term = form_assign.term
        active_year = active_term.year
        
        # 2. Resolve Calendar Day
        day_obj, _ = SchoolCalendarDay.objects.get_or_create(
            term=active_term,
            date=date_str,
            defaults={'day_status': SchoolCalendarDay.DayStatus.OPEN}
        )
        
        # 3. Resolve Session
        session, _ = ClassAttendanceSession.objects.get_or_create(
            form_assignment=form_assign,
            calendar_day=day_obj,
            term=active_term,
            defaults={'marked_by': teacher}
        )
        
        # 4. Save Records
        updated = 0
        for rec in records:
            student_id = rec.get('student_id')
            status_val = rec.get('status')
            
            # Skip records with no status (Not Marked)
            if not status_val:
                continue
            
            enrollment = StudentEnrollment.objects.filter(student_id=student_id, is_current=True).first()
            if not enrollment: continue
            
            # Record saving logic (get_or_create then update)
            record, created = StudentAttendanceRecord.objects.get_or_create(
                session=session,
                student_id=student_id,
                defaults={
                    'enrollment': enrollment,
                    'attendance_status': status_val,
                    'marked_by': teacher
                }
            )
            if not created:
                record.attendance_status = status_val
                record.marked_by = teacher
                record.save()
            updated += 1
            
        session.is_submitted = True
        session.save()
        
        return Response({'success': True, 'updated_count': updated})

class TeacherRemarksSubmitView(APIView):
    """
    POST /api/teacher/submit-remarks/
    Handles saving conduct and remarks.
    Body: { remarks: [{ remark_id: X, remark: '...', conduct: '...' }] }
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        remarks_data = request.data.get('remarks', [])
        
        updated = 0
        for item in remarks_data:
            remark_id = item.get('remark_id')
            try:
                # Ensure teacher owns this remark through form assignment
                remark_obj = ClassTeacherRemark.objects.get(pk=remark_id, form_assignment__teacher=request.user.teacher_profile)
                remark_obj.remark = item.get('remark', '')
                remark_obj.conduct_rating = item.get('conduct', '')
                remark_obj.interest = item.get('interest', '')
                remark_obj.save()
                updated += 1
            except ClassTeacherRemark.DoesNotExist:
                continue
                
        return Response({'success': True, 'updated_count': updated})

class TeacherAttendanceRegisterView(APIView):
    """
    GET /api/teacher/attendance-register/?form_id=X
    Returns the full weekly/term register context for a form.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        form_id = request.query_params.get('form_id')
        if not form_id:
            return Response({'detail': 'form_id is required.'}, status=400)
            
        teacher = request.user.teacher_profile
        form_assign = get_object_or_404(FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True)
        
        # Build the complex context used by the legacy template
        context = build_class_attendance_context(form_assign)
        
        # Prepare the data for JSON serialization
        serialized_panels = []
        for panel in context['week_panels']:
            serialized_rows = []
            for row in panel['student_rows']:
                serialized_rows.append({
                    'student_id': row['student'].id,
                    'student_name': row['student_name'],
                    'student_initials': row['student_initials'],
                    'admission_number': row['admission_number'],
                    'day_cells': [
                        {
                            'calendar_day_id': cell['calendar_day'].id,
                            'status': cell['status'],
                            'status_code': cell['status_code'],
                            'status_label': cell['status_label'],
                            'status_tone': cell['status_tone'],
                            'is_editable': cell['is_editable'],
                            'is_open': cell['is_open'],
                            'is_holiday': cell['is_holiday'],
                            'is_closed': cell['is_closed'],
                            'is_future': cell['is_future'],
                        }
                        for cell in row['day_cells']
                    ],
                    'closing_value': row['closing_value']
                })
            
            serialized_panels.append({
                'week_number': panel['week_number'],
                'label': panel['label'],
                'range_label': panel['range_label'],
                'is_selected': panel['is_selected'],
                'editable_day_count': panel['editable_day_count'],
                'days': [
                    {
                        'id': d['id'],
                        'date': d['date'],
                        'weekday_code': d['weekday_code'],
                        'is_open': d['is_open'],
                        'label': d['label']
                    }
                    for d in panel['days']
                ],
                'student_rows': serialized_rows,
                'summary': panel['summary']
            })

        return Response({
            'form_name': context['form'].name,
            'term_label': context['term_label'],
            'academic_year_label': context['academic_year_label'],
            'student_count': context['student_count'],
            'week_panels': serialized_panels,
            'attendance_choices': context['attendance_choices'],
            'term_summary': context['term_summary'],
            'class_enrollment': context['class_enrollment']
        })

class TeacherBulkAttendanceView(APIView):
    """
    POST /api/teacher/bulk-attendance/
    Bulk marks students as PRESENT for selected days.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        form_id = request.data.get('form_id')
        student_ids = request.data.get('student_ids', [])
        calendar_day_ids = request.data.get('calendar_day_ids', [])

        if not all([form_id, student_ids, calendar_day_ids]):
            return Response({'detail': 'Missing form_id, student_ids, or day_ids.'}, status=400)

        teacher = request.user.teacher_profile
        form_assign = get_object_or_404(FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True)

        try:
            from django.core.exceptions import ValidationError
            result = bulk_mark_present(form_assign, teacher, student_ids, calendar_day_ids)
            return Response({'success': True, **result})
        except ValidationError as e:
            return Response({'detail': str(e)}, status=400)

class TeacherProfileView(APIView):
    """
    GET /api/teacher/profile/
    Returns detailed profile info for the logged-in teacher.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != 'TEACHER':
            return Response({'detail': 'Teacher access only.'}, status=403)
            
        profile = request.user.teacher_profile
        
        data = {
            'email': request.user.email,
            'first_name': request.user.first_name,
            'last_name': request.user.last_name,
            'employee_id': profile.employee_id,
            'department': str(profile.department),
            'qualification': profile.get_qualification_display(),
            'specialization': profile.get_specialization_display(),
            'phone_number': profile.phone_number,
            'address': profile.address,
            'hire_date': profile.hire_date,
            'account_provider': profile.account_provider_name,
            'account_number': profile.account_number,
        }
        return Response(data)

class TeacherAuditLogView(APIView):
    """
    GET /api/teacher/audit-log/
    Returns audit history for the logged-in teacher.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != 'TEACHER':
            return Response({'detail': 'Teacher access only.'}, status=403)
            
        logs = GradeAuditLog.objects.filter(
            teacher=request.user.teacher_profile
        ).select_related(
            'grade_result__student__user',
            'assignment__subject',
            'term'
        ).order_by('-changed_at')[:100] # Limit to last 100 for performance
        
        data = [
            {
                'id': log.id,
                'changed_at': log.changed_at,
                'student_name': log.grade_result.student.user.get_full_name(),
                'subject': log.assignment.subject.name,
                'field': log.field_name,
                'old_value': log.old_value,
                'new_value': log.new_value,
                'ip': log.ip_address,
            } for log in logs
        ]
        return Response({'logs': data, 'total_count': logs.count()})

class TeacherPasswordChangeView(APIView):
    """
    POST /api/teacher/change-password/
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        old_password = request.data.get('old_password')
        new_password = request.data.get('new_password')
        
        if not user.check_password(old_password):
            return Response({'detail': 'Incorrect old password.'}, status=400)
            
        if len(new_password) < 8:
            return Response({'detail': 'Password too short (min 8).'}, status=400)
            
        user.set_password(new_password)
        user.save()
        update_session_auth_hash(request, user)
        
        return Response({'success': True})
class AdminGradingCriteriaView(APIView):
    """
    Administrative API for managing grading schemes.
    Allows creating, listing, and activating criteria.
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        criteria = GradingCriteria.objects.all()
        data = [
            {
                'id': c.id,
                'name': c.name,
                'test_1_max': float(c.test_1_max),
                'test_2_max': float(c.test_2_max),
                'group_work_max': float(c.group_work_max),
                'project_work_max': float(c.project_work_max),
                'exam_max': float(c.exam_max),
                'ca_weightage': float(c.ca_weightage),
                'exam_weightage': float(c.exam_weightage),
                'is_active': c.is_active,
                'created_at': c.created_at
            }
            for c in criteria
        ]
        return Response({'criteria': data})

    def post(self, request):
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        data = request.data
        try:
            criteria = GradingCriteria.objects.create(
                name=data.get('name'),
                test_1_max=data.get('test_1_max', 15.0),
                test_2_max=data.get('test_2_max', 15.0),
                group_work_max=data.get('group_work_max', 15.0),
                project_work_max=data.get('project_work_max', 15.0),
                exam_max=data.get('exam_max', 100.0),
                ca_weightage=data.get('ca_weightage', 50.0),
                exam_weightage=data.get('exam_weightage', 50.0),
                is_active=data.get('is_active', False)
            )
            return Response({'success': True, 'id': criteria.id})
        except Exception as e:
            return Response({'detail': str(e)}, status=400)

    def patch(self, request):
        """Used to activate or link criteria."""
        if request.user.role != 'ADMIN':
            return Response({'detail': 'Only admins can manage grading criteria.'}, status=403)
            
        criteria_id = request.data.get('criteria_id')
        action = request.data.get('action') # 'activate' or 'link_term'
        
        if action == 'activate':
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            criteria.is_active = True
            criteria.save() # Trigger single-active logic
            return Response({'success': True})
        
        if action == 'link_term':
            term_id = request.data.get('term_id')
            term = get_object_or_404(AcademicTerm, pk=term_id)
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id) if criteria_id else None
            term.grading_criteria = criteria
            term.save()
            return Response({'success': True})
            
        return Response({'detail': 'Invalid action'}, status=400)
