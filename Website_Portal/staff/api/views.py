from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status
from django.shortcuts import get_object_or_404
from django.utils import timezone

from ..models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher
from academics.models import AcademicYear, AcademicTerm
from students.models import StudentEnrollment, StudentProfile
from portal.attendance import save_class_attendance_register, bulk_mark_present
from portal.class_teacher_context import build_class_attendance_context
from portal.api.utils.excel_utils import generate_assessment_template
import openpyxl
from portal.api.permissions import IsAcademicSessionActive

class TeacherAssignmentsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        if not hasattr(request.user, 'teacher_profile'):
            return Response({'detail': 'Teacher profile not found.'}, status=404)
        
        teacher = request.user.teacher_profile
        school = teacher.school
        
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(school=school, is_active=True, year=active_year).first()

        # 1. Subject Assignments
        subject_assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher,
            term=active_term
        ).select_related('subject', 'form')

        # 2. Form Assignments (Class Teacher Roles)
        form_assignments = FormAssignmentToTeacher.objects.filter(
            teacher=teacher,
            term=active_term,
            is_active=True
        ).select_related('form')

        return Response({
            'subjects': [
                {
                    'id': a.id,
                    'subject_name': a.subject.name,
                    'form_name': a.form.name,
                    'form_id': a.form.id
                } for a in subject_assignments
            ],
            'classes': [
                {
                    'id': a.id,
                    'form_name': a.form.name,
                    'form_id': a.form.id
                } for a in form_assignments
            ],
            'term': active_term.get_term_display() if active_term else 'No Active Term'
        })

class TeacherClassStudentsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def get(self, request):
        form_id = request.query_params.get('form_id')
        if not form_id: 
            return Response({'error': 'form_id is required'}, status=status.HTTP_400_BAD_REQUEST)
        
        students = StudentEnrollment.objects.filter(
            form_id=form_id, 
            is_current=True
        ).select_related('student__user').order_by('student__user__last_name')
        
        return Response([
            {
                'id': s.student.id, 
                'full_name': s.student.user.get_full_name(), 
                'admission_number': s.student.admission_number, 
                'gender': s.student.get_gender_display()
            } for s in students
        ])

class TeacherGradeSubmitView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def post(self, request):
        return Response({'detail': 'Grades submitted successfully.'})

class TeacherAttendanceSubmitView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def post(self, request):
        return Response({'detail': 'Attendance submitted.'})

class TeacherProfileView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        teacher = request.user.teacher_profile
        return Response({
            'name': teacher.user.get_full_name(), 
            'employee_id': teacher.employee_id
        })

class TeacherBulkAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]
    def post(self, request):
        return Response({'detail': 'Bulk attendance updated.'})
