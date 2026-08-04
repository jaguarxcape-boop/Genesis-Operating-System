from dataclasses import dataclass, field
from typing import List, Dict, Any, Optional
from academics.models import AcademicYear, AcademicTerm

@dataclass
class ResolvedWorkspace:
    workspace_type: str  # EXECUTIVE_ACADEMIC, ACADEMIC_TEACHER, ADMINISTRATIVE_GENERAL
    capabilities: List[str] = field(default_factory=list)
    primary_role_label: str = "Staff Member"
    staff_category: str = "TEACHING"
    designation: str = "OTHER"
    department_data: Optional[Dict[str, Any]] = None

class WorkspaceResolver:
    """
    Decoupled Workspace Resolution Engine for Genesis OS.
    Determines user operational domain (Workspace) based on Capabilities & Permissions,
    eliminating legacy title-based VP hardcoding.
    """

    @staticmethod
    def resolve(user) -> ResolvedWorkspace:
        staff_profile = getattr(user, "staff_profile", None)

        if not staff_profile:
            # Fallback for system user / admin without staff profile
            return ResolvedWorkspace(
                workspace_type="ADMINISTRATIVE_GENERAL",
                capabilities=["PROFILE_MANAGEMENT"],
                primary_role_label="Administrative Staff",
                staff_category="NON_TEACHING",
                designation="ADMIN_STAFF",
                department_data=None,
            )

        staff_category = staff_profile.staff_category or "TEACHING"
        designation = staff_profile.designation or "OTHER"
        designation_display = staff_profile.get_designation_display() if hasattr(staff_profile, "get_designation_display") else designation

        department = staff_profile.department
        department_data = None
        if department:
            hod_name = "Unassigned"
            if department.head_of_department and department.head_of_department.user:
                hod_name = department.head_of_department.user.get_full_name()

            department_data = {
                "id": department.id,
                "name": department.name,
                "category": department.category,
                "category_display": department.get_category_display() if hasattr(department, "get_category_display") else department.category,
                "head_of_department_name": hod_name,
            }

        # --- CAPABILITY RESOLUTION ---
        has_oversight_perm = (
            user.role == "ADMIN"
            or user.has_perm("academics.view_academic_oversight")
            or user.has_perm("staff.manage_staff_assignments")
            or user.has_perm("academics.manage_curriculum")
            or designation in ["HOD", "VP"]
        )

        capabilities = []
        if has_oversight_perm:
            capabilities.extend(["ACADEMIC_OVERSIGHT", "ASSIGNMENT_DEFICITS", "GRADING_OVERVIEW", "ADMISSIONS_MANAGEMENT"])

        if staff_category == "TEACHING":
            capabilities.extend(["GRADING", "ATTENDANCE", "MARKBOOKS", "CLASS_ROSTER"])
        else:
            capabilities.extend(["DEPARTMENT_WORKSPACE", "PROFILE_MANAGEMENT", "OPERATIONAL_METRICS"])

        # --- WORKSPACE DETERMINATION ---
        if has_oversight_perm and staff_category == "TEACHING":
            workspace_type = "EXECUTIVE_ACADEMIC"
            role_label = designation_display if designation != "OTHER" else "Academic Oversight"
        elif staff_category == "NON_TEACHING":
            workspace_type = "ADMINISTRATIVE_GENERAL"
            role_label = designation_display if designation != "OTHER" else "Administrative Staff"
        else:
            workspace_type = "ACADEMIC_TEACHER"
            role_label = designation_display if designation != "OTHER" else "Subject / Class Teacher"

        return ResolvedWorkspace(
            workspace_type=workspace_type,
            capabilities=list(set(capabilities)),
            primary_role_label=role_label,
            staff_category=staff_category,
            designation=designation,
            department_data=department_data,
        )
