from rest_framework import permissions
from academics.models import AcademicYear, AcademicTerm


def is_vice_principal(user):
    """
    Check if user is a teacher with VICE_PRINCIPAL designation.
    Used to grant elevated institutional permissions for VP dashboard and oversight operations.
    """
    return (
        bool(user and user.is_authenticated)
        and getattr(user, 'role', None) == 'TEACHER'
        and hasattr(user, 'teacher_profile')
        and getattr(user.teacher_profile, 'designation', None) == 'VICE_PRINCIPAL'
    )


def is_admin_or_vp(user):
    """
    Check if user is either ADMIN or VICE_PRINCIPAL teacher.
    Grants institutional-level write permissions.
    """
    return (
        getattr(user, 'role', None) == 'ADMIN'
        or is_vice_principal(user)
    )


class IsTeacherUser(permissions.BasePermission):
    message = 'Teacher access only.'

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and getattr(user, 'role', None) == 'TEACHER'
            and hasattr(user, 'teacher_profile')
        )


class IsAcademicSessionActive(permissions.BasePermission):
    """
    Blocks access to portal features if there is no active academic year.
    Admins are exempt to allow them to set up the system, EXCEPT for archived years.
    """
    message = 'No active academic session found for your institution. Portal features are currently restricted.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
            
        school = getattr(user, 'school', None)
        if not school:
            return False

        # 1. Archival Integrity: Block all mutations if the year is archived.
        # This prevents anyone (including admins) from tampering with historical data.
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        if active_year and active_year.year_status == 'ARCHIVED':
            if request.method not in permissions.SAFE_METHODS:
                self.message = "This academic year is ARCHIVED and locked. Historical records cannot be modified."
                return False

        # 2. Admin Bypass: Admins can access non-archived years even if inactive
        if getattr(user, 'role', None) == 'ADMIN':
            return True
             
        # 3. Institutional Isolation: Block students/teachers if no academic year is active
        # EXCEPT for historical/archive views (GET requests to results/report-cards)
        if not active_year:
            # Whitelist historical endpoints for authenticated students
            whitelist_patterns = ['api_student_results', 'api_student_report_card', 'api_me']
            if request.method == 'GET' and (view.kwargs.get('view_name') in whitelist_patterns or getattr(view, 'basename', None) in ['results', 'report-card']):
                 return True
            
            # Additional path-based check for robustness
            path = request.path
            if request.method == 'GET' and ('/results/' in path or '/report-card/' in path or '/auth/me/' in path):
                return True

            return False

        # 4. Tiered Access: If it's a data-modifying request, check if there is an active Term.
        if request.method not in permissions.SAFE_METHODS:
            if not AcademicTerm.objects.filter(school=school, is_active=True).exists():
                self.message = 'No active academic term found. Data modifications are currently restricted.'
                return False
        
        return True


class IsAdminOrViceOfficialPermission(permissions.BasePermission):
    """
    Grants full write access to ADMIN users and VICE_PRINCIPAL teachers.
    VP teachers (designated VICE_PRINCIPAL on TEACHER role) can perform
    institutional management tasks: enroll students, assign staff, manage academic records.
    """
    message = 'Admin or Vice Principal access required.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return is_admin_or_vp(user)


class IsAdminOrVPReadOnly(permissions.BasePermission):
    """
    Grants full access to ADMIN and VICE_PRINCIPAL teachers.
    Regular teachers can only read (GET/HEAD/OPTIONS).
    """
    message = 'You do not have permission to perform this action.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        
        # Admin or VP can do anything
        if is_admin_or_vp(user):
            return True
        
        # Regular teachers can only read
        role = getattr(user, 'role', '')
        if role == 'TEACHER' and request.method in permissions.SAFE_METHODS:
            return True
        
        return False


# ---------------------------------------------------------------------------
# Granular VP Permission Classes
# ---------------------------------------------------------------------------

def has_vp_permission(user, perm_key):
    """
    Utility: check whether the given user holds a specific VP permission.
    Admins implicitly hold every VP permission.
    """
    if not user or not user.is_authenticated:
        return False
    if getattr(user, 'role', None) == 'ADMIN':
        return True
    if is_vice_principal(user):
        return user.teacher_profile.get_vp_permission(perm_key)
    return False


def make_vp_permission_class(perm_key, label=None):
    """
    Factory that creates a DRF permission class for a specific VP permission key.
    Admins are always allowed. VPs are allowed only if the headmaster enabled the
    specific permission in their vp_permissions JSON field.
    """
    class_name = f'HasVPPermission_{perm_key}'
    msg = f'Admin access or VP permission "{label or perm_key}" is required.'

    cls = type(class_name, (permissions.BasePermission,), {
        'message': msg,
        'has_permission': lambda self, request, view: has_vp_permission(request.user, perm_key),
    })
    return cls


# Pre-built permission classes for each granular VP permission
HasVPPermApproveUsers     = make_vp_permission_class('can_approve_users', 'Approve Users')
HasVPPermManageStudents   = make_vp_permission_class('can_manage_students', 'Manage Students')
HasVPPermManageStaff      = make_vp_permission_class('can_manage_staff', 'Manage Staff')
HasVPPermDeactivateUsers  = make_vp_permission_class('can_deactivate_users', 'Deactivate Users')
HasVPPermResetPasswords   = make_vp_permission_class('can_reset_passwords', 'Reset Passwords')
HasVPPermManageAcademics  = make_vp_permission_class('can_manage_academics', 'Manage Academics')
HasVPPermDeleteAcademics  = make_vp_permission_class('can_delete_academics', 'Delete Academics')
HasVPPermAssignTeachers   = make_vp_permission_class('can_assign_teachers', 'Assign Teachers')
HasVPPermManageGrading    = make_vp_permission_class('can_manage_grading', 'Manage Grading')
HasVPPermManageClearance  = make_vp_permission_class('can_manage_clearance', 'Manage Clearance')
HasVPPermExportData       = make_vp_permission_class('can_export_data', 'Export Data')
HasVPPermManageDisputes   = make_vp_permission_class('can_manage_disputes', 'Manage Disputes')
HasVPPermViewFinance      = make_vp_permission_class('can_view_finance', 'View Finance')
HasVPPermManageFinance    = make_vp_permission_class('can_manage_finance', 'Manage Finance')
HasVPPermViewAuditLogs    = make_vp_permission_class('can_view_audit_logs', 'View Audit Logs')
HasVPPermViewAnalytics    = make_vp_permission_class('can_view_analytics', 'View Analytics')
