from rest_framework import permissions
from academics.models import AcademicYear, AcademicTerm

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
