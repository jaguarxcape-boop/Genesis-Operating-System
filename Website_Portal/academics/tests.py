from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School, User

from .models import Department, Subject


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
            role=User.Role.TEACHER,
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
            school=self.school,
            name='Mathematics',
            code='MATH-JHS',
            department=self.department,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def test_non_admin_cannot_access_subjects_endpoint(self):
        self.authenticate(self.student_user)

        response = self.client.get('/api/academics/subjects/')

        self.assertEqual(response.status_code, 403)

    def test_teacher_cannot_access_schoolwide_grade_audit_endpoint(self):
        self.authenticate(self.teacher_user)

        response = self.client.get('/api/academics/grade-audit/')

        self.assertEqual(response.status_code, 403)

    def test_admin_can_access_subjects_endpoint(self):
        self.authenticate(self.admin_user)

        response = self.client.get('/api/academics/subjects/')
        records = response.data.get('results', response.data)

        self.assertEqual(response.status_code, 200)
        self.assertIn(
            self.subject.name,
            {item['name'] for item in records},
        )
