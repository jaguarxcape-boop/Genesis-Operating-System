import os
import sys
import django
import json
from datetime import date

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))

# Set up Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User, School
from students.models import StudentProfile, StudentEnrollment
from academics.models import AcademicYear, Department, SchoolForm
from portal.tenant_context import set_current_school_id, set_genesis_context

def seed_subjects_and_link_forms(school):
    from academics.models import Subject
    print("--- SEEDING STANDARD SUBJECTS AND LINKING TO FORMS ---")
    
    # 1. Ensure all standard departments exist
    depts_data = [
        ('EARLY_GRADE', 'Early Grade'),
        ('LOWER_PRIMARY', 'Lower Primary'),
        ('UPPER_PRIMARY', 'Upper Primary'),
        ('JHS', 'JHS'),
        ('SHS', 'Senior High School'),
    ]
    departments = {}
    for code, label in depts_data:
        dept, _ = Department.objects.get_or_create(
            school=school, 
            name=code
        )
        departments[code] = dept

    # 2. Define standard subjects per department
    subjects_data = [
        ('Language & Literacy', 'LANG', ['EARLY_GRADE']),
        ('Numeracy', 'NUM', ['EARLY_GRADE']),
        ('Creative Arts', 'ARTS', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY']),
        ('Our World Our People', 'OWOP', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY']),
        ('Religious & Moral Education', 'RME', ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS']),
        ('Mathematics', 'MATH', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
        ('English Language', 'ENG', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
        ('Science', 'SCI', ['LOWER_PRIMARY', 'UPPER_PRIMARY']),
        ('Social Studies', 'SOC', ['UPPER_PRIMARY']),
        ('Computing', 'COMP', ['UPPER_PRIMARY']),
        ('Ghanaian Language', 'GHL', ['LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS']),
        ('Mathematics', 'JHS-MATH', ['JHS']),
        ('English Language', 'JHS-ENG', ['JHS']),
        ('Science', 'JHS-SCI', ['JHS']),
        ('Social Studies', 'JHS-SOC', ['JHS']),
        ('Computing', 'JHS-COMP', ['JHS']),
        ('Career Technology', 'CA-TECH', ['JHS']),
        ('Creative Arts and Design', 'CAD', ['JHS']),
        ('Physical and Health Education', 'PHE', ['EARLY_GRADE', 'JHS']),
        ('Core Mathematics', 'SHS-MATH', ['SHS']),
        ('Core English Language', 'SHS-ENG', ['SHS']),
        ('Integrated Science', 'SHS-SCI', ['SHS']),
        ('Social Studies', 'SHS-SOC', ['SHS']),
        ('Computing / ICT', 'SHS-ICT', ['SHS']),
    ]

    subject_count = 0
    for name, code_base, dept_codes in subjects_data:
        for d_code in dept_codes:
            if d_code not in departments:
                continue
            
            subj, _ = Subject.objects.get_or_create(
                school=school,
                name=name,
                code=f"{code_base}-{d_code}",
                department=departments[d_code],
                defaults={'is_core': True}
            )
            
            # Link this subject to ALL SchoolForms belonging to this department
            matching_forms = SchoolForm.objects.filter(school=school, department=departments[d_code])
            if matching_forms.exists():
                subj.forms.add(*matching_forms)
                subject_count += 1
                
    print(f"--> Registered and linked {subject_count} subject-form associations.")

def seed_students_lite(limit_per_class=10):
    print(f"--- SEEDING LITE: STUDENTS ({limit_per_class} per class) ---")
    
    # 1. Identify Institutional Context
    school = School.objects.first()
    if not school:
        print(">>> Error: No school found. Please run wipe_and_reset.py and seed_years.py first.")
        return
        
    set_current_school_id(school.id)
    set_genesis_context(True) # Bypass tenant filtering for seeding
    
    # 2. Get Active Academic Year
    active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
    if not active_year:
        print(">>> Error: No active academic year found. Please run seed_years.py first.")
        return
    
    print(f">>> Target Institution: {school.name}")
    print(f">>> Target Academic Year: {active_year.year}")

    # 3. Load Data Source
    data_path = os.path.join(os.path.dirname(__file__), '..', 'management', 'tests', 'data', 'test_users_large.json')
    try:
        with open(data_path, 'r') as f:
            user_data = json.load(f)
    except FileNotFoundError:
        print(f">>> Error: Data file not found at {data_path}")
        return

    # 4. Iterate and Seed
    seeded_count = 0
    form_counts = {} # Track how many students seeded per class
    
    from django.db import transaction
    from django.contrib.auth.hashers import make_password
    
    # Pre-hash the default password to avoid expensive hashing in the loop
    hashed_password = make_password('1234')
    
    with transaction.atomic():
        for entry in user_data:
            if entry.get('role') != 'STUDENT':
                continue
                
            form_name = entry.get('form')
            if not form_name:
                continue

            # Check if we reached the limit for this class
            current_count = form_counts.get(form_name, 0)
            if current_count >= limit_per_class:
                continue

            dept_name = entry.get('department')
            if not dept_name:
                continue

            # A. Resolve Department
            department, _ = Department.objects.get_or_create(
                school=school,
                name=dept_name
            )

            # B. Resolve School Form
            form = SchoolForm.objects.filter(school=school, name=form_name).first()
            if not form:
                base_code = "".join([w[0] for w in form_name.split()]).upper()
                form_code = base_code
                counter = 1
                while SchoolForm.objects.filter(school=school, code=form_code).exists():
                    form_code = f"{base_code}{counter}"
                    counter += 1
                
                form = SchoolForm.objects.create(
                    school=school,
                    name=form_name,
                    department=department,
                    code=form_code,
                    capacity=40
                )

            # C. Create/Get User
            username = entry.get('username')
            email = entry.get('email')
            
            first_name = entry.get('first_name', '')
            last_name = entry.get('last_name', '')

            user, created = User.objects.get_or_create(
                school=school,
                username=username,
                defaults={
                    'email': email,
                    'first_name': first_name,
                    'last_name': last_name,
                    'role': User.Role.STUDENT,
                    'is_approved': True,
                    'password': hashed_password
                }
            )

            # D. Create Student Profile
            profile, _ = StudentProfile.objects.get_or_create(
                school=school,
                user=user,
                defaults={
                    'form': form,
                    'department': department,
                    'is_active': True
                }
            )

            # E. Create Enrollment
            enrollment, enc_created = StudentEnrollment.objects.get_or_create(
                school=school,
                student=profile,
                academic_year=active_year,
                defaults={
                    'form': form,
                    'department': department,
                    'is_current': True,
                    'status': StudentEnrollment.EnrollmentStatus.ACTIVE
                }
            )
            
            if enc_created:
                seeded_count += 1
                form_counts[form_name] = current_count + 1
                if seeded_count % 10 == 0:
                    print(f">>> Seeded {seeded_count} students...")

    # Seed subjects and establish form mappings
    seed_subjects_and_link_forms(school)

    print(f"--- LITE SEEDING COMPLETE: {seeded_count} students enrolled ---")

if __name__ == "__main__":
    # Get limit from args or default to 10
    limit = 10
    if len(sys.argv) > 1:
        try:
            limit = int(sys.argv[1])
        except ValueError:
            pass
    seed_students_lite(limit)
