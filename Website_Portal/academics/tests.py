from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School, User

from .models import Department, Subject, AcademicYear, AcademicTerm, SchoolForm, GradeResult
from students.models import StudentProfile, StudentEnrollment


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class AcademicsAuthorizationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name='St Francis Complex School',
            subdomain='st-francis-complex-school',
        )
        self.admin_user = User.objects.create_user(
            username='academics.admin',
            email='academics.admin@stfrancis.test',
            password='AdminPass123!',
            school=self.school,
            role=User.Role.ADMIN,
            first_name='Academics',
            last_name='Admin',
            is_approved=True,
        )
        self.teacher_user = User.objects.create_user(
            username='academics.teacher',
            email='academics.teacher@stfrancis.test',
            password='TeacherPass123!',
            school=self.school,
            role=User.Role.STAFF,
            first_name='Academics',
            last_name='Teacher',
            is_approved=True,
        )
        self.student_user = User.objects.create_user(
            username='academics.student',
            email='academics.student@stfrancis.test',
            password='StudentPass123!',
            school=self.school,
            role=User.Role.STUDENT,
            first_name='Academics',
            last_name='Student',
            is_approved=True,
        )
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
        )
        self.subject = Subject.objects.create(


    def timetable_payload(self, **overrides):
        payload = {
            'term': self.term.id, 'form': self.form.id, 'subject': self.subject.id,
            'teacher': self.teacher.id, 'day_of_week': 1, 'start_time': '08:00', 'end_time': '08:40'
        }
        payload.update(overrides)
        return payload

    def test_overlapping_teacher_slot_is_rejected(self):
        self.authenticate()
        first = self.client.post('/api/academics/timetables/', self.timetable_payload(), format='json')
        second = self.client.post('/api/academics/timetables/', self.timetable_payload(start_time='08:20', end_time='09:00'), format='json')

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 400)
        self.assertIn('teacher', second.data)

    def test_timetable_list_is_scoped_to_request_school(self):
        Timetable.objects.create(**self.timetable_payload(school=self.school))
        other_form = SchoolForm.objects.create(school=self.other_school, name='Other 1', code='O1')
        other_year = AcademicYear.objects.create(
            school=self.other_school, year='2025/2026', starts_at='2025-01-01', ended_at='2025-12-31', is_active=True
        )
        other_term = AcademicTerm.objects.create(
            school=self.other_school, year=other_year, term='FIRST_TERM', starts_on='2025-01-01', ends_on='2025-03-31', is_active=True
        )
        other_user = User.objects.create_user(username='other.teacher', school=self.other_school, role=User.Role.STAFF)
        other_teacher = StaffProfile.objects.create(school=self.other_school, user=other_user)
        other_subject = Subject.objects.create(school=self.other_school, name='Other Subject', code='OTHER', department=None)
        Timetable.objects.create(
            school=self.other_school, term=other_term, form=other_form, subject=other_subject,
            teacher=other_teacher, day_of_week=1, start_time='08:00', end_time='08:40'
        )

        self.authenticate()
        response = self.client.get('/api/academics/timetables/')

        self.assertEqual(response.status_code, 200)
        records = response.data.get('results', response.data)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['school'], self.school.id)


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class AcademicsGradeRecalculateTests(TestCase):
    def setUp(self):
        from django.utils import timezone

        self.client = APIClient()
        self.school = School.objects.create(
            name='St Francis Complex School',
            subdomain='st-francis-complex-school',
        )
        self.admin_user = User.objects.create_user(
            username='recalc.admin',
            email='recalc.admin@stfrancis.test',
            password='AdminPass123!',
            school=self.school,
            role=User.Role.ADMIN,
            first_name='Recalc',
            last_name='Admin',
            is_approved=True,
        )
        self.student_user = User.objects.create_user(
            username='recalc.student',
            email='recalc.student@stfrancis.test',
            password='StudentPass123!',
            school=self.school,
            role=User.Role.STUDENT,
            first_name='Recalc',
            last_name='Student',
            is_approved=True,
        )
        
        self.year = AcademicYear.objects.create(
            school=self.school,
            year='2025/2026',
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=365),
            is_active=True
        )
        self.term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term='FIRST_TERM',
            starts_on=timezone.now().date(),
            ends_on=timezone.now().date() + timezone.timedelta(days=90),
            is_active=True
        )
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
        )
        self.form = SchoolForm.objects.create(
            school=self.school,
            name='JHS 1 Gold',
            code='JHS1G',
            department=self.department
        )
        self.subject = Subject.objects.create(
            school=self.school,
            name='Mathematics',
            code='MATH-JHS',
            department=self.department,
        )
        self.student_profile = StudentProfile.unfiltered_objects.filter(user=self.student_user).first()
        if not self.student_profile:
            self.student_profile = StudentProfile.objects.create(
                school=self.school,
                user=self.student_user,
                admission_number='AA/S/2024/9999'
            )
        else:
            self.student_profile.school = self.school
            self.student_profile.admission_number = 'AA/S/2024/9999'
            self.student_profile.save()

        self.enrollment = StudentEnrollment.objects.create(
            school=self.school,
            student=self.student_profile,
            academic_year=self.year,
            form=self.form,
            is_current=True
        )
        
        self.grade_result = GradeResult.objects.create(
            school=self.school,
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
            enrollment=self.enrollment,
            test_1=10.0,
            test_2=10.0,
            group_work=10.0,
            project_work=10.0,
            exam_score=80.0,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def test_bulk_recalculate_unauthorized(self):
        self.authenticate(self.student_user)
        response = self.client.post('/api/academics/grades/bulk-recalculate/', {
            'term': self.term.id,
            'subject': self.subject.id,
            'form': self.form.id
        })
        self.assertEqual(response.status_code, 403)

    def test_bulk_recalculate_success(self):
        # Force set total_score and grade_letter to None/empty in the DB using update() to simulate bypassed save logic
        GradeResult.unfiltered_objects.filter(id=self.grade_result.id).update(total_score=None, grade_letter='')
        
        # Verify it is empty in db
        refreshed = GradeResult.unfiltered_objects.get(id=self.grade_result.id)
        self.assertIsNone(refreshed.total_score)
        self.assertEqual(refreshed.grade_letter, '')

        self.authenticate(self.admin_user)
        response = self.client.post('/api/academics/grades/bulk-recalculate/', {
            'term': self.term.id,
            'subject': self.subject.id,
            'form': self.form.id
        })
        self.assertEqual(response.status_code, 200)
        self.assertIn("Successfully recalculated", response.data['detail'])
        
        # Verify that totals were indeed recalculated and saved
        refreshed = GradeResult.unfiltered_objects.get(id=self.grade_result.id)
        self.assertIsNotNone(refreshed.total_score)
        self.assertNotEqual(refreshed.grade_letter, '')
        
        # Verify the returned list contains recalculated items
        results = response.data['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(float(results[0]['total_score']), float(refreshed.total_score))


class DepartmentCategoryGuardrailTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name='Guardrail Test School',
            subdomain='guardrail-test'
        )
        self.academic_dept = Department.objects.create(
            school=self.school,
            name='Sciences',
            category=Department.DepartmentCategory.ACADEMIC
        )
        self.admin_dept = Department.objects.create(
            school=self.school,
            name='Finance & Accounts',
            category=Department.DepartmentCategory.ADMINISTRATIVE
        )

    def test_school_form_rejects_administrative_department(self):
        form = SchoolForm(
            school=self.school,
            name='Basic 7',
            code='B7',
            department=self.admin_dept
        )
        from django.core.exceptions import ValidationError
        with self.assertRaisesMessage(ValidationError, "Classes can only be assigned to Academic"):
            form.full_clean()

    def test_subject_rejects_administrative_department(self):
        subject = Subject(
            school=self.school,
            name='Mathematics',
            code='MATH',
            department=self.admin_dept
        )
        from django.core.exceptions import ValidationError
        with self.assertRaisesMessage(ValidationError, "Subjects can only be assigned to Academic"):
            subject.full_clean()

    def test_academic_department_allowed_for_form_and_subject(self):
        form = SchoolForm(
            school=self.school,
            name='Basic 8',
            code='B8',
            department=self.academic_dept
        )
        form.full_clean()

        subject = Subject(
            school=self.school,
            name='Physics',
            code='PHYS',
            department=self.academic_dept
        )
        subject.full_clean()

