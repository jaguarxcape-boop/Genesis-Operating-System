from typing import Dict, Any
from academics.models import AcademicYear, AcademicTerm
from portal.services.workspace_registry import WorkspaceRegistry
from portal.services.widget_registry import WidgetRegistry
from portal.api.permissions import is_admin_or_manager

class DashboardEngine:
    """
    Universal Dashboard Engine for GenesisOs v2.
    Pipeline:
      User -> School Context -> Workspace Registry -> Permissions -> Widget Registry -> Structured JSON Response
    """

    @staticmethod
    def build_dashboard_response(user) -> Dict[str, Any]:
        staff_profile = getattr(user, "staff_profile", None)
        school = staff_profile.school if staff_profile else getattr(user, "school", None)

        active_year = None
        active_term = None
        if school:
            active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
            if active_year:
                active_term = AcademicTerm.objects.filter(school=school, is_active=True, year=active_year).first()

        # 1. Resolve Workspace Key & Configuration
        workspace_key = WorkspaceRegistry.resolve_workspace_key(user)
        workspace_config = WorkspaceRegistry.get_config(workspace_key)

        # 2. Compute Permissions
        # ADMIN users and delegated managers always get full write access.
        # Teaching staff get write access for their own domain (grades, attendance).
        # All other non-academic staff are read-only.
        elevated_access = is_admin_or_manager(user) or getattr(user, "role", "") == "ADMIN"
        workspace_allows_write = workspace_config.can_write
        can_write = elevated_access or workspace_allows_write
        can_approve = elevated_access  # Approvals (e.g. publish grades, confirm payroll) are admin-only
        can_export = True              # All authenticated staff may export/read reports

        permissions = {
            "can_write": can_write,
            "can_approve": can_approve,
            "can_export": can_export,
            "read_only": not can_write,
        }

        # 3. Resolve Widgets Data
        hero = WidgetRegistry.resolve_hero(user, school, active_year, active_term, workspace_config)
        priorities = WidgetRegistry.resolve_priorities(user, school, active_year, active_term, workspace_key)
        snapshot = WidgetRegistry.resolve_operational_snapshot(user, school, active_year, active_term, workspace_key)
        alerts = WidgetRegistry.resolve_alerts(school, active_term)
        timetable = WidgetRegistry.resolve_timetable(user, active_term, workspace_key=workspace_key)

        # 4. Filter Quick Actions
        filtered_quick_actions = []
        has_calendar_days = False
        has_active_grading_window = False
        
        if active_term:
            from attendance.models import SchoolCalendarDay
            from academics.models import GradingWindow
            from django.utils import timezone
            from django.db.models import Q
            
            has_calendar_days = SchoolCalendarDay.objects.filter(term=active_term).exists()
            has_active_grading_window = GradingWindow.objects.filter(
                term=active_term,
                starts_at__lte=timezone.now(),
                ends_at__gte=timezone.now()
            ).filter(Q(ca_editing_allowed=True) | Q(exam_editing_allowed=True)).exists()
            
        is_admin = getattr(user, "role", "") == "ADMIN" or user.is_superuser
        for action in workspace_config.quick_actions:
            if action.get("id") == "take_attendance" and not has_calendar_days:
                continue
            if action.get("id") == "enter_grades" and not has_active_grading_window:
                continue
            req_perm = action.get("required_permission")
            if req_perm and not (is_admin or user.has_perm(req_perm)):
                continue
            filtered_quick_actions.append(action)

        # 5. Assemble Structured JSON Schema
        return {
            "role": getattr(user, "role", "STAFF"),
            "workspace": workspace_key,
            "workspace_label": workspace_config.display_name,
            "category": workspace_config.category,
            "description": workspace_config.description,
            "permissions": permissions,
            "widgets": {
                "hero": hero,
                "priorities": priorities,
                "snapshot": snapshot,
                "timetable": timetable,
                "alerts": alerts,
                "quick_actions": filtered_quick_actions,
            },
        }
