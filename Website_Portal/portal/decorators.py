"""
Teacher Portal Authorization Decorators
========================================
Security-focused decorators to enforce role-based access control, term status validation,
and capture audit context (IP address, user agent).
"""

from functools import wraps
from django.conf import settings
from django.contrib import messages
from django.contrib.auth import logout
from django.http import HttpResponseForbidden
from django.shortcuts import redirect
from .models import TeacherProfile, StudentProfile, AcademicYear, AcademicTerm


def get_client_ip(request):
    """Extract client IP address from request, handling proxies."""
    x_forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if x_forwarded_for:
        ip = x_forwarded_for.split(",")[0]
    else:
        ip = request.META.get("REMOTE_ADDR")
    return ip


def get_user_agent(request):
    """Extract user agent from request."""
    return request.META.get("HTTP_USER_AGENT", "")


def teacher_required(view_func):
    """
    Decorator: Enforce teacher role (TEACHER).

    Security checks:
    - User must be authenticated
    - User must have TEACHER role
    - User must have associated TeacherProfile
    - Redirects unauthorized users to dashboard

    Audit context added:
    - request.client_ip
    - request.user_agent
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        # Not authenticated
        if not request.user.is_authenticated:
            messages.error(request, "You must be logged in to access this page.")
            return redirect("login")

        if (
            not (settings.DEBUG or getattr(settings, "TESTING", False))
            and not request.user.is_superuser
            and not getattr(request.user, "is_approved", False)
        ):
            logout(request)
            messages.error(
                request,
                "Your account is pending approval. Please contact the administrator.",
            )
            return redirect("login")

        # Not a teacher
        if request.user.role != "TEACHER":
            messages.error(request, "Only teachers can access the teacher portal.")
            return redirect("dashboard")

        # No TeacherProfile
        try:
            teacher_profile = TeacherProfile.objects.get(user=request.user)
        except TeacherProfile.DoesNotExist:
            messages.error(request, "Your teacher profile is not set up yet.")
            return redirect("dashboard")

        # Attach audit context to request
        request.client_ip = get_client_ip(request)
        request.user_agent = get_user_agent(request)
        request.teacher_profile = teacher_profile

        return view_func(request, *args, **kwargs)

    return wrapper


def student_required(view_func):
    """
    Decorator: Enforce student role (STUDENT).

    Security checks:
    - User must be authenticated
    - User must have STUDENT role
    - User must have an associated StudentProfile

    Context added:
    - request.client_ip
    - request.user_agent
    - request.student_profile
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        if not request.user.is_authenticated:
            messages.error(request, "You must be logged in to access this page.")
            return redirect("login")

        if (
            not (settings.DEBUG or getattr(settings, "TESTING", False))
            and not request.user.is_superuser
            and not getattr(request.user, "is_approved", False)
        ):
            logout(request)
            messages.error(
                request,
                "Your account is pending approval. Please contact the administrator.",
            )
            return redirect("login")

        if request.user.role != "STUDENT":
            messages.error(request, "Only students can access the student portal.")
            return redirect("dashboard")

        try:
            student_profile = StudentProfile.objects.get(user=request.user)
        except StudentProfile.DoesNotExist:
            messages.error(request, "Your student profile is not set up yet.")
            return redirect("dashboard")

        request.client_ip = get_client_ip(request)
        request.user_agent = get_user_agent(request)
        request.student_profile = student_profile

        return view_func(request, *args, **kwargs)

    return wrapper


def active_year_required(view_func):
    """
    Decorator: Enforce that an active academic year exists.

    Security checks:
    - Must have exactly one active AcademicYear for the school
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        try:
            school = request.user.school
            active_year = AcademicYear.objects.get(school=school, is_active=True)
        except AcademicYear.DoesNotExist:
            messages.error(request, "No active academic year found for your school.")
            return redirect("dashboard")
        except AcademicYear.MultipleObjectsReturned:
            messages.error(
                request,
                "Database error: Multiple active years found for your institution.",
            )
            return redirect("dashboard")

        request.active_year = active_year
        return view_func(request, *args, **kwargs)

    return wrapper


def active_term_required(view_func):
    """
    Decorator: Enforce that an active term exists in the active year.

    Security checks:
    - Must have exactly one active AcademicTerm in active year
    - Grade entry only allowed during active term

    Redirects to dashboard with message if no active term.
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        # Auto-resolve active_year if not already attached to the request
        school = request.user.school
        active_year = getattr(request, "active_year", None)
        if not active_year:
            active_year = AcademicYear.objects.filter(
                school=school, is_active=True
            ).first()
            if not active_year:
                messages.error(
                    request,
                    "System error: No active academic year found for your institution.",
                )
                return redirect("dashboard")
            request.active_year = active_year

        try:
            active_term = AcademicTerm.objects.get(
                school=school, is_active=True, year=active_year
            )
        except AcademicTerm.DoesNotExist:
            messages.error(
                request,
                "No active academic term found for your institution. Grade entry is not available.",
            )
            return redirect("dashboard")
        except AcademicTerm.MultipleObjectsReturned:
            messages.error(
                request,
                "Database error: Multiple active terms found for your institution.",
            )
            return redirect("dashboard")

        request.active_term = active_term
        return view_func(request, *args, **kwargs)

    return wrapper


def active_term_required_or_latest(view_func):
    """
    Decorator: Resolve request.active_term with a safe fallback for dashboards/read-only views.

    Why:
    - After end-cycle + year archive, there may be NO AcademicTerm(is_active=True).
    - Dashboards + read-only teacher/student pages still need to render sidebar
      term/year labels and class lists.

    Security model:
    - Keeps role checks (teacher_required/student_required) unchanged.
    - This decorator does NOT enable writes; pages using it must remain read-only.
    - It only relaxes "active term must exist" to "use latest term if no active term".
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        school = request.user.school

        active_year = getattr(request, "active_year", None)
        if not active_year:
            active_year = AcademicYear.objects.filter(
                school=school, is_active=True
            ).first()

        # 1) Prefer active term if available
        if active_year:
            active_term = (
                AcademicTerm.objects.filter(
                    school=school,
                    is_active=True,
                    year=active_year,
                )
                .order_by("-updated_at", "-pk")
                .first()
            )
        else:
            active_term = None

        # 2) Fallback: latest term for the school (any year, any active status)
        if not active_term:
            active_term = (
                AcademicTerm.objects.filter(
                    school=school,
                )
                .select_related("year")
                .order_by("-updated_at", "-pk")
                .first()
            )

        if not active_term:
            messages.error(
                request, "System error: No academic term found for your institution."
            )
            return redirect("dashboard")

        request.active_term = active_term

        # If active_year isn't set (because we fell back to latest term of any year),
        # attach a best-effort active_year from the resolved term.
        if not getattr(request, "active_year", None) and active_term.year:
            request.active_year = active_term.year

        return view_func(request, *args, **kwargs)

    return wrapper


def term_not_locked(view_func):
    """
    Decorator: Prevent edits on locked terms.

    Security checks:
    - Active term must not be locked (is_locked=False)
    - Locked terms are frozen for audit purposes

    Redirects to dashboard with message if term is locked.
    """

    @wraps(view_func)
    def wrapper(request, *args, **kwargs):
        active_term = getattr(request, "active_term", None)

        if active_term is None:
            messages.error(request, "No active term found.")
            return redirect("dashboard")

        if active_term.is_locked:
            messages.error(
                request, f"Term {active_term.term} is locked. No edits are allowed."
            )
            return redirect("dashboard")

        return view_func(request, *args, **kwargs)

    return wrapper


# Permission Helper Functions
# ============================


def can_view_form_grades(teacher, form, term):
    """
    Check if teacher can READ grades for a form.

    Returns True if:
    - Teacher is active form tutor for this form+term, OR
    - Teacher teaches any subject in this form+term

    Form tutors: read-only access to all grades
    Subject teachers: read+write access to their subjects
    """
    from .models import FormAssignmentToTeacher, SubjectAssignmentToTeacher

    # Check if form tutor
    if FormAssignmentToTeacher.objects.filter(
        teacher=teacher, form=form, term=term, is_active=True
    ).exists():
        return True

    # Check if subject teacher
    if SubjectAssignmentToTeacher.objects.filter(
        teacher=teacher, form=form, term=term
    ).exists():
        return True

    return False


def can_write_grade(teacher, assignment):
    """
    Check if teacher can WRITE a specific grade.

    Returns True only if:
    - Teacher is the subject teacher for this assignment

    Form tutors can view but NOT write (read-only).
    Subject teachers can write their grades.
    """
    return assignment.teacher_id == teacher.id


def is_form_tutor(teacher, form, term):
    """
    Check if teacher is the active form tutor for this form+term.

    Returns True if assigned and is_active=True.
    """
    from .models import FormAssignmentToTeacher

    return FormAssignmentToTeacher.objects.filter(
        teacher=teacher, form=form, term=term, is_active=True
    ).exists()
