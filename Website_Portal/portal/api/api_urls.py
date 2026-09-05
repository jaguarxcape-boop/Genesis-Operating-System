"""
REST API URL Configuration
All /api/ endpoints are registered here.

Base path: /api/
"""

from django.urls import path
from .api_views import (
    HealthCheckView,
    MeView,
    LogoutView,
    PasswordChangeView,
    DashboardView, 
    AdminGradingCriteriaView,
    DisabledView,
)

from .ai_views import AIGenerateRemarksView

from .admin_views import (
    AdminReportCardTemplatesView,
    AdminReportCardTemplatePreviewView,
    AdminSetReportCardTemplateView,
    AdminSecurityLogsView,
    AdminAssignmentDeficitMonitorView,
    AdminOversightDashboardView,
    AdminIncompleteGradesMonitorView,
    AdminCommunicationSettingsView,
    AdminDispatchAttendanceSMSView,
    AdminAttendanceReviewView,
    AdminAttendanceOverrideView,
)

from students.api.views import (
    StudentProfileView,
    StudentAttendanceView,
    StudentSubjectsView,
    StudentResultsView,
    StudentRemarksView,
    StudentAnalyticsView,
    AdminClearanceView,
    AdminClearanceToggleView,
)
from students.api.guardian_verification_views import (
    RequestGuardianEmailVerificationView,
    VerifyGuardianEmailOTPView,
    PublicVerifyGuardianEmailView,
)

# Re-importing everything else from api_views for stability
from .api_views import (
    StudentReportCardView,
    TeacherAssignmentsView,
    TeacherClassStudentsView,
    TeacherClassAnalyticsView,
    TeacherClassAnalyticsAIView,
    TeacherGradeSubmitView,
    TeacherAttendanceSubmitView,
    TeacherRemarksSubmitView,
    StaffProfileView,
    TeacherAssignmentDetailView,
    TeacherAuditLogView,
    TeacherPasswordChangeView,
    TeacherAttendanceRegisterView,
    TeacherBulkAttendanceView,
    TeacherClassExcelExportView,
    TeacherClassExcelImportView,
    TeacherChunkedImportView,
)
from .teacher_views import TeacherAttendanceNotifyView
from .vision_views import VisionExtractionView

urlpatterns = [
    # --- AI Vision ---
    path("vision/extract-data/", VisionExtractionView.as_view(), name="api_vision_extract"),
    # --- System Vitals ---
    path("health/", HealthCheckView.as_view(), name="api_health_check"),
    # --- Auth ---
    # GET  /api/auth/me/      → Returns logged-in user profile + role details
    # POST /api/auth/logout/  → Invalidates the refresh token
    path("auth/me/", MeView.as_view(), name="api_me"),
    path("auth/logout/", LogoutView.as_view(), name="api_logout"),
    path("auth/password/", PasswordChangeView.as_view(), name="api_password_change"),
    # --- Dashboard ---
    # GET  /api/dashboard/    → Returns dashboard data based on user role (STUDENT/TEACHER/ADMIN)
    path("dashboard/", DashboardView.as_view(), name="api_dashboard"),
    # --- Student Profile ---
    path("profile/", StudentProfileView.as_view(), name="api_student_profile"),
    path(
        "student/profile/",
        StudentProfileView.as_view(),
        name="api_student_profile_alias",
    ),
    path(
        "student/guardian-email/request-verification/",
        RequestGuardianEmailVerificationView.as_view(),
        name="api_student_guardian_email_request_verification",
    ),
    path(
        "student/guardian-email/verify-otp/",
        VerifyGuardianEmailOTPView.as_view(),
        name="api_student_guardian_email_verify_otp",
    ),
    path(
        "public/verify-guardian-email/",
        PublicVerifyGuardianEmailView.as_view(),
        name="api_public_verify_guardian_email",
    ),
    # --- Student Features ---
    path(
        "student/subjects/", StudentSubjectsView.as_view(), name="api_student_subjects"
    ),
    path("student/results/", StudentResultsView.as_view(), name="api_student_results"),
    path(
        "student/attendance/",
        StudentAttendanceView.as_view(),
        name="api_student_attendance",
    ),
    path("student/remarks/", StudentRemarksView.as_view(), name="api_student_remarks"),
    path(
        "student/analytics/",
        StudentAnalyticsView.as_view(),
        name="api_student_analytics",
    ),
    path(
        "student/report-card/",
        StudentReportCardView.as_view(),
        name="api_student_report_card_active",
    ),
    path(
        "student/report-card/<int:term_id>/",
        StudentReportCardView.as_view(),
        name="api_student_report_card",
    ),
    # --- Teacher Features ---
    path(
        "staff/assignments/",
        TeacherAssignmentsView.as_view(),
        name="api_teacher_assignments",
    ),
    path(
        "staff/class-students/",
        TeacherClassStudentsView.as_view(),
        name="api_teacher_class_students",
    ),
    path(
        "staff/class-analytics/",
        TeacherClassAnalyticsView.as_view(),
        name="api_teacher_class_analytics",
    ),
    path(
        "staff/class-analytics-ai/",
        TeacherClassAnalyticsAIView.as_view(),
        name="api_teacher_class_analytics_ai",
    ),
    path(
        "staff/submit-grades/",
        TeacherGradeSubmitView.as_view(),
        name="api_teacher_submit_grades",
    ),
    path(
        "staff/submit-attendance/",
        TeacherAttendanceSubmitView.as_view(),
        name="api_teacher_submit_attendance",
    ),
    path(
        "staff/notify-attendance/",
        TeacherAttendanceNotifyView.as_view(),
        name="api_teacher_notify_attendance",
    ),
    path(
        "staff/submit-remarks/",
        TeacherRemarksSubmitView.as_view(),
        name="api_teacher_submit_remarks",
    ),
    path("staff/profile/", StaffProfileView.as_view(), name="api_staff_profile"),
    path(
        "staff/assignment-detail/<int:assignment_id>/",
        TeacherAssignmentDetailView.as_view(),
        name="api_teacher_assignment_detail",
    ),
    path(
        "staff/audit-log/",
        TeacherAuditLogView.as_view(),
        name="api_teacher_audit_log",
    ),
    path(
        "staff/change-password/",
        TeacherPasswordChangeView.as_view(),
        name="api_teacher_change_password",
    ),
    path(
        "staff/attendance-register/",
        TeacherAttendanceRegisterView.as_view(),
        name="api_teacher_attendance_register",
    ),
    path(
        "staff/bulk-attendance/",
        TeacherBulkAttendanceView.as_view(),
        name="api_teacher_bulk_attendance",
    ),
    path(
        "staff/class-students/export/",
        TeacherClassExcelExportView.as_view(),
        name="api_teacher_class_export",
    ),
    path(
        "staff/class-students/import/",
        TeacherClassExcelImportView.as_view(),
        name="api_teacher_class_import",
    ),
    path(
        "staff/class-students/import-chunk/",
        TeacherChunkedImportView.as_view(),
        name="api_teacher_chunked_import",
    ),
    path(
        "staff/generate-remarks-ai/",
        AIGenerateRemarksView.as_view(),
        name="api_teacher_generate_remarks_ai",
    ),
    path(
        "staff/vp-dashboard/",
        AdminOversightDashboardView.as_view(),
        name="api_vp_dashboard",
    ),
    # --- VP Admissions ---
    # Pending approvals
    path(
        "staff/vp-admissions/accounts/users/pending/",
        DisabledView.as_view(),
        name="api_vp_pending_users",
    ),
    # Approve user
    path(
        "staff/vp-admissions/accounts/users/<uuid:user_uuid>/approve/",
        DisabledView.as_view(),
        name="api_vp_approve_user",
    ),
    # Students profiles + credential validation
    path(
        "staff/vp-admissions/students/profiles/",
        DisabledView.as_view(),
        name="api_vp_student_profiles",
    ),
    path(
        "staff/vp-admissions/students/profiles/<uuid:uuid>/",
        DisabledView.as_view(),
        name="api_vp_student_profile_detail",
    ),
    path(
        "staff/vp-admissions/students/profiles/validate_credentials/",
        DisabledView.as_view(),
        name="api_vp_validate_student_credentials",
    ),
    # Staff profiles
    path(
        "staff/vp-admissions/staff/profiles/",
        DisabledView.as_view(),
        name="api_vp_staff_profiles",
    ),
    path(
        "staff/vp-admissions/staff/profiles/<uuid:uuid>/",
        DisabledView.as_view(),
        name="api_vp_staff_profile_detail",
    ),
    # --- Admin Settings ---
    path(
        "admin/grading-criteria/",
        AdminGradingCriteriaView.as_view(),
        name="api_admin_grading_criteria",
    ),
    path(
        "admin/assignment-deficits/",
        AdminAssignmentDeficitMonitorView.as_view(),
        name="api_admin_assignment_deficits",
    ),
    path(
        "admin/academics/monitor/",
        AdminIncompleteGradesMonitorView.as_view(),
        name="api_admin_academics_monitor",
    ),
    path("admin/clearance/", AdminClearanceView.as_view(), name="api_admin_clearance"),
    path(
        "admin/clearance/toggle/",
        AdminClearanceToggleView.as_view(),
        name="api_admin_clearance_toggle",
    ),

    # --- Admin Action Routes ---
    path(
        "admin/communication-settings/",
        AdminCommunicationSettingsView.as_view(),
        name="api_admin_communication_settings",
    ),
    path(
        "admin/dispatch-attendance-sms/",
        AdminDispatchAttendanceSMSView.as_view(),
        name="api_admin_dispatch_attendance_sms",
    ),
    path(
        "admin/attendance-review/",
        AdminAttendanceReviewView.as_view(),
        name="api_admin_attendance_review",
    ),
    path(
        "admin/attendance-override/",
        AdminAttendanceOverrideView.as_view(),
        name="api_admin_attendance_override",
    ),
    # --- Admin: Report Card Designer ---
    path(
        "admin/report-card/templates/",
        AdminReportCardTemplatesView.as_view(),
        name="api_admin_report_card_templates",
    ),
    path(
        "admin/report-card/template-preview/",
        AdminReportCardTemplatePreviewView.as_view(),
        name="api_admin_report_card_template_preview",
    ),
    path(
        "admin/report-card/set-template/",
        AdminSetReportCardTemplateView.as_view(),
        name="api_admin_set_report_card_template",
    ),
    path(
        "admin/security-logs/",
        AdminSecurityLogsView.as_view(),
        name="api_admin_security_logs",
    ),
    # --- CSRF Seed (SPA helper) ---
    # GET /api/csrf/seed/
    path(
        "csrf/seed/",
        __import__(
            "portal.api.csrf_seed_views", fromlist=["CSRFSedeerView"]
        ).CSRFSedeerView.as_view(),
        name="api_csrf_seed",
    ),
]
