"""Seeds attendance by marking all students as PRESENT for all OPEN calendar days.

Examples:
  python scripts/seed_attendance_open_days.py
  python scripts/seed_attendance_open_days.py --school-id 1 --status PRESENT
"""

import os
import sys
import django
import argparse
from datetime import date
from django.db import transaction

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'Website_Portal')))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.core.exceptions import ValidationError
from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from staff.models import FormAssignmentToTeacher
from portal.tenant_context import set_current_school_id, set_genesis_context

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--school-id", type=int, help="ID of the school")
    p.add_argument("--school-slug", type=str, help="Subdomain/slug of the school")
    p.add_argument(
        "--form-assignment-id",
        type=int,
        default=None,
        help="FormAssignmentToTeacher ID. Omit to seed ALL form assignments in the active term.",
    )
    p.add_argument(
        "--from-date",
        type=str,
        default=None,
        help="Optional YYYY-MM-DD. Only seed OPEN days on/after this date.",
    )
    p.add_argument(
        "--to-date",
        type=str,
        default=None,
        help="Optional YYYY-MM-DD. Only seed OPEN days on/before this date.",
    )
    p.add_argument(
        "--status",
        type=str,
        default="PRESENT",
        help="Attendance status to seed. Typically PRESENT or LATE.",
    )
    return p.parse_args()

def resolve_school(args):
    if args.school_id is not None:
        return School.objects.get(pk=args.school_id)
    if args.school_slug:
        return School.objects.get(subdomain=args.school_slug)
    
    school = School.objects.first()
    if not school:
        raise ValidationError("No school found. Please seed a school first.")
    return school

@transaction.atomic
def _seed_one(form_assign, status, parsed_from, parsed_to):
    """Seed attendance for a single FormAssignmentToTeacher. Returns (student_count, day_count)."""
    from attendance.models import SchoolCalendarDay, ClassAttendanceSession
    from students.models import StudentEnrollment
    from portal.attendance import bulk_mark_present, save_class_attendance_register

    teacher_profile = getattr(form_assign, "teacher", None)
    if teacher_profile is None:
        print("    ⚠ Could not resolve teacher profile — skipping.")
        return 0, 0

    print(f"    Teacher : {teacher_profile}")

    enrollments_qs = StudentEnrollment.objects.filter(
        form=form_assign.form,
        academic_year=form_assign.term.year,
        is_current=True,
        status="ACTIVE",
    ).select_related("student")

    student_ids = list(enrollments_qs.values_list("student_id", flat=True))
    if not student_ids:
        print("    ⚠ No active enrollments found — skipping.")
        return 0, 0

    print(f"    Students: {len(student_ids)} active enrollment(s)")

    calendar_days = SchoolCalendarDay.objects.filter(
        term=form_assign.term,
        day_status=SchoolCalendarDay.DayStatus.OPEN,
    )
    if parsed_from:
        calendar_days = calendar_days.filter(date__gte=parsed_from)
    if parsed_to:
        calendar_days = calendar_days.filter(date__lte=parsed_to)

    calendar_day_ids = list(calendar_days.values_list("id", flat=True))
    if not calendar_day_ids:
        print("    ⚠ No OPEN calendar days found — skipping.")
        return 0, 0

    ordered_days = list(calendar_days.order_by("date"))
    print(
        f"    Days    : {len(calendar_day_ids)} OPEN day(s)  "
        f"({ordered_days[0].date} → {ordered_days[-1].date})"
    )
    print(f"    Writing : {len(student_ids) * len(calendar_day_ids)} attendance record(s) …")

    if str(status).upper() != "PRESENT":
        enrollments = list(enrollments_qs)
        posted_values = {
            (enr.id, day.id): status
            for enr in enrollments
            for day in ordered_days
        }
        save_class_attendance_register(
            form_assignment=form_assign,
            teacher_profile=teacher_profile,
            enrollments=enrollments,
            editable_days=ordered_days,
            posted_values=posted_values,
            audit_context={
                "ip_address": "management-command",
                "user_agent": "management-command",
            },
        )
    else:
        bulk_mark_present(
            form_assign,
            teacher_profile,
            student_ids=student_ids,
            calendar_day_ids=calendar_day_ids,
        )

    print(
        f"    ✔ Done — {len(student_ids)} students × {len(calendar_day_ids)} days "
        f"= {len(student_ids) * len(calendar_day_ids)} records [{status}]"
    )
    return len(student_ids), len(calendar_day_ids)

def run():
    args = parse_args()
    school = resolve_school(args)

    set_current_school_id(school.id)
    set_genesis_context(True)

    status = args.status
    from_date = args.from_date
    to_date = args.to_date
    form_assignment_id = args.form_assignment_id

    parsed_from = date.fromisoformat(from_date) if from_date else None
    parsed_to = date.fromisoformat(to_date) if to_date else None

    print("\n==============================")
    print(" Genesis — Seed Attendance")
    print("==============================")
    print(f"  Status to seed : {status}")
    print(f"  From date      : {parsed_from or 'no filter'}")
    print(f"  To date        : {parsed_to or 'no filter'}")

    if form_assignment_id:
        form_assignments = FormAssignmentToTeacher.objects.select_related(
            "term", "term__year", "form"
        ).filter(pk=form_assignment_id)
        if not form_assignments.exists():
            raise ValidationError(
                f"FormAssignmentToTeacher with id={form_assignment_id} not found."
            )
        print(f"  Scope          : single form assignment (id={form_assignment_id})\n")
    else:
        active_term = AcademicTerm.objects.filter(is_active=True).first()
        if not active_term:
            raise ValidationError(
                "No active academic term found. Please activate a term or pass --form-assignment-id explicitly."
            )
        form_assignments = FormAssignmentToTeacher.objects.select_related(
            "term", "term__year", "form"
        ).filter(term=active_term)

        if not form_assignments.exists():
            print("No FormAssignments found for the active term.")
            return

        print(f"  Scope          : ALL form assignments in active term")
        print(f"  Active term    : {active_term}")
        print(f"  Assignments    : {form_assignments.count()}\n")

    total_records = 0
    skipped = 0
    processed = 0
    form_assignments_list = list(form_assignments)

    for idx, form_assign in enumerate(form_assignments_list, start=1):
        print(
            f"[{idx}/{len(form_assignments_list)}] Processing: {form_assign.form} "
            f"(id={form_assign.pk}) …"
        )
        seeded_students, seeded_days = _seed_one(
            form_assign, status, parsed_from, parsed_to
        )
        if seeded_students == 0:
            skipped += 1
        else:
            processed += 1
            total_records += seeded_students * seeded_days

    print("\n------------------------------")
    print("  Seeding complete!")
    print(f"  Assignments processed : {processed}")
    print(f"  Assignments skipped   : {skipped}")
    print(f"  Total records written : {total_records}")
    print("------------------------------\n")

if __name__ == "__main__":
    run()
