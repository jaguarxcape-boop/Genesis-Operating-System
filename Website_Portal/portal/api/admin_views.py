"""
portal/api/admin_views.py
Re-export barrel — preserves existing URL wiring after the module split.

All concrete implementations now live in portal/api/admin/:
    report_card_views.py  — AdminReportCardTemplatesView, AdminReportCardTemplatePreviewView,
                            AdminSetReportCardTemplateView
    grading_views.py      — AdminGradingCriteriaView, AdminIncompleteGradesMonitorView
    oversight_views.py    — AdminAssignmentDeficitMonitorView, AdminOversightDashboardView
    security_views.py     — AdminSecurityLogsPagination, AdminSecurityLogsView
    attendance_views.py   — AdminCommunicationSettingsView, AdminDispatchAttendanceSMSView,
                            AdminAttendanceReviewView
"""

# flake8: noqa: F401  (re-exports are used indirectly by URL routing)

from portal.api.admin.report_card_views import (
    AdminReportCardTemplatesView,
    AdminReportCardTemplatePreviewView,
    AdminSetReportCardTemplateView,
)

from portal.api.admin.grading_views import (
    AdminGradingCriteriaView,
    AdminIncompleteGradesMonitorView,
)

from portal.api.admin.oversight_views import (
    AdminAssignmentDeficitMonitorView,
    AdminOversightDashboardView,
)

from portal.api.admin.security_views import (
    AdminSecurityLogsPagination,
    AdminSecurityLogsView,
)

from portal.api.admin.attendance_views import (
    AdminCommunicationSettingsView,
    AdminDispatchAttendanceSMSView,
    AdminAttendanceReviewView,
    AdminAttendanceOverrideView,
)
