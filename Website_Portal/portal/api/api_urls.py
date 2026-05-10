"""
REST API URL Configuration
All /api/ endpoints are registered here.

Base path: /api/
"""
from django.urls import path
from .api_views import (
    HealthCheckView, MeView, LogoutView, PasswordChangeView, DashboardView,
    AdminGradingCriteriaView
)
from students.api.views import (
    StudentProfileView, StudentAttendanceView, StudentSubjectsView,
    StudentGradesView, StudentResultsView, StudentRemarksView,
    AdminClearanceView, AdminClearanceToggleView
)
# Re-importing everything else from api_views for stability
from .api_views import (
    StudentReportCardView,
    TeacherAssignmentsView, TeacherClassStudentsView, TeacherClassAnalyticsView,
    TeacherGradeSubmitView, TeacherAttendanceSubmitView, TeacherRemarksSubmitView,
    TeacherProfileView, TeacherAssignmentDetailView, TeacherAuditLogView, TeacherPasswordChangeView,
    TeacherAttendanceRegisterView, TeacherBulkAttendanceView,
    TeacherClassExcelExportView, TeacherClassExcelImportView
)

urlpatterns = [
    # --- System Vitals ---
    path('health/', HealthCheckView.as_view(), name='api_health_check'),

    # --- Auth ---
    # GET  /api/auth/me/      → Returns logged-in user profile + role details
    # POST /api/auth/logout/  → Invalidates the refresh token
    path('auth/me/', MeView.as_view(), name='api_me'),
    path('auth/logout/', LogoutView.as_view(), name='api_logout'),
    path('auth/password/', PasswordChangeView.as_view(), name='api_password_change'),
            
    # --- Dashboard ---
    # GET  /api/dashboard/    → Returns dashboard data based on user role (STUDENT/TEACHER/ADMIN)
    path('dashboard/', DashboardView.as_view(), name='api_dashboard'),
    
    # --- Student Profile ---
    path('profile/', StudentProfileView.as_view(), name='api_student_profile'),
    path('student/profile/', StudentProfileView.as_view(), name='api_student_profile_alias'),
    
    # --- Student Features ---
    path('student/subjects/', StudentSubjectsView.as_view(), name='api_student_subjects'),
    path('student/grades/', StudentGradesView.as_view(), name='api_student_grades'),
    path('student/results/', StudentResultsView.as_view(), name='api_student_results'),
    path('student/attendance/', StudentAttendanceView.as_view(), name='api_student_attendance'),
    path('student/remarks/', StudentRemarksView.as_view(), name='api_student_remarks'),
    path('student/report-card/', StudentReportCardView.as_view(), name='api_student_report_card_active'),
    path('student/report-card/<int:term_id>/', StudentReportCardView.as_view(), name='api_student_report_card'),

    # --- Teacher Features ---
    path('teacher/assignments/', TeacherAssignmentsView.as_view(), name='api_teacher_assignments'),
    path('teacher/class-students/', TeacherClassStudentsView.as_view(), name='api_teacher_class_students'),
    path('teacher/class-analytics/', TeacherClassAnalyticsView.as_view(), name='api_teacher_class_analytics'),
    path('teacher/submit-grades/', TeacherGradeSubmitView.as_view(), name='api_teacher_submit_grades'),
    path('teacher/submit-attendance/', TeacherAttendanceSubmitView.as_view(), name='api_teacher_submit_attendance'),
    path('teacher/submit-remarks/', TeacherRemarksSubmitView.as_view(), name='api_teacher_submit_remarks'),
    path('teacher/profile/', TeacherProfileView.as_view(), name='api_teacher_profile'),
    path('teacher/assignment-detail/<int:assignment_id>/', TeacherAssignmentDetailView.as_view(), name='api_teacher_assignment_detail'),
    path('teacher/audit-log/', TeacherAuditLogView.as_view(), name='api_teacher_audit_log'),
    path('teacher/change-password/', TeacherPasswordChangeView.as_view(), name='api_teacher_change_password'),
    path('teacher/attendance-register/', TeacherAttendanceRegisterView.as_view(), name='api_teacher_attendance_register'),
    path('teacher/bulk-attendance/', TeacherBulkAttendanceView.as_view(), name='api_teacher_bulk_attendance'),
    path('teacher/class-students/export/', TeacherClassExcelExportView.as_view(), name='api_teacher_class_export'),
    path('teacher/class-students/import/', TeacherClassExcelImportView.as_view(), name='api_teacher_class_import'),

    # --- Admin Settings ---
    path('admin/grading-criteria/', AdminGradingCriteriaView.as_view(), name='api_admin_grading_criteria'),
    path('admin/clearance/', AdminClearanceView.as_view(), name='api_admin_clearance'),
    path('admin/clearance/toggle/', AdminClearanceToggleView.as_view(), name='api_admin_clearance_toggle'),
]
