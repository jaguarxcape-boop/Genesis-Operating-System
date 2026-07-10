#!/usr/bin/env python
"""
Deterministic headmaster-flow seeding utility.

Usage examples:
  python scripts/seed_headmaster_flow.py --school "Demo School" --reset
  python scripts/seed_headmaster_flow.py --scenario third_term_ready
  python scripts/seed_headmaster_flow.py --scenario third_term_blocked_missing_promotions --run-checks

FIX (vs. previous version):
  This script runs outside any HTTP request/middleware cycle, so any model
  whose default `objects` manager is tenant-scoped (filtered by a
  thread-local/request-bound "current school") will silently return EMPTY
  querysets here, even when matching rows already exist. On a first run that
  just means a fresh INSERT, which works fine. On a SECOND run (without
  --reset), the scoped `.filter(...).first()` lookup returns None for a row
  that actually exists, so the code falls into the "create new" branch and
  tries to INSERT a duplicate, tripping a UNIQUE constraint (this is exactly
  what happened with portal_teacherprofile.user_id).

  The original script already worked around this for `User` by using
  `User.unfiltered_objects` in a couple of places, but not consistently, and
  not for any other model. The fix below introduces a single `_mgr(model)`
  helper that prefers `unfiltered_objects` (falling back to `objects` if a
  model doesn't define one) and applies it to every lookup/upsert in this
  script, so reruns are safe regardless of tenant-scoping middleware state.
"""

import os
import sys
import argparse
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

# --- Django bootstrap ---
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DJANGO_ROOT = os.path.join(ROOT, "Website_Portal")
if DJANGO_ROOT not in sys.path:
    sys.path.insert(0, DJANGO_ROOT)

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")

import django  # noqa: E402

django.setup()

from django.db import transaction  # noqa: E402
from django.utils import timezone  # noqa: E402
from django.contrib.auth import get_user_model  # noqa: E402

from accounts.models import School  # noqa: E402
from academics.models import (  # noqa: E402
    AcademicYear,
    AcademicTerm,
    Department,
    SchoolForm,
    Subject,
    GradeResult,
    ClassTeacherRemark,
)
from academics.lifecycle import YearRolloverManager, TermRolloverManager  # noqa: E402
from students.models import StudentProfile, StudentEnrollment, PromotionDecision  # noqa: E402
from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher  # noqa: E402
from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord  # noqa: E402


SEED_TAG = "[SEED_HEADMASTER_FLOW]"


def _mgr(model):
    """
    Return the unscoped manager for `model` if it defines one, else its
    default manager.

    Scripts that run outside the request/middleware cycle (management
    commands, one-off scripts like this one) have no tenant context set.
    If a model's default `objects` manager filters by "current school" via
    thread-local/request state, lookups here will silently miss existing
    rows instead of raising — which turns idempotent upsert logic into
    duplicate-insert bugs on reruns. Always go through this helper instead
    of `Model.objects` directly when reading/writing in this script.
    """
    return getattr(model, "unfiltered_objects", model.objects)


@dataclass
class SeedContext:
    school: School
    year: AcademicYear
    first_term: AcademicTerm
    second_term: AcademicTerm
    third_term: AcademicTerm
    departments: list
    forms: list
    subjects: list
    teachers: list
    students: list


def _print(msg):
    print(f"{SEED_TAG} {msg}")


def parse_args():
    parser = argparse.ArgumentParser(description="Seed deterministic headmaster flow data.")
    parser.add_argument("--school", default="Demo School", help="School name to seed.")
    parser.add_argument(
        "--scenario",
        default="baseline",
        choices=[
            "baseline",
            "third_term_ready",
            "third_term_blocked_missing_promotions",
            "third_term_blocked_invalid_promotions",
            "third_term_blocked_attendance",
            "third_term_blocked_remarks",
            "third_term_blocked_grades",
            "third_term_blocked_next_year",
        ],
        help="Lifecycle scenario to materialize.",
    )
    parser.add_argument(
        "--year-start",
        required=True,
        help="Academic year start date in YYYY-MM-DD format. Hint: usually 1st Sep (e.g. 2025-09-01).",
    )
    parser.add_argument(
        "--year-end",
        required=True,
        help="Academic year end date in YYYY-MM-DD format. Hint: usually 31st Jul next year (e.g. 2026-07-31).",
    )
    parser.add_argument("--reset", action="store_true", help="Delete seeded demo records for this school before reseeding.")
    parser.add_argument("--run-checks", action="store_true", help="Run lightweight lifecycle checks after seeding.")
    return parser.parse_args()


def _parse_iso_date(value: str, field_name: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(f"Invalid {field_name}: '{value}'. Expected YYYY-MM-DD.") from exc


def _year_bounds(args):
    start = _parse_iso_date(args.year_start, "year-start")
    end = _parse_iso_date(args.year_end, "year-end")

    if start >= end:
        raise ValueError("Invalid date range: --year-start must be before --year-end.")

    year_label = f"{start.year}/{end.year}"
    return year_label, start, end


def _next_year_bounds(args):
    _, _, current_end = _year_bounds(args)
    base = current_end.year
    nstart = date(base, 9, 1)
    nend = date(base + 1, 7, 31)
    return f"{base}/{base + 1}", nstart, nend


def _term_dates(args):
    year_label, _, _ = _year_bounds(args)
    y0 = int(year_label.split("/")[0])
    return {
        "FIRST_TERM": (date(y0, 9, 1), date(y0, 12, 19)),
        "SECOND_TERM": (date(y0 + 1, 1, 12), date(y0 + 1, 4, 10)),
        "THIRD_TERM": (date(y0 + 1, 4, 20), date(y0 + 1, 6, 30)),
    }


@transaction.atomic
def reset_seeded_data(school_name: str, args):
    school = _mgr(School).filter(name=school_name).first()
    if not school:
        return

    User = get_user_model()
    _print(f"Resetting seeded data for school='{school_name}'")

    # Delete in safe dependency order (scoped to school where possible).
    # Use unfiltered managers throughout: a stray tenant filter here could
    # leave stale rows behind that later collide with fresh inserts.
    _mgr(StudentAttendanceRecord).filter(school=school).delete()
    _mgr(ClassAttendanceSession).filter(school=school).delete()
    _mgr(SchoolCalendarDay).filter(school=school).delete()

    _mgr(GradeResult).filter(school=school).delete()
    _mgr(ClassTeacherRemark).filter(school=school).delete()
    _mgr(PromotionDecision).filter(school=school).delete()
    _mgr(StudentEnrollment).filter(school=school).delete()
    _mgr(SubjectAssignmentToTeacher).filter(school=school).delete()
    _mgr(FormAssignmentToTeacher).filter(school=school).delete()

    _mgr(StudentProfile).filter(school=school, admission_number__startswith="SEED-").delete()
    _mgr(TeacherProfile).filter(school=school, employee_id__startswith="SEED-").delete()
    User.unfiltered_objects.filter(school=school, username__startswith="seed_").delete()

    _mgr(Subject).filter(school=school, code__startswith="SEED-").delete()
    _mgr(SchoolForm).filter(school=school, code__startswith="SEED-").delete()
    _mgr(Department).filter(school=school, name__in=["SCIENCE", "ARTS"]).delete()

    current_label, _, _ = _year_bounds(args)
    next_label, _, _ = _next_year_bounds(args)
    _mgr(AcademicTerm).filter(school=school, year__year__in=[current_label, next_label]).delete()
    _mgr(AcademicYear).filter(school=school, year__in=[current_label, next_label]).delete()


@transaction.atomic
def ensure_school(school_name: str):
    base_subdomain = "seed-demo-school"
    school, _ = _mgr(School).get_or_create(
        name=school_name,
        defaults={
            "subdomain": base_subdomain,
            "motto": "Excellence and Integrity",
            "tagline": "Learning for Leadership",
            "phone_number": "+233000000000",
            "contact_email": "seed@school.local",
            "address": "Seed Campus Road",
            "primary_color": "#0F172A",
            "secondary_color": "#22C55E",
            "results_withholding_threshold": Decimal("0.00"),
        },
    )
    if not school.subdomain:
        school.subdomain = base_subdomain
        school.save(update_fields=["subdomain"])
    return school


@transaction.atomic
def ensure_admin(school: School):
    User = get_user_model()
    user = User.unfiltered_objects.filter(username="seed_headmaster", school=school).first()
    if not user:
        user = User(
            username="seed_headmaster",
            first_name="Seed",
            last_name="Headmaster",
            email="seed_headmaster@school.local",
            role="ADMIN",
            school=school,
            is_staff=True,
            is_superuser=False,
            is_active=True,
            is_approved=True,
        )
        user.set_password("seed12345")
        user.save()

    if user.school_id != school.id:
        user.school = school
        user.save(update_fields=["school"])
    return user


@transaction.atomic
def ensure_temporal_structure(school: School, scenario: str, args):
    year_label, starts_at, ended_at = _year_bounds(args)
    # Use existing year if present; otherwise create one cleanly.
    # Prevent overlap failures by reusing any year with this label first.
    year = _mgr(AcademicYear).filter(school=school, year=year_label).first()
    if year:
        year.starts_at = starts_at
        # Keep exact CLI-provided academic-year boundary to avoid overlap with next year.
        year.ended_at = ended_at
        year.is_active = True
        year.year_status = AcademicYear.AcademicYearStatus.ACTIVE
        year.archived_at = None
        year.save()
    else:
        year = AcademicYear(
            school=school,
            year=year_label,
            starts_at=starts_at,
            ended_at=ended_at,
            is_active=True,
            year_status=AcademicYear.AcademicYearStatus.ACTIVE,
        )
        year.save()

    tdates = _term_dates(args)
    # Create terms in a safe two-phase flow because AcademicTerm.save()
    # validates release flags against existing GradeResult rows.
    first_term, _ = _mgr(AcademicTerm).update_or_create(
        school=school,
        year=year,
        term="FIRST_TERM",
        defaults={
            "is_active": False,
            "is_locked": True,
            "starts_on": tdates["FIRST_TERM"][0],
            "ends_on": tdates["FIRST_TERM"][1],
            "ended_at": tdates["FIRST_TERM"][1],
            "results_released": False,
            "report_cards_released": False,
        },
    )
    second_term, _ = _mgr(AcademicTerm).update_or_create(
        school=school,
        year=year,
        term="SECOND_TERM",
        defaults={
            "is_active": False,
            "is_locked": True,
            "starts_on": tdates["SECOND_TERM"][0],
            "ends_on": tdates["SECOND_TERM"][1],
            "ended_at": tdates["SECOND_TERM"][1],
            "results_released": False,
            "report_cards_released": False,
        },
    )
    third_term, _ = _mgr(AcademicTerm).update_or_create(
        school=school,
        year=year,
        term="THIRD_TERM",
        defaults={
            "is_active": True,
            "is_locked": False,
            "starts_on": tdates["THIRD_TERM"][0],
            "ends_on": tdates["THIRD_TERM"][1],
            "results_released": False,
            "report_cards_released": False,
        },
    )

    # Create next year except in blocked-next-year scenario.
    # Do NOT use update_or_create here because model-level overlap validation can
    # be tripped on create path in this project setup; use explicit get/update.
    nlabel, nstart, nend = _next_year_bounds(args)
    if scenario != "third_term_blocked_next_year":
        # Safety guard against accidental overlap from custom date inputs.
        if nstart <= year.ended_at:
            _print(
                f"Skipping next-year creation: computed next start {nstart} overlaps current end {year.ended_at}."
            )
        else:
            next_year = _mgr(AcademicYear).filter(school=school, year=nlabel).first()
            if next_year:
                next_year.starts_at = nstart
                next_year.ended_at = nend
                next_year.is_active = False
                next_year.year_status = AcademicYear.AcademicYearStatus.INACTIVE
                next_year.archived_at = None
                next_year.save()
            else:
                next_year = AcademicYear(
                    school=school,
                    year=nlabel,
                    starts_at=nstart,
                    ended_at=nend,
                    is_active=False,
                    year_status=AcademicYear.AcademicYearStatus.INACTIVE,
                )
                next_year.save()
    else:
        _mgr(AcademicYear).filter(school=school, year=nlabel).delete()

    return year, first_term, second_term, third_term


@transaction.atomic
def ensure_structure_people_and_learning(school: School, year: AcademicYear, third_term: AcademicTerm):
    # Departments
    departments = []
    for _code, name in [("SEED-SCI", "SCIENCE"), ("SEED-ART", "ARTS")]:
        dept, _ = _mgr(Department).update_or_create(
            school=school,
            name=name,
            defaults={},
        )
        departments.append(dept)

    # Forms
    form_specs = [
        ("SEED-F1A", "Form 1A", departments[0]),
        ("SEED-F2A", "Form 2A", departments[0]),
        ("SEED-F3A", "Form 3A", departments[1]),
    ]
    forms = []
    for code, fname, dept in form_specs:
        f, _ = _mgr(SchoolForm).update_or_create(
            school=school,
            code=code,
            defaults={"name": fname, "department": dept},
        )
        forms.append(f)

    # Subjects (2 per form bucket)
    subjects = []
    subj_specs = [
        ("SEED-MATH", "Mathematics", departments[0]),
        ("SEED-ENG", "English", departments[0]),
        ("SEED-INTSCI", "Integrated Science", departments[0]),
        ("SEED-SOC", "Social Studies", departments[1]),
        ("SEED-RME", "RME", departments[1]),
        ("SEED-ICT", "ICT", departments[0]),
    ]
    for code, sname, dept in subj_specs:
        s, _ = _mgr(Subject).update_or_create(
            school=school,
            code=code,
            defaults={"name": sname, "department": dept},
        )
        s.forms.set(forms)
        subjects.append(s)

    # Teachers
    User = get_user_model()
    teachers = []
    for i in range(1, 7):
        u = User.unfiltered_objects.filter(username=f"seed_teacher_{i}", school=school).first()
        if not u:
            u = User(
                username=f"seed_teacher_{i}",
                first_name="Seed",
                last_name=f"Teacher{i}",
                email=f"seed_teacher_{i}@school.local",
                role="TEACHER",
                school=school,
                is_active=True,
                is_approved=True,
            )
            u.set_password("seed12345")
            u.save()
        if u.school_id != school.id:
            u.school = school
            u.save(update_fields=["school"])

        dept = departments[i % len(departments)]
        seed_employee_id = f"SEED-TCH-{i:03d}"

        # User post_save signal auto-creates teacher_profile; adopt/update it.
        t = _mgr(TeacherProfile).filter(user=u).first()
        if not t and hasattr(u, "teacher_profile"):
            t = u.teacher_profile
        if not t:
            # Last-resort recovery path (should be rare): create only if signal missed.
            t = TeacherProfile(
                school=school,
                user=u,
                department=dept,
                is_active=True,
            )

        updates = []
        if t.school_id != school.id:
            t.school = school
            updates.append("school")
        if t.department_id != dept.id:
            t.department = dept
            updates.append("department")
        if not t.is_active:
            t.is_active = True
            updates.append("is_active")

        # Preserve existing employee_id if already assigned by model logic.
        # Only set seed ID when blank and collision-safe.
        if not t.employee_id:
            candidate = seed_employee_id
            if _mgr(TeacherProfile).filter(school=school, employee_id=candidate).exclude(user=u).exists():
                suffix = 1
                while True:
                    alt = f"{seed_employee_id}-{suffix}"
                    if not _mgr(TeacherProfile).filter(school=school, employee_id=alt).exclude(user=u).exists():
                        candidate = alt
                        break
                    suffix += 1
            t.employee_id = candidate
            updates.append("employee_id")

        # Save once; if unsaved instance, do full save.
        if t.pk:
            if updates:
                t.save(update_fields=updates)
        else:
            t.save()

        teachers.append(t)

    # Assign class teachers
    for idx, form in enumerate(forms):
        _mgr(FormAssignmentToTeacher).update_or_create(
            school=school,
            term=third_term,
            form=form,
            defaults={"teacher": teachers[idx], "is_active": True},
        )

    # Assign subject teachers
    for idx, subject in enumerate(subjects):
        for form in forms:
            _mgr(SubjectAssignmentToTeacher).update_or_create(
                school=school,
                term=third_term,
                subject=subject,
                form=form,
                defaults={"teacher": teachers[idx % len(teachers)]},
            )

    # Students (60)
    students = []
    for i in range(1, 61):
        u = User.unfiltered_objects.filter(username=f"seed_student_{i}", school=school).first()
        if not u:
            u = User(
                username=f"seed_student_{i}",
                first_name="Seed",
                last_name=f"Student{i}",
                email=f"seed_student_{i}@school.local",
                role="STUDENT",
                school=school,
                is_active=True,
                is_approved=True,
            )
            u.set_password("seed12345")
            u.save()
        if u.school_id != school.id:
            u.school = school
            u.save(update_fields=["school"])

        sp, _ = _mgr(StudentProfile).update_or_create(
            school=school,
            user=u,
            defaults={"admission_number": f"SEED-{i:04d}", "is_active": True},
        )
        students.append(sp)

    # Active enrollments (20 per form)
    for idx, sp in enumerate(students):
        form = forms[(idx // 20) % len(forms)]
        _mgr(StudentEnrollment).update_or_create(
            school=school,
            student=sp,
            academic_year=year,
            defaults={
                "form": form,
                "department": form.department,
                "is_current": True,
                "status": "ACTIVE",
                "started_at": year.starts_at,
            },
        )

    return departments, forms, subjects, teachers, students


@transaction.atomic
def ensure_attendance(year: AcademicYear, third_term: AcademicTerm, scenario: str):
    enrollments = list(
        _mgr(StudentEnrollment)
        .filter(academic_year=year, is_current=True, status="ACTIVE")
        .select_related("student")
    )

    # Create 5 open days and sessions
    open_days = []
    base_day = third_term.starts_on or timezone.now().date()
    created_days = 0
    cursor = base_day
    while created_days < 5:
        if cursor.weekday() < 5:
            day, _ = _mgr(SchoolCalendarDay).update_or_create(
                school=year.school,
                term=third_term,
                date=cursor,
                defaults={"day_status": SchoolCalendarDay.DayStatus.OPEN},
            )
            open_days.append(day)
            created_days += 1
        cursor += timedelta(days=1)

    sessions = []
    for d in open_days:
        s, _ = _mgr(ClassAttendanceSession).update_or_create(
            school=year.school,
            term=third_term,
            calendar_day=d,
            defaults={"is_submitted": True},
        )
        sessions.append(s)

    # Record attendance
    for enrollment in enrollments:
        for si, sess in enumerate(sessions):
            # Introduce missing attendance only for blocked_attendance scenario
            if scenario == "third_term_blocked_attendance" and enrollment.id % 17 == 0 and si == 0:
                continue

            _mgr(StudentAttendanceRecord).update_or_create(
                school=year.school,
                session=sess,
                student=enrollment.student,
                defaults={
                    "attendance_status": StudentAttendanceRecord.AttendanceStatus.PRESENT,
                    "is_current": True,
                },
            )


@transaction.atomic
def ensure_grades_and_remarks(year: AcademicYear, third_term: AcademicTerm, scenario: str):
    enrollments = list(
        _mgr(StudentEnrollment).filter(academic_year=year, is_current=True, status="ACTIVE")
    )
    assignments = list(
        _mgr(SubjectAssignmentToTeacher).filter(term=third_term).select_related("subject", "teacher")
    )

    # GradeResult creation
    for enr in enrollments:
        # 2 subjects per student (deterministic subset)
        sample_assignments = assignments[(enr.id % 5): (enr.id % 5) + 2]
        if not sample_assignments:
            sample_assignments = assignments[:2]

        for a in sample_assignments:
            status_val = GradeResult.EntryStatus.COMPLETE
            if scenario == "third_term_blocked_grades" and enr.id % 19 == 0:
                status_val = "DRAFT"

            _mgr(GradeResult).update_or_create(
                school=year.school,
                term=third_term,
                student=enr.student,
                subject=a.subject,
                defaults={
                    "enrollment": enr,
                    "assignment": a,
                    "ca_weighted": Decimal("30.0"),
                    "exam_weighted": Decimal("60.0"),
                    "total_score": Decimal("90.0"),
                    "grade_letter": "A1",
                    "entry_status": status_val,
                },
            )

    # Remarks
    for enr in enrollments:
        if scenario == "third_term_blocked_remarks" and enr.id % 23 == 0:
            _mgr(ClassTeacherRemark).filter(
                school=year.school, term=third_term, student=enr.student
            ).delete()
            continue

        _mgr(ClassTeacherRemark).update_or_create(
            school=year.school,
            term=third_term,
            student=enr.student,
            defaults={
                "remark": "Consistent performance and good discipline.",
                "status": "COMPLETE",
            },
        )


@transaction.atomic
def ensure_promotions(year: AcademicYear, scenario: str, args):
    enrollments = list(
        _mgr(StudentEnrollment)
        .filter(academic_year=year, is_current=True, status="ACTIVE")
        .select_related("form", "student")
    )
    nlabel, _, _ = _next_year_bounds(args)
    next_year = _mgr(AcademicYear).filter(school=year.school, year=nlabel).first()
    forms = list(_mgr(SchoolForm).filter(school=year.school, code__startswith="SEED-").order_by("name"))

    # clear previous scenario-specific decisions
    _mgr(PromotionDecision).filter(school=year.school, from_enrollment__academic_year=year).delete()

    for enr in enrollments:
        # Missing promotions scenario: skip some records
        if scenario == "third_term_blocked_missing_promotions" and enr.id % 13 == 0:
            continue

        decision = PromotionDecision.Decision.PROMOTE
        to_form = forms[(forms.index(enr.form) + 1) % len(forms)] if enr.form in forms else forms[0] if forms else None

        if scenario == "third_term_blocked_invalid_promotions" and enr.id % 11 == 0:
            to_form = None

        if next_year is None:
            # In blocked next-year scenario, decisions can still point to null year by being omitted
            continue

        _mgr(PromotionDecision).update_or_create(
            school=year.school,
            student=enr.student,
            from_enrollment=enr,
            defaults={
                "from_form": enr.form,
                "to_academic_year": next_year,
                "to_form": to_form,
                "decision": decision,
                "remarks": "Seeded progression decision",
                "is_applied": False,
            },
        )


def summarize(ctx: SeedContext, scenario: str):
    year = ctx.year
    third_term = ctx.third_term
    blockers = YearRolloverManager.get_deactivation_checklist(year)

    students_count = _mgr(StudentEnrollment).filter(
        academic_year=year, is_current=True, status="ACTIVE"
    ).count()
    teachers_count = len(ctx.teachers)
    decisions_count = _mgr(PromotionDecision).filter(from_enrollment__academic_year=year).count()

    _print("=== SUMMARY ===")
    _print(f"scenario={scenario}")
    _print(f"school={ctx.school.id}:{ctx.school.name}")
    _print(f"year={year.id}:{year.year} status={year.year_status} active={year.is_active}")
    _print(f"third_term={third_term.id} active={third_term.is_active} locked={third_term.is_locked}")
    _print(f"students={students_count} teachers={teachers_count} promotions={decisions_count}")
    _print(f"blockers={blockers['blockers']}")
    _print(f"is_safe={blockers['is_safe']}")


def run_checks(ctx: SeedContext, scenario: str):
    """
    Lightweight logical checks (non-HTTP) to verify expected lifecycle behavior.
    """
    _print("=== RUN CHECKS ===")
    term = _mgr(AcademicTerm).get(pk=ctx.third_term.pk)
    year = _mgr(AcademicYear).get(pk=ctx.year.pk)
    admin_user = get_user_model().unfiltered_objects.get(username="seed_headmaster", school=ctx.school)

    expect_success = scenario in {"third_term_ready"}
    success, message = TermRolloverManager.close_term(term, admin_user, transition_date=timezone.now().date())

    # refresh after potential mutation
    term.refresh_from_db()
    year.refresh_from_db()

    _print(f"close_term.success={success}")
    _print(f"close_term.message={message}")
    _print(f"post_state.term_locked={term.is_locked} year_status={year.year_status}")

    if expect_success and not success:
        _print("CHECK_FAIL: Expected third-term close+archive to succeed, but it failed.")
    elif (not expect_success) and success:
        _print("CHECK_FAIL: Expected scenario to block closure, but it succeeded.")
    else:
        _print("CHECK_PASS: Scenario behaved as expected.")


def seed(args):
    if args.reset:
        reset_seeded_data(args.school, args)

    school = ensure_school(args.school)
    ensure_admin(school)

    year, first_term, second_term, third_term = ensure_temporal_structure(school, args.scenario, args)
    departments, forms, subjects, teachers, students = ensure_structure_people_and_learning(
        school, year, third_term
    )

    ensure_attendance(year, third_term, args.scenario)
    ensure_grades_and_remarks(year, third_term, args.scenario)
    ensure_promotions(year, args.scenario, args)

    ctx = SeedContext(
        school=school,
        year=year,
        first_term=first_term,
        second_term=second_term,
        third_term=third_term,
        departments=departments,
        forms=forms,
        subjects=subjects,
        teachers=teachers,
        students=students,
    )

    summarize(ctx, args.scenario)

    if args.run_checks:
        run_checks(ctx, args.scenario)


def main():
    args = parse_args()
    _print(
        f"Using manual academic-year range: start={args.year_start}, end={args.year_end} "
        "(Hint: recommended Sep 1 to Jul 31)"
    )
    with transaction.atomic():
        seed(args)
    _print("Seeding completed.")


if __name__ == "__main__":
    main()