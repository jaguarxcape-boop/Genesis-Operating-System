from typing import Dict, Any
from academics.models import AcademicYear, AcademicTerm
from portal.services.workspace_registry import WorkspaceRegistry
from portal.services.widget_registry import WidgetRegistry
from portal.api.permissions import is_admin_or_manager

class DashboardEngine:
    """
    Universal Dashboard Engine for Genesis OS v2.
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
        tasks = WidgetRegistry.resolve_tasks(user)
        alerts = WidgetRegistry.resolve_alerts(school, active_term)
        activity = WidgetRegistry.resolve_activity(user, school)
        announcements = WidgetRegistry.resolve_announcements(school)

        # 4. Assemble Structured JSON Schema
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
                "tasks": tasks,
                "alerts": alerts,
                "activity": activity,
                "announcements": announcements,
                "quick_actions": workspace_config.quick_actions,
            },
        }
