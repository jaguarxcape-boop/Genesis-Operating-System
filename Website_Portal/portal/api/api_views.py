from django.http import HttpResponse
import openpyxl
from .utils.excel_utils import generate_assessment_template
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from django.shortcuts import get_object_or_404
import datetime
from django.utils import timezone
from django.db.models import Q
from django.db import models
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from accounts.models import SecurityAuditLog
from accounts.security import record_security_event
from rest_framework import status, views
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from django.utils import timezone
from portal.tenant_context import get_current_school_id
from portal.utils.clearance import get_student_clearance

# ...existing code...

# --- Student Feature API Stubs ---
from ..models import (
    GradeResult,
    StudentProfile,
    TeacherProfile,
    AcademicYear,
    AcademicTerm,
    StudentEnrollment,
    StudentAttendanceRecord,
    ClassTeacherRemark,
    SubjectAssignmentToTeacher,
    SchoolForm,
    FormAssignmentToTeacher,
    ClassAttendanceSession,
    SchoolCalendarDay,
    Department,
    GradeAuditLog,
    GradingCriteria,
    PredefinedConductOption,
)
from students.models import PromotionDecision
from ..audit import create_grade_audit_log
from django.contrib.auth import update_session_auth_hash
from .permissions import IsTeacherUser, IsAcademicSessionActive
from .throttles import ProfileMutationThrottle, SensitiveUserActionThrottle

try:
    from rest_framework_simplejwt.token_blacklist.models import (
        OutstandingToken,
        BlacklistedToken,
    )
except (
    Exception
):  # pragma: no cover - defensive fallback for environments without blacklist tables
    OutstandingToken = None
    BlacklistedToken = None

# Attendance & Register Logic
from ..class_teacher_context import build_class_attendance_context
from ..attendance import bulk_mark_present, save_class_attendance_register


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


class StudentSubjectsView(APIView):
    """
    GET /api/subjects/
    Returns a list of subjects assigned to the student's current form for the active term.
    """

    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)

        student = user.student_profile

        # 1. Resolve Active Context (Scoped to student institution)
        school = student.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"subjects": [], "message": "No active term set."})

        # 2. Get Current Enrollment
        current_enrollment = (
            StudentEnrollment.objects.filter(student=student, is_current=True)
            .select_related("form")
            .first()
        )

        if not current_enrollment:
            return Response({"subjects": [], "message": "No current enrollment found."})

        # 3. Fetch Subjects from Teacher Assignments
        assignments = SubjectAssignmentToTeacher.objects.filter(
            form=current_enrollment.form, term=active_term
        ).select_related("subject", "teacher__user")

        subjects_data = []
        seen = set()
        for a in assignments:
            if a.subject and a.subject.id not in seen:
                subjects_data.append(
                    {
                        "id": a.subject.id,
                        "name": a.subject.name,
                        "teacher": a.teacher.user.get_full_name()
                        if a.teacher and a.teacher.user
                        else "Not Assigned",
                        "category": a.subject.department.name
                        if a.subject.department
                        else "General",
                    }
                )
                seen.add(a.subject.id)

        return Response(
            {
                "subjects": subjects_data,
                "form": current_enrollment.form.name,
                "term": active_term.get_term_display(),
            }
        )


class StudentGradesView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile
        school = student.school
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term or not active_term.results_released:
            return Response(
                {
                    "grades": [],
                    "released": False,
                    "message": "Results for this term have not yet been officially released.",
                }
            )

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "grades": [],
                    "released": True,
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "message": clearance["message"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        grades = GradeResult.objects.filter(
            student=student, term=active_term
        ).select_related("subject", "term")

        def get_remark(letter):
            mapping = {
                "A1": "Excellent",
                "B2": "Very Good",
                "B3": "Good",
                "C4": "Credit",
                "C5": "Credit",
                "C6": "Credit",
                "D7": "Pass",
                "E8": "Pass",
                "F9": "Fail",
            }
            return mapping.get(letter, "N/A")

        grade_list = [
            {
                "id": g.id,
                "subject": g.subject.name if g.subject else None,
                "score": float(g.total_score) if g.total_score is not None else None,
                "grade": g.grade_letter or "N/A",
                "remark": get_remark(g.grade_letter) if g.grade_letter else "Pending",
                "term": g.term.get_term_display() if g.term else None,
                "status": g.get_entry_status_display()
                if hasattr(g, "get_entry_status_display")
                else None,
                "is_complete": g.entry_status == GradeResult.EntryStatus.COMPLETE,
            }
            for g in grades
        ]
        return Response({"grades": grade_list, "released": True})


class StudentResultsView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "years": [],
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "message": clearance["message"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        # Results grouped by Year -> Term
        # Filter: Only show results for terms where results_released is True
        all_grades = (
            GradeResult.objects.filter(
                student=student,
                entry_status=GradeResult.EntryStatus.COMPLETE,
                term__results_released=True,
            )
            .select_related("term__year", "subject", "assignment__teacher__user")
            .order_by("-term__year__year", "-term__id", "subject__name")
        )

        years_dict = {}
        for g in all_grades:
            year_val = g.term.year.year if g.term and g.term.year else "Unknown Year"
            if year_val not in years_dict:
                years_dict[year_val] = {"year": year_val, "terms": {}}

            term_id = g.term.id if g.term else 0
            term_name = g.term.get_term_display() if g.term else "Unknown Term"

            if term_id not in years_dict[year_val]["terms"]:
                years_dict[year_val]["terms"][term_id] = {
                    "term_id": term_id,
                    "term_name": term_name,
                    "results": [],
                }

            years_dict[year_val]["terms"][term_id]["results"].append(
                {
                    "subject": g.subject.name if g.subject else "N/A",
                    "teacher": g.assignment.teacher.user.get_full_name()
                    if g.assignment and g.assignment.teacher
                    else "N/A",
                    "total": float(g.total_score) if g.total_score else 0,
                    "grade": g.grade_letter or "N/A",
                }
            )

        # Convert dicts to lists for JSON stability
        years_list = []
        for y_key in sorted(years_dict.keys(), reverse=True):
            y_data = years_dict[y_key]
            terms_list = []
            for t_key in sorted(y_data["terms"].keys(), reverse=True):
                terms_list.append(y_data["terms"][t_key])
            y_data["terms"] = terms_list
            years_list.append(y_data)

        return Response({"years": years_list})


class StudentAttendanceView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile
        school = student.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        # Filter for active term records or provide a summary sync
        records = StudentAttendanceRecord.objects.filter(student=student)

        # If we want to sync with dashboard, we can prioritize the active term's count
        term_records = (
            records.filter(session__term=active_term) if active_term else records
        )

        attendance = [
            {
                "date": r.session.calendar_day.date
                if r.session and r.session.calendar_day
                else None,
                "status": r.get_attendance_status_display()
                if hasattr(r, "get_attendance_status_display")
                else r.attendance_status,
                "term": r.session.term.get_term_display()
                if r.session and r.session.term
                else "N/A",
            }
            for r in records.select_related(
                "session__calendar_day", "session__term"
            ).order_by("-session__calendar_day__date")
        ]
        return Response(
            {
                "attendance": attendance,
                "active_term_summary": {
                    "present": term_records.filter(attendance_status="PRESENT").count(),
                    "absent": term_records.filter(attendance_status="ABSENT").count(),
                }
                if active_term
                else None,
            }
        )


class StudentRemarksView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile
        school = student.school

        # Group remarks by Term/Year to avoid mixed-tenant confusion
        remarks = (
            ClassTeacherRemark.objects.filter(student=student)
            .select_related("term__year", "form_assignment__teacher__user")
            .order_by("-term__year__year", "-term__id")
        )

        remark_list = [
            {
                "term": r.term.get_term_display() if r.term else "N/A",
                "year": r.term.year.year if r.term and r.term.year else "N/A",
                "remark": r.remark,
                "conduct": r.conduct_rating,
                "interest": r.interest,
                "teacher": r.form_assignment.teacher.user.get_full_name()
                if r.form_assignment
                and r.form_assignment.teacher
                and r.form_assignment.teacher.user
                else "System",
            }
            for r in remarks
        ]
        return Response({"remarks": remark_list})


from ..views_student import get_report_card_context


class StudentReportCardView(APIView):
    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request, term_id=None):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)

        student = user.student_profile

        # If term_id is not provided, try to find an active term.
        # If no active term exists (Year is inactive), we return 404 only if the user
        # is trying to view the "current" report card.
        school = student.school
        if term_id is None:
            active_year = AcademicYear.objects.filter(
                school=school, is_active=True
            ).first()
            active_term = (
                AcademicTerm.objects.filter(
                    school=school, is_active=True, year=active_year
                ).first()
                if active_year
                else None
            )

            if not active_term:
                # Fallback: Try to find the most recent completed term for this student
                recent_grade = (
                    GradeResult.objects.filter(student=student)
                    .order_by("-term__id")
                    .first()
                )
                if recent_grade:
                    term_id = recent_grade.term_id
                else:
                    return Response(
                        {"detail": "No academic records found for this student."},
                        status=404,
                    )
            else:
                term_id = active_term.id

        term = get_object_or_404(
            AcademicTerm.objects.select_related("year"), pk=term_id
        )

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "message": clearance["message"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        # Resolve enrollment for this term's academic year
        enrollment = (
            student.enrollments.select_related(
                "form__department", "department", "academic_year"
            )
            .filter(academic_year=term.year)
            .order_by("-is_current", "-updated_at", "-pk")
            .first()
        )

        if enrollment is None:
            return Response(
                {"detail": "No enrollment found for this term."}, status=404
            )

        if not term.report_cards_released:
            return Response(
                {"detail": "Report cards for this term have not been released yet."},
                status=403,
            )

        # --- Clearance Check ---
        clearance = get_student_clearance(student)
        if not clearance["cleared"]:
            return Response(
                {
                    "detail": clearance["message"],
                    "withheld": True,
                    "withholding_type": clearance["type"],
                    "balance": clearance.get("balance"),
                },
                status=403,
            )

        context = get_report_card_context(student, term, enrollment)
        return Response(context)


# --- Student Profile API ---
from .api_serializers import StudentProfileSummarySerializer

from ..models import (
    AcademicYear,
    AcademicTerm,
    StudentEnrollment,
    FormAssignmentToTeacher,
    ClassTeacherRemark,
    StudentAttendanceRecord,
    SchoolCalendarDay,
)


class StudentProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "No student profile found."}, status=404)
        student = user.student_profile

        # Helper functions (Scoped strictly to provided student profile school)
        school = student.school

        def _active_year():
            return (
                AcademicYear.objects.filter(school=school, is_active=True)
                .order_by("-updated_at", "-pk")
                .first()
            )

        def _active_term(active_year):
            if active_year is None:
                return None
            return (
                AcademicTerm.objects.select_related("year")
                .filter(school=school, is_active=True, year=active_year)
                .order_by("-updated_at", "-pk")
                .first()
            )

        def _resolve_enrollment(student_profile, active_year=None):
            enrollments = student_profile.enrollments.select_related(
                "academic_year", "form__department", "department"
            )
            if active_year is not None:
                active_enrollment = (
                    enrollments.filter(academic_year=active_year)
                    .order_by("-is_current", "-updated_at", "-pk")
                    .first()
                )
                if active_enrollment is not None:
                    return active_enrollment
            return enrollments.order_by("-is_current", "-updated_at", "-pk").first()

        def _current_form_teacher(enrollment, active_term):
            if enrollment is None or active_term is None:
                return None
            return (
                FormAssignmentToTeacher.objects.select_related(
                    "teacher__user", "form__department", "term__year"
                )
                .filter(form=enrollment.form, term=active_term, is_active=True)
                .first()
            )

        def _attendance_summary(student_profile, active_term, enrollment):
            if active_term is None or enrollment is None:
                return None
            records = StudentAttendanceRecord.objects.filter(
                session__term=active_term,
                student=student_profile,
                enrollment=enrollment,
                is_current=True,
            )
            present = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT
            ).count()
            late = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE
            ).count()
            absent = records.filter(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.ABSENT
            ).count()

            # Total possible days for the term
            total_possible = SchoolCalendarDay.objects.filter(
                term=active_term, day_status=SchoolCalendarDay.DayStatus.OPEN
            ).count()

            attended = present + late
            rate = (attended / total_possible * 100) if total_possible > 0 else 0

            return {
                "present": present,
                "absent": absent,
                "late": late,
                "rate": round(rate, 1),
                "total_possible": total_possible,
            }

        def _current_remark(student_profile, active_term):
            if active_term is None:
                return None
            remark = (
                ClassTeacherRemark.objects.select_related(
                    "form_assignment__teacher__user", "term__year"
                )
                .filter(student=student_profile, term=active_term)
                .first()
            )
            return remark.remark if remark else None

        active_year = _active_year()
        active_term = _active_term(active_year)
        current_enrollment = _resolve_enrollment(student, active_year)
        form_teacher_assignment = _current_form_teacher(current_enrollment, active_term)
        attendance_summary = _attendance_summary(
            student, active_term, current_enrollment
        )
        current_remark = _current_remark(student, active_term)

        # Enrollment History
        enrollment_history = []
        all_enrollments = student.enrollments.select_related(
            "academic_year", "form", "department"
        ).order_by("-academic_year__year", "-is_current")
        for enr in all_enrollments:
            enrollment_history.append(
                {
                    "year": enr.academic_year.year if enr.academic_year else "N/A",
                    "form": enr.form.name if enr.form else "N/A",
                    "department": enr.department.name if enr.department else "N/A",
                    "status": "Current" if enr.is_current else "Previous",
                }
            )

        # Form Teacher Details
        teacher_data = None
        if form_teacher_assignment:
            teacher = form_teacher_assignment.teacher
            teacher_data = {
                "name": teacher.user.get_full_name(),
                "email": teacher.user.email,
                "phone": getattr(teacher, "phone_number", "N/A"),
                "profile_picture": teacher.profile_picture.url
                if teacher.profile_picture
                else None,
            }

        data = {
            "student": {
                "id": student.id,
                "admission_number": student.admission_number,
                "full_name": user.get_full_name(),
                "email": user.email,
                "admission_date": student.admission_date,
                "gender": student.get_gender_display(),
                "nationality": student.get_nationality_display(),
                "religion": student.get_religion_display(),
                "residential_address": student.residential_address,
                "guardian_name": student.guardian_name,
                "guardian_phone": student.guardian_phone,
                "guardian_email": student.guardian_email,
                "profile_picture": student.profile_picture.url
                if student.profile_picture
                else None,
            },
            "active_year": getattr(active_year, "year", None),
            "active_term": getattr(active_term, "term", None),
            "current_enrollment": {
                "form": getattr(current_enrollment.form, "name", None)
                if current_enrollment
                else None,
                "department": getattr(current_enrollment.department, "name", None)
                if current_enrollment and current_enrollment.department
                else None,
            }
            if current_enrollment
            else None,
            "form_teacher": teacher_data,
            "enrollment_history": enrollment_history,
            "attendance_summary": attendance_summary,
            "current_remark": current_remark,
        }
        return Response(data)


"""
Auth API Views for the Portal REST API.

Endpoints provided:
  GET  /api/auth/me/           → Returns the logged-in user's profile + role-specific details
  POST /api/auth/logout/       → Blacklists the refresh token (client should discard access token)
  GET  /api/student/dashboard/ → Returns student dashboard data (grades, attendance, etc.)
"""


class HealthCheckView(views.APIView):
    """
    Heartbeat endpoint for load balancers and uptime monitoring.
    Returns 200 OK if the application process is healthy.
    """

    permission_classes = [AllowAny]  # Essential for infrastructure pings

    def get(self, request):
        return Response(
            {
                "status": "healthy",
                "timestamp": timezone.now(),
                "tenant_context": get_current_school_id() or "system",
                "version": "1.0.0-prod",
            },
            status=status.HTTP_200_OK,
        )


from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework import status
from django.db.models import Avg, Q, Sum
from datetime import datetime, timedelta
from rest_framework_simplejwt.tokens import RefreshToken
from .api_serializers import MeSerializer
from ..models import (
    StudentProfile,
    GradeResult,
    AttendanceAuditLog,
    StudentEnrollment,
    AcademicYear,
    AcademicTerm,
    FormAssignmentToTeacher,
    StudentAttendanceRecord,
    Department,
    SchoolForm,
    Subject,
    SubjectAssignmentToTeacher,
    TeacherProfile,
)


from rest_framework.parsers import MultiPartParser, FormParser, JSONParser


class MeView(APIView):
    """
    GET /api/auth/me/
    PATCH /api/auth/me/

    Returns/Updates the authenticated user's profile including their role-specific
    profile (student or teacher) if one exists.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_throttles(self):
        if self.request.method == "PATCH":
            return [ProfileMutationThrottle()]
        return []

    def get(self, request):
        serializer = MeSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        from .api_serializers import UserUpdateSerializer

        old_email = request.user.email
        old_username = request.user.username
        serializer = UserUpdateSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            request.user.refresh_from_db()
            changed_fields = []
            if old_email != request.user.email:
                changed_fields.append("email")
            if old_username != request.user.username:
                changed_fields.append("username")

            if changed_fields:
                record_security_event(
                    event_type="IDENTITY_CHANGE",
                    outcome="SUCCESS",
                    request=request,
                    user=request.user,
                    description="Updated account identity fields.",
                    metadata={"changed_fields": changed_fields},
                )
            elif any(
                field in request.data
                for field in ["phone_number", "bio", "profile_picture"]
            ):
                record_security_event(
                    event_type="PROFILE_UPDATE",
                    outcome="INFO",
                    request=request,
                    user=request.user,
                    description="Updated profile details.",
                )
            # Return updated user data
            return Response(MeSerializer(request.user).data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LogoutView(APIView):
    """
    POST /api/auth/logout/

    Accepts the refresh token in the request body and invalidates it.
    The client is responsible for discarding the access token from local storage.

    Request body:
        { "refresh": "<refresh_token>" }

    Response:
        204 No Content on success
        400 Bad Request if token is missing or already invalid
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if not refresh_token:
            return Response(
                {"detail": "Refresh token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(refresh_token)
            token.blacklist()
            record_security_event(
                event_type="LOGOUT",
                outcome="SUCCESS",
                request=request,
                user=request.user,
                description="User logged out successfully.",
            )
        except Exception:
            # Token already expired or invalid — treat as successful logout
            record_security_event(
                event_type="LOGOUT",
                outcome="INFO",
                request=request,
                user=request.user,
                description="Logout completed after token was already expired or invalid.",
            )

        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordChangeView(APIView):
    """
    POST /api/auth/password/

    Allows authenticated users to change their password.
    Requires the old password for validation.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [SensitiveUserActionThrottle]

    def post(self, request):
        from .api_serializers import PasswordChangeSerializer

        serializer = PasswordChangeSerializer(
            data=request.data, context={"request": request}
        )
        if serializer.is_valid():
            user = request.user
            if not user.check_password(serializer.validated_data["old_password"]):
                record_security_event(
                    event_type="PASSWORD_CHANGE",
                    outcome="FAILURE",
                    request=request,
                    user=user,
                    description="Password change denied because the current password was incorrect.",
                )
                return Response(
                    {"old_password": "Old password is incorrect."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            user.set_password(serializer.validated_data["new_password"])
            user.save()
            revoke_user_refresh_tokens(user)
            update_session_auth_hash(request, user)  # Keep the user logged in
            record_security_event(
                event_type="PASSWORD_CHANGE",
                outcome="SUCCESS",
                request=request,
                user=user,
                description="Password changed successfully and active refresh tokens were revoked.",
            )
            return Response(
                {"detail": "Password updated successfully."}, status=status.HTTP_200_OK
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class DashboardView(APIView):
    """
    GET /api/dashboard/

    Returns dashboard data based on user role:
      - STUDENT: Returns student dashboard (grades, attendance, etc.)
      - TEACHER: Returns teacher dashboard (classes, students, pending work, etc.)
      - ADMIN: Returns admin dashboard (placeholder)

    Dynamically serves different data based on the authenticated user's role.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        user_role = request.user.role
        school = getattr(request.user, "school", None)

        # 1. Institutional Isolation: Block access if no academic year is active
        # Admins are exempted so they can use the dashboard roadmap to fix the setup.
        session_status = "ACTIVE"
        term_active = True

        if school:
            # 1. Check for Active Year
            year_exists = AcademicYear.objects.filter(
                school=school, is_active=True
            ).exists()
            # 2. Check for Active Term
            term_exists = AcademicTerm.objects.filter(
                school=school, is_active=True
            ).exists()

            if not year_exists:
                session_status = "YEAR_INACTIVE"
                term_active = False
                # If NOT an admin, we block dashboard loading entirely with a clear state
                if user_role != "ADMIN":
                    return Response(
                        {
                            "detail": "The current academic year is inactive. Portal access is restricted during rollover.",
                            "session_status": "YEAR_INACTIVE",
                            "term_active": False,
                        },
                        status=status.HTTP_200_OK,
                    )  # Changed to 200 to allow the frontend to handle the state gracefully

            elif not term_exists:
                session_status = "TERM_INACTIVE"
                term_active = False
        if user_role == "STUDENT":
            response = self._get_student_dashboard(request.user)
        elif user_role == "PARENT":
            from students.models import StudentProfile
            student = StudentProfile.objects.filter(guardian_email=request.user.email).first()
            if not student:
                return Response(
                    {"detail": "No student profile associated with this parent email."},
                    status=status.HTTP_404_NOT_FOUND,
                )
            response = self._get_student_dashboard(request.user, parent_student=student)
        elif user_role == "TEACHER":
            response = self._get_teacher_dashboard(request.user)
        elif user_role == "ADMIN":
            response = self._get_admin_dashboard(request.user)
        else:
            return Response(
                {"detail": f"Unknown role: {user_role}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Inject session metadata for frontend behavior wiring
        if isinstance(response.data, dict):
            response.data["session_status"] = session_status
            response.data["term_active"] = term_active

        return response

    def _get_student_dashboard(self, user, parent_student=None):
        """Build student dashboard data using current system models"""
        try:
            if parent_student:
                student = parent_student
            else:
                student = StudentProfile.objects.get(user=user)
        except StudentProfile.DoesNotExist:
            return Response({"detail": "Student profile not found."}, status=404)

        # 1. Resolve Active Context (Scoped strictly to the institutional tenant)
        school = student.school

        # Resolve Ledger Balance
        from finance.models import StudentLedgerAccount

        ledger = StudentLedgerAccount.objects.filter(student=student).first()
        ledger_balance = float(ledger.balance) if ledger else 0.0

        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        # 2. Get Current Enrollment
        current_enrollment = (
            StudentEnrollment.objects.filter(student=student, is_current=True)
            .select_related("form", "academic_year")
            .first()
        )

        if not current_enrollment:
            current_form = "Not Enrolled"
            form_teacher_name = "N/A"
        else:
            current_form = (
                current_enrollment.form.name if current_enrollment.form else "N/A"
            )
            # Find class teacher for this form and term
            teacher_assignment = (
                FormAssignmentToTeacher.objects.filter(
                    form=current_enrollment.form, term=active_term, is_active=True
                )
                .select_related("teacher__user")
                .first()
            )
            form_teacher_name = (
                teacher_assignment.teacher.user.get_full_name()
                if teacher_assignment
                else "Not Assigned"
            )

        # 3. Stats Calculations
        # Average grade (using latest results)
        avg_grade = None
        if active_term and active_term.results_released:
            avg_grade_agg = GradeResult.objects.filter(
                student=student,
                term=active_term,
                entry_status=GradeResult.EntryStatus.COMPLETE,
            ).aggregate(avg=Avg("total_score"))
            avg_grade = avg_grade_agg["avg"]  # Distinguish 0.0 from None

        # 4. Historical Trend Calculation
        # Look for the immediate previous term to calculate performance delta
        prev_avg_grade = None
        if active_term:
            # Term order logic: THIRD_TERM -> SECOND_TERM -> FIRST_TERM
            term_order = {
                "THIRD_TERM": "SECOND_TERM",
                "SECOND_TERM": "FIRST_TERM",
                "FIRST_TERM": None,
            }
            prev_term_choice = term_order.get(active_term.term)

            # If FIRST_TERM, look for THIRD_TERM of the previous academic year
            lookup_term = None
            if prev_term_choice:
                lookup_term = AcademicTerm.objects.filter(
                    school=school, year=active_year, term=prev_term_choice
                ).first()
            else:
                prev_year = (
                    AcademicYear.objects.filter(
                        school=school, starts_at__lt=active_year.starts_at
                    )
                    .order_by("-starts_at")
                    .first()
                )
                if prev_year:
                    lookup_term = AcademicTerm.objects.filter(
                        school=school, year=prev_year, term="THIRD_TERM"
                    ).first()

            if lookup_term:
                prev_avg_grade = GradeResult.objects.filter(
                    student=student,
                    term=lookup_term,
                    entry_status=GradeResult.EntryStatus.COMPLETE,
                ).aggregate(avg=Avg("total_score"))["avg"]

        # Calculate delta
        trend_value = None
        if avg_grade is not None and prev_avg_grade is not None and prev_avg_grade > 0:
            trend_value = float(((avg_grade - prev_avg_grade) / prev_avg_grade) * 100)

        # Attendance Percentage
        attendance_records = StudentAttendanceRecord.objects.filter(
            student=student, session__term=active_term, is_current=True
        )
        total_sessions = attendance_records.count()
        attended_count = attendance_records.filter(
            attendance_status__in=[
                StudentAttendanceRecord.AttendanceStatus.PRESENT,
                StudentAttendanceRecord.AttendanceStatus.LATE,
                StudentAttendanceRecord.AttendanceStatus.MEDICAL,
            ]
        ).count()
        attendance_percentage = (
            (attended_count / total_sessions * 100) if total_sessions > 0 else 0
        )

        # Subjects count and status
        subjects_recorded = 0
        subjects_completed = 0
        wip_count = 0
        if active_term and active_term.results_released:
            grade_results = GradeResult.objects.filter(
                student=student, term=active_term
            )
            subjects_recorded = grade_results.count()
            subjects_completed = grade_results.filter(
                entry_status=GradeResult.EntryStatus.COMPLETE
            ).count()
            wip_count = subjects_recorded - subjects_completed

        # Total assigned subjects for this form
        total_assigned = 0
        academic_level = "Scholar"
        if current_enrollment and active_term:
            total_assigned = SubjectAssignmentToTeacher.objects.filter(
                form=current_enrollment.form, term=active_term
            ).count()
            if current_enrollment.form.department:
                academic_level = current_enrollment.form.department.name
            elif "JHS" in current_enrollment.form.name.upper():
                academic_level = "Junior High School"
            elif (
                "Primary" in current_enrollment.form.name.upper()
                or "Class" in current_enrollment.form.name.upper()
            ):
                academic_level = "Primary School"

        # Class teacher remark
        term_remark = None
        if active_term and active_term.results_released:
            remark_obj = ClassTeacherRemark.objects.filter(
                student=student, term=active_term
            ).first()
            term_remark = remark_obj.remark if remark_obj else None

        # Conduct Points calculation
        from students.models import ConductTransaction, DisciplinaryIncident
        from students.serializers import DisciplinaryIncidentSerializer, ConductTransactionSerializer
        
        term_conduct_score = 0
        conduct_grade = 'Excellent (A)'
        conduct_remark = "Exemplary conduct and discipline demonstrated throughout the term."
        promotion_status = "Promoted"
        incidents_data = []
        merits_data = []
        
        if active_term:
            term_conduct_score = ConductTransaction.objects.filter(
                student=student,
                term=active_term
            ).aggregate(total=Sum('points'))['total'] or 0
            
            if term_conduct_score >= 0:
                conduct_grade = 'Excellent (A)'
                conduct_remark = "Exemplary conduct and discipline demonstrated throughout the term."
            elif term_conduct_score >= -5:
                conduct_grade = 'Very Good (B)'
                conduct_remark = "Good behavior with minor lapses."
            elif term_conduct_score >= -15:
                conduct_grade = 'Satisfactory (C)'
                conduct_remark = "Satisfactory behavior, but needs improvement in certain areas."
            else:
                conduct_grade = 'Needs Improvement (F)'
                conduct_remark = "Conduct is unsatisfactory. Immediate corrective action required."
                
            has_active_severe = DisciplinaryIncident.objects.filter(
                student=student,
                term__year=active_term.year,
                is_served=False,
                severity__in=['MAJOR', 'SEVERE']
            ).exists()
            
            year_demerits = ConductTransaction.objects.filter(
                student=student,
                term__year=active_term.year
            ).aggregate(total=Sum('points'))['total'] or 0
            
            year_merits = ConductTransaction.objects.filter(
                student=student,
                term__year=active_term.year,
                points__gt=0
            ).aggregate(total=Sum('points'))['total'] or 0
            
            is_held = False
            if has_active_severe or year_demerits <= -50:
                if year_merits >= 20 and year_demerits >= -52:
                    is_held = False
                else:
                    is_held = True
                    
            if is_held:
                promotion_status = "Held for Conduct"
            elif year_demerits <= -40:
                promotion_status = "Borderline / Pending Review"
            else:
                promotion_status = "Promoted"
                
            incidents_qs = DisciplinaryIncident.objects.filter(student=student, term=active_term)
            incidents_data = DisciplinaryIncidentSerializer(incidents_qs, many=True).data
            
            merits_qs = ConductTransaction.objects.filter(student=student, term=active_term, points__gt=0)
            merits_data = ConductTransactionSerializer(merits_qs, many=True).data

        # Recent grades (last 5) - only from released terms
        recent_grades_qs = (
            GradeResult.objects.filter(
                student=student,
                entry_status=GradeResult.EntryStatus.COMPLETE,
                term__results_released=True,
            )
            .select_related("term", "subject")
            .order_by("-term__year__year", "-term__id", "-id")[:5]
        )

        recent_grades = [
            {
                "subject": g.subject.name if g.subject else "N/A",
                "score": float(g.total_score) if g.total_score else 0,
                "term": g.term.get_term_display() if g.term else "N/A",
            }
            for g in recent_grades_qs
        ]

        return Response(
            {
                "role": "STUDENT",
                "active_year": active_year.year if active_year else "N/A",
                "active_term": active_term.get_term_display() if active_term else "N/A",
                "active_term_id": active_term.id if active_term else None,
                "is_term_locked": active_term.is_locked if active_term else False,
                "results_released": active_term.results_released
                if active_term
                else False,
                "report_cards_released": active_term.report_cards_released
                if active_term
                else False,
                "current_form": current_form,
                "academic_level": academic_level,
                "form_teacher": {
                    "name": form_teacher_name,
                    "email": teacher_assignment.teacher.user.email
                    if teacher_assignment
                    else None,
                    "avatar": teacher_assignment.teacher.profile_picture.url
                    if teacher_assignment and teacher_assignment.teacher.profile_picture
                    else None,
                },
                "avg_grade": round(float(avg_grade), 1)
                if avg_grade is not None
                else None,
                "performance_trend": round(trend_value, 1)
                if trend_value is not None
                else None,
                "attendance_percentage": round(float(attendance_percentage), 1),
                "ledger_balance": ledger_balance,
                "subjects_completed": subjects_completed,
                "subjects_total": total_assigned or subjects_recorded,
                "work_in_progress_count": wip_count,
                "recent_grades": recent_grades,
                "term_remark": term_remark,
                "attendance_summary": {
                    "present": attended_count,
                    "absent": total_sessions - attended_count,
                },
                "conduct": {
                    "score": term_conduct_score,
                    "grade": conduct_grade,
                    "remark": conduct_remark,
                    "promotion_status": promotion_status,
                    "incidents": incidents_data,
                    "merits": merits_data
                }
            }
        )

    def _get_teacher_dashboard(self, user):
        """Build teacher dashboard data using current system models"""
        try:
            teacher_profile = user.teacher_profile
        except AttributeError:
            return Response(
                {"detail": "Teacher profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # 1. Resolve Active Context (Scoped to teacher institution)
        school = teacher_profile.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"detail": "No active term set."}, status=400)

        # 2. Form Tutor Assignments
        form_assignments = FormAssignmentToTeacher.objects.filter(
            teacher=teacher_profile, term=active_term, is_active=True
        ).select_related("form")

        form_tutor_data = [
            {"id": fa.id, "form_id": fa.form_id, "name": fa.form.name}
            for fa in form_assignments
        ]

        # 3. Subject Teacher Assignments
        subject_assignments = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher_profile, term=active_term
        ).select_related("subject", "form")

        # 4. Stats Calculations
        # Total unique students reachable (in assigned forms or subject classes)
        tutor_student_ids = set(
            StudentEnrollment.objects.filter(
                form_id__in=[f["form_id"] for f in form_tutor_data],
                academic_year=active_year,
                is_current=True,
            ).values_list("student_id", flat=True)
        )

        subject_form_ids = [sa.form_id for sa in subject_assignments]
        subject_student_ids = set(
            StudentEnrollment.objects.filter(
                form_id__in=subject_form_ids, academic_year=active_year, is_current=True
            ).values_list("student_id", flat=True)
        )

        total_students = len(tutor_student_ids.union(subject_student_ids))

        # Pending Grades (Grade results where some components are missing)
        # Logic: Find GradeResults for this teacher's subject assignments that aren't COMPLETE
        pending_grades_count = (
            GradeResult.objects.filter(
                assignment__in=subject_assignments, term=active_term
            )
            .exclude(entry_status=GradeResult.EntryStatus.COMPLETE)
            .count()
        )

        # Compile teacher dashboard data
        dashboard_data = {
            "role": "TEACHER",
            "active_year": active_year.year if active_year else "N/A",
            "active_term": active_term.get_term_display() if active_term else "N/A",
            "classes_count": len(form_tutor_data),
            "subjects_count": subject_assignments.count(),
            "students_count": total_students,
            "pending_corrections": pending_grades_count,
            "form_tutor_assignments": [
                {
                    "id": fa.id,
                    "name": fa.form.name,
                    "department": fa.form.department.name
                    if fa.form.department
                    else "N/A",
                    "active_students": StudentEnrollment.objects.filter(
                        form=fa.form, academic_year=active_year, is_current=True
                    ).count(),
                    "subjects_this_term": SubjectAssignmentToTeacher.objects.filter(
                        form=fa.form, term=active_term
                    ).count(),
                    "marks_stats": {
                        "finalized": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.COMPLETE,
                        ).count(),
                        "draft": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.IN_PROGRESS,
                        ).count(),
                        "pending": GradeResult.objects.filter(
                            enrollment__form=fa.form,
                            term=active_term,
                            entry_status=GradeResult.EntryStatus.EMPTY,
                        ).count(),
                    },
                    "missing_guardian_count": StudentEnrollment.objects.filter(
                        form=fa.form, academic_year=active_year, is_current=True
                    )
                    .filter(
                        Q(student__guardian_name__isnull=True)
                        | Q(student__guardian_name="")
                        | Q(student__guardian_phone__isnull=True)
                        | Q(student__guardian_phone="")
                    )
                    .count(),
                    "today_attendance_marked": ClassAttendanceSession.objects.filter(
                        form_assignment=fa, calendar_day__date=timezone.now().date()
                    )
                    .filter(is_submitted=True)
                    .exists(),
                }
                for fa in form_assignments
            ],
            "subject_assignments": [
                {"id": sa.id, "subject": sa.subject.name, "form": sa.form.name}
                for sa in subject_assignments
            ],
        }

        return Response(dashboard_data)

    def _get_admin_dashboard(self, user):
        """Build admin dashboard data with Granular Readiness Algorithm"""
        from finance.models import FeeCategory, FeeStructure

        school = user.school
        if not school:
            # Fallback context check
            from ..tenant_context import get_current_school

            school = get_current_school()

        # 1. Base Counts
        count_students = StudentProfile.objects.filter(school=school).count()
        count_teachers = TeacherProfile.objects.filter(school=school).count()
        count_forms = SchoolForm.objects.filter(school=school).count()
        count_enrollments = StudentEnrollment.objects.filter(school=school).count()

        # 2. Roadmap Components (The 7 Pillars)
        active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
        active_term = AcademicTerm.objects.filter(
            year__school=school, is_active=True
        ).first()

        # Pillar 1: Institutional Foundation
        id_ready = bool(school.motto)
        logo_ready = bool(school.logo)
        contact_ready = bool(
            school.phone_number or school.contact_email or school.address
        )

        # Pillar 2: Temporal Infrastructure
        year_ready = AcademicYear.unfiltered_objects.filter(school=school).exists()
        term_ready = AcademicTerm.unfiltered_objects.filter(
            year__school=school
        ).exists()
        calendar_ready = (
            SchoolCalendarDay.objects.filter(term=active_term).exists()
            if active_term
            else False
        )

        # Pillar 3: Academic Structure
        depts_ready = Department.objects.filter(school=school).exists()
        forms_ready = count_forms > 0
        subjects_ready = Subject.objects.filter(school=school).exists()

        # Pillar 4: Governance & Faculty
        staff_ready = count_teachers > 0
        hods_ready = Department.objects.filter(
            school=school, head_of_department__isnull=False
        ).exists()
        tutors_ready = FormAssignmentToTeacher.unfiltered_objects.filter(
            term__year__school=school, is_active=True
        ).exists()

        # Pillar 5: Operational Protocols
        grading_ready = GradingCriteria.objects.filter(school=school).exists()
        mapping_ready = (
            Subject.objects.filter(school=school, forms__isnull=False)
            .distinct()
            .exists()
        )
        assignments_ready = SubjectAssignmentToTeacher.unfiltered_objects.filter(
            term__year__school=school
        ).exists()

        # Pillar 6: Financial Architecture
        fee_cats_ready = FeeCategory.objects.filter(school=school).exists()
        fee_structs_ready = FeeStructure.objects.filter(school=school).exists()

        # Pillar 7: Population & Engagement
        students_ready = count_students > 0
        enrollment_ready = count_enrollments > 0

        # 3. Roadmap Synthesis (For Frontend Checklist)
        roadmap = {
            "id_ready": id_ready,
            "logo_ready": logo_ready,
            "contact_ready": contact_ready,
            "year_ready": year_ready,
            "term_ready": term_ready,
            "calendar_ready": calendar_ready,
            "depts_ready": depts_ready,
            "forms_ready": forms_ready,
            "subjects_ready": subjects_ready,
            "staff_ready": staff_ready,
            "hods_ready": hods_ready,
            "tutors_ready": tutors_ready,
            "grading_ready": grading_ready,
            "mapping_ready": mapping_ready,
            "assignments_ready": assignments_ready,
            "fee_cats_ready": fee_cats_ready,
            "fee_structs_ready": fee_structs_ready,
            "students_ready": students_ready,
            "enrollment_ready": enrollment_ready,
            "structural_ready": depts_ready and forms_ready,
            "temporal_ready": year_ready and term_ready,
            "curriculum_ready": subjects_ready,
        }

        # Calculate score based on atomic pillars
        atomic_keys = [
            "id_ready",
            "contact_ready",
            "year_ready",
            "term_ready",
            "depts_ready",
            "forms_ready",
            "subjects_ready",
            "staff_ready",
            "grading_ready",
            "fee_structs_ready",
            "students_ready",
        ]
        score = int(sum(roadmap[k] for k in atomic_keys) / len(atomic_keys) * 100)

        # Add convenience aggregate keys for sequence grouping
        roadmap.update(
            {
                "identity_ready": id_ready and logo_ready and contact_ready,
                "population_ready": enrollment_ready,
            }
        )

        # 5. Rollover Specific Intelligence
        # Find students from the PREVIOUS year who need decisions
        last_year = (
            AcademicYear.objects.filter(school=school, is_active=False)
            .order_by("-year")
            .first()
        )
        pending_promotions = 0
        if last_year:
            enrolled_last_year = StudentEnrollment.objects.filter(
                academic_year=last_year, is_current=False
            ).values_list("student_id", flat=True)
            decided_ids = PromotionDecision.objects.filter(
                from_enrollment__academic_year=last_year
            ).values_list("student_id", flat=True)
            pending_promotions = len(set(enrolled_last_year) - set(decided_ids))

        # Financial Arrears Summary
        from finance.models import StudentLedgerAccount

        unsettled_arrears = (
            StudentLedgerAccount.objects.filter(school=school, balance__lt=0).aggregate(
                total=Sum("balance")
            )["total"]
            or 0
        )

        # 6. Suggested Tasks (Strategic Core)
        tasks = []
        if not term_ready:
            tasks.append(
                {
                    "id": "setup_calendar",
                    "label": "Configure Academic Calendar",
                    "path": "/admin/academics?tab=calendar",
                }
            )
        if pending_promotions > 0:
            tasks.append(
                {
                    "id": "promote_students",
                    "label": f"Promote {pending_promotions} Students",
                    "path": "/admin/lifecycle?tab=promotions",
                }
            )
        if not fee_structs_ready:
            tasks.append(
                {
                    "id": "setup_fees",
                    "label": "Define New Fee Structures",
                    "path": "/admin/finance?tab=setup",
                }
            )
        if unsettled_arrears < 0:
            tasks.append(
                {
                    "id": "carry_arrears",
                    "label": "Perform Financial Rollover",
                    "path": "/admin/finance?tab=rollover",
                }
            )

        unsubmitted_teachers_count = 0
        total_unrecorded_grades = 0

        if active_term:
            from staff.models import SubjectAssignmentToTeacher
            from academics.models import GradeResult

            # Get all subject assignments to teachers for this term
            assignments = SubjectAssignmentToTeacher.objects.filter(school=school, term=active_term)
            
            # Get current enrollments
            enrollments = StudentEnrollment.objects.filter(
                school=school, 
                academic_year=active_term.year, 
                is_current=True
            )
            
            unsubmitted_teachers = set()
            for assignment in assignments:
                form_students = enrollments.filter(form=assignment.form)
                student_count = form_students.count()
                if student_count == 0:
                    continue
                
                # Get existing COMPLETE grades
                complete_grades_count = GradeResult.objects.filter(
                    school=school,
                    term=active_term,
                    subject=assignment.subject,
                    student__in=[e.student_id for e in form_students],
                    entry_status='COMPLETE'
                ).count()
                
                unrecorded_in_assignment = student_count - complete_grades_count
                if unrecorded_in_assignment > 0:
                    total_unrecorded_grades += unrecorded_in_assignment
                    unsubmitted_teachers.add(assignment.teacher_id)
            
            unsubmitted_teachers_count = len(unsubmitted_teachers)

        dashboard_data = {
            "role": "ADMIN",
            "readiness_score": score,
            "active_year": active_year.year if active_year else None,
            "active_term": active_term.get_term_display() if active_term else None,
            "counts": {
                "total_students": count_students,
                "total_teachers": count_teachers,
                "total_enrollments": count_enrollments,
                "total_forms": count_forms,
                "pending_promotions": pending_promotions,
                "unsettled_arrears": float(abs(unsettled_arrears)),
                "unsubmitted_teachers": unsubmitted_teachers_count,
                "unrecorded_grades": total_unrecorded_grades,
            },
            "roadmap": roadmap,
            "tasks": tasks,
            "loading": False,
        }

        return Response(dashboard_data)


# --- Teacher Portal API Views ---


class TeacherAssignmentsView(APIView):
    """
    GET /api/teacher/assignments/
    Returns all subjects and forms assigned to the teacher for the active term.
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        if request.user.role != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher = request.user.teacher_profile
        school = teacher.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"detail": "No active term found."}, status=400)

        # Subject Assignments
        subjects = SubjectAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term
        ).select_related("subject", "form")

        # Form Tutor Assignments
        forms = FormAssignmentToTeacher.objects.filter(
            teacher=teacher, term=active_term, is_active=True
        ).select_related("form")

        data = {
            "term": active_term.get_term_display(),
            "academic_year": active_year.year if active_year else "N/A",
            "subjects": [
                {
                    "id": s.id,
                    "subject_name": s.subject.name,
                    "form_name": s.form.name,
                    "student_count": StudentEnrollment.objects.filter(
                        form=s.form, academic_year=active_year, is_current=True
                    ).count(),
                }
                for s in subjects
            ],
            "forms": [
                {
                    "id": f.id,  # Use Assignment PK
                    "form_name": f.form.name,
                    "student_count": StudentEnrollment.objects.filter(
                        form=f.form, academic_year=active_year, is_current=True
                    ).count(),
                }
                for f in forms
            ],
        }
        return Response(data)


class TeacherClassStudentsView(APIView):
    """
    GET /api/teacher/class-students/
    Returns list of students for a specific assignment (Subject or Form Tutor).
    Query Params: assignment_id, type (SUBJECT|FORM)
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        assign_id = request.query_params.get("assignment_id")
        assign_type = request.query_params.get("type")  # 'SUBJECT' or 'FORM'

        if not assign_id or not assign_type:
            return Response({"detail": "Missing parameters."}, status=400)

        students_data = []
        teacher = request.user.teacher_profile
        school = teacher.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if assign_type == "SUBJECT":
            # 1. Fetch assignment and context
            assignment = get_object_or_404(
                SubjectAssignmentToTeacher, pk=assign_id, teacher=teacher
            )
            term = assignment.term
            year = term.year
            form = assignment.form

            # 2. Get eligible enrollments for this assignment (respecting core/elective rules and active year)
            from portal.grade_context import eligible_enrollments_for_assignment
            enrollments = eligible_enrollments_for_assignment(assignment)

            for enr in enrollments:
                # 3. Find or Create Grade Record for this specific term
                # We use get_or_create with (student, subject, term) which is unique.
                # However, we must ensure 'assignment' and 'enrollment' are linked if they are currently null.
                grade = _get_or_create_grade_for_assignment(assignment, enr)

                students_data.append(
                    {
                        "id": enr.student.id,
                        "admission_number": enr.student.admission_number,
                        "name": enr.student.user.get_full_name(),
                        "grade_id": grade.id,
                        "scores": {
                            "test_1": float(grade.test_1)
                            if grade.test_1 is not None
                            else None,
                            "test_2": float(grade.test_2)
                            if grade.test_2 is not None
                            else None,
                            "group_work": float(grade.group_work)
                            if grade.group_work is not None
                            else None,
                            "project_work": float(grade.project_work)
                            if grade.project_work is not None
                            else None,
                            "exam_score": float(grade.exam_score)
                            if grade.exam_score is not None
                            else None,
                        },
                        "status": grade.entry_status,
                        "total": float(grade.total_score)
                        if grade.total_score is not None
                        else None,
                        "is_complete": grade.is_complete,
                        "can_edit": not term.is_locked,
                    }
                )

        elif assign_type == "FORM":
            # 1. Fetch form assignment and context
            # NOTE: assign_id is the ID of the FormAssignmentToTeacher, not the SchoolForm
            form_assignment = get_object_or_404(
                FormAssignmentToTeacher, pk=assign_id, teacher=teacher, is_active=True
            )
            form = form_assignment.form
            term = form_assignment.term
            year = term.year

            # Promotion UI is editable only in THIRD_TERM
            is_third_term = bool(term and str(term.term) == "THIRD_TERM")

            # Destination forms should follow the school-defined promotion chain
            # (SchoolForm.next_form). This avoids empty dropdowns.
            to_form_options = []
            if is_third_term and getattr(form, "next_form_id", None):
                to_form_options = [
                    {
                        "id": form.next_form_id,
                        "name": form.next_form.name
                        if form.next_form
                        else form.next_form_id,
                    }
                ]

            # 2. Get students in this form for this SPECIFIC year
            if year.is_active:
                enrollments = StudentEnrollment.objects.filter(form=form, is_current=True)
            else:
                enrollments = StudentEnrollment.objects.filter(form=form, academic_year=year)
                
            enrollments = enrollments.select_related("student__user")

            # Determine existing promotion destination for each student (only for third term)
            next_year_for_decision = None
            if is_third_term:
                next_year_for_decision = (
                    AcademicYear.objects.filter(
                        school=year.school, starts_at__gt=year.starts_at
                    )
                    .order_by("starts_at")
                    .first()
                )

            for enr in enrollments:
                # 3. Find or Create Remark Record for this specific term/assignment
                remark_obj = _get_or_create_remark_for_assignment(form_assignment, enr)

                promo_decision = ""
                promo_to_form = None

                if is_third_term and next_year_for_decision:
                    pd = PromotionDecision.objects.filter(
                        school=year.school,
                        student_id=enr.student.id,
                        from_enrollment_id=enr.id,
                        to_academic_year_id=next_year_for_decision.id,
                    ).first()
                    if pd:
                        promo_decision = pd.decision or ""
                        promo_to_form = pd.to_form_id

                students_data.append(
                    {
                        "id": enr.student.id,
                        "admission_number": enr.student.admission_number,
                        "name": enr.student.user.get_full_name(),
                        "guardian_name": enr.student.guardian_name,
                        "guardian_phone": enr.student.guardian_phone,
                        "remark_id": remark_obj.id,
                        "remark": remark_obj.remark,
                        "conduct": remark_obj.conduct_rating,
                        "interest": remark_obj.interest,
                        "promotion_decision": promo_decision,
                        "promotion_to_form": promo_to_form,
                        "to_form_options": to_form_options,
                    }
                )

        # Fetch criteria (Priority: Term-specific -> Global Active -> Auto-Provisioned Default)
        # Note: If assign_type is SUBJECT, 'term' is defined. If FORM, we use active_term.
        target_term = term if assign_type == "SUBJECT" else active_term
        from academics.models import resolve_or_provision_grading_criteria
        criteria = resolve_or_provision_grading_criteria(school, target_term)

        conduct_options = []
        if assign_type == "FORM":
            conduct_options = list(
                PredefinedConductOption.objects.filter(school=school, is_active=True)
                .order_by("label")
                .values_list("label", flat=True)
            )

        return Response(
            {
                "students": students_data,
                "is_locked": target_term.is_locked if target_term else False,
                "criteria": _serialize_grading_criteria(criteria),
                "conduct_options": conduct_options,
            }
        )


class TeacherAssignmentDetailView(APIView):
    """
    GET /api/teacher/assignment-detail/<assignment_id>/
    Returns assignment statistics and grade distributions.
    """

    permission_classes = [IsAuthenticated, IsAcademicSessionActive]

    def get(self, request, assignment_id):
        if request.user.role != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher = request.user.teacher_profile
        assignment = get_object_or_404(
            SubjectAssignmentToTeacher, pk=assignment_id, teacher=teacher
        )

        grades = GradeResult.objects.filter(assignment=assignment).select_related(
            "student__user"
        )

        grade_distribution = {}
        ca_total = exam_total = overall_total = 0
        count = 0

        student_list = []
        for g in grades:
            if g.is_complete:
                letter = g.grade_letter
                grade_distribution[letter] = grade_distribution.get(letter, 0) + 1
                ca_total += g.ca_subtotal
                exam_total += g.exam_score or 0
                overall_total += g.total_score or 0
                count += 1

            student_list.append(
                {
                    "name": g.student.user.get_full_name(),
                    "admission_number": g.student.admission_number,
                    "total_score": g.total_score,
                    "grade": g.grade_letter,
                    "status": g.entry_status,
                    "completion": g.completion_percentage,
                }
            )

        data = {
            "subject": assignment.subject.name,
            "form": assignment.form.name,
            "term": assignment.term.get_term_display(),
            "analytics": {
                "ca_average": round(ca_total / count, 2) if count > 0 else 0,
                "exam_average": round(exam_total / count, 2) if count > 0 else 0,
                "overall_average": round(overall_total / count, 2) if count > 0 else 0,
                "grade_distribution": grade_distribution,
                "total_students": grades.count(),
                "completed_count": count,
            },
            "students": student_list,
        }
        return Response(data)


class TeacherClassAnalyticsView(APIView):
    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type")

        if not assignment_id or not assignment_type:
            return Response(
                {"error": "assignment_id and type are required"}, status=400
            )

        teacher = request.user.teacher_profile
        school = teacher.school

        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = assignment.subject
            term = assignment.term
        else:
            assignment = get_object_or_404(
                FormAssignmentToTeacher, pk=assignment_id, teacher=teacher
            )
            form = assignment.form
            subject = None
            term = assignment.term

        from django.db.models import Avg, Count, Q

        # 1. Base Query
        grades_query = GradeResult.objects.filter(term=term, school=school)
        if subject:
            grades_query = grades_query.filter(subject=subject)

        if term.year.is_active:
            enrollments_qs = StudentEnrollment.objects.filter(form=form, is_current=True)
        else:
            enrollments_qs = StudentEnrollment.objects.filter(form=form, academic_year=term.year)

        enrollments = enrollments_qs.values_list("student_id", flat=True)
        grades = grades_query.filter(student_id__in=enrollments).select_related(
            "student__user"
        )

        # 2. Aggregates
        stats = grades.aggregate(
            avg_score=Avg("total_score"),
            pass_count=Count("id", filter=Q(total_score__gte=50)),
            total_count=Count("id"),
        )

        avg_score = float(stats["avg_score"]) if stats["avg_score"] else 0
        total_count = stats["total_count"]
        pass_rate = (stats["pass_count"] / total_count * 100) if total_count > 0 else 0

        # 3. Distribution
        distribution = (
            grades.values("grade_letter")
            .annotate(count=Count("id"))
            .order_by("grade_letter")
        )

        # 4. Student Lists
        at_risk = grades.filter(total_score__lt=50).order_by("total_score")[:10]
        top_performers = grades.order_by("-total_score")[:5]

        # 5. Trend (Same subject/form over time)
        trend = []
        if subject:
            past_grades = (
                GradeResult.objects.filter(
                    school=school, subject=subject, enrollment__form=form
                )
                .values("term__term", "term__year__year")
                .annotate(avg=Avg("total_score"))
                .order_by("term__year__starts_at", "term__id")
            )

            for pg in past_grades:
                label = f"{pg['term__term'].split('_')[0].capitalize()} {pg['term__year__year']}"
                trend.append(
                    {"label": label, "value": float(pg["avg"]) if pg["avg"] else 0}
                )

        return Response(
            {
                "overview": {
                    "average": round(avg_score, 1),
                    "pass_rate": round(pass_rate, 1),
                    "total_students": total_count,
                },
                "distribution": [
                    {"grade": (d["grade_letter"] or "N/A"), "count": d["count"]}
                    for d in distribution
                ],
                "at_risk": [
                    {
                        "id": g.student.id,
                        "name": g.student.user.get_full_name(),
                        "subject": g.subject.name if not subject else None,
                        "score": float(g.total_score) if g.total_score else 0,
                    }
                    for g in at_risk
                ],
                "top_performers": [
                    {
                        "id": g.student.id,
                        "name": g.student.user.get_full_name(),
                        "subject": g.subject.name if not subject else None,
                        "score": float(g.total_score) if g.total_score else 0,
                    }
                    for g in top_performers
                ],
                "trend": trend,
            }
        )


class TeacherGradeSubmitView(APIView):
    """
    POST /api/teacher/submit-grades/
    Handles saving grades (individual or bulk).
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        grades_data = request.data.get(
            "grades", []
        )  # Expect array of {grade_id: X, scores: {test_1: Y, ...}}

        updated_count = 0
        error_count = 0
        errors = []

        teacher = request.user.teacher_profile

        for item in grades_data:
            grade_id = item.get("grade_id")
            scores = item.get("scores", {})

            if not grade_id:
                continue

            try:
                # Ensure teacher owns this grade result through the assignment
                grade = GradeResult.objects.select_related("assignment", "term").get(
                    pk=grade_id, assignment__teacher=teacher
                )

                # Capture old values for auditing
                initial_values = {}
                for field in GradeResult.RAW_SCORE_FIELDS:
                    initial_values[field] = getattr(grade, field)

                # Update scores
                changed_fields = []
                for field in GradeResult.RAW_SCORE_FIELDS:
                    if field not in scores:  # Skip fields not sent in payload
                        continue

                    val = scores.get(field)
                    # Convert to Decimal/None for comparison (Model uses DecimalField)
                    from decimal import Decimal, InvalidOperation

                    try:
                        new_val = (
                            None if (val == "" or val is None) else Decimal(str(val))
                        )
                    except (InvalidOperation, ValueError):
                        continue  # Skip invalid numeric inputs

                    old_val = initial_values[field]

                    if new_val != old_val:
                        setattr(grade, field, new_val)
                        changed_fields.append((field, old_val, new_val))

                if changed_fields:
                    grade.full_clean()
                    # grade.save() triggers recalculation of derived totals/status.
                    grade.save()

                    # Create audit logs
                    for field, old_v, new_v in changed_fields:
                        create_grade_audit_log(
                            grade_result=grade,
                            assignment=grade.assignment,
                            term=grade.term,
                            teacher=teacher,
                            field_name=field,
                            old_value=float(old_v) if old_v is not None else None,
                            new_value=float(new_v) if new_v is not None else None,
                            ip_address=request.META.get("REMOTE_ADDR"),
                            user_agent=request.META.get("HTTP_USER_AGENT"),
                        )
                    updated_count += 1
            except GradeResult.DoesNotExist:
                error_count += 1
                errors.append(f"Grade {grade_id}: not found for this teacher.")
            except (ValidationError, Exception) as e:
                error_count += 1
                errors.append(f"Grade {grade_id}: {_validation_message(e)}")
                continue

        return Response(
            {
                "success": True,
                "updated_count": updated_count,
                "error_count": error_count,
                "errors": errors,
            }
        )


class TeacherAttendanceSubmitView(APIView):
    """
    POST /api/teacher/submit-attendance/
    Records attendance for a form on a specific date.
    Body: { form_id: X, date: 'YYYY-MM-DD', records: [{ student_id: Y, status: 'PRESENT'|'ABSENT'|... }] }
    """

    permission_classes = [IsTeacherUser]

    def post(self, request):

        form_id = request.data.get("form_id")
        date_str = request.data.get("date")
        records = request.data.get("records", [])

        if not all([form_id, date_str, records]):
            return Response({"detail": "Missing data."}, status=400)

        teacher = request.user.teacher_profile
        school = teacher.school
        # Obtain context from the FormAssignment record
        # Note: form_id from request is actually the FormAssignmentToTeacher ID
        form_assign = get_object_or_404(
            FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True
        )
        active_term = form_assign.term
        active_year = active_term.year

        # 2. Resolve Calendar Day
        day_obj, _ = SchoolCalendarDay.objects.get_or_create(
            school=school,
            term=active_term,
            date=date_str,
            defaults={"day_status": SchoolCalendarDay.DayStatus.OPEN},
        )

        # 3. Resolve Session
        session, _ = ClassAttendanceSession.objects.get_or_create(
            school=school,
            form_assignment=form_assign,
            calendar_day=day_obj,
            term=active_term,
            defaults={"marked_by": teacher},
        )

        # 4. Save Records
        updated = 0
        for rec in records:
            student_id = rec.get("student_id")
            status_val = rec.get("status")

            # Skip records with no status (Not Marked)
            if not status_val:
                continue

            enrollment = StudentEnrollment.objects.filter(
                student_id=student_id, is_current=True
            ).first()
            if not enrollment:
                continue

            # Record saving logic (get_or_create then update)
            record, created = StudentAttendanceRecord.objects.get_or_create(
                school=school,
                session=session,
                student_id=student_id,
                defaults={
                    "enrollment": enrollment,
                    "attendance_status": status_val,
                    "marked_by": teacher,
                },
            )
            if not created:
                record.attendance_status = status_val
                record.marked_by = teacher
                record.save()
            updated += 1

        session.is_submitted = True
        session.save()

        return Response({"success": True, "updated_count": updated})


class TeacherRemarksSubmitView(APIView):
    """
    POST /api/teacher/submit-remarks/
    Handles saving conduct and remarks.
    Body:
      { remarks: [{ remark_id, remark, conduct, interest,
                    promotion_decision, to_form }] }
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        remarks_data = request.data.get("remarks", [])

        updated = 0

        processed = 0
        third_term_items = 0
        promotion_decisions_received = 0
        promotions_attempted = 0
        promotions_created_or_updated = 0

        to_academic_year_found = 0
        to_form_provided = 0
        to_form_missing = 0

        errors = []

        for item in remarks_data:
            processed += 1
            remark_id = item.get("remark_id")
            try:
                remark_obj = ClassTeacherRemark.objects.get(
                    pk=remark_id, form_assignment__teacher=request.user.teacher_profile
                )

                remark_obj.remark = item.get("remark", "")
                remark_obj.conduct_rating = item.get("conduct", "")
                remark_obj.interest = item.get("interest", "")
                remark_obj.save()
                updated += 1

                term = getattr(remark_obj, "term", None)
                if term and str(term.term) == "THIRD_TERM":
                    third_term_items += 1
                    promotion_decision = item.get("promotion_decision") or ""
                    to_form = item.get("to_form")

                    if to_form:
                        to_form_provided += 1
                    else:
                        to_form_missing += 1

                    if promotion_decision:
                        promotion_decisions_received += 1

                    if promotion_decision:
                        from_year = term.year
                        to_academic_year = (
                            AcademicYear.objects.filter(
                                school=from_year.school,
                                starts_at__gt=from_year.starts_at,
                            )
                            .order_by("starts_at")
                            .first()
                        )

                        if to_academic_year:
                            to_academic_year_found += 1

                            from_enrollment = StudentEnrollment.objects.filter(
                                school=from_year.school,
                                student_id=remark_obj.student_id,
                                academic_year=from_year,
                                form_id=remark_obj.form_assignment.form_id,
                            ).first()

                            if from_enrollment is None:
                                from_enrollment = StudentEnrollment.objects.filter(
                                    school=from_year.school,
                                    student_id=remark_obj.student_id,
                                    academic_year=from_year,
                                ).first()

                            if from_enrollment:
                                promotions_attempted += 1
                                promo_defaults = {
                                    "from_enrollment": from_enrollment,
                                    "to_academic_year": to_academic_year,
                                    "decision": promotion_decision,
                                    "to_form_id": to_form,
                                    "decided_by_id": request.user.id,
                                    "is_applied": True,
                                    "applied_at": timezone.now(),
                                    "student_id": remark_obj.student_id,  # ← fixed
                                    "from_form_id": remark_obj.form_assignment.form_id,  # ← fixed
                                }

                                promo, created = (
                                    PromotionDecision.objects.update_or_create(
                                        school=from_year.school,
                                        from_enrollment_id=from_enrollment.id,
                                        to_academic_year_id=to_academic_year.id,
                                        student_id=remark_obj.student_id,  # ← fixed
                                        from_form_id=remark_obj.form_assignment.form_id,  # ← fixed
                                        defaults=promo_defaults,
                                    )
                                )
                                promotions_created_or_updated += 1

            except ClassTeacherRemark.DoesNotExist:
                continue
            except Exception as e:
                errors.append(str(e))

        promotion_blocked = False
        promotion_block_reason = None

        if (
            promotion_decisions_received > 0
            and promotions_attempted == 0
            and to_academic_year_found == 0
        ):
            promotion_blocked = True
            promotion_block_reason = "NO_NEXT_ACADEMIC_YEAR"

        return Response(
            {
                "success": True,
                "updated_count": updated,
                "promotion_blocked": promotion_blocked,
                "promotion_block_reason": promotion_block_reason,
                "debug": {
                    "processed": processed,
                    "third_term_items": third_term_items,
                    "promotion_decisions_received": promotion_decisions_received,
                    "promotions_attempted": promotions_attempted,
                    "promotions_created_or_updated": promotions_created_or_updated,
                    "to_academic_year_found": to_academic_year_found,
                    "to_form_provided": to_form_provided,
                    "to_form_missing": to_form_missing,
                    "errors": errors[:5],
                },
            }
        )


class TeacherAttendanceRegisterView(APIView):
    """
    GET /api/teacher/attendance-register/?form_id=X
    Returns the full weekly/term register context for a form.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        form_id = request.query_params.get("form_id")
        if not form_id:
            return Response({"detail": "form_id is required."}, status=400)

        teacher = request.user.teacher_profile
        form_assign = get_object_or_404(
            FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True
        )

        # Build the complex context used by the legacy template
        from portal.class_teacher_context import build_class_attendance_context

        context = build_class_attendance_context(form_assign)

        # Prepare the data for JSON serialization
        serialized_panels = []
        for panel in context["week_panels"]:
            serialized_rows = []
            for row in panel["student_rows"]:
                serialized_rows.append(
                    {
                        "student_id": row["student"].id,
                        "student_name": row["student_name"],
                        "student_initials": row["student_initials"],
                        "admission_number": row["admission_number"],
                        "day_cells": [
                            {
                                "calendar_day_id": cell["calendar_day"].id,
                                "status": cell["status"],
                                "status_code": cell["status_code"],
                                "status_label": cell["status_label"],
                                "status_tone": cell["status_tone"],
                                "is_editable": cell["is_editable"],
                                "is_open": cell["is_open"],
                                "is_holiday": cell["is_holiday"],
                                "is_closed": cell["is_closed"],
                                "is_future": cell["is_future"],
                            }
                            for cell in row["day_cells"]
                        ],
                        "closing_value": row["closing_value"],
                    }
                )

            serialized_panels.append(
                {
                    "week_number": panel["week_number"],
                    "label": panel["label"],
                    "range_label": panel["range_label"],
                    "is_selected": panel["is_selected"],
                    "editable_day_count": panel["editable_day_count"],
                    "days": [
                        {
                            "id": d["id"],
                            "date": d["date"],
                            "weekday_code": d["weekday_code"],
                            "is_open": d["is_open"],
                            "label": d["label"],
                        }
                        for d in panel["days"]
                    ],
                    "student_rows": serialized_rows,
                    "summary": panel["summary"],
                }
            )

        return Response(
            {
                "form_name": context["form"].name,
                "term_label": context["term_label"],
                "academic_year_label": context["academic_year_label"],
                "school_name": request.user.school.name
                if request.user.school
                else "Genesis School",
                "town": request.user.school.address.split(",")[0]
                if request.user.school and request.user.school.address
                else "Jasikan",
                "student_count": context["student_count"],
                "week_panels": serialized_panels,
                "attendance_choices": context["attendance_choices"],
                "term_summary": context["term_summary"],
                "class_enrollment": context["class_enrollment"],
            }
        )


class TeacherBulkAttendanceView(APIView):
    """
    POST /api/teacher/bulk-attendance/
    Bulk marks students as PRESENT for selected days.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        form_id = request.data.get("form_id")
        student_ids = request.data.get("student_ids", [])
        calendar_day_ids = request.data.get("calendar_day_ids", [])

        if not all([form_id, student_ids, calendar_day_ids]):
            return Response(
                {"detail": "Missing form_id, student_ids, or day_ids."}, status=400
            )

        teacher = request.user.teacher_profile
        form_assign = get_object_or_404(
            FormAssignmentToTeacher, pk=form_id, teacher=teacher, is_active=True
        )

        try:
            from django.core.exceptions import ValidationError

            result = bulk_mark_present(
                form_assign, teacher, student_ids, calendar_day_ids
            )
            return Response({"success": True, **result})
        except ValidationError as e:
            return Response({"detail": str(e)}, status=400)


class TeacherProfileView(APIView):
    """
    GET /api/teacher/profile/
    Returns detailed profile info for the logged-in teacher.
    """

    permission_classes = [IsTeacherUser]

    def get(self, request):
        if request.user.role != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        profile = request.user.teacher_profile
        school = profile.school
        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.select_related("grading_criteria", "year")
            .filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )
        from academics.models import resolve_or_provision_grading_criteria
        criteria = resolve_or_provision_grading_criteria(school, active_term)

        data = {
            "username": request.user.username,
            "email": request.user.email,
            "first_name": request.user.first_name,
            "last_name": request.user.last_name,
            "other_names": request.user.other_names,
            "employee_id": profile.employee_id,
            "department": profile.department.name if profile.department else "",
            "qualification": profile.get_qualification_display(),
            "specialization": profile.get_specialization_display(),
            "phone_number": profile.phone_number,
            "address": profile.address,
            "hire_date": profile.hire_date,
            "account_provider": profile.account_provider_name,
            "account_number": profile.account_number,
            "photo_url": profile.profile_picture.url
            if profile.profile_picture
            else None,
            "active_term": {
                "term": active_term.get_term_display(),
                "term_code": active_term.term,
                "year": active_term.year.year,
                "is_locked": active_term.is_locked,
            }
            if active_term
            else None,
            "grading_criteria": _serialize_grading_criteria(criteria),
        }
        return Response(data)


class TeacherAuditLogView(APIView):
    """
    GET /api/teacher/audit-log/
    Returns audit history for the logged-in teacher.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        if request.user.role != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        logs = (
            GradeAuditLog.objects.filter(teacher=request.user.teacher_profile)
            .select_related(
                "grade_result__student__user", "assignment__subject", "term"
            )
            .order_by("-changed_at")[:100]
        )  # Limit to last 100 for performance

        data = [
            {
                "id": log.id,
                "changed_at": log.changed_at,
                "student_name": log.grade_result.student.user.get_full_name(),
                "subject": log.assignment.subject.name,
                "field": log.field_name,
                "old_value": log.old_value,
                "new_value": log.new_value,
                "ip": log.ip_address,
            }
            for log in logs
        ]
        return Response({"logs": data, "total_count": logs.count()})


class TeacherPasswordChangeView(APIView):
    """
    POST /api/teacher/change-password/
    """

    permission_classes = [IsTeacherUser]
    throttle_classes = [SensitiveUserActionThrottle]

    def post(self, request):
        user = request.user
        old_password = request.data.get("old_password")
        new_password = request.data.get("new_password")

        if not user.check_password(old_password):
            return Response({"detail": "Incorrect old password."}, status=400)

        try:
            validate_password(new_password, user)
        except Exception as exc:
            messages = getattr(exc, "messages", None) or [str(exc)]
            return Response({"detail": messages[0]}, status=400)

        user.set_password(new_password)
        user.save()
        revoke_user_refresh_tokens(user)
        update_session_auth_hash(request, user)

        return Response({"success": True})


class AssistantHeadDashboardView(APIView):
    """
    GET /api/teacher/vp-dashboard/
    Vice Principal (Assistant Headmaster) institution-wide oversight dashboard.

    Permission:
      - Authenticated teacher
      - designation check: VICE_PRINCIPAL
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, "role", None) != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher_profile = getattr(request.user, "teacher_profile", None)
        if not teacher_profile:
            return Response({"detail": "Teacher profile not found."}, status=403)

        if getattr(teacher_profile, "designation", None) != "VICE_PRINCIPAL":
            return Response({"detail": "VP access only."}, status=403)

        school = teacher_profile.school

        active_year = (
            AcademicYear.objects.filter(school=school, is_active=True)
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(school=school, is_active=True, year=active_year)
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )
        if not active_term:
            return Response({"detail": "No active term set."}, status=400)

        today = timezone.now().date()

        # Institution summary
        total_departments = Department.objects.filter(school=school).count()
        total_teachers = TeacherProfile.objects.filter(
            school=school, is_active=True
        ).count()
        total_students = (
            StudentEnrollment.objects.filter(
                academic_year=active_year, is_current=True
            ).count()
            if active_year
            else StudentEnrollment.objects.filter(is_current=True).count()
        )
        total_forms = SchoolForm.objects.filter(school=school).count()

        # Department overview + grading progress (best-effort)
        departments = Department.objects.filter(school=school).order_by("name")
        department_overview = []
        for dept in departments:
            dept_teacher_qs = TeacherProfile.objects.filter(
                school=school, department=dept, is_active=True
            )
            teacher_count = dept_teacher_qs.count()

            hod_name = "N/A"
            try:
                head = getattr(dept, "head_of_department", None)
                if head and getattr(head, "user", None):
                    hod_name = head.user.get_full_name()
            except Exception:
                pass

            students_in_dept = (
                StudentEnrollment.objects.filter(
                    is_current=True, academic_year=active_year, form__department=dept
                ).count()
                if active_year
                else StudentEnrollment.objects.filter(
                    is_current=True, form__department=dept
                ).count()
            )

            forms_in_dept = SchoolForm.objects.filter(
                school=school, department=dept
            ).count()

            dept_form_ids = SchoolForm.objects.filter(
                school=school, department=dept
            ).values_list("id", flat=True)
            grading_qs = GradeResult.objects.filter(
                term=active_term,
                entry_status__in=[
                    GradeResult.EntryStatus.COMPLETE,
                    GradeResult.EntryStatus.IN_PROGRESS,
                    GradeResult.EntryStatus.EMPTY,
                ],
                enrollment__form_id__in=list(dept_form_ids),
            )

            total_grades = grading_qs.count()
            complete_cnt = (
                grading_qs.filter(entry_status=GradeResult.EntryStatus.COMPLETE).count()
                if total_grades
                else 0
            )
            in_progress_cnt = (
                grading_qs.filter(
                    entry_status=GradeResult.EntryStatus.IN_PROGRESS
                ).count()
                if total_grades
                else 0
            )
            empty_cnt = (
                grading_qs.filter(entry_status=GradeResult.EntryStatus.EMPTY).count()
                if total_grades
                else 0
            )
            completion_pct = (
                round((complete_cnt / total_grades * 100), 1) if total_grades else 0.0
            )

            department_overview.append(
                {
                    "department_id": dept.id,
                    "department_name": dept.name,
                    "hod_name": hod_name,
                    "teacher_count": teacher_count,
                    "student_count": students_in_dept,
                    "forms_count": forms_in_dept,
                    "grading_progress": {
                        "total": total_grades,
                        "complete": complete_cnt,
                        "in_progress": in_progress_cnt,
                        "empty": empty_cnt,
                        "completion_pct": completion_pct,
                    },
                }
            )

        # Grading health (whole school)
        all_grades = GradeResult.objects.filter(
            term=active_term,
            entry_status__in=[
                GradeResult.EntryStatus.COMPLETE,
                GradeResult.EntryStatus.IN_PROGRESS,
                GradeResult.EntryStatus.EMPTY,
            ],
        )
        total_grades = all_grades.count()
        complete_cnt = (
            all_grades.filter(entry_status=GradeResult.EntryStatus.COMPLETE).count()
            if total_grades
            else 0
        )
        in_progress_cnt = (
            all_grades.filter(entry_status=GradeResult.EntryStatus.IN_PROGRESS).count()
            if total_grades
            else 0
        )
        empty_cnt = (
            all_grades.filter(entry_status=GradeResult.EntryStatus.EMPTY).count()
            if total_grades
            else 0
        )

        grading_health = {
            "total": total_grades,
            "complete": complete_cnt,
            "in_progress": in_progress_cnt,
            "empty": empty_cnt,
            "completion_pct": round((complete_cnt / total_grades * 100), 1)
            if total_grades
            else 0.0,
        }

        # Staff overview (best-effort using TeacherProfile.status)
        staff_overview = {
            "active": TeacherProfile.objects.filter(
                school=school, status="ACTIVE", is_active=True
            ).count(),
            "on_leave": TeacherProfile.objects.filter(
                school=school, status="ON_LEAVE", is_active=True
            ).count(),
            "resigned": TeacherProfile.objects.filter(
                school=school, status="RESIGNED", is_active=True
            ).count(),
        }

        # Unassigned teachers (best-effort)
        assigned_teacher_ids = set(
            FormAssignmentToTeacher.objects.filter(
                term=active_term, is_active=True
            ).values_list("teacher_id", flat=True)
        )
        unassigned_teachers_qs = TeacherProfile.objects.filter(
            school=school, is_active=True
        ).exclude(id__in=list(assigned_teacher_ids))
        unassigned_teachers = [
            {
                "id": t.id,
                "name": t.user.get_full_name() if getattr(t, "user", None) else "N/A",
                "department": t.department.name
                if getattr(t, "department", None)
                else "N/A",
            }
            for t in list(unassigned_teachers_qs[:20])
        ]

        # Attendance submission summary (today)
        attendance_sessions_today = ClassAttendanceSession.objects.filter(
            form_assignment__term=active_term, calendar_day__date=today
        )
        attendance_summary = {
            "today": str(today),
            "submitted": attendance_sessions_today.filter(is_submitted=True).count(),
            "pending": attendance_sessions_today.filter(is_submitted=False).count(),
        }

        response = {
            "role": "VICE_PRINCIPAL",
            "active_year": active_year.year if active_year else "N/A",
            "active_term": active_term.get_term_display() if active_term else "N/A",
            "institution_summary": {
                "departments": total_departments,
                "teachers": total_teachers,
                "students": total_students,
                "forms": total_forms,
            },
            "department_overview": department_overview,
            "grading_health": grading_health,
            "staff_overview": staff_overview,
            "unassigned_teachers": unassigned_teachers,
            "attendance_summary": attendance_summary,
            "enrollment_snapshot": {
                "total_enrolled": total_students,
                "by_department": [
                    {
                        "department_name": d["department_name"],
                        "student_count": d["student_count"],
                    }
                    for d in department_overview
                ],
            },
            "generated_at": timezone.now().isoformat(),
        }

        return Response(response)


class VPGradingMonitorView(APIView):
    """
    GET /api/teacher/vp-grading-monitor/
    Returns teacher-level grading sheet progress for the active academic term.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, "role", None) != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher_profile = getattr(request.user, "teacher_profile", None)
        if not teacher_profile:
            return Response({"detail": "Teacher profile not found."}, status=403)

        if getattr(teacher_profile, "designation", None) != "VICE_PRINCIPAL":
            return Response({"detail": "VP access only."}, status=403)

        if not teacher_profile.get_vp_permission("can_manage_grading"):
            return Response(
                {"detail": "Grading monitor permission required."}, status=403
            )

        school = teacher_profile.school
        active_year = (
            AcademicYear.objects.filter(
                school=school,
                is_active=True,
            )
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(
                school=school,
                is_active=True,
                year=active_year,
            )
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"detail": "No active term set."}, status=400)

        assignments = (
            SubjectAssignmentToTeacher.objects.filter(
                school=school,
                term=active_term,
            )
            .select_related(
                "teacher__user",
                "teacher__department",
                "subject",
                "form",
                "form__department",
            )
            .order_by(
                "teacher__user__last_name",
                "teacher__user__first_name",
                "form__name",
                "subject__name",
            )
        )

        teacher_map = {}
        department_map = {}
        forms = set()
        summary = {
            "total": 0,
            "complete": 0,
            "in_progress": 0,
            "empty": 0,
            "completion_pct": 0.0,
        }

        for assignment in assignments:
            teacher = assignment.teacher
            user = teacher.user if teacher else None
            department_name = (
                teacher.department.name
                if teacher and teacher.department
                else assignment.form.department.name
                if assignment.form and assignment.form.department
                else "Unassigned"
            )
            teacher_key = teacher.pk if teacher else f"unassigned-{assignment.pk}"
            teacher_row = teacher_map.setdefault(
                teacher_key,
                {
                    "id": teacher.pk if teacher else None,
                    "uuid": str(teacher.uuid)
                    if teacher
                    else f"unassigned-{assignment.pk}",
                    "name": user.get_full_name() if user else "Unassigned Teacher",
                    "employee_id": teacher.employee_id if teacher else "-",
                    "department": department_name,
                    "forms": set(),
                    "subjects": set(),
                    "total": 0,
                    "complete": 0,
                    "in_progress": 0,
                    "empty": 0,
                    "last_submitted_at": None,
                    "status": "NOT_STARTED",
                },
            )

            form_name = assignment.form.name if assignment.form else "Unassigned Form"
            subject_name = (
                assignment.subject.name if assignment.subject else "Unassigned Subject"
            )
            teacher_row["forms"].add(form_name)
            teacher_row["subjects"].add(subject_name)
            forms.add(form_name)

            enrollments = StudentEnrollment.objects.filter(
                school=school,
                form=assignment.form,
                academic_year=active_year,
                is_current=True,
            ).values_list("student_id", flat=True)
            student_ids = list(enrollments)

            grade_qs = GradeResult.objects.filter(
                school=school,
                term=active_term,
                subject=assignment.subject,
                student_id__in=student_ids,
            ).filter(Q(assignment=assignment) | Q(assignment__isnull=True))

            expected_count = len(student_ids)
            complete_count = grade_qs.filter(
                entry_status=GradeResult.EntryStatus.COMPLETE
            ).count()
            started_qs = grade_qs.exclude(entry_status=GradeResult.EntryStatus.EMPTY)
            has_started = started_qs.exists()

            if expected_count > 0 and complete_count >= expected_count:
                status_field = "complete"
            elif has_started:
                status_field = "in_progress"
            else:
                status_field = "empty"

            last_submitted_at = GradeAuditLog.objects.filter(
                school=school,
                assignment=assignment,
                term=active_term,
            ).aggregate(last=models.Max("changed_at"))["last"]

            teacher_row["total"] += 1
            teacher_row[status_field] += 1
            if last_submitted_at and (
                teacher_row["last_submitted_at"] is None
                or last_submitted_at > teacher_row["last_submitted_at"]
            ):
                teacher_row["last_submitted_at"] = last_submitted_at

            summary["total"] += 1
            summary[status_field] += 1

            dept_row = department_map.setdefault(
                department_name,
                {
                    "name": department_name,
                    "complete": 0,
                    "in_progress": 0,
                    "empty": 0,
                    "total": 0,
                    "completion_pct": 0.0,
                },
            )
            dept_row["total"] += 1
            dept_row[status_field] += 1

        for row in teacher_map.values():
            if row["complete"] == row["total"] and row["total"] > 0:
                row["status"] = "COMPLETE"
            elif row["in_progress"] > 0 or row["complete"] > 0:
                row["status"] = "IN_PROGRESS"
            else:
                row["status"] = "NOT_STARTED"

            row["forms"] = sorted(row["forms"])
            row["subjects"] = sorted(row["subjects"])
            row["last_submitted_at"] = (
                row["last_submitted_at"].isoformat()
                if row["last_submitted_at"]
                else None
            )

        for row in department_map.values():
            row["completion_pct"] = (
                round((row["complete"] / row["total"] * 100), 1)
                if row["total"]
                else 0.0
            )

        summary["completion_pct"] = (
            round((summary["complete"] / summary["total"] * 100), 1)
            if summary["total"]
            else 0.0
        )

        return Response(
            {
                "active_year": active_year.year if active_year else "N/A",
                "active_term": active_term.get_term_display(),
                "summary": summary,
                "teachers": list(teacher_map.values()),
                "departments": sorted(
                    department_map.values(), key=lambda row: row["name"]
                ),
                "forms": sorted(forms),
                "generated_at": timezone.now().isoformat(),
            }
        )


class VPAssignmentDeficitMonitorView(APIView):
    """
    GET /api/teacher/vp-assignment-deficits/
    Returns subject-class teacher assignment coverage for the active academic term.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, "role", None) != "TEACHER":
            return Response({"detail": "Teacher access only."}, status=403)

        teacher_profile = getattr(request.user, "teacher_profile", None)
        if not teacher_profile:
            return Response({"detail": "Teacher profile not found."}, status=403)

        if getattr(teacher_profile, "designation", None) != "VICE_PRINCIPAL":
            return Response({"detail": "VP access only."}, status=403)

        school = teacher_profile.school
        active_year = (
            AcademicYear.objects.filter(
                school=school,
                is_active=True,
            )
            .order_by("-updated_at", "-pk")
            .first()
        )
        active_term = (
            AcademicTerm.objects.filter(
                school=school,
                is_active=True,
                year=active_year,
            )
            .order_by("-updated_at", "-pk")
            .first()
            if active_year
            else None
        )

        if not active_term:
            return Response({"detail": "No active term set."}, status=400)

        department_id = request.query_params.get("department_id")
        form_id = request.query_params.get("form_id")

        # Get ALL active forms in the school to check coverage of all subject-form combinations.
        # This ensures we capture deficits for:
        # 1. Forms with ZERO assignments (completely unassigned classes like Early Grade)
        # 2. Forms with incomplete assignments (some subjects assigned, others missing)
        # Note: TenantAwareManager automatically filters out soft-deleted forms (is_deleted=False)
        assignment_form_ids = list(
            SchoolForm.objects.filter(
                school=school,
            ).values_list("id", flat=True)
        )

        # Apply filters at the form-id level
        filter_form_ids = assignment_form_ids
        if department_id and department_id != "ALL":
            filter_form_ids = [
                fid
                for fid in filter_form_ids
                if str(
                    SchoolForm.objects.filter(id=fid, school=school)
                    .values_list("department_id", flat=True)
                    .first()
                    or ""
                )
                == str(department_id)
            ]

        if form_id and form_id != "ALL":
            filter_form_ids = [int(form_id)] if str(form_id).isdigit() else []

        # Student counts are still based on current enrollments
        enrollment_counts = {
            row["form_id"]: row["student_count"]
            for row in StudentEnrollment.objects.filter(
                school=school,
                academic_year=active_year,
                is_current=True,
                form__isnull=False,
                form_id__in=filter_form_ids,
            )
            .values("form_id")
            .annotate(student_count=models.Count("id"))
        }

        all_active_forms = list(
            SchoolForm.objects.filter(
                school=school,
                id__in=filter_form_ids,
            )
            .select_related("department")
            .order_by("department__name", "name")
        )

        forms_qs = (
            SchoolForm.objects.filter(
                school=school,
                id__in=filter_form_ids,
            )
            .select_related("department")
            .prefetch_related("subjects")
            .order_by("department__name", "name")
        )

        assignments = {
            (assignment.form_id, assignment.subject_id): assignment
            for assignment in SubjectAssignmentToTeacher.objects.filter(
                school=school,
                term=active_term,
                form_id__in=filter_form_ids,
            ).select_related("teacher__user", "teacher__department", "subject", "form")
        }

        eligible_teacher_counts = {}
        for row in (
            TeacherProfile.objects.filter(
                school=school,
                is_active=True,
                status="ACTIVE",
            )
            .values("department_id")
            .annotate(count=models.Count("id"))
        ):
            eligible_teacher_counts[row["department_id"]] = row["count"]

        rows = []
        department_map = {}
        affected_form_ids = set()
        summary = {
            "expected": 0,
            "assigned": 0,
            "deficit": 0,
            "missing": 0,
            "inactive_teacher": 0,
            "coverage_pct": 0.0,
            "affected_students": 0,
        }

        for form in forms_qs:
            subjects = sorted(form.subjects.all(), key=lambda subject: subject.name)
            student_count = enrollment_counts.get(form.id, 0)
            department_name = form.department.name if form.department else "Unassigned"

            dept_row = department_map.setdefault(
                department_name,
                {
                    "name": department_name,
                    "expected": 0,
                    "assigned": 0,
                    "deficit": 0,
                    "coverage_pct": 0.0,
                },
            )

            for subject in subjects:
                assignment = assignments.get((form.id, subject.id))
                teacher = assignment.teacher if assignment else None
                teacher_active = bool(
                    teacher
                    and teacher.is_active
                    and teacher.status == TeacherProfile.EmploymentStatus.ACTIVE
                )

                if assignment is None:
                    row_status = "MISSING_ASSIGNMENT"
                    summary["missing"] += 1
                elif not teacher_active:
                    row_status = "INACTIVE_TEACHER"
                    summary["inactive_teacher"] += 1
                else:
                    row_status = "COVERED"

                is_deficit = row_status != "COVERED"
                if is_deficit:
                    affected_form_ids.add(form.id)

                summary["expected"] += 1
                dept_row["expected"] += 1
                if is_deficit:
                    summary["deficit"] += 1
                    dept_row["deficit"] += 1
                else:
                    summary["assigned"] += 1
                    dept_row["assigned"] += 1

                rows.append(
                    {
                        "id": f"{form.id}-{subject.id}",
                        "department_id": form.department_id,
                        "department": department_name,
                        "form_id": form.id,
                        "form": form.name,
                        "form_code": form.code,
                        "subject_id": subject.id,
                        "subject": subject.name,
                        "subject_code": subject.code,
                        "student_count": student_count,
                        "status": row_status,
                        "teacher": {
                            "id": teacher.id,
                            "uuid": str(teacher.uuid),
                            "name": teacher.user.get_full_name()
                            if teacher.user
                            else "Unknown Teacher",
                            "employee_id": teacher.employee_id,
                            "status": teacher.status,
                        }
                        if teacher
                        else None,
                        "assignment_id": assignment.id if assignment else None,
                        "eligible_teacher_count": eligible_teacher_counts.get(
                            form.department_id, 0
                        ),
                    }
                )

        for row in department_map.values():
            row["coverage_pct"] = (
                round((row["assigned"] / row["expected"] * 100), 1)
                if row["expected"]
                else 0.0
            )

        summary["coverage_pct"] = (
            round((summary["assigned"] / summary["expected"] * 100), 1)
            if summary["expected"]
            else 0.0
        )
        summary["affected_students"] = sum(
            enrollment_counts.get(form_id, 0) for form_id in affected_form_ids
        )

        department_options = {}
        for form in all_active_forms:
            if form.department_id and form.department_id not in department_options:
                department_options[form.department_id] = {
                    "id": form.department_id,
                    "name": form.department.name,
                }

        form_options = [
            {
                "id": form.id,
                "name": form.name,
                "code": form.code,
                "department_id": form.department_id,
                "department": form.department.name if form.department else "Unassigned",
            }
            for form in all_active_forms
        ]

        return Response(
            {
                "active_year": active_year.year if active_year else "N/A",
                "active_term": active_term.get_term_display(),
                "summary": summary,
                "deficits": rows,
                "departments": sorted(
                    department_map.values(), key=lambda row: row["name"]
                ),
                "forms": sorted({row["form"] for row in rows}),
                "filter_options": {
                    "departments": sorted(
                        department_options.values(), key=lambda row: row["name"]
                    ),
                    "forms": form_options,
                },
                "generated_at": timezone.now().isoformat(),
            }
        )


class AdminGradingCriteriaView(APIView):
    """
    Administrative API for managing grading schemes.
    Allows creating, listing, and activating criteria.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only admins can manage grading criteria."}, status=403
            )

        criteria = GradingCriteria.objects.all()
        data = [
            {
                "id": c.id,
                "name": c.name,
                "test_1_max": float(c.test_1_max),
                "test_2_max": float(c.test_2_max),
                "group_work_max": float(c.group_work_max),
                "project_work_max": float(c.project_work_max),
                "exam_max": float(c.exam_max),
                "ca_weightage": float(c.ca_weightage),
                "exam_weightage": float(c.exam_weightage),
                "is_active": c.is_active,
                "field_aliases": c.field_aliases or {},
                "extra_config": c.extra_config or {},
                "created_at": c.created_at,
            }
            for c in criteria
        ]

        return Response({"criteria": data})

    def post(self, request):
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only admins can manage grading criteria."}, status=403
            )

        data = request.data
        try:
            criteria = GradingCriteria.objects.create(
                name=data.get("name"),
                test_1_max=data.get("test_1_max", 15.0),
                test_2_max=data.get("test_2_max", 15.0),
                group_work_max=data.get("group_work_max", 15.0),
                project_work_max=data.get("project_work_max", 15.0),
                exam_max=data.get("exam_max", 100.0),
                ca_weightage=data.get("ca_weightage", 50.0),
                exam_weightage=data.get("exam_weightage", 50.0),
                is_active=data.get("is_active", False),
                field_aliases=data.get("field_aliases", {}),
                extra_config=data.get("extra_config", {}),
            )
            return Response({"success": True, "id": criteria.id})
        except Exception as e:
            return Response({"detail": str(e)}, status=400)

    def patch(self, request):
        """Used to activate or link criteria."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Only admins can manage grading criteria."}, status=403
            )

        criteria_id = request.data.get("criteria_id")
        action = request.data.get("action")  # 'activate' or 'link_term'

        if action == "activate":
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            criteria.is_active = True
            criteria.save()  # Trigger single-active logic
            return Response({"success": True})

        if action == "link_term":
            term_id = request.data.get("term_id")
            term = get_object_or_404(AcademicTerm, pk=term_id)
            criteria = (
                get_object_or_404(GradingCriteria, pk=criteria_id)
                if criteria_id
                else None
            )
            term.grading_criteria = criteria
            term.save()
            return Response({"success": True})

        if action == "update":
            criteria = get_object_or_404(GradingCriteria, pk=criteria_id)
            data = request.data
            criteria.name = data.get("name", criteria.name)
            criteria.test_1_max = data.get("test_1_max", criteria.test_1_max)
            criteria.test_2_max = data.get("test_2_max", criteria.test_2_max)
            criteria.group_work_max = data.get(
                "group_work_max", criteria.group_work_max
            )
            criteria.project_work_max = data.get(
                "project_work_max", criteria.project_work_max
            )
            criteria.exam_max = data.get("exam_max", criteria.exam_max)
            criteria.ca_weightage = data.get("ca_weightage", criteria.ca_weightage)
            criteria.exam_weightage = data.get(
                "exam_weightage", criteria.exam_weightage
            )

            if "field_aliases" in data:
                criteria.field_aliases = data.get("field_aliases")
            if "extra_config" in data:
                criteria.extra_config = data.get("extra_config")

            criteria.save()
            return Response({"success": True})

        return Response({"detail": "Invalid action"}, status=400)


class TeacherClassExcelExportView(APIView):
    """
    GET /api/teacher/class-students/export/?assignment_id=X&type=form|subject
    Exports a branded Excel template for grading and remarks.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type", "form").upper()

        students_data = []
        assignment = None

        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignmentToTeacher, id=assignment_id, teacher__user=request.user
            )
            # Fetch students enrolled in this form for the current term
            from portal.grade_context import eligible_enrollments_for_assignment
            enrollments = eligible_enrollments_for_assignment(assignment)

            for en in enrollments:
                grade = GradeResult.objects.filter(
                    school=assignment.school,
                    student=en.student,
                    subject=assignment.subject,
                    term=assignment.term,
                ).first()
                students_data.append(
                    {
                        "admission_number": en.student.admission_number,
                        "student_name": en.student.user.get_full_name()
                        or en.student.user.username,
                        "gender": en.student.get_gender_display() or en.student.gender,
                        "test_1": grade.test_1 if grade else "",
                        "group_work": grade.group_work if grade else "",
                        "test_2": grade.test_2 if grade else "",
                        "project_work": grade.project_work if grade else "",
                        "exam_score": grade.exam_score if grade else "",
                    }
                )
        else:
            assignment = get_object_or_404(
                FormAssignmentToTeacher, id=assignment_id, teacher__user=request.user
            )
            from ..class_teacher_context import _active_enrollments_for_form_assignment

            enrollments = _active_enrollments_for_form_assignment(assignment)

            for en in enrollments:
                remark_obj = _get_or_create_remark_for_assignment(assignment, en)
                students_data.append(
                    {
                        "admission_number": en.student.admission_number,
                        "student_name": en.student.user.get_full_name()
                        or en.student.user.username,
                        "gender": en.student.get_gender_display() or en.student.gender,
                        "conduct": remark_obj.conduct_rating,
                        "interest": remark_obj.interest,
                        "remark": remark_obj.remark,
                    }
                )

        # Get Conduct Options
        conduct_options = PredefinedConductOption.objects.filter(
            school=assignment.school, is_active=True
        )

        # Generate Excel
        excel_file = generate_assessment_template(
            school=assignment.school,
            assignment=assignment,
            students=students_data,
            conduct_options=conduct_options,
            mode=assignment_type,
        )

        suffix = (
            "Subject"
            if assignment_type == "SUBJECT"
            else "Remarks"
            if assignment_type == "REMARKS"
            else "Class"
        )
        filename = f"{suffix}_Assessment_{assignment.form.code}_{timezone.now().strftime('%Y%m%d')}.xlsx"
        response = HttpResponse(
            excel_file.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


class TeacherClassExcelImportView(APIView):
    """
    POST /api/teacher/class-students/import/
    Uploads a completed Excel file to bulk-update grades and remarks.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "No file uploaded"}, status=400)

        try:
            wb = openpyxl.load_workbook(file_obj, data_only=True)
        except Exception as e:
            return Response({"detail": f"Invalid Excel file: {str(e)}"}, status=400)

        results = {"updated": 0, "finalized": 0, "errors": []}

        # Process sheets
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            meta_row_gen = ws.iter_rows(min_row=1, max_row=1, values_only=True)
            meta_row = next(meta_row_gen, None)

            if not meta_row or meta_row[0] != "META_TYPE":
                continue

            meta_type = meta_row[1]
            assignment_id = meta_row[3]

            # Resolve Assignment Context
            if "SUBJECT" in meta_type:
                assignment = get_object_or_404(
                    SubjectAssignmentToTeacher,
                    id=assignment_id,
                    teacher__user=request.user,
                )
            else:
                assignment = get_object_or_404(
                    FormAssignmentToTeacher,
                    id=assignment_id,
                    teacher__user=request.user,
                )

            term = assignment.term

            # Iterate student rows (start from row 4)
            for row in ws.iter_rows(min_row=4, values_only=True):
                adm_no = row[0]
                if not adm_no:
                    continue
                adm_no = str(adm_no).strip()
                if not adm_no or "certified by" in adm_no.lower():
                    continue

                if isinstance(assignment, SubjectAssignmentToTeacher):
                    from portal.grade_context import eligible_enrollments_for_assignment
                    enrollment = eligible_enrollments_for_assignment(assignment).filter(
                        student__admission_number=adm_no
                    ).first()
                else:
                    enrollment = StudentEnrollment.objects.filter(
                        student__admission_number=adm_no,
                        form=assignment.form,
                        academic_year=term.year,
                        is_current=True,
                    ).first()

                if not enrollment:
                    results["errors"].append(
                        f"Row {adm_no}: Student not found or not enrolled in this subject/class context."
                    )
                    continue

                if meta_type == "GRADING_SUBJECT":
                    self._process_subject_grading(
                        row, enrollment, assignment, term, results
                    )
                elif meta_type == "REMARKS":
                    self._process_remarks(row, enrollment, assignment, term, results)

        return Response(
            {
                "success": True,
                "summary": f"Updated {results['updated']} records. {results['finalized']} students finalized.",
                "errors": results["errors"],
            }
        )

    def _process_subject_grading(self, row, enrollment, assignment, term, results):
        # row: [Adm, Name, Gender, T1, G, T2, P, E]
        t1 = row[3]
        gw = row[4]
        t2 = row[5]
        pw = row[6]
        exam = row[7]

        # Fetch or create GradeResult
        grade_obj = _get_or_create_grade_for_assignment(assignment, enrollment)

        # Update fields
        grade_obj.test_1 = t1
        grade_obj.group_work = gw
        grade_obj.test_2 = t2
        grade_obj.project_work = pw
        grade_obj.exam_score = exam

        # Auto-Completion is handled by GradeResult's save() -> recalculate_totals()
        try:
            grade_obj.full_clean()
            grade_obj.save()
            if grade_obj.entry_status == GradeResult.EntryStatus.COMPLETE:
                results["finalized"] += 1
            results["updated"] += 1
        except Exception as e:
            results["errors"].append(
                f"Student {enrollment.student.admission_number}: {_validation_message(e)}"
            )

    def _process_remarks(self, row, enrollment, assignment, term, results):
        # row: [Adm, Name, Gender, Conduct, Interests, Narrative]
        conduct = row[3]
        interests = row[4]
        narrative = str(row[5] or "").strip()

        remark_obj = _get_or_create_remark_for_assignment(assignment, enrollment)

        remark_obj.conduct_rating = conduct or ""
        remark_obj.interest = interests or ""
        remark_obj.remark = narrative or ""

        # Auto-complete logic: Mark COMPLETE if both conduct and narrative are non-empty
        if remark_obj.conduct_rating and remark_obj.remark:
            remark_obj.status = ClassTeacherRemark.EntryStatus.COMPLETE
            results["finalized"] += 1
        else:
            # Recompute draft status using model method
            remark_obj.recompute_status()

        try:
            remark_obj.save()
            results["updated"] += 1
        except Exception as e:
            msg = str(e)
            if hasattr(e, "message_dict"):
                msg = "; ".join(
                    [f"{k}: {', '.join(v)}" for k, v in e.message_dict.items()]
                )
            results["errors"].append(
                f"Student {enrollment.student.admission_number} Remarks: {msg}"
            )


# --- Vice Principal Permissions Management ---
class TeacherChunkedImportView(APIView):
    """
    POST /api/teacher/class-students/import-chunk/
    Receives chunks of student assessment data for bulk updates.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        data = request.data
        meta_type = data.get("meta_type")
        assignment_id = data.get("assignment_id")
        students_data = data.get("students")

        if not all([meta_type, assignment_id, students_data]):
            return Response(
                {"detail": "Missing data in payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        results = {"updated_count": 0, "finalized_count": 0, "errors": []}

        try:
            if "SUBJECT" in meta_type:
                assignment = get_object_or_404(
                    SubjectAssignmentToTeacher,
                    id=assignment_id,
                    teacher__user=request.user,
                )
            else:
                assignment = get_object_or_404(
                    FormAssignmentToTeacher,
                    id=assignment_id,
                    teacher__user=request.user,
                )

            term = assignment.term

            for student_row_data in students_data:
                adm_no = student_row_data.get("admission_number")
                if not adm_no:
                    results["errors"].append(
                        f"Student data missing admission_number: {student_row_data}"
                    )
                    continue
                adm_no = str(adm_no).strip()
                if not adm_no or "certified by" in adm_no.lower():
                    continue

                if isinstance(assignment, SubjectAssignmentToTeacher):
                    from portal.grade_context import eligible_enrollments_for_assignment
                    enrollment = eligible_enrollments_for_assignment(assignment).filter(
                        student__admission_number=adm_no
                    ).first()
                else:
                    enrollment = StudentEnrollment.objects.filter(
                        student__admission_number=adm_no,
                        form=assignment.form,
                        academic_year=term.year,
                        is_current=True,
                    ).first()

                if not enrollment:
                    results["errors"].append(
                        f"Student {adm_no}: Not found or not enrolled in this subject/class context."
                    )
                    continue

                # Adapt the row data to match the _process_subject_grading and _process_remarks expected format
                # The frontend sends an object, the old functions expect a list/tuple
                if meta_type == "GRADING_SUBJECT":
                    # Reconstruct a row-like structure for _process_subject_grading
                    row_for_processing = [
                        adm_no,  # Admission Number
                        None,  # Name (not used by processor)
                        None,  # Gender (not used by processor)
                        student_row_data.get("test_1"),
                        student_row_data.get("group_work"),
                        student_row_data.get("test_2"),
                        student_row_data.get("project_work"),
                        student_row_data.get("exam_score"),
                    ]
                    self._process_subject_grading(
                        row_for_processing, enrollment, assignment, term, results
                    )
                elif meta_type == "REMARKS":
                    # Reconstruct a row-like structure for _process_remarks
                    row_for_processing = [
                        adm_no,  # Admission Number
                        None,  # Name (not used by processor)
                        None,  # Gender (not used by processor)
                        student_row_data.get("conduct"),
                        student_row_data.get("interest"),
                        student_row_data.get("narrative"),
                    ]
                    self._process_remarks(
                        row_for_processing, enrollment, assignment, term, results
                    )

            return Response(
                {
                    "success": True,
                    "updated_count": results["updated_count"],
                    "finalized_count": results["finalized_count"],
                    "error_count": len(results["errors"]),
                    "errors": results["errors"],
                }
            )

        except Exception as e:
            return Response(
                {"detail": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def _process_subject_grading(self, row, enrollment, assignment, term, results):
        t1 = row[3]
        gw = row[4]
        t2 = row[5]
        pw = row[6]
        exam = row[7]

        grade_obj = _get_or_create_grade_for_assignment(assignment, enrollment)

        grade_obj.test_1 = t1
        grade_obj.group_work = gw
        grade_obj.test_2 = t2
        grade_obj.project_work = pw
        grade_obj.exam_score = exam

        try:
            grade_obj.full_clean()
            grade_obj.save()
            if grade_obj.entry_status == GradeResult.EntryStatus.COMPLETE:
                results["finalized_count"] += 1
            results["updated_count"] += 1
        except Exception as e:
            results["errors"].append(
                f"Student {enrollment.student.admission_number}: {_validation_message(e)}"
            )

    def _process_remarks(self, row, enrollment, assignment, term, results):
        conduct = row[3]
        interests = row[4]
        narrative = str(row[5] or "").strip()

        remark_obj = _get_or_create_remark_for_assignment(assignment, enrollment)

        remark_obj.conduct_rating = conduct or ""
        remark_obj.interest = interests or ""
        remark_obj.remark = narrative or ""

        if remark_obj.conduct_rating and remark_obj.remark:
            remark_obj.status = ClassTeacherRemark.EntryStatus.COMPLETE
            results["finalized_count"] += 1
        else:
            remark_obj.recompute_status()

        try:
            remark_obj.save()
            results["updated_count"] += 1
        except Exception as e:
            msg = str(e)
            if hasattr(e, "message_dict"):
                msg = "; ".join(
                    [f"{k}: {', '.join(v)}" for k, v in e.message_dict.items()]
                )
            results["errors"].append(
                f"Student {enrollment.student.admission_number} Remarks: {msg}"
            )


class AdminVPPermissionsView(APIView):
    """
    Admin API for managing Vice Principal granular permissions.

    GET  /api/admin/staff/<uuid>/vp-permissions/   → Fetch VP permissions
    PATCH /api/admin/staff/<uuid>/vp-permissions/  → Update VP permissions
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, staff_uuid=None):
        """Fetch VP permissions for a staff member."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Admin access required."}, status=status.HTTP_403_FORBIDDEN
            )

        if not staff_uuid:
            return Response(
                {"detail": "staff_uuid is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            teacher = TeacherProfile.objects.get(uuid=staff_uuid)

            # Only VPs can have granular permissions
            if teacher.designation != teacher.Designation.VICE_PRINCIPAL:
                return Response(
                    {"detail": "This staff member is not a Vice Principal."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            return Response(
                {
                    "vp_permissions": teacher.get_all_vp_permissions(),
                    "designation": teacher.designation,
                    "full_name": teacher.user.get_full_name(),
                }
            )
        except TeacherProfile.DoesNotExist:
            return Response(
                {"detail": "Staff member not found."}, status=status.HTTP_404_NOT_FOUND
            )

    def patch(self, request, staff_uuid=None):
        """Update VP permissions for a staff member."""
        if request.user.role != "ADMIN":
            return Response(
                {"detail": "Admin access required."}, status=status.HTTP_403_FORBIDDEN
            )

        if not staff_uuid:
            return Response(
                {"detail": "staff_uuid is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            teacher = TeacherProfile.objects.get(uuid=staff_uuid)

            # Only VPs can have granular permissions
            if teacher.designation != teacher.Designation.VICE_PRINCIPAL:
                return Response(
                    {"detail": "This staff member is not a Vice Principal."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Extract the vp_permissions dict from request
            new_permissions = request.data.get("vp_permissions", {})

            if not isinstance(new_permissions, dict):
                return Response(
                    {"detail": "vp_permissions must be a dictionary."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Validate that only known permission keys are being set
            valid_keys = set(teacher.VP_PERMISSIONS_DEFAULT.keys())
            provided_keys = set(new_permissions.keys())

            if not provided_keys.issubset(valid_keys):
                invalid_keys = provided_keys - valid_keys
                return Response(
                    {"detail": f"Invalid permission keys: {invalid_keys}"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Update the permissions
            teacher.vp_permissions = new_permissions
            teacher.save(update_fields=["vp_permissions"])

            # Record audit log
            record_security_event(
                event_type="VP_PERMISSIONS_UPDATED",
                outcome="SUCCESS",
                request=request,
                user=request.user,
                description=f"Updated VP permissions for {teacher.user.get_full_name()}",
                metadata={
                    "affected_user_uuid": str(teacher.user.uuid),
                    "affected_staff_uuid": str(teacher.uuid),
                    "updated_permissions": list(new_permissions.keys()),
                },
            )

            return Response(
                {
                    "detail": "VP permissions updated successfully.",
                    "vp_permissions": teacher.get_all_vp_permissions(),
                },
                status=status.HTTP_200_OK,
            )

        except TeacherProfile.DoesNotExist:
            return Response(
                {"detail": "Staff member not found."}, status=status.HTTP_404_NOT_FOUND
            )
