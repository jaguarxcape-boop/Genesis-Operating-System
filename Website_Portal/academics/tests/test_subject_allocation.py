from django.contrib.auth.models import Permission
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import (
    AcademicTerm, AcademicYear, Department, SchoolForm, Subject, SubjectAllocation,
)
from staff.models import StaffProfile, SubjectAssignment


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class SubjectAllocationTests(TestCase):
    """CRUD, tenant isolation and validation for the generator's allocation rules."""

    URL = '/api/academics/subject-allocations/'

    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(name='Allocation School', subdomain='allocation-school')
        self.other_school = School.objects.create(name='Other School', subdomain='other-allocation-school')
        self.admin_user = User.objects.create_user(
            username='allocation.admin', password='AdminPass123!', school=self.school,
            role=User.Role.ADMIN, is_approved=True
        )
        self.year = AcademicYear.objects.create(
            school=self.school, year='2025/2026', starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=365), is_active=True
        )
        self.term = AcademicTerm.objects.create(
            school=self.school, year=self.year, term='FIRST_TERM',
            starts_on=timezone.now().date(),
            ends_on=timezone.now().date() + timezone.timedelta(days=90), is_active=True
        )
        self.department = Department.objects.create(school=self.school, name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(
            school=self.school, name='JHS 1', code='JHS1', department=self.department
        )
        self.form2 = SchoolForm.objects.create(
            school=self.school, name='JHS 2', code='JHS2', department=self.department
        )
        self.subject = Subject.objects.create(
            school=self.school, name='Mathematics', code='MATH-AL', department=self.department
        )
        self.subject.forms.add(self.form)

        teacher_user = User.objects.create_user(
            username='allocation.teacher', password='TeacherPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True
        )
        self.teacher, _ = StaffProfile.unfiltered_objects.get_or_create(user=teacher_user)
        self.teacher.school = self.school
        self.teacher.department = self.department
        self.teacher.save()

    def authenticate(self):
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def allocation_payload(self, **overrides):
        payload = {
            'term': self.term.id, 'form': self.form.id, 'subject': self.subject.id,
            'periods_per_week': 6, 'allow_double_periods': False,
        }
        payload.update(overrides)
        return payload

    def create_allocation(self, **overrides):
        values = {
            'school': self.school, 'term': self.term, 'form': self.form,
            'subject': self.subject, 'periods_per_week': 6,
        }
        values.update(overrides)
        return SubjectAllocation.unfiltered_objects.create(**values)

    # ------------------------------------------------------------------ CRUD

    def test_create_allocation_and_list_it(self):
        self.authenticate()

        created = self.client.post(self.URL, self.allocation_payload(), format='json')
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(created.data['periods_per_week'], 6)
        self.assertFalse(created.data['allow_double_periods'])
        self.assertEqual(created.data['school'], self.school.id)

        listed = self.client.get(self.URL)
        self.assertEqual(listed.status_code, 200)
        records = listed.data.get('results', listed.data)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['subject_detail']['name'], 'Mathematics')

    def test_update_allocation(self):
        self.authenticate()
        allocation = self.create_allocation()

        response = self.client.patch(
            f'{self.URL}{allocation.id}/',
            {'periods_per_week': 8, 'allow_double_periods': True},
            format='json',
        )

        self.assertEqual(response.status_code, 200, response.data)
        allocation.refresh_from_db()
        self.assertEqual(allocation.periods_per_week, 8)
        self.assertTrue(allocation.allow_double_periods)

    def test_duplicate_allocation_for_same_triple_is_rejected(self):
        self.authenticate()
        first = self.client.post(self.URL, self.allocation_payload(), format='json')
        self.assertEqual(first.status_code, 201, first.data)

        duplicate = self.client.post(self.URL, self.allocation_payload(), format='json')

        self.assertEqual(duplicate.status_code, 400)
        self.assertIn('subject', duplicate.data)
        self.assertIn('already allocated', str(duplicate.data['subject']))

    def test_soft_deleted_allocation_does_not_block_recreation(self):
        self.authenticate()
        allocation = self.create_allocation()

        removed = self.client.delete(f'{self.URL}{allocation.id}/')
        self.assertEqual(removed.status_code, 204)
        allocation.refresh_from_db()
        self.assertTrue(allocation.is_deleted)

        # The partial unique constraint excludes soft-deleted rows, so the same
        # triple can be allocated again for the term.
        recreated = self.client.post(self.URL, self.allocation_payload(), format='json')
        self.assertEqual(recreated.status_code, 201, recreated.data)

    # ------------------------------------------------------------ validation

    def test_periods_per_week_bounds_are_enforced(self):
        self.authenticate()

        too_low = self.client.post(self.URL, self.allocation_payload(periods_per_week=0), format='json')
        self.assertEqual(too_low.status_code, 400)
        self.assertIn('periods_per_week', too_low.data)

        too_high = self.client.post(self.URL, self.allocation_payload(periods_per_week=21), format='json')
        self.assertEqual(too_high.status_code, 400)
        self.assertIn('periods_per_week', too_high.data)

    def test_subject_not_offered_to_form_is_rejected(self):
        self.authenticate()

        # self.form2 is deliberately missing from subject.forms.
        response = self.client.post(
            self.URL, self.allocation_payload(form=self.form2.id), format='json'
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('form', response.data)

    def test_cross_tenant_references_are_rejected(self):
        other_form = SchoolForm.objects.create(school=self.other_school, name='Other 1', code='O1')

        self.authenticate()
        response = self.client.post(
            self.URL, self.allocation_payload(form=other_form.id), format='json'
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('form', response.data)

    # ------------------------------------------------------- tenant scoping

    def test_list_is_scoped_to_request_school(self):
        self.create_allocation()

        other_year = AcademicYear.objects.create(
            school=self.other_school, year='2025/2026', starts_at='2025-01-01',
            ended_at='2025-12-31', is_active=True
        )
        other_term = AcademicTerm.objects.create(
            school=self.other_school, year=other_year, term='FIRST_TERM',
            starts_on='2025-01-01', ends_on='2025-03-31', is_active=True
        )
        other_form = SchoolForm.objects.create(school=self.other_school, name='Other 1', code='O1')
        other_subject = Subject.objects.create(school=self.other_school, name='Other Subject', code='OTH')
        SubjectAllocation.unfiltered_objects.create(
            school=self.other_school, term=other_term, form=other_form,
            subject=other_subject, periods_per_week=3
        )

        self.authenticate()
        response = self.client.get(self.URL)

        self.assertEqual(response.status_code, 200)
        records = response.data.get('results', response.data)
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['school'], self.school.id)

    def test_term_and_form_filters(self):
        self.create_allocation()
        self.subject.forms.add(self.form2)
        self.create_allocation(form=self.form2, periods_per_week=3)

        self.authenticate()

        by_form = self.client.get(f'{self.URL}?form={self.form2.id}')
        self.assertEqual(by_form.status_code, 200)
        self.assertEqual(len(by_form.data.get('results', by_form.data)), 1)

        by_term = self.client.get(f'{self.URL}?term={self.term.id}')
        self.assertEqual(by_term.status_code, 200)
        self.assertEqual(len(by_term.data.get('results', by_term.data)), 2)

        no_match = self.client.get(f'{self.URL}?term=999999')
        self.assertEqual(len(no_match.data.get('results', no_match.data)), 0)

    # ------------------------------------------------------ teacher resolution

    def test_teacher_is_resolved_from_subject_assignment(self):
        self.authenticate()
        allocation = self.create_allocation()

        # No assignment yet: the rule is not generatable, and the serializer says so.
        unassigned = self.client.get(f'{self.URL}{allocation.id}/')
        self.assertIsNone(unassigned.data['teacher'])

        SubjectAssignment.objects.create(
            school=self.school, teacher=self.teacher, subject=self.subject,
            form=self.form, term=self.term
        )

        assigned = self.client.get(f'{self.URL}{allocation.id}/')
        self.assertIsNotNone(assigned.data['teacher'])
        self.assertEqual(assigned.data['teacher']['id'], self.teacher.id)
        self.assertTrue(assigned.data['teacher']['name'])

    # ----------------------------------------------------------- permissions

    def test_requires_manage_timetables_permission(self):
        staff_user = User.objects.create_user(
            username='allocation.nobody', password='NobodyPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True,
        )
        self.client.force_authenticate(user=staff_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

        response = self.client.get(self.URL)
        self.assertEqual(response.status_code, 403)

    def test_timetable_permission_is_sufficient(self):
        permission = Permission.objects.get(
            content_type__app_label='academics',
            content_type__model='timetable',
            codename='manage_timetables',
        )
        staff_user = User.objects.create_user(
            username='allocation.manager', password='ManagerPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True,
        )
        staff_user.user_permissions.add(permission)
        self.client.force_authenticate(user=staff_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

        response = self.client.post(self.URL, self.allocation_payload(), format='json')
        self.assertEqual(response.status_code, 201, response.data)