from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import AcademicTerm, AcademicYear, Department, Period, Room, SchoolForm, Subject, Timetable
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

        # --- Period / Room / second teacher+class fixtures (Phase 3 clash engine) ---
        self.period = Period.objects.create(
            school=self.school, name='Period 1', order=1, start_time='08:00', end_time='08:40'
        )
        self.period2 = Period.objects.create(
            school=self.school, name='Period 2', order=2, start_time='08:40', end_time='09:20'
        )
        self.room = Room.objects.create(school=self.school, name='Science Lab', code='LAB1')
        self.room2 = Room.objects.create(school=self.school, name='Room 2')
        self.form2 = SchoolForm.objects.create(
            school=self.school, name='JHS 2', code='JHS2', department=self.department
        )
        self.subject2 = Subject.objects.create(
            school=self.school, name='English Language', code='ENG-TT', department=self.department
        )
        self.subject2.forms.add(self.form2)
        second_teacher_user = User.objects.create_user(
            username='timetable.teacher2', password='TeacherPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True
        )
        self.teacher2, _ = StaffProfile.unfiltered_objects.get_or_create(user=second_teacher_user)
        self.teacher2.school = self.school
        self.teacher2.department = self.department
        self.teacher2.save()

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

    # ------------------------------------------------- Phase 3: period-keyed clash engine
    def test_period_teacher_clash_is_rejected(self):
        self.authenticate()
        first = self.client.post(
            '/api/academics/timetables/', self.timetable_payload(period=self.period.id), format='json'
        )
        self.assertEqual(first.status_code, 201, first.data)

        second = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, form=self.form2.id, subject=self.subject2.id,
        ), format='json')

        self.assertEqual(second.status_code, 400)
        self.assertIn('teacher', second.data)

    def test_period_form_clash_is_rejected(self):
        self.authenticate()
        first = self.client.post(
            '/api/academics/timetables/', self.timetable_payload(period=self.period.id), format='json'
        )
        self.assertEqual(first.status_code, 201, first.data)

        second = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, teacher=self.teacher2.id, subject=self.subject2.id,
        ), format='json')

        self.assertEqual(second.status_code, 400)
        self.assertIn('form', second.data)

    def test_period_room_clash_is_rejected(self):
        self.authenticate()
        first = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, room=self.room.id,
        ), format='json')
        self.assertEqual(first.status_code, 201, first.data)

        second = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, room=self.room.id, form=self.form2.id,
            subject=self.subject2.id, teacher=self.teacher2.id,
        ), format='json')

        self.assertEqual(second.status_code, 400)
        self.assertIn('room', second.data)

    def test_period_times_mirror_the_selected_period(self):
        self.authenticate()
        response = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, start_time='10:00', end_time='11:00',
        ), format='json')

        self.assertEqual(response.status_code, 201, response.data)
        entry = Timetable.unfiltered_objects.get(pk=response.data['id'])
        self.assertEqual(entry.start_time.strftime('%H:%M'), '08:00')
        self.assertEqual(entry.end_time.strftime('%H:%M'), '08:40')

    def test_soft_deleted_entry_does_not_cause_clash(self):
        entry = Timetable.unfiltered_objects.create(
            school=self.school, term=self.term, form=self.form, subject=self.subject,
            teacher=self.teacher, period=self.period, day_of_week=1,
            start_time='08:00', end_time='08:40',
        )
        entry.delete()
        entry.refresh_from_db()
        self.assertTrue(entry.is_deleted)

        self.authenticate()
        response = self.client.post(
            '/api/academics/timetables/', self.timetable_payload(period=self.period.id), format='json'
        )
        self.assertEqual(response.status_code, 201, response.data)

    def test_locked_or_ended_term_rejects_timetable_changes(self):
        self.authenticate()

        self.term.is_locked = True
        self.term.save()
        locked = self.client.post('/api/academics/timetables/', self.timetable_payload(), format='json')
        self.assertEqual(locked.status_code, 400)
        self.assertIn('term', locked.data)

        self.term.is_locked = False
        self.term.ended_at = timezone.now().date()
        self.term.save()
        ended = self.client.post('/api/academics/timetables/', self.timetable_payload(), format='json')
        self.assertEqual(ended.status_code, 400)
        self.assertIn('term', ended.data)

    def test_cross_tenant_period_reference_is_rejected(self):
        other_period = Period.objects.create(
            school=self.other_school, name='Period 1', order=1,
            start_time='08:00', end_time='08:40',
        )

        self.authenticate()
        response = self.client.post(
            '/api/academics/timetables/', self.timetable_payload(period=other_period.id), format='json'
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('period', response.data)

    def test_cross_tenant_rows_do_not_create_clashes(self):
        # Deliberately corrupt cross-tenant row: owned by another school but referencing
        # this school's term/period/teacher/form/day/time. Tenant-scoped clash queries
        # must ignore it entirely.
        Timetable.unfiltered_objects.create(
            school=self.other_school, term=self.term, form=self.form, subject=self.subject,
            teacher=self.teacher, period=self.period, day_of_week=1,
            start_time='08:00', end_time='08:40',
        )

        self.authenticate()
        check = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'day_of_week': 1, 'period': self.period.id,
            'teacher': self.teacher.id, 'form': self.form.id, 'room': self.room.id,
        }, format='json')
        self.assertEqual(check.status_code, 200, check.data)
        self.assertFalse(check.data['has_clash'])

        create = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, room=self.room.id,
        ), format='json')
        self.assertEqual(create.status_code, 201, create.data)

    def test_check_clash_endpoint_reports_each_clash_type(self):
        self.authenticate()
        created = self.client.post('/api/academics/timetables/', self.timetable_payload(
            period=self.period.id, room=self.room.id,
        ), format='json')
        self.assertEqual(created.status_code, 201, created.data)

        base = {'term': self.term.id, 'day_of_week': 1, 'period': self.period.id}

        teacher_clash = self.client.post('/api/academics/timetables/check-clash/', {
            **base, 'teacher': self.teacher.id,
        }, format='json')
        self.assertEqual(teacher_clash.status_code, 200)
        self.assertTrue(teacher_clash.data['has_clash'])
        self.assertEqual(teacher_clash.data['clash_type'], 'teacher')
        self.assertTrue(teacher_clash.data['message'])

        form_clash = self.client.post('/api/academics/timetables/check-clash/', {
            **base, 'form': self.form.id,
        }, format='json')
        self.assertEqual(form_clash.status_code, 200)
        self.assertTrue(form_clash.data['has_clash'])
        self.assertEqual(form_clash.data['clash_type'], 'form')

        room_clash = self.client.post('/api/academics/timetables/check-clash/', {
            **base, 'room': self.room.id,
        }, format='json')
        self.assertEqual(room_clash.status_code, 200)
        self.assertTrue(room_clash.data['has_clash'])
        self.assertEqual(room_clash.data['clash_type'], 'room')

    def test_check_clash_endpoint_clear_and_edit_exclusion(self):
        self.authenticate()

        clear = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'day_of_week': 2, 'period': self.period.id,
            'teacher': self.teacher.id, 'form': self.form.id, 'room': self.room.id,
        }, format='json')
        self.assertEqual(clear.status_code, 200, clear.data)
        self.assertFalse(clear.data['has_clash'])

        entry = Timetable.unfiltered_objects.create(
            school=self.school, term=self.term, form=self.form, subject=self.subject,
            teacher=self.teacher, period=self.period, day_of_week=1,
            start_time='08:00', end_time='08:40',
        )
        occupied = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'day_of_week': 1, 'period': self.period.id,
            'teacher': self.teacher.id,
        }, format='json')
        self.assertTrue(occupied.data['has_clash'])

        excluded = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'day_of_week': 1, 'period': self.period.id,
            'teacher': self.teacher.id, 'exclude_id': entry.id,
        }, format='json')
        self.assertFalse(excluded.data['has_clash'])

    def test_check_clash_endpoint_validates_payload(self):
        self.authenticate()

        missing = self.client.post(
            '/api/academics/timetables/check-clash/', {'day_of_week': 1}, format='json'
        )
        self.assertEqual(missing.status_code, 400)
        self.assertIn('detail', missing.data)

        bad_day = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'period': self.period.id, 'day_of_week': 99,
        }, format='json')
        self.assertEqual(bad_day.status_code, 400)
        self.assertIn('detail', bad_day.data)

    def test_check_clash_endpoint_requires_permission(self):
        staff_user = User.objects.create_user(
            username='timetable.nobody', password='NobodyPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True,
        )
        self.client.force_authenticate(user=staff_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

        response = self.client.post('/api/academics/timetables/check-clash/', {
            'term': self.term.id, 'day_of_week': 1, 'period': self.period.id,
        }, format='json')
        self.assertEqual(response.status_code, 403)

    # ------------------------------------ Phase 4: DB constraints (migration 0006)
    def _create_slot(self, **overrides):
        """Insert a Timetable row directly (save()/clean() bypassed while testing)."""
        values = {
            'school': self.school, 'term': self.term, 'form': self.form,
            'subject': self.subject, 'teacher': self.teacher, 'period': self.period,
            'day_of_week': 1, 'start_time': '08:00', 'end_time': '08:40',
        }
        values.update(overrides)
        return Timetable.unfiltered_objects.create(**values)

    def test_db_constraint_blocks_duplicate_active_teacher_period_slot(self):
        self._create_slot()
        # bulk_create bypasses save()/clean(); the differing start_time means only the
        # period-keyed constraint can fire.
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Timetable.unfiltered_objects.bulk_create([
                    Timetable(
                        school=self.school, term=self.term, form=self.form2,
                        subject=self.subject2, teacher=self.teacher, period=self.period,
                        day_of_week=1, start_time='09:00', end_time='09:40',
                    )
                ])

    def test_db_constraint_blocks_duplicate_active_form_period_slot(self):
        self._create_slot()
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Timetable.unfiltered_objects.bulk_create([
                    Timetable(
                        school=self.school, term=self.term, form=self.form,
                        subject=self.subject2, teacher=self.teacher2, period=self.period,
                        day_of_week=1, start_time='09:00', end_time='09:40',
                    )
                ])

    def test_db_constraint_blocks_duplicate_active_room_period_slot(self):
        self._create_slot(room=self.room)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Timetable.unfiltered_objects.bulk_create([
                    Timetable(
                        school=self.school, term=self.term, form=self.form2,
                        subject=self.subject2, teacher=self.teacher2, period=self.period,
                        room=self.room, day_of_week=1,
                        start_time='09:00', end_time='09:40',
                    )
                ])

    def test_db_constraint_ignores_soft_deleted_duplicate_slot(self):
        entry = self._create_slot(room=self.room)
        entry.delete()
        entry.refresh_from_db()
        self.assertTrue(entry.is_deleted)

        # Re-using the same active slot is allowed: every partial unique index
        # excludes soft-deleted rows.
        duplicate = self._create_slot()
        self.assertFalse(duplicate.is_deleted)
