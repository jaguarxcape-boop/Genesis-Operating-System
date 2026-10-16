from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import (
    AcademicTerm, AcademicYear, Department, Period, SchoolForm, Subject,
    SubjectAllocation, Timetable,
)
from academics.timetable_engine import (
    AllocationRule, REASON_NO_TEACHER, TimetableGeneratorEngine,
)
from staff.models import StaffProfile, SubjectAssignment


GENERATE_URL = '/api/academics/timetables/generate/'


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class TimetableGeneratorTests(TestCase):
    """End-to-end checks for the Phase 5 auto-generator.

    The grid is deliberately awkward: a BREAK sits between lesson orders 2 and 4,
    so the double-period rule can be proven to work on the LESSON-filtered
    sequence rather than on the raw ``order`` column.
    """

    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(name='Generator School', subdomain='generator-school')
        self.other_school = School.objects.create(
            name='Other Generator School', subdomain='other-generator-school'
        )
        self.admin_user = User.objects.create_user(
            username='generator.admin', password='AdminPass123!', school=self.school,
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
        self.department = Department.objects.create(
            school=self.school, name=Department.DepartmentChoices.JHS
        )

        self.period_1 = Period.objects.create(
            school=self.school, name='P1', order=1, start_time='08:00', end_time='08:40'
        )
        self.period_2 = Period.objects.create(
            school=self.school, name='P2', order=2, start_time='08:40', end_time='09:20'
        )
        self.break_period = Period.objects.create(
            school=self.school, name='Break', order=3, start_time='09:20', end_time='09:40',
            period_type=Period.PeriodType.BREAK
        )
        self.period_3 = Period.objects.create(
            school=self.school, name='P3', order=4, start_time='09:40', end_time='10:20'
        )
        self.period_4 = Period.objects.create(
            school=self.school, name='P4', order=5, start_time='10:20', end_time='11:00'
        )
        self.period_5 = Period.objects.create(
            school=self.school, name='P5', order=6, start_time='11:00', end_time='11:40'
        )
        self.lesson_periods = [
            self.period_1, self.period_2, self.period_3, self.period_4, self.period_5
        ]

        self.form = SchoolForm.objects.create(
            school=self.school, name='JHS 1', code='GJ1', department=self.department
        )
        self.form2 = SchoolForm.objects.create(
            school=self.school, name='JHS 2', code='GJ2', department=self.department
        )
        self.maths = Subject.objects.create(
            school=self.school, name='Mathematics', code='GMATH', department=self.department
        )
        self.english = Subject.objects.create(
            school=self.school, name='English', code='GENG', department=self.department
        )
        self.science = Subject.objects.create(
            school=self.school, name='Science', code='GSCI', department=self.department
        )
        self.maths.forms.add(self.form)
        self.english.forms.add(self.form, self.form2)
        self.science.forms.add(self.form)

        self.teacher = self._make_teacher('generator.teacher1', 'Ama', 'Mensah')
        self.teacher2 = self._make_teacher('generator.teacher2', 'Kofi', 'Adu')

    # --------------------------------------------------------------- helpers

    def _make_teacher(self, username, first_name, last_name):
        user = User.objects.create_user(
            username=username, password='TeacherPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True,
            first_name=first_name, last_name=last_name,
        )
        teacher, _ = StaffProfile.unfiltered_objects.get_or_create(user=user)
        teacher.school = self.school
        teacher.department = self.department
        teacher.save()
        return teacher

    def authenticate(self):
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def assign(self, teacher, subject, form):
        return SubjectAssignment.objects.create(
            school=self.school, teacher=teacher, subject=subject, form=form, term=self.term
        )

    def allocate(self, subject, form, periods_per_week, allow_double_periods=False):
        return SubjectAllocation.unfiltered_objects.create(
            school=self.school, term=self.term, form=form, subject=subject,
            periods_per_week=periods_per_week, allow_double_periods=allow_double_periods,
        )

    def generate(self, **payload):
        body = {'term_id': self.term.id}
        body.update(payload)
        return self.client.post(GENERATE_URL, body, format='json')

    def live_rows(self):
        return Timetable.unfiltered_objects.filter(
            school=self.school, term=self.term, is_deleted=False
        )

    def make_other_school_term(self):
        """A term owned by the other school, for cross-tenant assertions."""
        other_year = AcademicYear.objects.create(
            school=self.other_school, year='2025/2026', starts_at='2025-01-01',
            ended_at='2025-12-31', is_active=True
        )
        return AcademicTerm.objects.create(
            school=self.other_school, year=other_year, term='FIRST_TERM',
            starts_on='2025-01-01', ends_on='2025-03-31', is_active=True
        )

    def assert_clash_free(self):
        """No teacher or form may appear twice in one (day, period) cell."""
        seen_form, seen_teacher = {}, {}
        for form_id, teacher_id, day, period_id in self.live_rows().values_list(
            'form_id', 'teacher_id', 'day_of_week', 'period_id'
        ):
            self.assertIsNotNone(period_id, 'generated rows must be bound to a period')
            form_key = (form_id, day, period_id)
            self.assertNotIn(form_key, seen_form, 'two lessons landed in one class slot')
            seen_form[form_key] = True
            teacher_key = (teacher_id, day, period_id)
            self.assertNotIn(teacher_key, seen_teacher, 'a teacher was double-booked')
            seen_teacher[teacher_key] = True

    # ------------------------------------------------------------- happy path

    def test_generate_places_every_rule_clash_free(self):
        self.assign(self.teacher, self.maths, self.form)
        self.assign(self.teacher2, self.english, self.form)
        self.assign(self.teacher2, self.english, self.form2)
        self.allocate(self.maths, self.form, 5)
        self.allocate(self.english, self.form, 4)
        self.allocate(self.english, self.form2, 4)

        self.authenticate()
        response = self.generate()

        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['success'])
        self.assertEqual(response.data['placed_entries'], 13)
        self.assertEqual(response.data['unplaced_rules'], [])
        self.assertEqual(response.data['rules_fully_placed'], 3)
        self.assertEqual(response.data['removed_entries'], 0)
        self.assertEqual(self.live_rows().count(), 13)
        # A break block must never receive a lesson.
        self.assertFalse(self.live_rows().filter(period=self.break_period).exists())
        self.assert_clash_free()

    def test_generated_rows_mirror_period_window_and_leave_room_empty(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 2)

        self.authenticate()
        self.assertEqual(self.generate().status_code, 200)

        row = self.live_rows().first()
        self.assertIsNotNone(row)
        self.assertIsNone(row.room)
        self.assertEqual(row.status, Timetable.Status.DRAFT)
        self.assertEqual(row.start_time, row.period.start_time)
        self.assertEqual(row.end_time, row.period.end_time)
        self.assertNotEqual(row.period.period_type, Period.PeriodType.BREAK)

    def test_subject_is_spread_across_days(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 5)

        self.authenticate()
        self.assertEqual(self.generate().status_code, 200)

        days = set(self.live_rows().values_list('day_of_week', flat=True))
        self.assertEqual(days, {1, 2, 3, 4, 5})

    # --------------------------------------------------- hard constraint: teacher

    def test_teacher_is_never_double_booked_across_forms(self):
        # One teacher carries the same subject in two classes: the solver must
        # interleave them instead of booking both into the same column.
        self.assign(self.teacher2, self.english, self.form)
        self.assign(self.teacher2, self.english, self.form2)
        self.allocate(self.english, self.form, 5)
        self.allocate(self.english, self.form2, 5)

        self.authenticate()
        response = self.generate()

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['placed_entries'], 10)
        self.assertEqual(self.live_rows().filter(teacher=self.teacher2).count(), 10)
        self.assert_clash_free()

    def test_rule_without_teacher_assignment_is_reported_not_placed(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 2)
        # Science is allocated but nobody teaches it this term.
        self.allocate(self.science, self.form, 3)

        self.authenticate()
        response = self.generate()

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['placed_entries'], 2)
        self.assertEqual(len(response.data['unplaced_rules']), 1)

        shortfall = response.data['unplaced_rules'][0]
        self.assertEqual(shortfall['subject_name'], 'Science')
        self.assertEqual(shortfall['reason'], REASON_NO_TEACHER)
        self.assertEqual(shortfall['requested'], 3)
        self.assertEqual(shortfall['placed'], 0)
        self.assertTrue(shortfall['message'])

        self.assertFalse(self.live_rows().filter(subject=self.science).exists())
        self.assert_clash_free()

    # -------------------------------------------------- soft constraint: doubles

    def test_double_periods_land_on_adjacent_lessons(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 4, allow_double_periods=True)

        self.authenticate()
        response = self.generate()

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['placed_entries'], 4)

        per_day = {}
        for day, order in self.live_rows().values_list('day_of_week', 'period__order'):
            per_day.setdefault(day, []).append(order)

        lesson_orders = sorted(period.order for period in self.lesson_periods)
        self.assertEqual(len(per_day), 2, 'four periods should pair into two doubles')
        for orders in per_day.values():
            self.assertEqual(len(orders), 2)
            first, second = sorted(orders)
            self.assertEqual(
                lesson_orders.index(second) - lesson_orders.index(first), 1,
                'a double must be adjacent within the LESSON sequence',
            )

    def test_double_period_can_straddle_a_break(self):
        # Free only (day 1, lesson order 2) and (day 1, lesson order 4). They are
        # adjacent in the LESSON sequence but a BREAK sits between them on the
        # clock, so this pins down decision D: adjacency ignores non-lesson blocks.
        free_period_ids = {self.period_2.id, self.period_3.id}
        occupied = {
            (self.form.id, day, period.id)
            for day in (1, 2, 3, 4, 5)
            for period in self.lesson_periods
            if not (day == 1 and period.id in free_period_ids)
        }
        rule = AllocationRule(
            allocation_id=0, form_id=self.form.id, form_name='JHS 1',
            subject_id=self.maths.id, subject_name='Mathematics',
            teacher_id=self.teacher.id, teacher_name='Ama Mensah',
            periods_per_week=2, allow_double_periods=True,
        )
        engine = TimetableGeneratorEngine(
            school=self.school, term=self.term, periods=self.lesson_periods,
            rules=[rule], occupied_form_slots=occupied,
        )

        result = engine.generate()

        self.assertEqual(len(result.placements), 2)
        self.assertEqual(
            sorted(placement['period_id'] for placement in result.placements),
            sorted(free_period_ids),
        )
        self.assertTrue(all(placement['day_of_week'] == 1 for placement in result.placements))

    # --------------------------------------------------------- overwrite policy

    def _manual_row(self, *, period, day, status):
        return Timetable.unfiltered_objects.create(
            school=self.school, term=self.term, form=self.form, subject=self.english,
            teacher=self.teacher, period=period, day_of_week=day,
            start_time=period.start_time, end_time=period.end_time,
            status=status, room=None,
        )

    def test_overwrite_replaces_drafts_but_preserves_locked_entries(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 5)

        locked = self._manual_row(period=self.period_1, day=1, status=Timetable.Status.LOCKED)
        manual = self._manual_row(period=self.period_2, day=1, status=Timetable.Status.DRAFT)

        self.authenticate()
        response = self.generate(overwrite_existing=True)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['removed_entries'], 1)
        self.assertEqual(response.data['skipped_locked_entries'], 1)
        self.assertEqual(response.data['placed_entries'], 5)

        locked.refresh_from_db()
        manual.refresh_from_db()
        self.assertFalse(locked.is_deleted, 'a frozen lesson must survive a regeneration')
        self.assertTrue(manual.is_deleted)

        # The frozen row kept its slot, so the solver had to step around it.
        self.assertFalse(
            self.live_rows()
            .filter(form=self.form, day_of_week=1, period=self.period_1)
            .exclude(pk=locked.pk)
            .exists()
        )
        self.assertEqual(self.live_rows().count(), 6)
        self.assert_clash_free()

    def test_without_overwrite_the_solver_routes_around_manual_entries(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 5)

        manual = self._manual_row(period=self.period_1, day=1, status=Timetable.Status.DRAFT)

        self.authenticate()
        response = self.generate(overwrite_existing=False)

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['placed_entries'], 5)
        self.assertEqual(response.data['removed_entries'], 0)

        manual.refresh_from_db()
        self.assertFalse(manual.is_deleted)
        self.assertEqual(self.live_rows().count(), 6)
        self.assert_clash_free()

    # ------------------------------------------------------------ guard rails

    def test_locked_term_is_rejected(self):
        self.term.is_locked = True
        self.term.save()
        self.authenticate()

        response = self.generate()

        self.assertEqual(response.status_code, 400)
        self.assertIn('locked', response.data['detail'])

    def test_ended_term_is_rejected(self):
        self.term.ended_at = timezone.now().date() - timezone.timedelta(days=1)
        self.term.save()
        self.authenticate()

        response = self.generate()

        self.assertEqual(response.status_code, 400)
        self.assertIn('ended', response.data['detail'])

    def test_missing_lesson_periods_is_rejected(self):
        Period.unfiltered_objects.filter(school=self.school).delete()
        self.authenticate()

        response = self.generate()

        self.assertEqual(response.status_code, 400)
        self.assertIn('periods', response.data['detail'])

    def test_unknown_or_foreign_term_is_rejected(self):
        self.authenticate()

        missing = self.client.post(GENERATE_URL, {'term_id': 999999}, format='json')
        self.assertEqual(missing.status_code, 400)

        malformed = self.client.post(GENERATE_URL, {'term_id': 'abc'}, format='json')
        self.assertEqual(malformed.status_code, 400)

        foreign = self.client.post(
            GENERATE_URL, {'term_id': self.make_other_school_term().id}, format='json'
        )
        self.assertEqual(foreign.status_code, 400)
        self.assertIn('institution', foreign.data['detail'])

    def test_generate_requires_timetable_permission(self):
        staff_user = User.objects.create_user(
            username='generator.nobody', password='NobodyPass123!', school=self.school,
            role=User.Role.STAFF, is_approved=True,
        )
        self.client.force_authenticate(user=staff_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

        response = self.generate()
        self.assertEqual(response.status_code, 403)

    # --------------------------------------------------------- tenant isolation

    def test_foreign_allocations_are_never_placed(self):
        self.assign(self.teacher, self.maths, self.form)
        self.allocate(self.maths, self.form, 2)

        other_term = self.make_other_school_term()
        other_form = SchoolForm.objects.create(school=self.other_school, name='Other 1', code='O1')
        other_subject = Subject.objects.create(school=self.other_school, name='Other Maths', code='OM')
        SubjectAllocation.unfiltered_objects.create(
            school=self.other_school, term=other_term, form=other_form,
            subject=other_subject, periods_per_week=5,
        )

        self.authenticate()
        response = self.generate()

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data['placed_entries'], 2)
        self.assertFalse(Timetable.unfiltered_objects.filter(school=self.other_school).exists())