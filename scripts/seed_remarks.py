"""Seed ClassTeacherRemark rows for all active students in the active term.

Examples:
  python scripts/seed_remarks.py
  python scripts/seed_remarks.py --school-id 1
"""

import os
import sys
import django
import random
import argparse
from django.db import transaction

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'Website_Portal')))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.core.exceptions import ValidationError
from accounts.models import School
from academics.models import AcademicYear, AcademicTerm, ClassTeacherRemark
from students.models import StudentEnrollment
from staff.models import FormAssignmentToTeacher
from portal.tenant_context import set_current_school_id, set_genesis_context

FIRST_NAMES = ["Kwame", "Kofi", "Yaw", "Kojo", "Kwabena", "Akua", "Yaa", "Ama", "Abena", "Afia", "Emmanuel", "Samuel", "Daniel", "Michael", "Ebenezer"]
LAST_NAMES = ["Mensah", "Owusu", "Osei", "Appiah", "Asante", "Boateng", "Amoah", "Addai", "Agyemang", "Frimpong", "Oppong", "Ofori"]

CONDUCTS = ["Excellent", "Very Good", "Good", "Satisfactory"]
INTERESTS = ["Reading", "Writing", "Sports", "Music", "Gardening", "Art"]
REMARKS_LIST = [
    "An excellent and hardworking student.",
    "Very good performance, keep it up.",
    "Always focused and willing to learn.",
    "Good progress made this term.",
    "Polite, helpful, and attentive in class."
]

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--school-id", type=int, help="ID of the school")
    p.add_argument("--school-slug", type=str, help="Subdomain/slug of the school")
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
def run():
    args = parse_args()
    school = resolve_school(args)
    set_current_school_id(school.id)
    set_genesis_context(True)

    print(f"==============================")
    print(f" Genesis - Seed Teacher Remarks")
    print(f"==============================")
    print(f"  School : {school.name}")

    active_term = AcademicTerm.objects.filter(is_active=True).first()
    if not active_term:
        print("  [Error] No active academic term found. Exiting.")
        return

    print(f"  Term   : {active_term}\n")

    enrollments = StudentEnrollment.objects.filter(
        school=school,
        academic_year=active_term.year,
        is_current=True,
        status="ACTIVE"
    ).select_related("student", "form")

    if not enrollments.exists():
        print("No active enrollments found for the current term.")
        return

    print(f"Found {enrollments.count()} active students. Seeding remarks...")

    created = 0
    updated = 0
    skipped = 0

    for enr in enrollments:
        form_assign = FormAssignmentToTeacher.objects.filter(
            school=school,
            term=active_term,
            form=enr.form,
            is_active=True
        ).first()

        if not form_assign:
            print(f"  [Warning] Skipped student {enr.student.user.get_full_name()} - Form Tutor not assigned for class {enr.form.name}")
            skipped += 1
            continue

        obj, was_created = ClassTeacherRemark.objects.update_or_create(
            school=school,
            student=enr.student,
            enrollment=enr,
            term=active_term,
            defaults={
                'form_assignment': form_assign,
                'conduct_rating': random.choice(CONDUCTS),
                'interest': random.choice(INTERESTS),
                'remark': random.choice(REMARKS_LIST),
                'status': ClassTeacherRemark.EntryStatus.COMPLETE
            }
        )

        if was_created:
            created += 1
        else:
            updated += 1

    print("\n------------------------------")
    print("  Seeding complete!")
    print(f"  Remarks Created        : {created}")
    print(f"  Remarks Updated        : {updated}")
    print(f"  Students Skipped       : {skipped}")
    print("------------------------------\n")

if __name__ == '__main__':
    run()
