from collections import OrderedDict
from decimal import Decimal

from django.contrib import messages
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.decorators import login_required
from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404, render, redirect
from django.views.decorators.http import require_http_methods

from .decorators import (
    student_required,
    active_year_required,
    active_term_required,
    active_term_required_or_latest,
)
from .forms import PortalPasswordChangeForm
from .grade_context import ensure_student_grade_rows_for_term
from .models import (
    AcademicTerm,
    AcademicYear,
    ClassTeacherRemark,
    Department,
    FormAssignment,
    GradeResult,
    PromotionDecision,
    SchoolCalendarDay,
    StudentAttendanceRecord,
    StudentEnrollment,
    SubjectAssignment,
)


ATTENDED_STATUSES = {
    StudentAttendanceRecord.AttendanceStatus.PRESENT,
    StudentAttendanceRecord.AttendanceStatus.LATE,
    StudentAttendanceRecord.AttendanceStatus.MEDICAL,
}

TERM_SORT_ORDER = {
    AcademicTerm.AcademicTermChoices.FIRST_TERM: 1,
    AcademicTerm.AcademicTermChoices.SECOND_TERM: 2,
    AcademicTerm.AcademicTermChoices.THIRD_TERM: 3,
}


def _active_year(school):
    return (
        AcademicYear.objects.filter(school=school, is_active=True)
        .order_by("-updated_at", "-pk")
        .first()
    )


def _active_term(active_year, school):
    if active_year is None:
        return None
    return (
        AcademicTerm.objects.select_related("year")
        .filter(school=school, is_active=True, year=active_year)
        .order_by("-updated_at", "-pk")
        .first()
    )


def _entry_status_tone(entry_status):
    if entry_status in GradeResult.RELEASED_STATUSES:
        return "success"
    if entry_status == GradeResult.EntryStatus.IN_PROGRESS:
        return "warning"
    return "secondary"


def _attendance_tone(attendance_rate):
    if attendance_rate is None:
        return "secondary"
    if attendance_rate >= 95:
        return "success"
    if attendance_rate >= 80:
        return "warning"
    return "danger"


def _year_sort_value(academic_year):
    year_label = getattr(academic_year, "year", "") or ""
    try:
        return int(str(year_label).split("/")[0])
    except (TypeError, ValueError, IndexError):
        return 0


def _resolve_enrollment(student_profile, active_year=None):
    enrollments = student_profile.enrollments.select_related(
        "academic_year",
        "form__department",
        "department",
    )

    # If a specific year is provided as context (even if None), we strictly
    # limit resolution to that year. This prevents 'leaking' old enrollments
    # into the dashboard when the current year is deactivated.
    if active_year is not None:
        return (
            enrollments.filter(academic_year=active_year)
            .order_by(
                "-is_current",
                "-updated_at",
                "-pk",
            )
            .first()
        )

    # If no year context is provided, we return the latest enrollment (e.g. for profile/settings)
    return enrollments.order_by("-is_current", "-updated_at", "-pk").first()


def _current_form_teacher(enrollment, active_term):
    if enrollment is None or active_term is None:
        return None

    return (
        FormAssignment.objects.select_related(
            "teacher__user",
            "form__department",
            "term__year",
        )
        .filter(
            form=enrollment.form,
            term=active_term,
            is_active=True,
        )
        .first()
    )


def _current_remark(student_profile, active_term):
    if active_term is None:
        return None

    return (
        ClassTeacherRemark.objects.select_related(
            "form_assignment__teacher__user",
            "term__year",
        )
        .filter(student=student_profile, term=active_term)
        .first()
    )


def _attendance_summary(student_profile, active_term, enrollment):
    if active_term is None or enrollment is None:
        return {
            "active_days": 0,
            "marked_days": 0,
            "present_count": 0,
            "late_count": 0,
            "medical_count": 0,
            "absent_count": 0,
            "excused_count": 0,
            "attendance_rate": None,
            "attendance_rate_label": "Not available",
            "tone": "secondary",
        }

    records = StudentAttendanceRecord.objects.filter(
        session__term=active_term,
        student=student_profile,
        enrollment=enrollment,
        is_current=True,
    )

    counts = records.aggregate(
        present_count=Count(
            "id",
            filter=Q(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT
            ),
        ),
        late_count=Count(
            "id",
            filter=Q(attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE),
        ),
        medical_count=Count(
            "id",
            filter=Q(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.MEDICAL
            ),
        ),
        absent_count=Count(
            "id",
            filter=Q(
                attendance_status__in=[
                    StudentAttendanceRecord.AttendanceStatus.ABSENT,
                    StudentAttendanceRecord.AttendanceStatus.UNAUTHORIZED_ABSENT,
                ]
            ),
        ),
        excused_count=Count(
            "id",
            filter=Q(
                attendance_status=StudentAttendanceRecord.AttendanceStatus.EXCUSED
            ),
        ),
    )

    active_days = SchoolCalendarDay.objects.filter(
        term=active_term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    ).count()

    marked_days = sum(counts.values())
    attended_days = (
        counts["present_count"] + counts["late_count"] + counts["medical_count"]
    )
    attendance_rate = (
        round((attended_days / active_days) * 100) if active_days else None
    )

    return {
        "active_days": active_days,
        "marked_days": marked_days,
        "present_count": counts["present_count"],
        "late_count": counts["late_count"],
        "medical_count": counts["medical_count"],
        "absent_count": counts["absent_count"],
        "excused_count": counts["excused_count"],
        "attendance_rate": attendance_rate,
        "attendance_rate_label": f"{attendance_rate}%"
        if attendance_rate is not None
        else "Not available",
        "tone": _attendance_tone(attendance_rate),
    }


def _current_term_grade_rows(student_profile, active_term):
    if active_term is None:
        return []

    ensure_student_grade_rows_for_term(student_profile, active_term)
    grades = (
        GradeResult.objects.select_related(
            "subject",
            "term__year",
            "assignment__teacher__user",
            "enrollment__form",
            "enrollment__department",
        )
        .filter(student=student_profile, term=active_term)
        .order_by("subject__name", "pk")
    )

    rows = []
    for grade in grades:
        teacher_user = None
        if grade.assignment_id and grade.assignment.teacher_id:
            teacher_user = grade.assignment.teacher.user

        ca_components_entered = any(
            getattr(grade, field_name) is not None
            for field_name in GradeResult.RAW_SCORE_FIELDS[:4]
        )

        rows.append(
            {
                "grade": grade,
                "subject_name": grade.subject.name,
                "teacher_name": (
                    teacher_user.get_full_name().strip() or teacher_user.username
                    if teacher_user is not None
                    else "Awaiting assignment"
                ),
                "form_name": (
                    grade.enrollment.form.name
                    if grade.enrollment_id
                    else getattr(student_profile.form, "name", "Not assigned")
                ),
                "status_label": grade.get_entry_status_display(),
                "status_tone": _entry_status_tone(grade.entry_status),
                "completion_percentage": grade.completion_percentage,
                "ca_subtotal": grade.ca_subtotal if ca_components_entered else None,
            }
        )

    return rows


def _grade_overview(grade_rows):
    total_subjects = len(grade_rows)
    complete_count = sum(
        1
        for row in grade_rows
        if row["grade"].entry_status in GradeResult.RELEASED_STATUSES
    )
    in_progress_count = sum(
        1
        for row in grade_rows
        if row["grade"].entry_status == GradeResult.EntryStatus.IN_PROGRESS
    )
    pending_count = sum(
        1
        for row in grade_rows
        if row["grade"].entry_status == GradeResult.EntryStatus.EMPTY
    )

    scored_rows = [row for row in grade_rows if row["grade"].total_score is not None]
    average_total = None
    best_row = None

    if scored_rows:
        total_score = sum(
            (row["grade"].total_score for row in scored_rows),
            Decimal("0"),
        )
        average_total = round(float(total_score / len(scored_rows)), 1)
        best_row = max(scored_rows, key=lambda row: row["grade"].total_score)

    return {
        "total_subjects": total_subjects,
        "complete_count": complete_count,
        "in_progress_count": in_progress_count,
        "pending_count": pending_count,
        "average_total": average_total,
        "average_total_label": f"{average_total}%"
        if average_total is not None
        else "Pending",
        "best_row": best_row,
    }


def _result_groups(student_profile):
    grades = list(
        GradeResult.objects.select_related(
            "subject",
            "term__year",
            "assignment__teacher__user",
        ).filter(
            student=student_profile,
            entry_status__in=GradeResult.RELEASED_STATUSES,
        )
    )

    grades.sort(
        key=lambda grade: (
            -_year_sort_value(grade.term.year) if grade.term.year_id else 0,
            -TERM_SORT_ORDER.get(grade.term.term, 0),
            grade.subject.name.lower(),
        )
    )

    remarks = {
        remark.term_id: remark
        for remark in ClassTeacherRemark.objects.select_related(
            "form_assignment__teacher__user",
            "term__year",
        ).filter(student=student_profile)
    }

    grouped_results = OrderedDict()

    for grade in grades:
        term_key = grade.term_id
        group = grouped_results.setdefault(
            term_key,
            {
                "term": grade.term,
                "term_label": grade.term.get_term_display(),
                "academic_year_label": grade.term.year.year
                if grade.term.year_id
                else "Unknown Year",
                "rows": [],
                "remark": remarks.get(term_key),
                "_total_score": Decimal("0"),
            },
        )

        teacher_user = None
        if grade.assignment_id and grade.assignment.teacher_id:
            teacher_user = grade.assignment.teacher.user

        group["rows"].append(
            {
                "grade": grade,
                "teacher_name": (
                    teacher_user.get_full_name().strip() or teacher_user.username
                    if teacher_user is not None
                    else "Awaiting assignment"
                ),
            }
        )

        if grade.total_score is not None:
            group["_total_score"] += grade.total_score

    groups = []
    for group in grouped_results.values():
        row_count = len(group["rows"])
        average_total = (
            round(float(group["_total_score"] / row_count), 1) if row_count else None
        )
        groups.append(
            {
                "term": group["term"],
                "term_label": group["term_label"],
                "academic_year_label": group["academic_year_label"],
                "rows": group["rows"],
                "remark": group["remark"],
                "average_total": average_total,
                "average_total_label": f"{average_total}%"
                if average_total is not None
                else "Pending",
                "subject_count": row_count,
            }
        )

    return groups


@login_required
@student_required
@active_year_required
@active_term_required_or_latest
def student_dashboard(request):
    student = request.student_profile
    school = student.school
    active_year = _active_year(school)
    active_term = _active_term(active_year, school)
    current_enrollment = _resolve_enrollment(student, active_year)
    form_teacher_assignment = _current_form_teacher(current_enrollment, active_term)
    grade_rows = _current_term_grade_rows(student, active_term)

    context = {
        "student": student,
        "active_year": active_year,
        "active_term": active_term,
        "current_enrollment": current_enrollment,
        "form_teacher_assignment": form_teacher_assignment,
        "grade_rows": grade_rows[:5],
        "grade_overview": _grade_overview(grade_rows),
        "attendance_summary": _attendance_summary(
            student, active_term, current_enrollment
        ),
        "current_remark": _current_remark(student, active_term),
    }
    return render(request, "portal/student/dashboard.html", context)


@login_required
@student_required
@active_year_required
@active_term_required_or_latest
def student_assignments(request):
    student = request.student_profile
    school = student.school
    active_year = _active_year(school)
    active_term = _active_term(active_year, school)
    grade_rows = _current_term_grade_rows(student, active_term)

    context = {
        "student": student,
        "active_year": active_year,
        "active_term": active_term,
        "grade_rows": grade_rows,
        "grade_overview": _grade_overview(grade_rows),
    }
    return render(request, "portal/student/assignments.html", context)


@login_required
@student_required
def student_profile(request):
    student = request.student_profile
    school = student.school
    active_year = _active_year(school)
    active_term = _active_term(active_year, school)
    current_enrollment = _resolve_enrollment(student, active_year)

    context = {
        "student": student,
        "active_year": active_year,
        "active_term": active_term,
        "current_enrollment": current_enrollment,
        "form_teacher_assignment": _current_form_teacher(
            current_enrollment, active_term
        ),
        "attendance_summary": _attendance_summary(
            student, active_term, current_enrollment
        ),
        "current_remark": _current_remark(student, active_term),
    }
    return render(request, "portal/student/profile.html", context)


@login_required
@student_required
@active_year_required
@active_term_required_or_latest
def student_grades(request):
    student = request.student_profile
    school = student.school
    active_year = _active_year(school)
    active_term = _active_term(active_year, school)
    grade_rows = _current_term_grade_rows(student, active_term)

    context = {
        "student": student,
        "active_year": active_year,
        "active_term": active_term,
        "grade_rows": grade_rows,
        "grade_overview": _grade_overview(grade_rows),
    }
    return render(request, "portal/student/grades.html", context)


@login_required
@student_required
@active_term_required_or_latest
def student_results(request):
    student = request.student_profile
    result_groups = _result_groups(student)

    context = {
        "student": student,
        "result_groups": result_groups,
        "historical_subject_count": sum(
            group["subject_count"] for group in result_groups
        ),
    }
    return render(request, "portal/student/results.html", context)


@login_required
@student_required
@require_http_methods(["GET", "POST"])
def change_password(request):
    if request.method == "POST":
        form = PortalPasswordChangeForm(request.user, request.POST)
        if form.is_valid():
            user = form.save()
            update_session_auth_hash(request, user)
            messages.success(request, "Password changed successfully.")
            return redirect("student:profile")
    else:
        form = PortalPasswordChangeForm(request.user)

    return render(request, "portal/student/change_password.html", {"form": form})


# ---------------------------------------------------------------------------
# Helper: ordinal suffix for position numbers (1st, 2nd, 3rd, 4th …)
# ---------------------------------------------------------------------------


def _ordinal(n):
    if 11 <= (n % 100) <= 13:
        suffix = "TH"
    else:
        suffix = {1: "ST", 2: "ND", 3: "RD"}.get(n % 10, "TH")
    return f"{n}{suffix}"


# ---------------------------------------------------------------------------
# Helper: determine if a department uses standards-based grading
# ---------------------------------------------------------------------------

_STANDARDS_BASED_DEPARTMENTS = {
    Department.DepartmentChoices.EARLY_GRADE,
    Department.DepartmentChoices.LOWER_PRIMARY,
    Department.DepartmentChoices.UPPER_PRIMARY,
}


def _is_standards_based(enrollment):
    if enrollment is None or enrollment.department_id is None:
        return False
    try:
        dept_name = enrollment.department.name
    except Exception:
        return False
    return dept_name in _STANDARDS_BASED_DEPARTMENTS


# ---------------------------------------------------------------------------
# Helper: compute per-subject position for a student within a form
# ---------------------------------------------------------------------------


def _compute_positions(student_profile, enrollment, term):
    """
    Returns a dict of {subject_id: position_int} for the student's grades
    within the same form for the given term.
    """
    if enrollment is None or term is None:
        return {}

    form = enrollment.form

    # All complete grades for this form+term, grouped by subject
    all_grades = (
        GradeResult.objects.filter(
            term=term,
            entry_status__in=[
                GradeResult.EntryStatus.COMPLETE,
                GradeResult.EntryStatus.FINALIZED,
                GradeResult.EntryStatus.IN_PROGRESS,
            ],
            enrollment__form=form,
            enrollment__academic_year=term.year,
        )
        .select_related("student")
        .order_by("subject_id", F("total_score").desc(nulls_last=True))
    )

    # Build ranking per subject
    positions = {}
    current_subject_id = None
    rank = 0
    last_score = None
    last_display_rank = 0

    for grade in all_grades:
        if grade.subject_id != current_subject_id:
            current_subject_id = grade.subject_id
            rank = 0
            last_score = None
            last_display_rank = 0

        rank += 1

        # Tie-aware ranking:
        # - when the score changes, the displayed rank updates
        # - when the score is the same, the displayed rank stays the same
        if last_score is None or grade.total_score != last_score:
            last_display_rank = rank

        display_rank = last_display_rank
        last_score = grade.total_score

        if grade.student_id == student_profile.pk:
            positions[grade.subject_id] = display_rank

    return positions


# ---------------------------------------------------------------------------
# Report card view
# ---------------------------------------------------------------------------


@login_required
@student_required
def student_report_card(request, term_id):
    student = request.student_profile
    term = get_object_or_404(
        AcademicTerm.objects.select_related("year"),
        pk=term_id,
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
        messages.error(request, "No enrollment found for this term.")
        return redirect("student:results")

    context = get_report_card_context(student, term, enrollment)
    return render(request, "portal/student/report_card.html", context)


def get_report_card_context(student, term, enrollment):
    # Determine grading system
    use_standards = _is_standards_based(enrollment)

    # Fetch completed grades for this student+term
    grades = list(
        GradeResult.objects.select_related("subject", "assignment__teacher__user")
        .filter(
            student=student,
            term=term,
            entry_status__in=[
                GradeResult.EntryStatus.COMPLETE,
                GradeResult.EntryStatus.FINALIZED,
                GradeResult.EntryStatus.IN_PROGRESS,
            ],
        )
        .order_by("subject__name")
    )

    # Compute positions
    positions = _compute_positions(student, enrollment, term)

    # Class enrolment count (students in same form for same year)
    class_enrolment = StudentEnrollment.objects.filter(
        academic_year=term.year,
        form=enrollment.form,
        status=StudentEnrollment.EnrollmentStatus.ACTIVE,
    ).count()

    # Fetch all subjects assigned to this student's form for this term (Scaffolding)
    assignments = (
        SubjectAssignment.objects.select_related("subject")
        .filter(form=enrollment.form, term=term)
        .order_by("subject__name")
    )

    # Map existing grades for quick lookup
    grade_map = {g.subject_id: g for g in grades}

    # Build grade rows with position and grading info
    grade_rows = []
    total_aggregate = Decimal("0")
    total_score_sum = Decimal("0")

    # Iterate through assignments to ensure all subjects are listed
    for assign in assignments:
        subject = assign.subject
        grade = grade_map.get(subject.id)
        pos = positions.get(subject.id) if positions else None

        if grade:
            if use_standards:
                score = grade.total_score or 0
                if score >= 80:
                    grade_code, remark_text = "P", "Proficient"
                elif score >= 70:
                    grade_code, remark_text = "AP", "Approaching Proficient"
                elif score >= 65:
                    grade_code, remark_text = "D", "Developing"
                else:
                    grade_code, remark_text = "B", "Beginning"
            else:
                grade_code = grade.grade_letter or ""
                remark_text = ""

            grade_rows.append(
                {
                    "subject_name": subject.name,
                    "ca_weighted": float(grade.ca_weighted) if grade.ca_weighted else 0,
                    "exam_weighted": float(grade.exam_weighted)
                    if grade.exam_weighted
                    else 0,
                    "total_score": float(grade.total_score) if grade.total_score else 0,
                    "grade": grade_code,
                    "position": _ordinal(pos) if pos else "",
                    "remark": remark_text,
                }
            )

            if grade.total_score is not None:
                total_aggregate += grade.total_score
                total_score_sum += grade.total_score
        else:
            # Scaffold row for subjects without grades yet (Zero suppression for Pending rows)
            grade_rows.append(
                {
                    "subject_name": subject.name,
                    "ca_weighted": None,
                    "exam_weighted": None,
                    "total_score": None,
                    "grade": "-",
                    "position": "",
                    "remark": "Pending",
                    "is_pending": True,
                }
            )

    # Attendance
    att_records = StudentAttendanceRecord.objects.filter(
        session__term=term,
        student=student,
        enrollment=enrollment,
        is_current=True,
    )
    attended_count = att_records.filter(
        attendance_status__in=[
            StudentAttendanceRecord.AttendanceStatus.PRESENT,
            StudentAttendanceRecord.AttendanceStatus.LATE,
            StudentAttendanceRecord.AttendanceStatus.MEDICAL,
        ]
    ).count()

    # Class teacher remark
    remark_obj = (
        ClassTeacherRemark.objects.select_related("form_assignment__teacher__user")
        .filter(student=student, term=term)
        .first()
    )

    # Form teacher
    form_teacher_assignment = (
        FormAssignment.objects.select_related("teacher__user")
        .filter(form=enrollment.form, term=term, is_active=True)
        .first()
    )
    class_teacher_name = ""
    if form_teacher_assignment:
        t = form_teacher_assignment.teacher.user
        class_teacher_name = t.get_full_name().strip() or t.username

    # Promotion decision (if applied)
    promotion = (
        PromotionDecision.objects.select_related("to_form")
        .filter(
            student=student,
            from_enrollment=enrollment,
            is_applied=True,
        )
        .first()
    )
    promoted_to = ""
    if promotion and promotion.to_form:
        promoted_to = promotion.to_form.name

    # Term display info
    term_display = term.get_term_display().replace("Term", "").strip().upper()

    return {
        "student": {
            "full_name": student.user.get_full_name(),
            "admission_number": student.admission_number,
            "gender": student.get_gender_display(),
        },
        "enrollment": {
            "form": enrollment.form.name,
            "department": enrollment.department.name
            if enrollment.department
            else "General",
        },
        "term": {
            "id": term.id,
            "name": term.get_term_display(),
            "display": term_display,
            "year": term.year.year,
            "ends_on": term.ends_on.isoformat() if term.ends_on else None,
        },
        "use_standards": use_standards,
        "grade_rows": grade_rows,
        "total_aggregate": float(total_aggregate),
        "total_score_sum": float(total_score_sum),
        "class_enrolment": class_enrolment,
        "attendance_count": attended_count,
        "conduct": remark_obj.conduct_rating if remark_obj else "",
        "interest": remark_obj.interest if remark_obj else "",
        "class_teacher_remark": remark_obj.remark if remark_obj else "",
        "class_teacher_name": class_teacher_name,
        "promoted_to": promoted_to,
        "school": {
            "name": student.school.name,
            "motto": student.school.motto,
            "logo": student.school.logo.url if student.school.logo else None,
            "address": student.school.address,
            "phone": student.school.phone_number,
            "email": student.school.contact_email,
        },
        "finance": _get_finance_context(student, term),
        "template_id": student.school.report_card_template,
        "platform": {
            "brand": "GenesisOs",
            "version": "v2.4",
            "standard": "GES Calibrated",
            "verification_id": f"GOS-{str(student.uuid)[:8].upper()}-{term.id}",
            "tagline": "Certified Institutional Integrity",
            "footer_seal": "Powered by the GenesisOs",
        },
    }


def _get_finance_context(student, term):
    """
    Helper to fetch billing and arrears for the report card.
    """
    try:
        from finance.profile_models import StudentFinancialProfile
        from finance.billing_models import StudentCharge
        from django.db.models import Sum
        
        profile = StudentFinancialProfile.objects.filter(student=student).first()
        if not profile:
            raise ValueError("No financial profile found")
            
        term_charges = StudentCharge.objects.filter(
            student_profile=profile,
            academic_year=term.year,
            term=term
        ).aggregate(total=Sum('amount'))['total'] or 0.00
        
        arrears = str(profile.outstanding_balance)
        credit = str(profile.credit_balance)
        
        return {
            "breakdown": [],
            "term_billing": str(term_charges),
            "arrears": arrears,
            "total_payable": arrears,
            "credit_balance": credit,
            "is_clear": profile.outstanding_balance <= 0,
            "currency": "GH₵",
        }
    except Exception:
        return {
            "breakdown": [],
            "term_billing": "0.00",
            "arrears": "0.00",
            "total_payable": "0.00",
            "credit_balance": "0.00",
            "is_clear": True,
            "currency": "GH₵",
        }
