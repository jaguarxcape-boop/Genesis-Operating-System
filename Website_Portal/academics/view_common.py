import logging
from django.db import IntegrityError, transaction
from django.db.models import Q, ProtectedError, Count
from django.shortcuts import get_object_or_404
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .models import (
    AcademicYear,
    AcademicTerm,
    Department,
    SchoolForm,
    Subject,
    GradingCriteria,
    GradingWindow,
    Timetable,
    GradeResult,
    GradeAuditLog,
    ClassTeacherRemark,
)
from accounts.models import School, User
from .serializers import (
    AcademicYearSerializer,
    AcademicTermSerializer,
    DepartmentSerializer,
    SchoolFormSerializer,
    SubjectSerializer,
    GradingCriteriaSerializer,
    GradingWindowSerializer,
    TimetableSerializer,
    GradeResultSerializer,
    GradeAuditLogSerializer,
    ClassTeacherRemarkSerializer,
    PromotionDecisionSerializer,
)
from staff.models import SubjectAssignment, FormAssignment
from students.models import StudentEnrollment
from portal.tenant_context import get_current_school_id
from portal.api.permissions import (
    HasSchoolManagementPermission,
    IsAdminOrManagerReadOnly,
)
from portal.audit import create_grade_audit_log
from .engine import ResultAggregator, RankingManager
from .lifecycle import TermRolloverManager, YearRolloverManager

logger = logging.getLogger(__name__)


class IsTeacherOrAdminPermission(IsAuthenticated):
    """
    Allow access to both Administrators and Teachers.
    Tenant isolation is enforced by the model manager.
    """

    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, "role", "")
        return role in ["ADMIN", "TEACHER"]


class InternalAdminPermission(IsAuthenticated):
    """
    Strictly for Administrators.
    """

    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        return is_authenticated and getattr(request.user, "role", "") == "ADMIN"


class IsAdminOrTeacherReadOnly(IsAuthenticated):
    """
    Allow GET/HEAD/OPTIONS for both Teachers and Admins, but restrict writes to Admins only.
    """

    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        role = getattr(request.user, "role", "")
        if role == "ADMIN":
            return True
        if role == "TEACHER" and request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        return False


class CanManageAcademics(IsAuthenticated):
    """
    Grants access to ADMIN users and Staff members explicitly granted the 'manage_academics' permission
    or legacy calendar/curriculum permissions.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
        
        user = request.user
        if getattr(user, 'role', '') == 'ADMIN':
            return True
            
        return (
            user.has_perm('academics.manage_academics') or
            user.has_perm('academics.manage_curriculum') or
            user.has_perm('academics.manage_academic_calendar')
        )


class CanManageTimetables(IsAuthenticated):
    """
    Grants access to ADMIN users and Staff members explicitly granted the 'manage_timetables' permission.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
            
        user = request.user
        if getattr(user, 'role', '') == 'ADMIN':
            return True
            
        return (
            user.has_perm('academics.manage_timetables') or
            user.has_perm('staff.manage_staff_assignments')
        )


class CanManageAcademicsOrTeacherReadOnly(IsAuthenticated):
    """
    Grants write access to ADMIN and 'manage_academics' staff.
    Grants read-only access to any STAFF.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
            
        user = request.user
        if getattr(user, 'role', '') == 'ADMIN':
            return True
            
        if (
            user.has_perm('academics.manage_academics') or
            user.has_perm('academics.manage_curriculum') or
            user.has_perm('academics.manage_academic_calendar')
        ):
            return True
            
        if getattr(user, 'role', '') == 'STAFF' and request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
            
        return False


class CanManageGradingWindows(IsAuthenticated):
    """
    Grants access to ADMIN users and Staff explicitly granted 'manage_grading',
    'manage_academics', or 'manage_academic_calendar'.
    Teachers and staff have read-only access to view active grading windows.
    """
    def has_permission(self, request, view):
        is_authenticated = super().has_permission(request, view)
        if not is_authenticated:
            return False
            
        user = request.user
        if getattr(user, 'role', '') == 'ADMIN':
            return True
            
        if (
            user.has_perm('academics.manage_grading') or
            user.has_perm('academics.manage_academics') or
            user.has_perm('academics.manage_academic_calendar')
        ):
            return True
            
        if getattr(user, 'role', '') in ('STAFF', 'TEACHER') and request.method in ('GET', 'HEAD', 'OPTIONS'):
            return True
            
        return False


# Aliases for backwards compatibility
CanManageAcademicCalendar = CanManageAcademics
CanManageCurriculum = CanManageAcademics
CanManageCurriculumOrTeacherReadOnly = CanManageAcademicsOrTeacherReadOnly
CanManageAcademicCalendarOrTeacherReadOnly = CanManageAcademicsOrTeacherReadOnly


class _LifecycleStepError(Exception):
    """
    Internal sentinel used to force a transaction rollback when a multi-step
    lifecycle operation fails partway through.
    """

    pass


__all__ = [name for name in globals() if not name.startswith("__")]
