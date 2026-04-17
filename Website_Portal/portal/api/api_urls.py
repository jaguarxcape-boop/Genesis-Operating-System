"""
REST API URL Configuration
All /api/ endpoints are registered here.

Base path: /api/
"""
from django.urls import path
from .api_views import (
    MeView, LogoutView, DashboardView,
    StudentSubjectsView, StudentGradesView, StudentResultsView, StudentAttendanceView, StudentRemarksView, StudentProfileView,
    StudentReportCardView,
    TeacherAssignmentsView, TeacherClassStudentsView, TeacherGradeSubmitView, TeacherAttendanceSubmitView, TeacherRemarksSubmitView,
    TeacherProfileView, TeacherAssignmentDetailView, TeacherAuditLogView, TeacherPasswordChangeView,
    TeacherAttendanceRegisterView, TeacherBulkAttendanceView,
    AdminGradingCriteriaView
)

urlpatterns = [
    # --- Auth ---
    # GET  /api/auth/me/      → Returns logged-in user profile + role details
    # POST /api/auth/logout/  → Invalidates the refresh token
    path('auth/me/', MeView.as_view(), name='api_me'),
    path('auth/logout/', LogoutView.as_view(), name='api_logout'),
            
    # --- Dashboard ---
    # GET  /api/dashboard/    → Returns dashboard data based on user role (STUDENT/TEACHER/ADMIN)
    path('dashboard/', DashboardView.as_view(), name='api_dashboard'),
    
    # --- Student Profile ---
    path('profile/', StudentProfileView.as_view(), name='api_student_profile'),
    path('student/profile/', StudentProfileView.as_view(), name='api_student_profile_alias'),
    
    # --- Student Features ---
    path('subjects/', StudentSubjectsView.as_view(), name='api_student_subjects'),
    path('grades/', StudentGradesView.as_view(), name='api_student_grades'),
    path('results/', StudentResultsView.as_view(), name='api_student_results'),
    path('attendance/', StudentAttendanceView.as_view(), name='api_student_attendance'),
    path('remarks/', StudentRemarksView.as_view(), name='api_student_remarks'),
    path('student/report-card/', StudentReportCardView.as_view(), name='api_student_report_card_active'),
    path('student/report-card/<int:term_id>/', StudentReportCardView.as_view(), name='api_student_report_card'),

    # --- Teacher Features ---
    path('teacher/assignments/', TeacherAssignmentsView.as_view(), name='api_teacher_assignments'),
    path('teacher/class-students/', TeacherClassStudentsView.as_view(), name='api_teacher_class_students'),
    path('teacher/submit-grades/', TeacherGradeSubmitView.as_view(), name='api_teacher_submit_grades'),
    path('teacher/submit-attendance/', TeacherAttendanceSubmitView.as_view(), name='api_teacher_submit_attendance'),
    path('teacher/submit-remarks/', TeacherRemarksSubmitView.as_view(), name='api_teacher_submit_remarks'),
    path('teacher/profile/', TeacherProfileView.as_view(), name='api_teacher_profile'),
    path('teacher/assignment-detail/<int:assignment_id>/', TeacherAssignmentDetailView.as_view(), name='api_teacher_assignment_detail'),
    path('teacher/audit-log/', TeacherAuditLogView.as_view(), name='api_teacher_audit_log'),
    path('teacher/change-password/', TeacherPasswordChangeView.as_view(), name='api_teacher_change_password'),
    path('teacher/attendance-register/', TeacherAttendanceRegisterView.as_view(), name='api_teacher_attendance_register'),
    path('teacher/bulk-attendance/', TeacherBulkAttendanceView.as_view(), name='api_teacher_bulk_attendance'),

    # --- Admin Settings ---
    path('admin/grading-criteria/', AdminGradingCriteriaView.as_view(), name='api_admin_grading_criteria'),
]
