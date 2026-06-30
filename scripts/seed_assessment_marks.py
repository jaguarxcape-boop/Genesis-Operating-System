"""Seed assessment marks (GradeResult rows) for all students in a school.

Examples:
  python scripts/seed_assessment_marks.py
  python scripts/seed_assessment_marks.py --school-id 1 --clear-existing
  python scripts/seed_assessment_marks.py --dry-run
"""

import os
import sys
import django

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'Website_Portal')))

# Set settings module and setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

import argparse
import random
from decimal import Decimal
from django.db import transaction
from django.core.exceptions import ValidationError

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--school-id", type=int, help="ID of the school")
    p.add_argument(
        "--school-slug",
        type=str,
        help="Subdomain/slug of the school",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Do not write changes; print preview.",
    )
    p.add_argument(
        "--clear-existing",
        action="store_true",
        help="Delete existing GradeResult rows for the active term before seeding.",
    )
    return p.parse_args()

def resolve_school(args):
    from accounts.models import School

    if args.school_id is not None:
        return School.objects.get(pk=args.school_id)

    if args.school_slug:
        for field in ["subdomain", "slug", "handle", "code", "abbreviation", "name"]:
            try:
                return School.objects.get(**{field: args.school_slug})
            except Exception:
                continue

    # Default to the first school if no arguments are provided
    first_school = School.objects.first()
    if first_school:
        return first_school

    raise SystemExit("No school found. Please seed a school first.")


def rand_score(max_val, low=0.6, high=0.95):
    """Return a Decimal with exactly 1 decimal place.

    Using round() on a float can produce values like 8.100000000000001 due to
    binary floating-point representation.  Django's DecimalField validator counts
    the actual decimal places in the string form, so those extra digits trigger a
    ValidationError.  Formatting through an f-string first forces exactly one
    decimal place before converting to Decimal, satisfying the validator.
    """
    value = random.uniform(max_val * low, max_val * high)
    return Decimal(f"{value:.1f}")


def main():
    args = parse_args()

    from accounts.models import School
    from academics.models import AcademicYear, AcademicTerm, Subject, GradingCriteria
    from students.models import StudentEnrollment, StudentProfile
    from academics.models import GradeResult
    from staff.models import SubjectAssignmentToTeacher
    from portal.tenant_context import set_current_school_id, set_genesis_context

    school = resolve_school(args)

    set_current_school_id(school.id)
    set_genesis_context(True)

    active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
    if not active_year:
        raise SystemExit("No active academic year found. Please run seed_years.py first.")

    active_term = AcademicTerm.objects.filter(school=school, year=active_year, is_active=True).first()
    if not active_term:
        raise SystemExit(f"No active academic term found for year {active_year.year}. Please run seed_years.py first.")

    print(f"School: {school.name} (ID: {school.id})")
    print(f"Active Year: {active_year.year}")
    print(f"Active Term: {active_term.get_term_display()} (ID: {active_term.id})")

    # Fetch active grading criteria
    criteria = active_term.grading_criteria or GradingCriteria.objects.filter(school=school, is_active=True).first()
    if criteria:
        t1_max = float(criteria.test_1_max)
        t2_max = float(criteria.test_2_max)
        gw_max = float(criteria.group_work_max)
        pw_max = float(criteria.project_work_max)
        ex_max = float(criteria.exam_max)
        print(f"Using Grading Criteria: '{criteria.name}'")
    else:
        t1_max, t2_max, gw_max, pw_max, ex_max = 15.0, 15.0, 15.0, 15.0, 100.0
        print("No Grading Criteria found. Using defaults (15/15/15/15/100).")

    enrollments = StudentEnrollment.objects.filter(
        school=school,
        academic_year=active_year,
        is_current=True,
        status="ACTIVE"
    ).select_related("student", "form")

    if not enrollments.exists():
        print("No active student enrollments found for the current academic year.")
        return

    print(f"Active enrollments found: {enrollments.count()}")

    if args.clear_existing and not args.dry_run:
        deleted_count, _ = GradeResult.objects.filter(school=school, term=active_term).delete()
        print(f"Deleted {deleted_count} existing GradeResult rows.")

    created = 0
    updated = 0

    with transaction.atomic():
        for enr in enrollments:
            student = enr.student
            form = enr.form
            subjects = form.subjects.all()

            for subject in subjects:
                # If it's an elective, check if student is registered for it
                if subject.is_elective:
                    if not student.elective_subjects.filter(pk=subject.pk).exists():
                        continue

                # Generate random, realistic grades (60–95% of max score).
                # rand_score() returns a proper Decimal with exactly 1 decimal
                # place, avoiding float precision issues with DecimalField.
                test_1       = rand_score(t1_max)
                test_2       = rand_score(t2_max)
                group_work   = rand_score(gw_max)
                project_work = rand_score(pw_max)
                exam_score   = rand_score(ex_max, low=0.55)

                # Find subject assignment if it exists
                assignment = SubjectAssignmentToTeacher.objects.filter(
                    school=school,
                    subject=subject,
                    form=form,
                    term=active_term
                ).first()

                payload = {
                    "test_1": test_1,
                    "test_2": test_2,
                    "group_work": group_work,
                    "project_work": project_work,
                    "exam_score": exam_score,
                    "assignment": assignment,
                    "enrollment": enr,
                    "entry_status": GradeResult.EntryStatus.COMPLETE
                }

                if args.dry_run:
                    created += 1
                    continue

                obj, was_created = GradeResult.objects.update_or_create(
                    school=school,
                    student=student,
                    subject=subject,
                    term=active_term,
                    defaults=payload
                )

                if was_created:
                    created += 1
                else:
                    updated += 1

    if args.dry_run:
        print(f"Dry run complete. Would create/update {created} GradeResult rows.")
    else:
        print("Done.")
        print(f"Created: {created}")
        print(f"Updated: {updated}")

if __name__ == "__main__":
    main()