"""Seed teachers and assign them to forms and subjects for a school.

Examples:
  python scripts/seed_teachers.py
  python scripts/seed_teachers.py --school-id 1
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
from accounts.models import School, User
from staff.models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Subject, Department
from portal.tenant_context import set_current_school_id, set_genesis_context

FIRST_NAMES = ["Kwame", "Kofi", "Yaw", "Kojo", "Kwabena", "Akua", "Yaa", "Ama", "Abena", "Afia", "Emmanuel", "Samuel", "Daniel", "Michael", "Ebenezer"]
LAST_NAMES = ["Mensah", "Owusu", "Osei", "Appiah", "Asante", "Boateng", "Amoah", "Addai", "Agyemang", "Frimpong", "Oppong", "Ofori"]

def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--school-id", type=int, help="ID of the school")
    p.add_argument("--school-slug", type=str, help="Subdomain/slug of the school")
    p.add_argument("--count", type=int, default=10, help="Number of teachers to generate")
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
    print(f" Genesis - Seed Teachers")
    print(f"==============================")
    print(f"  School : {school.name}")

    active_term = AcademicTerm.objects.filter(is_active=True).first()
    if not active_term:
        print("  [Error] No active academic term found. Exiting.")
        return

    print(f"  Term   : {active_term}\n")

    # 1. Gather forms, subjects, departments
    forms = list(SchoolForm.objects.all())
    subjects = list(Subject.objects.all())
    departments = list(Department.objects.all())

    if not forms:
        print("  ⚠ No forms found in the school. Please seed forms first.")
        return
    if not subjects:
        print("  ⚠ No subjects found in the school. Please seed subjects first.")
        return

    print(f"Aligning teacher creation with departments...")

    # Dictionary to keep track of teachers by department ID (including None)
    dept_teachers = {None: []}
    for dept in departments:
        dept_teachers[dept.id] = []

    # 2. For each SchoolForm, create a dedicated Form Master in the same department
    form_assignments_count = 0
    for form in forms:
        dept = form.department
        dept_id = dept.id if dept else None

        first_name = random.choice(FIRST_NAMES)
        last_name = random.choice(LAST_NAMES)
        username = f"{first_name.lower()}.{last_name.lower()}{random.randint(10, 9999)}"
        email = f"{username}@genesis.local"

        user = User(
            school=school,
            username=username,
            first_name=first_name,
            last_name=last_name,
            email=email,
            role='TEACHER'
        )
        user.set_password('Genesis123')
        user.save()

        profile = TeacherProfile.objects.get(user=user)
        profile.department = dept
        profile.designation = TeacherProfile.Designation.CLASS_TEACHER
        profile.save()

        # Add to department pool
        dept_teachers[dept_id].append(profile)

        # Create Form Tutor Assignment (ensure it is active)
        FormAssignmentToTeacher.objects.update_or_create(
            school=school,
            term=active_term,
            form=form,
            defaults={'teacher': profile, 'is_active': True}
        )
        form_assignments_count += 1

    # 3. Create extra dedicated subject teachers for each department (to have a robust pool)
    extra_teachers_count = 0
    # Ensure every department pool has at least 3 teachers
    for dept_id in list(dept_teachers.keys()):
        needed = 3 - len(dept_teachers[dept_id])
        if needed > 0:
            dept = Department.objects.get(id=dept_id) if dept_id else None
            for _ in range(needed):
                first_name = random.choice(FIRST_NAMES)
                last_name = random.choice(LAST_NAMES)
                username = f"{first_name.lower()}.{last_name.lower()}{random.randint(10, 9999)}"
                email = f"{username}@genesis.local"

                user = User(
                    school=school,
                    username=username,
                    first_name=first_name,
                    last_name=last_name,
                    email=email,
                    role='TEACHER'
                )
                user.set_password('Genesis123')
                user.save()

                profile = TeacherProfile.objects.get(user=user)
                profile.department = dept
                profile.designation = TeacherProfile.Designation.SUBJECT_TEACHER
                profile.save()

                dept_teachers[dept_id].append(profile)
                extra_teachers_count += 1

    total_teachers = sum(len(pool) for pool in dept_teachers.values())
    print(f"Generated {total_teachers} total teachers ({len(forms)} form masters, {extra_teachers_count} extra subject teachers).")

    # 4. Assign Subject Teachers to Forms
    subject_assignments_count = 0
    for subject in subjects:
        subj_dept_id = subject.department_id if subject.department else None

        # Fetch all forms associated with this subject
        associated_forms = subject.forms.all()
        for form in associated_forms:
            # We need a teacher whose department matches the subject's department
            pool = dept_teachers.get(subj_dept_id, [])
            if not pool:
                # Fallback to any teacher if the specific department pool is empty
                pool = dept_teachers[None] if dept_teachers[None] else sum(dept_teachers.values(), [])

            subject_teacher = random.choice(pool)
            
            SubjectAssignmentToTeacher.objects.get_or_create(
                school=school,
                term=active_term,
                form=form,
                subject=subject,
                defaults={'teacher': subject_teacher}
            )
            subject_assignments_count += 1

    print("\n------------------------------")
    print("  Seeding complete!")
    print(f"  Total Teachers in Pool : {total_teachers}")
    print(f"  Form Assignments       : {form_assignments_count}")
    print(f"  Subject Assignments    : {subject_assignments_count}")
    print("------------------------------\n")

if __name__ == '__main__':
    run()
