from django.http import HttpResponse
import openpyxl
from .utils.excel_utils import generate_assessment_template
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.db.models import Avg, Q, Sum
from django.db import models
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from accounts.models import SecurityAuditLog
from accounts.security import record_security_event
from rest_framework import status, views
from portal.tenant_context import get_current_school_id
from portal.utils.clearance import get_student_clearance
from students.models import PromotionDecision
from django.contrib.auth import update_session_auth_hash
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .api_serializers import MeSerializer, StudentProfileSummarySerializer
from .permissions import IsTeacherUser, IsAcademicSessionActive, HasSubscriptionFeature
from .throttles import ProfileMutationThrottle, SensitiveUserActionThrottle
from ..audit import create_grade_audit_log
from ..attendance import bulk_mark_present, save_class_attendance_register
from ..class_teacher_context import build_class_attendance_context
from ..models import (
    GradeResult,
    StudentProfile,
    StaffProfile,
    AcademicYear,
    AcademicTerm,
    StudentEnrollment,
    StudentAttendanceRecord,
    ClassTeacherRemark,
    SubjectAssignment,
    SchoolForm,
    FormAssignment,
    ClassAttendanceSession,
    SchoolCalendarDay,
    Department,
    GradeAuditLog,
    GradingCriteria,
    PredefinedConductOption,
    AttendanceAuditLog,
    Subject,
)

try:
    from rest_framework_simplejwt.token_blacklist.models import (
        OutstandingToken,
        BlacklistedToken,
    )
except Exception:  # pragma: no cover - defensive fallback for environments without blacklist tables
    OutstandingToken = None
    BlacklistedToken = None


DEFAULT_GRADING_LABELS = {
    "test_1": "Test 1",
    "group_work": "Group Work",
    "test_2": "Test 2",
    "project_work": "Project Work",
    "exam_score": "Exam",
}


def revoke_user_refresh_tokens(user):
    if OutstandingToken is None or BlacklistedToken is None:
        return 0

    revoked_count = 0
    for token in OutstandingToken.objects.filter(user=user):
        _, created = BlacklistedToken.objects.get_or_create(token=token)
        if created:
            revoked_count += 1
    return revoked_count


def _serialize_grading_criteria(criteria):
    field_aliases = criteria.field_aliases or {} if criteria else {}

    def resolve_label(field_name, fallback):
        return (
            field_aliases.get(field_name)
            or field_aliases.get(f"{field_name}_max")
            or fallback
        )

    test_1_max = float(criteria.test_1_max) if criteria else 15.0
    test_2_max = float(criteria.test_2_max) if criteria else 15.0
    group_work_max = float(criteria.group_work_max) if criteria else 15.0
    project_work_max = float(criteria.project_work_max) if criteria else 15.0
    exam_max = float(criteria.exam_max) if criteria else 100.0
    ca_weightage = float(criteria.ca_weightage) if criteria else 50.0
    exam_weightage = float(criteria.exam_weightage) if criteria else 50.0

    return {
        "id": criteria.id if criteria else None,
        "name": criteria.name if criteria else "Standard Scheme",
        "test_1_max": test_1_max,
        "test_2_max": test_2_max,
        "group_work_max": group_work_max,
        "project_work_max": project_work_max,
        "exam_max": exam_max,
        "ca_weightage": ca_weightage,
        "exam_weightage": exam_weightage,
        "ca_total_max": test_1_max + test_2_max + group_work_max + project_work_max,
        "total_weight": ca_weightage + exam_weightage,
        "field_aliases": field_aliases,
        "labels": {
            field_name: resolve_label(field_name, fallback)
            for field_name, fallback in DEFAULT_GRADING_LABELS.items()
        },
        "extra_config": criteria.extra_config or {} if criteria else {},
    }


def _get_or_create_grade_for_assignment(assignment, enrollment):
    grade, _ = GradeResult.objects.get_or_create(
        school=assignment.school,
        student=enrollment.student,
        subject=assignment.subject,
        term=assignment.term,
        defaults={
            "assignment": assignment,
            "enrollment": enrollment,
        },
    )

    needs_save = False
    if grade.assignment_id != assignment.id:
        grade.assignment = assignment
        needs_save = True
    if grade.enrollment_id != enrollment.id:
        grade.enrollment = enrollment
        needs_save = True
    if needs_save:
        grade.save()

    return grade


def _get_or_create_remark_for_assignment(assignment, enrollment):
    remark, _ = ClassTeacherRemark.objects.get_or_create(
        school=assignment.school,
        student=enrollment.student,
        term=assignment.term,
        defaults={
            "enrollment": enrollment,
            "form_assignment": assignment,
        },
    )

    needs_save = False
    if remark.enrollment_id != enrollment.id:
        remark.enrollment = enrollment
        needs_save = True
    if remark.form_assignment_id != assignment.id:
        remark.form_assignment = assignment
        needs_save = True
    if needs_save:
        remark.save()

    return remark


def _validation_message(exc):
    if hasattr(exc, "message_dict"):
        return "; ".join([f"{k}: {', '.join(v)}" for k, v in exc.message_dict.items()])
    if hasattr(exc, "messages"):
        return "; ".join(exc.messages)
    return str(exc)


__all__ = [name for name in globals() if not name.startswith("__")]
