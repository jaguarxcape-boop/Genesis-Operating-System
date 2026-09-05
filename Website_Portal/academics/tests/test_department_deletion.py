from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status

from accounts.models import School, User
from academics.models import AcademicTerm, AcademicYear, Department, SchoolForm, Subject
from staff.models import StaffProfile, FormAssignment
from students.models import StudentProfile, StudentEnrollment


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class DepartmentDeletionIntegrityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(name='Integrity School', subdomain='integrity-school')
        self.admin_user = User.objects.create_user(
            username='admin.integrity', password='AdminPass123!', school=self.school,
            role=User.Role.ADMIN, is_approved=True
        )
        self.year = AcademicYear.objects.create(
            school=self.school, year='2025/2026', starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=365), is_active=True
        )
        self.term = AcademicTerm.objects.create(
            school=self.school, year=self.year, term='FIRST_TERM',
            starts_on=timezone.now().date(), ends_on=timezone.now().date() + timezone.timedelta(days=90),
            is_active=True
        )

        # Create teacher
        teacher_user = User.objects.create_user(
            username='teacher.integrity', password='TeacherPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True
        )
        self.teacher, _ = StaffProfile.unfiltered_objects.get_or_create(user=teacher_user)
        self.teacher.school = self.school
        self.teacher.save()

        # Create department, forms, and subjects
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
            category=Department.DepartmentCategory.ACADEMIC
        )
        self.form1 = SchoolForm.objects.create(
            school=self.school, name='JHS 1A', code='JHS1A', department=self.department
        )
        self.form2 = SchoolForm.objects.create(
            school=self.school, name='JHS 1B', code='JHS1B', department=self.department
        )
        self.subject = Subject.objects.create(
            school=self.school, name='Integrated Science', code='SCI-JHS', department=self.department
        )
        self.subject.forms.add(self.form1, self.form2)

        # Form assignment
        self.form_assignment = FormAssignment.objects.create(
            school=self.school,
            form=self.form1,
            teacher=self.teacher,
            term=self.term,
            is_active=True
        )

    def authenticate(self):
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def test_department_soft_delete_cascades_to_forms_and_subjects(self):
        """Soft-deleting a department must soft-delete its child forms and subjects."""
        self.department.delete()

        self.department.refresh_from_db()
        self.form1.refresh_from_db()
        self.form2.refresh_from_db()
        self.subject.refresh_from_db()
        self.form_assignment.refresh_from_db()

        self.assertTrue(self.department.is_deleted)
        self.assertTrue(self.form1.is_deleted)
        self.assertTrue(self.form2.is_deleted)
        self.assertTrue(self.subject.is_deleted)
        self.assertFalse(self.form_assignment.is_active)

    def test_forms_viewset_excludes_deleted_department_classes(self):
        """SchoolFormViewSet.get_queryset() must not return forms from deleted departments."""
        self.authenticate()
        res_before = self.client.get('/api/academics/forms/')
        self.assertEqual(res_before.status_code, status.HTTP_200_OK)
        form_ids_before = [f['id'] for f in res_before.data['results']]
        self.assertIn(self.form1.id, form_ids_before)

        # Soft delete department
        self.department.delete()

        res_after = self.client.get('/api/academics/forms/')
        self.assertEqual(res_after.status_code, status.HTTP_200_OK)
        form_ids_after = [f['id'] for f in res_after.data['results']]
        self.assertNotIn(self.form1.id, form_ids_after)
        self.assertNotIn(self.form2.id, form_ids_after)

    def test_attendance_review_excludes_deleted_department_classes(self):
        """AdminAttendanceReviewView must not list forms from soft-deleted departments in pending."""
        self.authenticate()
        target_date = timezone.localdate().isoformat()

        res_before = self.client.get(f'/api/admin/attendance-review/?date={target_date}')
        self.assertEqual(res_before.status_code, status.HTTP_200_OK)
        pending_ids_before = [f['form_id'] for f in res_before.data['register_status']['pending']]
        self.assertIn(self.form1.id, pending_ids_before)

        # Soft delete department
        self.department.delete()

        res_after = self.client.get(f'/api/admin/attendance-review/?date={target_date}')
        self.assertEqual(res_after.status_code, status.HTTP_200_OK)
        pending_ids_after = [f['form_id'] for f in res_after.data['register_status']['pending']]
        self.assertNotIn(self.form1.id, pending_ids_after)
        self.assertNotIn(self.form2.id, pending_ids_after)
        self.assertEqual(res_after.data['register_status']['total_forms'], 0)

    def test_department_deletion_blocked_if_active_students_enrolled(self):
        """Deleting a department via API must be blocked (HTTP 400) if students are enrolled."""
        self.authenticate()

        # Enroll a student in form1
        student_user = User.objects.create_user(
            username='student.test', password='StudentPass123!', school=self.school,
            role=User.Role.STUDENT, is_approved=True
        )
        student_profile = StudentProfile.objects.create(
            school=self.school,
            user=student_user,
            admission_number='INT/S/2026/0001',
            form=self.form1,
            department=self.department,
            is_active=True
        )
        StudentEnrollment.objects.create(
            school=self.school,
            student=student_profile,
            academic_year=self.year,
            form=self.form1,
            department=self.department,
            is_current=True
        )

        # Attempt to delete the department via API
        response = self.client.delete(f'/api/academics/departments/{self.department.id}/')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('active classes or students assigned to it', response.data['detail'])

        # Verify nothing was deleted
        self.department.refresh_from_db()
        self.form1.refresh_from_db()
        self.assertFalse(self.department.is_deleted)
        self.assertFalse(self.form1.is_deleted)

