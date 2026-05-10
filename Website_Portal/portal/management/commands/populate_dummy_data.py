import random
import datetime
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from accounts.models import User, School
from academics.models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, ClassTeacherRemark
)
from students.models import (
    StudentProfile, StudentEnrollment
)
from staff.models import (
    TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
)
from portal.tenant_context import set_current_school_id, set_genesis_context

# Realistic Ghanaian Name Pools
FIRST_NAMES = [
    "Kwame", "Kofi", "Abena", "Akosua", "Ama", "Akwasi", "Yaa", "Kweku", 
    "Yaw", "Afia", "Kojo", "Esi", "Kwabena", "Emmanuel", "Samuel", "Grace",
    "Esther", "Daniel", "Priscilla", "Joshua", "Ruth", "Gideon", "Sarah"
]
LAST_NAMES = [
    "Mensah", "Osei", "Owusu", "Boateng", "Appiah", "Boakye", "Danquah", 
    "Agyemang", "Asante", "Addai", "Gyan", "Ofori", "Amoah", "Nkrumah",
    "Adom", "Darko", "Frimpong", "Ocansey", "Tagoe", "Tetteh", "Ayeh"
]

class Command(BaseCommand):
    help = 'Populates the database with realistic dummy data for testing.'

    def add_arguments(self, parser):
        parser.add_argument('--school_id', type=int, help='ID of the school to seed. Defaults to the first school.')

    def handle(self, *args, **options):
        self.stdout.write("Starting database population...")
        
        # 1. Resolve School Context
        school_id = options.get('school_id')
        if school_id:
            school = School.objects.get(pk=school_id)
        else:
            school = School.objects.first()
            if not school:
                self.stdout.write(self.style.ERROR('No school found. Please create a school first.'))
                return
        
        self.school = school
        set_current_school_id(school.id)
        set_genesis_context(True) # Allow unfiltered access for seeding

        try:
            with transaction.atomic():
                self.setup_academic_period()
                self.setup_curriculum()
                self.generate_teachers(15)
                self.generate_students(1000)
                self.generate_assignments()
            
            self.stdout.write(self.style.SUCCESS("Database vividly populated successfully!"))
        except Exception as e:
            self.stdout.write(self.style.ERROR(f"Error occurred: {e}"))
            raise

    def setup_academic_period(self):
        self.stdout.write("Setting up Academic Year & Terms...")
        year_str = "2025/2026"
        year, _ = AcademicYear.objects.get_or_create(
            year=year_str,
            defaults={
                'starts_at': datetime.date(2025, 9, 1),
                'is_active': True,
                'year_status': AcademicYear.AcademicYearStatus.ACTIVE
            }
        )
        # Ensure it's active if preexisting
        if not year.is_active:
             AcademicYear.objects.filter(is_active=True).update(is_active=False)
             year.is_active = True
             year.year_status = AcademicYear.AcademicYearStatus.ACTIVE
             year.save()
        self.active_year = year

        term, _ = AcademicTerm.objects.get_or_create(
            year=self.active_year,
            term=AcademicTerm.AcademicTermChoices.SECOND_TERM,
            defaults={
                'starts_on': datetime.date(2026, 1, 10),
                'ends_on': datetime.date(2026, 4, 15),
                'is_active': True
            }
        )
        if not term.is_active:
             AcademicTerm.objects.filter(is_active=True).update(is_active=False)
             term.is_active = True
             term.save()
        self.active_term = term

    def setup_curriculum(self):
        self.stdout.write("Setting up Curriculum (Departments, Forms, Subjects)...")
        # 1. Departments
        depts_data = [
            (Department.DepartmentChoices.EARLY_GRADE, 'EG'),
            (Department.DepartmentChoices.LOWER_PRIMARY, 'LP'),
            (Department.DepartmentChoices.UPPER_PRIMARY, 'UP'),
            (Department.DepartmentChoices.JHS, 'JHS')
        ]
        self.departments = {}
        for d_choice, suffix in depts_data:
            dept, _ = Department.objects.get_or_create(name=d_choice)
            self.departments[suffix] = dept

        # 2. Forms
        forms_data = {
            'EG': [("Kindergarten 1", "KG1"), ("Kindergarten 2", "KG2"), ("Basic 1", "B1")],
            'LP': [("Basic 2", "B2"), ("Basic 3", "B3")],
            'UP': [("Basic 4", "B4"), ("Basic 5", "B5"), ("Basic 6", "B6")],
            'JHS': [("JHS 1", "JHS1"), ("JHS 2", "JHS2"), ("JHS 3", "JHS3")]
        }
        self.all_forms = []
        for suffix, forms in forms_data.items():
            dept = self.departments[suffix]
            for fname, fcode in forms:
                form_obj, _ = SchoolForm.objects.get_or_create(
                    name=fname,
                    code=fcode,
                    defaults={'department': dept}
                )
                self.all_forms.append(form_obj)

        # 3. Subjects
        subjects_data = {
            'EG': ["Language & Literacy", "Numeracy", "Our World Our People", "Creative Arts"],
            'LP': ["English Language", "Mathematics", "Science", "Our World Our People", "Computing"],
            'UP': ["English Language", "Mathematics", "Science", "Social Studies", "Computing", "French"],
            'JHS': ["English Language", "Mathematics", "Integrated Science", "Social Studies", "Computing", "French", "RME"]
        }
        for suffix, subjs in subjects_data.items():
            dept = self.departments[suffix]
            forms = SchoolForm.objects.filter(department=dept)
            for sname in subjs:
                full_name = f"{sname} ({suffix})"
                sub_code = f"{(sname.split()[0][:4]).upper()}-{suffix}"
                
                # Check exist
                subject = Subject.objects.filter(name=full_name, department=dept).first()
                if not subject:
                    subject = Subject.objects.create(
                        name=full_name,
                        code=sub_code[:20],
                        department=dept,
                        is_core=True
                    )
                # Assign to all forms in this dept
                for f in forms:
                    subject.forms.add(f)

    def generate_teachers(self, count):
        self.stdout.write(f"Generating {count} Teachers...")
        self.teachers = []
        dept_list = list(self.departments.values())
        specs = [c[0] for c in TeacherProfile.TeacherSpecialization.choices]
        quals = [c[0] for c in TeacherProfile.TeacherQualification.choices]

        for i in range(count):
            fname = random.choice(FIRST_NAMES)
            lname = random.choice(LAST_NAMES)
            email = f"teacher{i}_{random.randint(100,999)}@{self.school.subdomain}.edu.gh".lower()
            
            user, created = User.objects.get_or_create(
                school=self.school,
                email=email,
                defaults={
                    'first_name': fname,
                    'last_name': lname,
                    'username': email,
                    'role': User.Role.TEACHER,
                    'is_approved': True,
                    'is_staff': True
                }
            )
            if created:
                user.set_password("Teacher@123!")
                user.save()
            
            if not hasattr(user, 'teacher_profile'):
                dept = random.choice(dept_list)
                prof = TeacherProfile.objects.create(
                    school=self.school,
                    user=user,
                    department=dept,
                    hire_date=datetime.date(random.randint(2015, 2024), random.randint(1, 12), random.randint(1, 28)),
                    qualification=random.choice(quals),
                    specialization=random.choice(specs)
                )
                # Add realistic contact info
                prof.phone_number = f"0{random.randint(20, 59)}{random.randint(1000000, 9999999)}"
                prof.address = f"{random.choice(['House No. 42', 'Plot 12', 'Flat 5'])} {random.choice(LAST_NAMES)} St."
                prof.save()

                self.teachers.append(prof)
            else:
                self.teachers.append(user.teacher_profile)

    def generate_students(self, count):
        self.stdout.write(f"Generating {count} Students (this usually takes 5-15 seconds)...")
        # Pre-fetch forms
        all_forms = list(SchoolForm.objects.all())
        
        users_to_create = []
        from django.contrib.auth.hashers import make_password
        unusable_pw = make_password(None)

        # We will create Users and Profiles in loops using bulk strategies where safe, 
        # but StudentProfile has custom save() logic for admission_number.
        # To make it fast, we'll manually assign admission numbers to avoid the N+1 in the save() override.
        year_str = str(timezone.now().year)
        prefix = f"SF/S/{year_str}/"
        
        # Get highest existing admission number
        last_student = StudentProfile.objects.filter(
            admission_number__startswith=prefix
        ).order_by('-admission_number').first()
        
        starting_num = 1
        if last_student and last_student.admission_number:
            try:
                starting_num = int(last_student.admission_number.split('/')[-1]) + 1
            except Exception:
                starting_num = 1

        for i in range(count):
            fname = random.choice(FIRST_NAMES)
            lname = random.choice(LAST_NAMES)
            uname = f"student_{random.randint(10000,9999999)}"
            email = f"{uname}@{self.school.subdomain}.edu.gh"

            user = User(
                school=self.school,
                username=uname,
                email=email,
                first_name=fname,
                last_name=lname,
                role=User.Role.STUDENT,
                password=unusable_pw
            )
            users_to_create.append(user)
            
            if len(users_to_create) >= 500:
                User.objects.bulk_create(users_to_create)
                users_to_create = []

        if users_to_create:
            User.objects.bulk_create(users_to_create)

        # Fetch newly created users quickly
        self.stdout.write("  Users created. Building profiles and enrollments...")
        new_users = list(User.objects.filter(role=User.Role.STUDENT, student_profile__isnull=True))
        
        profiles_to_create = []
        enrollments_to_create = []

        for user in new_users:
            adm_num = f"{prefix}{starting_num:04d}"
            starting_num += 1
            
            form = random.choice(all_forms)
            
            profile = StudentProfile(
                user=user,
                admission_number=adm_num,
                form=form,
                department=form.department,
                gender=random.choice(['MALE', 'FEMALE']),
                guardian_name=f"{random.choice(FIRST_NAMES)} {user.last_name}"
            )
            profiles_to_create.append(profile)

        StudentProfile.objects.bulk_create(profiles_to_create)

        # Fetch the created profiles to link enrollments
        created_profiles = StudentProfile.objects.filter(user__in=new_users).select_related('form')
        for prof in created_profiles:
            enrollments_to_create.append(
                StudentEnrollment(
                    student=prof,
                    academic_year=self.active_year,
                    form=prof.form,
                    department=prof.form.department,
                    is_current=True,
                    status=StudentEnrollment.EnrollmentStatus.ACTIVE
                )
            )

        StudentEnrollment.objects.bulk_create(enrollments_to_create)
        self.stdout.write("  Students generated successfully.")

    def generate_assignments(self):
        self.stdout.write("Generating Teacher Assignments...")

        # 1. Exhaustive Subject Assignments
        # We ensure every Subject in every Form has a teacher
        all_subjects = Subject.objects.all().select_related('department')
        all_teachers = list(TeacherProfile.objects.all().select_related('department'))
        
        # Pre-group teachers by department for faster lookup
        teachers_by_dept = {}
        for t in all_teachers:
            dept_id = t.department_id
            if dept_id not in teachers_by_dept:
                teachers_by_dept[dept_id] = []
            teachers_by_dept[dept_id].append(t)

        for subj in all_subjects:
            # Get teachers for this subject's department
            dept_teachers = teachers_by_dept.get(subj.department_id, all_teachers)
            
            for frm in subj.forms.all():
                # Pick a random teacher from the correct department
                assigned_teacher = random.choice(dept_teachers)
                
                SubjectAssignmentToTeacher.objects.get_or_create(
                    subject=subj,
                    form=frm,
                    term=self.active_term,
                    defaults={'teacher': assigned_teacher}
                )

        # 2. Comprehensive Form Tutors
        # We ensure every single Form has a tutor
        for frm in SchoolForm.objects.all():
            # Try to find a teacher in the same department to be the tutor
            dept_teachers = teachers_by_dept.get(frm.department_id, all_teachers)
            tutor = random.choice(dept_teachers)
            
            FormAssignmentToTeacher.objects.get_or_create(
                form=frm,
                term=self.active_term,
                is_active=True,
                defaults={
                    'teacher': tutor,
                    'assigned_date': timezone.now()
                }
            )
