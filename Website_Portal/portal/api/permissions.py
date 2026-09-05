from rest_framework import permissions
from academics.models import AcademicYear, AcademicTerm
import logging


logger = logging.getLogger('portal')


def is_legacy_vp_deleted(user):
    """
    VP designation disabled.
    """
    return False


def is_admin_or_manager(user):
    """
    Check if user is ADMIN or a Staff member with delegated management permissions.
    """
    if getattr(user, 'role', None) == 'ADMIN':
        return True
    
    # Delegated management via granular permissions
    from portal.permissions_registry import CAPABILITY_REGISTRY
    return any(user.has_perm(capability) for capability in CAPABILITY_REGISTRY)


class IsTeacherUser(permissions.BasePermission):
    message = 'Teacher access only.'

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and getattr(user, 'role', None) == 'STAFF'
            and hasattr(user, 'staff_profile')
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


class HasSchoolManagementPermission(permissions.BasePermission):
    """
    Grants access to ADMIN users and Staff with delegated management or oversight perms.
    """
    message = 'Admin or Academic Oversight access required.'

    def has_permission(self, request, view):
        user = request.user
        if not bool(user and user.is_authenticated):
            return False

        return is_admin_or_manager(user)


class IsAdminOrManagerReadOnly(permissions.BasePermission):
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
        if is_admin_or_manager(user):
            return True
        
        # Regular teachers and accountants can only read
        role = getattr(user, 'role', '')
        if role == 'STAFF' and request.method in permissions.SAFE_METHODS:
            return True
        
        return False


class HasRequiredPermission(permissions.BasePermission):
    """
    Dynamically checks if the user has the required permission for the view.
    The view must define a `required_permissions` dictionary mapping actions to permission strings or lists of strings.
    """
    message = 'You do not have the specific granular clearance required for this action.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
            
        if getattr(user, 'role', None) == 'ADMIN':
            return True
            
        required_perms = getattr(view, 'required_permissions', {})
        action_or_method = getattr(view, 'action', None) or request.method
        required_perm = required_perms.get(action_or_method)
        
        if not required_perm:
            logger.warning(
                'RBAC denied unmapped action: user=%s view=%s action=%s',
                getattr(user, 'pk', None),
                view.__class__.__name__,
                action_or_method,
            )
            self.message = 'This action has not been assigned a delegated capability.'
            return False
             
        if isinstance(required_perm, list):
            # Allow access if the user has ANY of the permissions in the list
            return any(user.has_perm(p) for p in required_perm)
             
        return user.has_perm(required_perm)


class VisionExtractionPermission(permissions.BasePermission):
    """
    Restricts the paid AI vision extraction endpoint to staff/teacher accounts
    and administrators. Students, parents, sales and other roles must not be
    able to invoke expensive third-party AI calls.
    """
    message = 'Staff or administrator access is required for AI extraction.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False

        # Platform/root superusers and school admins always allowed.
        if user.is_superuser or getattr(user, 'role', None) == 'ADMIN':
            return True

        # Teachers/staff with an active staff profile.
        role = getattr(user, 'role', None)
        if role in ('STAFF', 'TEACHER') and hasattr(user, 'staff_profile'):
            return True

        # Fallback: delegated academic management permission.
        return user.has_perm('academics.manage_academics')

def HasSubscriptionFeature(feature_code):
    class _HasSubscriptionFeature(permissions.BasePermission):
        def has_permission(self, request, view):
            school = getattr(request.user, 'school', None)
            if not school or not hasattr(school, 'subscription') or not school.subscription.plan:
                self.message = f'Your current subscription plan does not include the required feature: {feature_code}.'
                return False
            
            if school.subscription.plan.features.filter(code=feature_code).exists():
                return True
                
            self.message = f'Your current subscription plan does not include the required feature: {feature_code}.'
            return False
            
    return _HasSubscriptionFeature
