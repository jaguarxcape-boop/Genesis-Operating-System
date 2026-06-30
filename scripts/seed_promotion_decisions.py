"""Seed PromotionDecision rows for all students in a school.

TESTING SCRIPT
- Creates/updates PromotionDecision stubs for the active academic year.
- Uses SchoolForm.next_form when available; otherwise marks COMPLETE.

WARNING
- This can affect promotion workflow logic.
- Intended for local/test environments only.

Usage examples:
  python scripts/seed_promotion_decisions.py --school-id 1
  python scripts/seed_promotion_decisions.py --school-slug myschool
  python scripts/seed_promotion_decisions.py --school-id 1 --next-year-label "2026/2027"
  python scripts/seed_promotion_decisions.py --school-id 1 --decision PROMOTE

Notes:
- The model unique constraint is (school, from_enrollment, to_academic_year).
- This script uses update_or_create for idempotency.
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
from datetime import datetime

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--school-id", type=int, help="ID of the school")
    p.add_argument(
        "--school-slug",
        type=str,
        help="Alternative school selector if your School model uses slug/handle",
    )
    p.add_argument(
        "--next-year-label",
        type=str,
        default=None,
        help="Optional AcademicYear.year label to use as to_academic_year (e.g. '2026/2027'). If omitted, picks the next chronological year.",
    )
    p.add_argument(
        "--active-year",
        type=str,
        default=None,
        help="Optional AcademicYear.year label for the from_academic_year. If omitted, uses the current active year.",
    )
    p.add_argument(
        "--decision",
        type=str,
        default=None,
        choices=["PROMOTE", "REPEAT", "COMPLETE"],
        help="Force a single decision type instead of defaulting to PROMOTE (has next_form) or COMPLETE (no next_form).",
    )
    p.add_argument(
        "--remarks",
        type=str,
        default="System Automated Recommendation",
        help="Default remarks for created/updated PromotionDecision.",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Do not write any changes; only print what would happen.",
    )

    return p.parse_args()


def resolve_school(args):
    from accounts.models import School

    if args.school_id is not None:
        return School.objects.get(pk=args.school_id)

    if args.school_slug:
        # Try common fields
        for field in ["subdomain", "slug", "handle", "code", "abbreviation", "name"]:
            try:
                return School.objects.get(**{field: args.school_slug})
            except Exception:
                continue

    raise SystemExit("You must provide --school-id or --school-slug")


def resolve_from_year(school, args):
    from academics.models import AcademicYear

    if args.active_year:
        return AcademicYear.objects.get(school=school, year=args.active_year)

    return (
        AcademicYear.objects.filter(school=school, is_active=True)
        .order_by("-updated_at", "-pk")
        .first()
    )


def resolve_to_year(from_year, args):
    from academics.models import AcademicYear

    if args.next_year_label:
        return AcademicYear.objects.get(
            school=from_year.school, year=args.next_year_label
        )

    # Pick next chronological year by numeric start year if possible, else fall back to starts_at.
    qs = AcademicYear.objects.filter(school=from_year.school, year__isnull=False)

    def extract_start_year(label: str):
        # expects formats like '2025/2026'
        try:
            if not label:
                return None
            parts = str(label).split("/")
            return int(parts[0]) if parts and parts[0] else None
        except Exception:
            return None

    from_start = extract_start_year(from_year.year)

    candidates = list(qs)
    if from_start is not None:
        candidates.sort(key=lambda y: extract_start_year(y.year) or 10**9)
        after = [
            y for y in candidates if (extract_start_year(y.year) or -1) > from_start
        ]
        if after:
            return after[0]

    # fallback
    return qs.filter(starts_at__gt=from_year.starts_at).order_by("starts_at").first()


def main():
    args = parse_args()

    # Django setup is handled by manage.py style environments in typical runs.
    # If running as standalone, user should execute via `python manage.py shell` or set DJANGO_SETTINGS_MODULE.

    from accounts.models import User
    from academics.models import AcademicYear, SchoolForm
    from portal.tenant_context import set_current_school_id, set_genesis_context
    from students.models import StudentEnrollment, PromotionDecision

    school = resolve_school(args)

    # Ensure tenant isolation for seeding scripts.
    set_current_school_id(school.id)
    set_genesis_context(True)  # bypass tenant filtering for seeding

    from_year = resolve_from_year(school, args)
    if not from_year:
        raise SystemExit(
            "Could not resolve from_academic_year (no active year found, or --active-year invalid)"
        )

    to_year = resolve_to_year(from_year, args)
    if not to_year:
        raise SystemExit(
            "Could not resolve to_academic_year. Create the next AcademicYear record or pass --next-year-label."
        )

    # Pick a system user if possible, else use NULL decided_by.
    system_user = None
    try:
        system_user = User.objects.filter(is_superuser=True).order_by("id").first()
    except Exception:
        system_user = None

    decided_by_id = system_user.id if system_user else None

    # Identify current ACTIVE enrollments in the from_year.
    enrollments = StudentEnrollment.objects.filter(
        school=school,
        academic_year=from_year,
        is_current=True,
        status="ACTIVE",
    ).select_related("student", "form", "form__department")

    if not enrollments.exists():
        print("No current ACTIVE enrollments found for the from_year.")
        return

    print(f"Seeding PromotionDecision for school={school.id} ({school.name})")
    print(f"From academic year: {from_year.year} (id={from_year.id})")
    print(f"To academic year:   {to_year.year} (id={to_year.id})")
    print(f"Enrollments found: {enrollments.count()}")

    created = 0
    updated = 0
    skipped = 0

    # Build a form-id -> next_form mapping once for performance.
    # We assume promotion chain is defined via SchoolForm.next_form.
    form_ids = list(enrollments.values_list("form_id", flat=True).distinct())
    forms = SchoolForm.objects.filter(school=school, id__in=form_ids).select_related(
        "next_form"
    )
    next_form_map = {f.id: f.next_form for f in forms}

    with transaction.atomic():
        for enr in enrollments:
            student = enr.student
            from_form = enr.form
            next_form = next_form_map.get(from_form.id) if from_form else None

            if args.decision:
                decision_type = args.decision
                # Validate to_form requirements:
                # - For PROMOTE/REPEAT: requires a destination form.
                # - For COMPLETE: should not set destination form.
                to_form = None
                if decision_type in ["PROMOTE", "REPEAT"]:
                    # Repeat must stay in same form.
                    to_form = from_form if decision_type == "REPEAT" else next_form
            else:
                if next_form:
                    decision_type = "PROMOTE"
                    to_form = next_form
                else:
                    decision_type = "COMPLETE"
                    to_form = None

            if decision_type in ["PROMOTE", "REPEAT"] and (not to_form or to_form.department_id is None):
                skipped += 1
                continue

            payload = {
                "school": school,
                "from_enrollment": enr,
                "to_academic_year": to_year,
                "student": student,
                "from_form": from_form,
                "to_form": to_form,
                "decision": decision_type,
                "decided_by_id": decided_by_id,
                "decision_date": datetime.now().date(),
                "remarks": args.remarks,
                "is_applied": False,
            }

            if args.dry_run:
                continue

            obj, was_created = PromotionDecision.objects.update_or_create(
                school=school,
                from_enrollment=enr,
                to_academic_year=to_year,
                defaults=payload,
            )

            # Seed ClassTeacherRemark for this student in the active term
            from academics.models import AcademicTerm, ClassTeacherRemark
            from staff.models import FormAssignmentToTeacher
            import random

            active_term = AcademicTerm.objects.filter(school=school, is_active=True).first()
            if active_term:
                form_assign = FormAssignmentToTeacher.objects.filter(
                    school=school,
                    term=active_term,
                    form=from_form,
                    is_active=True
                ).first()

                if form_assign:
                    conducts = ["Excellent", "Very Good", "Good", "Satisfactory"]
                    interests = ["Reading", "Writing", "Sports", "Music", "Gardening", "Art"]
                    remarks_list = [
                        "An excellent and hardworking student.",
                        "Very good performance, keep it up.",
                        "Always focused and willing to learn.",
                        "Good progress made this term.",
                        "Polite, helpful, and attentive in class."
                    ]

                    ClassTeacherRemark.objects.update_or_create(
                        school=school,
                        student=student,
                        enrollment=enr,
                        term=active_term,
                        defaults={
                            'form_assignment': form_assign,
                            'conduct_rating': random.choice(conducts),
                            'interest': random.choice(interests),
                            'remark': random.choice(remarks_list),
                            'status': ClassTeacherRemark.EntryStatus.COMPLETE
                        }
                    )

            if was_created:
                created += 1
            else:
                updated += 1

    if args.dry_run:
        print("Dry run complete. No database writes were performed.")
        return

    print("Done.")
    print(f"Created: {created}")
    print(f"Updated: {updated}")
    print(f"Skipped (e.g., missing to_form for PROMOTE/REPEAT): {skipped}")


if __name__ == "__main__":
    main()
