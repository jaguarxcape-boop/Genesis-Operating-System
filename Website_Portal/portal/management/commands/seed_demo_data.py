import random
import uuid
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from django.contrib.auth.hashers import make_password
from faker import Faker

from accounts.models import User, School
from students.models import StudentProfile, StudentEnrollment
from staff.models import TeacherProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher
from academics.models import (
    AcademicYear, AcademicTerm, Department, SchoolForm, Subject, GradingCriteria
)

class Command(BaseCommand):
    help = 'Seeds the database with 2000 students and 40 teachers for a demo environment.'

    def add_arguments(self, parser):
        parser.add_argument('--school_id', type=int, help='ID of the school to seed. Defaults to the first school.')

    def handle(self, *args, **options):
        fake = Faker()
        
        # 1. Resolve School
        school_id = options.get('school_id')
        if school_id:
            school = School.objects.get(pk=school_id)
        else:
            school = School.objects.first()
            if not school:
                self.stdout.write(self.style.ERROR('No school found in the database. Please create a school first.'))
                return

        self.stdout.write(self.style.SUCCESS(f'Seeding data for school: {school.name}'))

        with transaction.atomic():
            # 1. Cleanup existing demo data
            self.stdout.write('Cleaning up existing demo data...')
            
            # Import related models for cleanup
            from staff.models import SubjectAssignmentToTeacher, FormAssignmentToTeacher, TeacherProfile
            from academics.models import GradeResult, GradeAuditLog
            from students.models import StudentProfile, StudentEnrollment
            
            # Clear transactional and assignment data first (to avoid ProtectedError)
            GradeAuditLog.unfiltered_objects.filter(school=school).delete()
            GradeResult.unfiltered_objects.filter(school=school).delete()
            SubjectAssignmentToTeacher.unfiltered_objects.filter(school=school).delete()
            FormAssignmentToTeacher.unfiltered_objects.filter(school=school).delete()
            StudentEnrollment.unfiltered_objects.filter(school=school).delete()
            
            # Clear profiles
            StudentProfile.unfiltered_objects.filter(school=school).delete()
            TeacherProfile.unfiltered_objects.filter(school=school).delete()
            
            # Clear user data
            User.unfiltered_objects.filter(school=school, username__startswith='std').delete()
            User.unfiltered_objects.filter(school=school, username__startswith='teacher').delete()
            
            # Clear academic structure
            Subject.unfiltered_objects.filter(school=school).delete()
            SchoolForm.unfiltered_objects.filter(school=school).delete()
            Department.unfiltered_objects.filter(school=school).delete()

            # 2. Setup Academic Infrastructure
            # Departments
            dept_jhs = Department.objects.create(school=school, name='JHS')
            dept_up = Department.objects.create(school=school, name='UPPER_PRIMARY')
            dept_lp = Department.objects.create(school=school, name='LOWER_PRIMARY')

            # Forms
            forms = []
            for i in range(1, 4):
                f = SchoolForm.objects.create(school=school, name=f'JHS {i}', code=f'JHS{i}', department=dept_jhs)
                forms.append(f)
            for i in range(4, 7):
                f = SchoolForm.objects.create(school=school, name=f'Primary {i}', code=f'P{i}', department=dept_up)
                forms.append(f)
            for i in range(1, 4):
                f = SchoolForm.objects.create(school=school, name=f'Primary {i}', code=f'P{i}', department=dept_lp)
                forms.append(f)

            # Subjects
            subject_names = ['Mathematics', 'English Language', 'Integrated Science', 'Social Studies', 'ICT', 'Religious & Moral Education']
            subjects = []
            all_depts = [dept_jhs, dept_up, dept_lp]
            
            for dept in all_depts:
                for name in subject_names:
                    # Append dept name to subject name to avoid global collision if name/school constraint is unique
                    sub_name = f"{name} ({dept.name})"
                    sub = Subject.objects.create(school=school, name=sub_name, department=dept, code=f"{name[:3].upper()}-{dept.name[:3]}")
                    
                    # Link subject to all forms in THIS department
                    dept_forms = [f for f in forms if f.department_id == dept.id]
                    for f in dept_forms:
                        sub.forms.add(f)
                    subjects.append(sub)

            # Session
            year = AcademicYear.unfiltered_objects.filter(school=school, year='2025/2026').first()
            if not year:
                # Deactivate others first
                AcademicYear.unfiltered_objects.filter(school=school, is_active=True).update(is_active=False)
                year = AcademicYear.objects.create(school=school, year='2025/2026', starts_at=timezone.now().date(), is_active=True)
            
            term = AcademicTerm.unfiltered_objects.filter(school=school, year=year, term='SECOND_TERM').first()
            if not term:
                # Deactivate others first
                AcademicTerm.unfiltered_objects.filter(school=school, is_active=True).update(is_active=False)
                term = AcademicTerm.objects.create(school=school, year=year, term='SECOND_TERM', is_active=True, starts_on=timezone.now().date())
            else:
                # Ensure it's active
                if not term.is_active:
                    AcademicTerm.unfiltered_objects.filter(school=school, is_active=True).update(is_active=False)
                    term.is_active = True
                    term.save(update_fields=['is_active'])
            
            # Grading Criteria
            if not GradingCriteria.unfiltered_objects.filter(school=school, is_active=True).exists():
                GradingCriteria.objects.create(school=school, name='Standard Grading', is_active=True)

            # 3. Seed Teachers (40)
            self.stdout.write('Seeding 40 teachers...')
            teacher_users = []
            
            common_password = make_password('Teacher@123')
            
            # Check existing to avoid collisions
            existing_usernames = set(User.unfiltered_objects.filter(school=school).values_list('username', flat=True))

            for i in range(40):
                username = f'teacher{i+1}'
                if username in existing_usernames:
                    continue

                first_name = fake.first_name()
                last_name = fake.last_name()
                
                user = User(
                    school=school,
                    username=username,
                    first_name=first_name,
                    last_name=last_name,
                    email=f'{username}@{school.subdomain}.demo',
                    password=common_password,
                    role=User.Role.TEACHER,
                    is_approved=True,
                    is_active=True
                )
                user.username_handle = f"{username}@{school.subdomain}"
                teacher_users.append(user)

            if teacher_users:
                User.unfiltered_objects.bulk_create(teacher_users)
            
            # Create profiles for teachers who don't have one
            teachers_without_profiles = User.unfiltered_objects.filter(
                role=User.Role.TEACHER, 
                school=school,
                teacher_profile__isnull=True
            ).order_by('id')
            
            teacher_profiles = []
            all_depts = [dept_jhs, dept_up, dept_lp]
            for i, user in enumerate(teachers_without_profiles):
                # Spread teachers across departments
                assigned_dept = all_depts[i % len(all_depts)]
                profile = TeacherProfile(
                    school=school,
                    user=user,
                    employee_id=f'EMP-{uuid.uuid4().hex[:6].upper()}',
                    phone_number=fake.phone_number()[:20],
                    department=assigned_dept
                )
                teacher_profiles.append(profile)
            
            if teacher_profiles:
                TeacherProfile.unfiltered_objects.bulk_create(teacher_profiles)
            
            # Assign Teachers to Classes/Subjects (Unique per Subject/Form/Term)
            self.stdout.write('Assigning teachers to subjects and forms...')
            subject_assignments = []
            form_assignments = []
            
            all_teachers = list(TeacherProfile.unfiltered_objects.filter(school=school))
            
            for dept in all_depts:
                dept_teachers = [t for t in all_teachers if t.department_id == dept.id]
                dept_subjects = [s for s in subjects if s.department_id == dept.id]
                dept_forms = [f for f in forms if f.department_id == dept.id]
                
                if not dept_teachers: continue
                
                # Assign one teacher to each Subject-Form pair
                teacher_idx = 0
                for sub in dept_subjects:
                    for form in dept_forms:
                        teacher = dept_teachers[teacher_idx % len(dept_teachers)]
                        subject_assignments.append(SubjectAssignmentToTeacher(
                            school=school,
                            teacher=teacher,
                            subject=sub,
                            form=form,
                            term=term
                        ))
                        teacher_idx += 1
                
                # Assign Class Teachers (one per form)
                for i, form in enumerate(dept_forms):
                    teacher = dept_teachers[i % len(dept_teachers)]
                    form_assignments.append(FormAssignmentToTeacher(
                        school=school,
                        teacher=teacher,
                        form=form,
                        term=term,
                        is_active=True
                    ))

            if subject_assignments:
                SubjectAssignmentToTeacher.unfiltered_objects.bulk_create(subject_assignments)
            if form_assignments:
                FormAssignmentToTeacher.unfiltered_objects.bulk_create(form_assignments)

            # 4. Seed Students (2000)
            self.stdout.write('Seeding 2000 students...')
            
            student_password = make_password('Student@123')
            batch_size = 500
            total_students = 2000
            prefix_code = school.abbreviation or 'DEMO'
            year_val = timezone.now().year
            
            all_students = []
            
            # Check current count to resume or skip
            current_std_count = User.unfiltered_objects.filter(role=User.Role.STUDENT, school=school, username__startswith='std').count()
            if current_std_count >= total_students:
                self.stdout.write(self.style.WARNING('  Students already seeded. Fetching for further data generation...'))
                all_students = list(StudentProfile.unfiltered_objects.filter(school=school))
            else:
                for b in range(current_std_count, total_students, batch_size):
                    self.stdout.write(f'  Processing batch {b // batch_size + 1}...')
                    batch_users = []
                    for i in range(b, min(b + batch_size, total_students)):
                        username = f'std{i+1}'
                        first_name = fake.first_name()
                        last_name = fake.last_name()
                        
                        user = User(
                            school=school,
                            username=username,
                            first_name=first_name,
                            last_name=last_name,
                            email=None,
                            password=student_password,
                            role=User.Role.STUDENT,
                            is_approved=True,
                            is_active=True
                        )
                        user.username_handle = f"{username}@{school.subdomain}"
                        batch_users.append(user)
                    
                    User.unfiltered_objects.bulk_create(batch_users)
                    
                    # Profiles & Enrollments for this batch
                    saved_batch_users = User.unfiltered_objects.filter(
                        role=User.Role.STUDENT, 
                        school=school,
                        username__startswith='std',
                        student_profile__isnull=True
                    ).order_by('id')[:batch_size]
                    
                    batch_profiles = []
                    for i, user in enumerate(saved_batch_users):
                        global_idx = b + i + 1
                        adm_no = f"{prefix_code}/S/{year_val}/{global_idx:04d}"
                        assigned_form = random.choice(forms)
                        
                        profile = StudentProfile(
                            school=school,
                            user=user,
                            admission_number=adm_no,
                            admission_date=timezone.now().date(),
                            form=assigned_form,
                            department=assigned_form.department,
                            gender=random.choice(['MALE', 'FEMALE']),
                            is_active=True
                        )
                        batch_profiles.append(profile)
                    
                    StudentProfile.unfiltered_objects.bulk_create(batch_profiles)
                    
                    # Enrollments
                    saved_batch_profiles = StudentProfile.unfiltered_objects.filter(
                        school=school,
                        enrollments__isnull=True
                    ).order_by('id')[:batch_size]
                    
                    batch_enrollments = []
                    for profile in saved_batch_profiles:
                        enrollment = StudentEnrollment(
                            school=school,
                            student=profile,
                            academic_year=year,
                            form=profile.form,
                            department=profile.department,
                            is_current=True,
                            status='ACTIVE'
                        )
                        batch_enrollments.append(enrollment)
                    
                    StudentEnrollment.unfiltered_objects.bulk_create(batch_enrollments)
                
                all_students = list(StudentProfile.unfiltered_objects.filter(school=school))

            # 5. Seed Academic Intelligence Data (Grades)
            self.stdout.write('Seeding Academic Intelligence data (Grades)...')
            grade_results = []
            from academics.models import GradeResult
            
            # Seed grades for 500 random students to show trends/risk
            sample_students = random.sample(all_students, min(500, len(all_students)))
            for student in sample_students:
                # Assign grades for 3 random subjects
                student_subjects = random.sample(subjects, 3)
                for sub in student_subjects:
                    # Generate some realistic scores
                    test_1 = random.randint(5, 15)
                    test_2 = random.randint(5, 15)
                    exam = random.randint(30, 95)
                    total = test_1 + test_2 + (exam * 0.7) # 70% exam, 30% CA
                    
                    grade_results.append(GradeResult(
                        school=school,
                        student=student,
                        subject=sub,
                        term=term,
                        test_1=test_1,
                        test_2=test_2,
                        exam_score=exam,
                        total_score=total,
                        grade_letter=self.get_grade_letter(total)
                    ))
            
            GradeResult.unfiltered_objects.bulk_create(grade_results)

            # 6. Seed Financial Data (Payments)
            self.stdout.write('Seeding Financial Data (Payments)...')
            from finance.engine import TransactionService
            from finance.models import Transaction, StudentLedgerAccount, FeeCategory
            
            fee_cat, _ = FeeCategory.unfiltered_objects.get_or_create(school=school, name='School Fees', defaults={'description': 'General tuition'})
            
            for student in random.sample(all_students, min(300, len(all_students))):
                # Ensure ledger exists
                ledger, _ = StudentLedgerAccount.unfiltered_objects.get_or_create(school=school, student=student)
                
                status = random.choice(Transaction.TransactionStatus.choices)[0]
                mode = random.choice(Transaction.PaymentMethod.choices)[0]
                amount = random.choice([500, 1200, 2500, 3000])
                
                TransactionService.process_transaction(
                    ledger=ledger,
                    amount=amount,
                    transaction_type=Transaction.TransactionType.PAYMENT,
                    payment_method=mode,
                    status=status,
                    reference=f'PAY-{uuid.uuid4().hex[:8].upper()}',
                    description=f'Seeded {fee_cat.name} Payment',
                    term=term,
                    category=fee_cat,
                )

        self.stdout.write(self.style.SUCCESS(f'Successfully seeded 2000 students, 40 teachers, 1500 grades, and 300 payments for {school.name}.'))

    def get_grade_letter(self, score):
        if score >= 80: return 'A1'
        if score >= 70: return 'B2'
        if score >= 65: return 'B3'
        if score >= 60: return 'C4'
        if score >= 55: return 'C5'
        if score >= 50: return 'C6'
        if score >= 45: return 'D7'
        if score >= 40: return 'E8'
        return 'F9'
