from dataclasses import dataclass, field
from typing import Dict, List, Any

@dataclass
class WorkspaceConfig:
    workspace_key: str
    display_name: str
    category: str          # ACADEMIC or ADMINISTRATIVE
    description: str
    default_widgets: List[str]
    quick_actions: List[Dict[str, str]]
    can_write: bool = False  # Whether this workspace type performs write operations by default

class WorkspaceRegistry:
    """
    Universal Registry for GenesisOs v2 Operational Workspaces.
    Maps department categories, staff categories, designations, and permissions
    to extensible operational workspace configurations.
    """

    WORKSPACES: Dict[str, WorkspaceConfig] = {
        "ACADEMIC_TEACHING": WorkspaceConfig(
            workspace_key="ACADEMIC_TEACHING",
            display_name="Classroom & Subject Teaching Workspace",
            category="ACADEMIC",
            description="Daily teaching operations, markbook grade entry, class attendance, and student tracking.",
            can_write=True,  # Teachers write attendance registers and grade entries
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "take_attendance", "label": "Take Attendance", "icon": "CheckSquare", "path": "/staff/assignments"},
                {"id": "enter_grades", "label": "Enter Grades", "icon": "PenTool", "path": "/staff/assignments"},
                {"id": "view_classes", "label": "My Classes & Subjects", "icon": "BookOpen", "path": "/staff/assignments"},
                {"id": "mock_exams", "label": "Mock Exams", "icon": "FileText", "path": "/staff/mock-exams"},
            ],
        ),
        "ACADEMIC_OVERSIGHT": WorkspaceConfig(
            workspace_key="ACADEMIC_OVERSIGHT",
            display_name="Academic Executive Oversight Workspace",
            category="ACADEMIC",
            description="School-wide academic health, curriculum audit, staff assignment deficits, and grading completeness.",
            can_write=True,  # Oversight staff manage curriculum, assignments, and academic records
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "assignment_deficits", "label": "Assignment Deficits", "icon": "AlertCircle", "path": "/staff/assignment-deficits"},
                {"id": "grading_monitor", "label": "Grading Monitor", "icon": "BarChart3", "path": "/staff/grading-monitor"},
                {"id": "admissions_hub", "label": "Admissions Hub", "icon": "UserPlus", "path": "/staff/admissions-hub"},
                {"id": "school_calendar", "label": "Academic Calendar", "icon": "Calendar", "path": "/admin/end-cycle"},
            ],
        ),
        "FINANCE_ACCOUNTS": WorkspaceConfig(
            workspace_key="FINANCE_ACCOUNTS",
            display_name="Bursary & Financial Operations Workspace",
            category="ADMINISTRATIVE",
            description="Fee collection, ledger reconciliation, student clearance, expenditure, and payroll processing.",
            can_write=False,  # Read-only by default; write access requires ADMIN or delegated finance permission
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "cashier_tills", "label": "Cashier Shifts & Tills", "icon": "Landmark", "path": "/admin/finance/cashier", "required_permission": "finance.manage_collections"},
                {"id": "cashier_history", "label": "Shift History & Audits", "icon": "History", "path": "/admin/finance/cashier?tab=history", "required_permission": "finance.view_cashier_sessions"},
                {"id": "view_ledger", "label": "Student Ledgers & Profiles", "icon": "DollarSign", "path": "/admin/finance/student-finance", "required_permission": "finance.view_student_accounts"},
                {"id": "adjustments", "label": "Fee Adjustments & Waivers", "icon": "Receipt", "path": "/admin/finance/adjustments", "required_permission": "finance.manage_student_accounts"},
                {"id": "debtors_tracking", "label": "Debtors & Defaulters", "icon": "PieChart", "path": "/admin/finance/student-finance?status=ARREARS", "required_permission": "finance.manage_student_accounts"},
                {"id": "fee_structure", "label": "Fee Structures & Levies", "icon": "FileSpreadsheet", "path": "/admin/finance/fee-structures", "required_permission": "finance.manage_billing"},
                {"id": "fee_categories", "label": "Fee Categories & Buckets", "icon": "Layers", "path": "/admin/finance/fee-categories", "required_permission": "finance.manage_billing"},
                {"id": "student_charges", "label": "Student Charges & Obligations", "icon": "FileText", "path": "/admin/finance/charges", "required_permission": "finance.manage_billing"},
                {"id": "financial_reports", "label": "Reports & Cashbook", "icon": "BarChart3", "path": "/admin/finance/reports", "required_permission": "finance.manage_accounting_reports"},
            ],
        ),
        "HUMAN_RESOURCES": WorkspaceConfig(
            workspace_key="HUMAN_RESOURCES",
            display_name="Human Resources & Staffing Workspace",
            category="ADMINISTRATIVE",
            description="Staff onboarding, directory management, leave tracking, performance appraisal, and records.",
            can_write=False,  # Read-only by default; write access requires ADMIN or delegated HR permission
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "staff_directory", "label": "View Staff Directory", "icon": "Users", "path": "/admin/people"},
                {"id": "departments", "label": "View Departments", "icon": "Building2", "path": "/admin/departments"},
            ],
        ),
        "ICT_SERVICES": WorkspaceConfig(
            workspace_key="ICT_SERVICES",
            display_name="ICT & Infrastructure Services Workspace",
            category="ADMINISTRATIVE",
            description="System configuration, user credentials, access security, hardware asset tracking, and tech support.",
            can_write=False,  # Read-only by default; write access requires ADMIN permission
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "audit_logs", "label": "Security Audit Logs", "icon": "Activity", "path": "/staff/audit-log"},
                {"id": "staff_directory", "label": "View Staff Directory", "icon": "Users", "path": "/admin/people"},
            ],
        ),
        "KITCHEN_DINING": WorkspaceConfig(
            workspace_key="KITCHEN_DINING",
            display_name="Catering, Kitchen & Dining Workspace",
            category="ADMINISTRATIVE",
            description="Daily meal preparation, student dining logs, food stock consumption, and supplier deliveries.",
            can_write=False,  # Read-only by default
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "meal_log", "label": "View Meal Log", "icon": "Utensils", "path": "/staff/profile"},
                {"id": "food_inventory", "label": "Food Stock Overview", "icon": "Package", "path": "/staff/profile"},
            ],
        ),
        "ADMINISTRATIVE_GENERAL": WorkspaceConfig(
            workspace_key="ADMINISTRATIVE_GENERAL",
            display_name="General Administrative Workspace",
            category="ADMINISTRATIVE",
            description="Division operations, staff collaboration, profile management, and institutional communications.",
            can_write=False,  # Read-only by default
            default_widgets=[
                "hero", "priorities", "operational_snapshot", "task_center",
                "alerts", "quick_actions", "recent_activity", "announcements"
            ],
            quick_actions=[
                {"id": "my_profile", "label": "My Staff Profile", "icon": "User", "path": "/staff/profile"},
                {"id": "help_hub", "label": "Help & Policies", "icon": "HelpCircle", "path": "/staff/help"},
            ],
        ),
    }

    @classmethod
    def resolve_workspace_key(cls, user) -> str:
        """
        Determines target workspace_key based on User permissions, StaffProfile category,
        department name, and designation.
        """
        if getattr(user, "role", "") == "ADMIN" or user.is_superuser:
            return "ACADEMIC_OVERSIGHT"

        # 1. Direct Permission & Capability Checks
        if (
            user.has_perm("finance.manage_collections")
            or user.has_perm("finance.manage_student_accounts")
            or user.has_perm("finance.manage_billing")
            or user.has_perm("finance.manage_accounting_reports")
        ):
            return "FINANCE_ACCOUNTS"

        staff = getattr(user, "staff_profile", None)

        # 2. Executive / Oversight check
        if (
            user.has_perm("academics.view_academic_oversight")
            or user.has_perm("staff.manage_staff_assignments")
            or user.has_perm("academics.manage_curriculum")
            or (staff and staff.designation in ["HOD", "VP"])
        ):
            return "ACADEMIC_OVERSIGHT"

        if not staff:
            return "ADMINISTRATIVE_GENERAL"

        # 3. Teaching category check
        if staff.staff_category == "TEACHING":
            return "ACADEMIC_TEACHING"

        # 4. Non-Teaching Administrative Department checks
        dept_name = staff.department.name.upper() if staff.department else ""

        if any(keyword in dept_name for keyword in ["BURSARY", "FINANCE", "ACCOUNT", "TREASURY", "CASH", "REVENUE"]):
            return "FINANCE_ACCOUNTS"
        if any(keyword in dept_name for keyword in ["HR", "HUMAN RESOURCE", "PERSONNEL"]):
            return "HUMAN_RESOURCES"
        if any(keyword in dept_name for keyword in ["ICT", "IT", "COMPUTER", "INFRASTRUCTURE"]):
            return "ICT_SERVICES"
        if any(keyword in dept_name for keyword in ["KITCHEN", "CATERING", "DINING", "FOOD"]):
            return "KITCHEN_DINING"

        return "ADMINISTRATIVE_GENERAL"

    @classmethod
    def get_config(cls, workspace_key: str) -> WorkspaceConfig:
        return cls.WORKSPACES.get(workspace_key, cls.WORKSPACES["ADMINISTRATIVE_GENERAL"])
