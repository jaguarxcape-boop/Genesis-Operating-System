from django.test import TestCase, override_settings
from django.utils import timezone
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import AcademicTerm, AcademicYear, Department, SchoolForm, Subject, Timetable
from staff.models import StaffProfile


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class TimetableValidationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(name='Timetable School', subdomain='timetable-school')
        self.other_school = School.objects.create(name='Other School', subdomain='other-school')
        self.admin_user = User.objects.create_user(
            username='timetable.admin', password='AdminPass123!', school=self.school,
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
        self.department = Department.objects.create(school=self.school, name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(school=self.school, name='JHS 1', code='JHS1', department=self.department)
        self.subject = Subject.objects.create(school=self.school, name='Mathematics', code='MATH-TT', department=self.department)
        self.subject.forms.add(self.form)
        teacher_user = User.objects.create_user(
            username='timetable.teacher', password='TeacherPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True
        )
        self.teacher, _ = StaffProfile.unfiltered_objects.get_or_create(user=teacher_user)
        self.teacher.school = self.school
        self.teacher.department = self.department
        self.teacher.save()

    def authenticate(self):
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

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
        second = self.client.post(
            '/api/academics/timetables/',
            self.timetable_payload(start_time='08:20', end_time='09:00'),
            format='json',
        )

        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(second.status_code, 400)
        self.assertIn('teacher', second.data)

    def test_timetable_list_is_scoped_to_request_school(self):
        Timetable.unfiltered_objects.create(
            school=self.school, term=self.term, form=self.form, subject=self.subject,
            teacher=self.teacher, day_of_week=1, start_time='08:00', end_time='08:40'
        )
        other_form = SchoolForm.objects.create(school=self.other_school, name='Other 1', code='O1')
        other_year = AcademicYear.objects.create(
            school=self.other_school, year='2025/2026', starts_at='2025-01-01', ended_at='2025-12-31', is_active=True
        )
        other_term = AcademicTerm.objects.create(
            school=self.other_school, year=other_year, term='FIRST_TERM',
            starts_on='2025-01-01', ends_on='2025-03-31', is_active=True
        )
        other_user = User.objects.create_user(username='other.teacher', school=self.other_school, role=User.Role.STAFF)
        other_teacher, _ = StaffProfile.unfiltered_objects.get_or_create(user=other_user)
        other_teacher.school = self.other_school
        other_teacher.save()
        other_subject = Subject.objects.create(school=self.other_school, name='Other Subject', code='OTHER')
        Timetable.unfiltered_objects.create(
            school=self.other_school, term=other_term, form=other_form, subject=other_subject,
            teacher=other_teacher, day_of_week=1, start_time='08:00', end_time='08:40'
        )

        self.authenticate()
        response = self.client.get('/api/academics/timetables/')

        self.assertEqual(response.status_code, 200)
        records = response.data.get('results', response.data)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['school'], self.school.id)

    def test_timetable_manager_can_read_staff_without_staff_management(self):
        timetable_permission = Permission.objects.get(
            content_type__app_label='academics', content_type__model='timetable', codename='manage_timetables'
        )
        staff_view_permission = Permission.objects.get(
            content_type__app_label='staff', content_type__model='staffprofile', codename='view_staff_records'
        )
        self.admin_user.role = User.Role.STAFF
        self.admin_user.save(update_fields=['role'])
        self.admin_user.user_permissions.add(timetable_permission, staff_view_permission)
        self.authenticate()

        response = self.client.get('/api/admin/staff/profiles/')

        self.assertEqual(response.status_code, 200)
        self.assertNotIn('manage_staff_records', {
            permission.split('.', 1)[1]
            for permission in self.admin_user.get_all_permissions()
            if permission.startswith('staff.')
        })
