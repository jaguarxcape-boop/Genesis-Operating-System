from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from django.shortcuts import get_object_or_404
from django.db.models import Avg
from django.utils import timezone

from ..models import (
    StudentProfile, StudentEnrollment
)
from academics.models import (
    AcademicYear, AcademicTerm, 
    ClassTeacherRemark, GradeResult
)
from staff.models import SubjectAssignment, FormAssignment
from attendance.models import (
    StudentAttendanceRecord,
    SchoolCalendarDay,
    get_student_attendance_counts,
    compute_attendance_percentage,
)
# from finance.models import StudentLedgerAccount (Finance module disabled)
from portal.utils.clearance import get_student_clearance
from portal.api.api_serializers import StudentProfileSummarySerializer
from portal.api.permissions import IsAcademicSessionActive, HasSubscriptionFeature

class StudentProfileView(APIView):
    """
    Consolidated view for fetching the student's full institutional profile.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not hasattr(user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=404)
        student = user.student_profile
        school = student.school

        # 1. Resolve Institutional Context
        active_year = AcademicYear.objects.filter(school=school, is_active=True).order_by('-updated_at', '-pk').first()
        active_term = AcademicTerm.objects.filter(school=school, is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None
        
        # 2. Resolve Enrollment
        current_enrollment = student.enrollments.select_related('academic_year', 'form', 'department').filter(academic_year=active_year).first()
        if not current_enrollment:
             current_enrollment = student.enrollments.select_related('academic_year', 'form', 'department').order_by('-is_current', '-updated_at').first()

        # 3. Resolve Form Teacher
        form_teacher_data = None
        if current_enrollment and active_term:
            teacher_assignment = FormAssignment.objects.select_related('teacher__user').filter(
                form=current_enrollment.form,
                term=active_term,
                is_active=True
            ).first()
            if teacher_assignment:
                teacher = teacher_assignment.teacher
                form_teacher_data = {
                    'name': teacher.user.get_full_name(),
                    'email': teacher.user.email,
                    'phone': getattr(teacher, 'phone_number', 'N/A'),
                    'avatar': teacher.profile_picture.url if teacher.profile_picture else None
                }

        # 4. Resolve Current Remark
        current_remark = None
        if active_term:
            remark_obj = ClassTeacherRemark.objects.filter(student=student, term=active_term).first()
            if remark_obj:
                current_remark = remark_obj.remark

        # 5. Enrollment History
        enrollment_history = []
        all_enrollments = student.enrollments.select_related('academic_year', 'form', 'department').order_by('-academic_year__year', '-is_current')
        for enr in all_enrollments:
            enrollment_history.append({
                'year': enr.academic_year.year if enr.academic_year else 'N/A',
                'form': enr.form.name if enr.form else 'N/A',
                'department': enr.department.name if enr.department else 'N/A',
                'status': 'Current' if enr.is_current else 'Previous'
            })

        # 6. Attendance Calculation (canonical: current records only, attended / open days)
        attendance_summary = None
        if active_term and current_enrollment:
            counts = get_student_attendance_counts(student, active_term)
            rate = compute_attendance_percentage(counts['attended_days'], counts['open_days'])
            attendance_summary = {
                'present': counts['present'],
                'absent': counts['absent'],
                'late': counts['late'],
                'rate': round(rate, 1),
                'total_possible': counts['open_days'],
            }

        return Response({
            'student': {
                'id': student.id,
                'admission_number': student.admission_number,
                'full_name': user.get_full_name(),
                'username': user.username,
                'username_handle': user.username_handle,
                'email': user.email,
                'admission_date': student.admission_date,
                'gender': student.get_gender_display(),
                'profile_picture': student.profile_picture.url if student.profile_picture else None,
                'nationality': student.get_nationality_display() if hasattr(student, 'get_nationality_display') else 'N/A',
                'religion': student.get_religion_display() if hasattr(student, 'get_religion_display') else 'N/A',
                'residential_address': student.residential_address,
                'guardian_name': student.guardian_name,
                'guardian_phone': student.guardian_phone,
                'guardian_email': student.guardian_email,
                'is_guardian_email_verified': getattr(student, 'is_guardian_email_verified', False),
                'guardian_email_verified_at': student.guardian_email_verified_at,
            },
            'active_year': getattr(active_year, 'year', None),
            'active_term': getattr(active_term, 'term', None),
            'current_enrollment': {
                'form': current_enrollment.form.name if current_enrollment and current_enrollment.form else None,
                'department': current_enrollment.department.name if current_enrollment and current_enrollment.department else None,
            } if current_enrollment else None,
            'form_teacher': form_teacher_data,
            'current_remark': current_remark,
            'enrollment_history': enrollment_history,
            'attendance_summary': attendance_summary,
        })

    def patch(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=status.HTTP_404_NOT_FOUND)
        
        student = user.student_profile
        
        if 'guardian_email' in request.data:
            from django.core.validators import validate_email
            from django.core.exceptions import ValidationError
            email = request.data['guardian_email']
            if email:
                email = email.strip().lower()
                try:
                    validate_email(email)
                except ValidationError:
                    return Response({"detail": "Invalid email format."}, status=status.HTTP_400_BAD_REQUEST)
            else:
                email = None
            
            if student.guardian_email != email:
                student.guardian_email = email
                student.is_guardian_email_verified = False
                student.guardian_email_verified_at = None
                student.guardian_email_otp = None
                student.guardian_email_token = None
                student.guardian_email_otp_expires_at = None
                student.save(update_fields=[
                    'guardian_email',
                    'is_guardian_email_verified',
                    'guardian_email_verified_at',
                    'guardian_email_otp',
                    'guardian_email_token',
                    'guardian_email_otp_expires_at',
                    'updated_at'
                ])
            return Response({
                "detail": "Profile updated successfully.",
                "guardian_email": student.guardian_email,
                "is_guardian_email_verified": student.is_guardian_email_verified
            })
            
        return Response({"detail": "No valid fields provided for update."}, status=status.HTTP_400_BAD_REQUEST)

class StudentAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def get(self, request):
        if not hasattr(request.user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=status.HTTP_404_NOT_FOUND)
        student = request.user.student_profile
        records = StudentAttendanceRecord.objects.filter(student=student, is_current=True).select_related('session__calendar_day', 'session__term').order_by('-session__calendar_day__date')
        
        attendance = [
            {
                'date': r.session.calendar_day.date if r.session and r.session.calendar_day else None,
                'status': r.get_attendance_status_display(),
                'term': r.session.term.get_term_display() if r.session and r.session.term else 'N/A'
            }
            for r in records
        ]
        return Response({'attendance': attendance})

class StudentSubjectsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def get(self, request):
        if not hasattr(request.user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=status.HTTP_404_NOT_FOUND)
        student = request.user.student_profile
        enrollment = student.enrollments.filter(is_current=True).first()
        if not enrollment:
            return Response({'subjects': []})
            
        active_term = AcademicTerm.objects.filter(school=student.school, is_active=True).first()
        assignments = SubjectAssignment.objects.filter(form=enrollment.form, term=active_term).select_related('subject', 'teacher__user')
        
        subjects = []
        for a in assignments:
            subjects.append({
                'id': a.subject.id,
                'name': a.subject.name,
                'teacher': a.teacher.user.get_full_name() if a.teacher else 'Not Assigned',
                'category': a.subject.get_category_display()
            })
        return Response({
            'subjects': subjects,
            'form': enrollment.form.name if enrollment.form else 'N/A',
            'term': active_term.get_term_display() if active_term else 'N/A'
        })

class StudentResultsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def get(self, request):
        from django.db.models import Count, Q
        if not hasattr(request.user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=status.HTTP_404_NOT_FOUND)
        student = request.user.student_profile
        
        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance['cleared']:
            return Response({
                'years': [], 
                'withheld': True, 
                'withholding_type': clearance['type'],
                'message': clearance['message'],
                'balance': clearance.get('balance')
            }, status=403)

        # Get all grade records for this student, grouped by term
        all_grades = GradeResult.objects.filter(
            student=student,
            term__results_released=True
        ).select_related('term__year', 'subject').order_by('-term__year__year', '-term__id', 'subject__name')
        
        # Industry Standard: Only show terms with at least one COMPLETE grade result
        complete_grades = all_grades.filter(entry_status__in=GradeResult.RELEASED_STATUSES)
        
        if not complete_grades.exists():
            # Fallback: If no complete grades exist, show terms with any grades (data entry in progress)
            displayable_grades = all_grades
        else:
            displayable_grades = complete_grades
        
        years_dict = {}
        for g in displayable_grades:
            year_val = g.term.year.year if g.term and g.term.year else "Other"
            if year_val not in years_dict:
                years_dict[year_val] = {'year': year_val, 'terms': {}}
            
            term_id = g.term.id
            if term_id not in years_dict[year_val]['terms']:
                years_dict[year_val]['terms'][term_id] = {
                    'term_id': term_id, 
                    'term_name': g.term.get_term_display(),
                    'year_label': year_val,
                    'results': [],
                    'completion_status': 'ongoing' if g.term.is_active else 'complete'
                }
            
            years_dict[year_val]['terms'][term_id]['results'].append({
                'subject': g.subject.name, 
                'total': float(g.total_score) if g.total_score else None, 
                'grade': g.grade_letter
            })
            
        # Convert dictionary structure to sorted lists for predictable frontend rendering
        formatted_years = []
        for y_val in sorted(years_dict.keys(), reverse=True):
            y_data = years_dict[y_val]
            # Sort terms within the year by ID (chronological)
            sorted_terms = [y_data['terms'][t_id] for t_id in sorted(y_data['terms'].keys())]
            formatted_years.append({
                'year': y_val,
                'terms': sorted_terms
            })
            
        # Calculate Institutional Stats
        total_subjects = displayable_grades.values('subject').distinct().count()
        years_count = displayable_grades.values('term__year').distinct().count()
        terms_count = displayable_grades.values('term').distinct().count()
            
        return Response({
            'years': formatted_years,
            'summary': {
                'total_subjects': total_subjects,
                'years_on_record': years_count,
                'terms_completed': terms_count
            }
        })

class StudentRemarksView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def get(self, request):
        if not hasattr(request.user, 'student_profile'):
            return Response({'detail': 'No student profile found.'}, status=status.HTTP_404_NOT_FOUND)
        student = request.user.student_profile
        remarks = ClassTeacherRemark.objects.filter(student=student).select_related('term__year', 'form_assignment__teacher__user').order_by('-term__year__year', '-term__id')
        return Response({'remarks': [
            {
                'term': r.term.get_term_display(), 'year': r.term.year.year,
                'remark': r.remark, 'conduct': r.conduct_rating,
                'teacher': r.form_assignment.teacher.user.get_full_name() if r.form_assignment else 'System'
            } for r in remarks
        ]})
class AdminClearanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not (
            request.user.role == 'ADMIN'
            or request.user.is_superuser
            or request.user.has_perm('finance.manage_student_accounts')
        ):
            return Response({'detail': 'Forbidden'}, status=403)
        
        school = request.user.school
        students = StudentProfile.objects.filter(school=school, is_active=True).select_related('user', 'form')
        
        data = []
        for s in students:
            balance = 0.0
            data.append({
                'id': s.id,
                'name': s.user.get_full_name(),
                'admission_number': s.admission_number,
                'form': s.form.name if s.form else 'N/A',
                'balance': str(balance),
                'manual_block': s.manual_results_block,
                'withholding_message': s.withholding_message
            })
        
        return Response({'students': data})

class AdminClearanceToggleView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not (
            request.user.role == 'ADMIN'
            or request.user.is_superuser
            or request.user.has_perm('finance.manage_student_accounts')
        ):
            return Response({'detail': 'Forbidden'}, status=403)
        
        student_id = request.data.get('student_id')
        manual_block = request.data.get('manual_block')
        message = request.data.get('message', '')
        
        student = get_object_or_404(StudentProfile, id=student_id, school=request.user.school)
        student.manual_results_block = manual_block
        student.withholding_message = message
        student.save()
        
        return Response({'success': True})


class StudentAnalyticsView(APIView):
    """
    GET /api/student/analytics/
    Returns personalized exam analytics, Best-6 stanine aggregate,
    placement readiness tier, core gatekeeper benchmarks, and AI coach recommendations.
    Enforces student identity isolation and financial clearance check.
    """
    permission_classes = [IsAuthenticated, IsAcademicSessionActive, HasSubscriptionFeature('ai_exam_coach')]

    def get(self, request):
        user = request.user
        student = None
        
        if getattr(user, 'role', '') == 'STUDENT':
            if not hasattr(user, 'student_profile'):
                return Response({'detail': 'No student profile found.'}, status=404)
            student = user.student_profile
        elif getattr(user, 'role', '') == 'PARENT':
            from ..models import StudentProfile
            parent_email = (getattr(user, 'email', '') or '').strip()
            student = (
                StudentProfile.objects.filter(guardian_email__iexact=parent_email).first()
                if parent_email
                else None
            )
            if not student:
                return Response({'detail': 'No student profile linked to this guardian account.'}, status=404)
        elif getattr(user, 'role', '') in ('ADMIN', 'STAFF'):
            student_id = request.query_params.get('student_id')
            if not student_id:
                return Response({'detail': 'student_id parameter required for administrative access.'}, status=400)
            try:
                student_id = int(student_id)
            except (TypeError, ValueError):
                return Response({'detail': 'Invalid student_id parameter.'}, status=400)
            # Security: administrative lookups must stay within the caller's tenant.
            student_qs = StudentProfile.objects.all()
            if getattr(user, 'school_id', None):
                student_qs = student_qs.filter(school_id=user.school_id)
            student = get_object_or_404(student_qs, id=student_id)
        else:
            return Response({'detail': 'Unauthorized role for analytics access.'}, status=403)

        # 1. Financial Clearance Check
        clearance = get_student_clearance(student)
        if not clearance['cleared']:
            withholding_msg = clearance['message']
            if clearance['type'] == 'FINANCIAL':
                withholding_msg = "Your diagnostic analytics are withheld due to outstanding fee arrears. Please settle your account to access your examination insights."
            return Response({
                'withheld': True,
                'withholding_type': clearance['type'],
                'message': withholding_msg,
                'balance': clearance.get('balance')
            }, status=403)

        # 2. Compute calculated analytics. Generate the AI coach only when explicitly requested.
        from exams.services import compute_student_exam_analytics
        include_ai = request.query_params.get('include_ai') == '1'
        analytics_data = compute_student_exam_analytics(student, include_ai_coach=include_ai)
        return Response(analytics_data)

