from django.contrib.auth import logout
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView
from django.contrib import messages
from django.conf import settings
from django.shortcuts import render, redirect
from django.urls import reverse

from .models import SubjectAssignmentToTeacher, User


class PortalLoginView(LoginView):
    template_name = 'registration/login.html'

    def get_success_url(self):
        return self.get_redirect_url() or reverse('dashboard')


def _approved_session_required(request):
    if settings.DEBUG or getattr(settings, 'TESTING', False):
        return None

    if request.user.is_superuser:
        return None

    if getattr(request.user, 'is_approved', False):
        return None

    logout(request)
    messages.error(request, 'Your account is pending approval. Please contact the administrator.')
    return redirect('login')

@login_required
def dashboard_router(request):
    """
    The universal entry point. Checks user role and either redirects
    to role-specific dashboard or renders unified dashboard with role-specific content.
    """
    # SECURITY: Ensure user is authenticated before checking role
    if not request.user.is_authenticated:
        return redirect('login')

    approval_redirect = _approved_session_required(request)
    if approval_redirect is not None:
        return approval_redirect

    # SECURITY: Prevent access to role-specific dashboards if no academic session is active
    from academics.models import AcademicYear
    school = getattr(request.user, 'school', None)
    if school and not AcademicYear.objects.filter(school=school, is_active=True).exists():
        return render(request, 'portal/no_active_session.html', {
            'school': school
        })

    role = getattr(request.user, 'role', None)

    # Only redirect to admin if user has explicit admin role (not just is_staff)
    if role == User.Role.ADMIN:
        return redirect('portal_admin:index')

    if role == User.Role.TEACHER:
        return redirect('teacher:dashboard')

    if role == User.Role.STUDENT:
        return redirect('student:dashboard')

    # Fallback: unknown role
    messages.warning(request, "Your account role is not configured. Please contact the administrator.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})

@login_required
def teacher_dashboard(request):
    approval_redirect = _approved_session_required(request)
    if approval_redirect is not None:
        return approval_redirect

    # 1. Look up the logged-in user's Teacher Profile
    # Assuming the user has a related teacher_profile (OneToOne)
    try:
        teacher = request.user.teacher_profile
    except AttributeError:
        return render(request, 'portal/error.html', {'message': "User has no teacher profile."})
    
    # 2. Find all active subject assignments for this teacher
    assignments = SubjectAssignmentToTeacher.objects.filter(
        teacher=teacher,
        term__is_active=True # Only show assignments for the CURRENT term
    )
    
    return render(request, 'portal/teacher_dashboard.html', {
        'teacher': teacher,
        'assignments': assignments,
    })

@login_required
def bulk_grade_entry(request, assignment_id):
    """
    Deprecated compatibility route.

    Redirect all legacy traffic into the secured unified grade-entry router so
    grade edits always pass through the canonical teacher workflow.
    """
    messages.info(request, 'This grade entry URL is deprecated. Redirected to the secured workflow.')
    return redirect('grade_entry', assignment_id=assignment_id)


# ============================================================================
# UNIFIED ROLE-AWARE VIEWS (same URL, different content per role)
# ============================================================================

@login_required
def unified_profile(request):
    """
    Unified profile view - shows teacher profile or student profile based on role.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:profile')
    
    elif role == User.Role.STUDENT:
        return redirect('student:profile')
    
    messages.error(request, "Role not configured.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})


@login_required
def unified_assignments(request):
    """
    Unified assignments view - teachers see their assignments, students see N/A.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:assignments')
    
    elif role == User.Role.STUDENT:
        return redirect('student:assignments')
    
    messages.error(request, "Role not configured.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})


@login_required
def unified_assignment_detail(request, assignment_id):
    """
    Unified assignment detail - teachers see stats, students get redirected to grades.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:assignment_detail', assignment_id=assignment_id)
    
    elif role == User.Role.STUDENT:
        messages.info(request, "Students are not authorized to view assignment details.")
        return render(request, 'portal/error.html', {'message': "Not authorized."})
    
    messages.error(request, "Role not configured.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})


@login_required
def unified_grade_entry(request, assignment_id):
    """
    Unified grade entry - teachers enter grades, students cannot access.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:grade_entry', assignment_id=assignment_id)
    
    elif role == User.Role.STUDENT:
        messages.info(request, "Students are not authorized to enter grades.")
        return render(request, 'portal/error.html', {'message': "Not authorized."})
    
    messages.error(request, "Role not configured.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})


@login_required
def unified_grades(request):
    """
    Unified grades view - teachers see list of assignments to grade, students see their grades.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:assignments')
    
    elif role == User.Role.STUDENT:
        return redirect('student:grades')
    
    messages.error(request, "Role not configured.")
    return redirect('dashboard')


@login_required
def unified_results(request):
    """
    Unified results view - teachers see N/A, students see their results summary.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return render(request, 'portal/unified_results.html', {
            'user_role': 'TEACHER',
        })
    
    elif role == User.Role.STUDENT:
        return redirect('student:results')
    
    messages.error(request, "Role not configured.")
    return redirect('dashboard')


@login_required
def unified_audit_log(request):
    """
    Unified audit log - teachers see grade audit logs, students get access denied.
    """
    role = getattr(request.user, 'role', None)
    
    if role == User.Role.TEACHER:
        return redirect('teacher:audit_log')
    
    elif role == User.Role.STUDENT:
        messages.info(request, "Students are not authorized to view audit logs.")
        return render(request, 'portal/error.html', {'message': "Not authorized."})
    
    messages.error(request, "Role not configured.")
    return render(request, 'portal/error.html', {'message': "Role not configured."})
