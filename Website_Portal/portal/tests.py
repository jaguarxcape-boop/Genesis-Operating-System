from datetime import date
from io import StringIO

from django.core.management import call_command
from django.core.exceptions import ValidationError
from django.test import Client, TestCase
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from .academic_cycle import apply_academic_rollover
from .attendance import calculate_weekly_closing, compute_attendance_stats, generate_open_calendar_days
from .models import (
    User, StudentProfile, StudentEnrollment, TeacherProfile, SchoolForm, Subject,
    AcademicYear, AcademicTerm, GradeResult, Department, SubjectAssignmentToTeacher,
    FormAssignmentToTeacher, SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord,
)
from .tenant_context import clear_current_school_id, set_current_school_id
from accounts.models import School

User = get_user_model()

class IdentitySignalTests(TestCase):
    def test_student_profile_auto_creation(self):
        """Verify that a User with role STUDENT gets a StudentProfile."""
        user = User.objects.create_user(
            username='student.test',
            email='student@test.com',
            password='password123',
            role=User.Role.STUDENT
        )
        self.assertTrue(hasattr(user, 'student_profile'))
        self.assertIsInstance(user.student_profile, StudentProfile)

    def test_teacher_profile_auto_creation(self):
        """Verify that a User with role TEACHER gets a TeacherProfile."""
        user = User.objects.create_user(
            username='teacher.test',
            email='teacher@test.com',
            password='password123',
            role=User.Role.TEACHER
        )
        self.assertTrue(hasattr(user, 'teacher_profile'))
        self.assertIsInstance(user.teacher_profile, TeacherProfile)

class AcademicAutomationTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name='Academic Automation Test School',
            subdomain='academic-automation-test-school',
        )
        set_current_school_id(self.school.id)

        # 1. Setup Academic Context
        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2025, 9, 1),
            ended_at=date(2026, 8, 15),
            is_active=True,
            year_status='ACTIVE',
        )
        self.term = AcademicTerm.objects.create(
            term='FIRST_TERM',
            year=self.year,
            is_active=True,
            starts_on=date(2025, 9, 1),
            ends_on=date(2025, 12, 15),
        )
        
        # 2. Setup Form & Subject
        self.dept = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.dept)
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='JHS-MATH-01',
            department=self.dept
        )
        self.subject.forms.add(self.form)
        self.teacher_user = User.objects.create_user(
            username='teacher.auto',
            email='teacher.auto@test.com',
            password='password123',
            role=User.Role.TEACHER,
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.dept
        self.teacher_profile.save()
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            school=self.school,
            teacher=self.teacher_profile,
            subject=self.subject,
            form=self.form,
            term=self.term,
        )

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_automatic_subject_assignment(self):
        """Verify that when a student is assigned to a form with a teacher assignment, GradeResults are created automatically."""
        # Create a user first - this triggers profile creation
        user = User.objects.create_user(
            username='student.auto',
            email='auto@test.com',
            password='password123',
            role=User.Role.STUDENT
        )
        
        # Update the student's form
        profile = user.student_profile
        profile.form = self.form
        profile.department = self.dept
        profile.save() # This should trigger our signal

        # Verify GradeResult exists
        grade_results = GradeResult.objects.filter(student=profile, subject=self.subject, term=self.term)
        self.assertEqual(grade_results.count(), 1)
        self.assertEqual(grade_results.first().entry_status, GradeResult.EntryStatus.EMPTY)
        self.assertIsNone(grade_results.first().total_score)
        self.assertIsNone(grade_results.first().exam_score)
        self.assertEqual(grade_results.first().assignment, self.assignment)
        self.assertEqual(grade_results.first().enrollment, profile.current_enrollment)


class StudentEnrollmentSyncTests(TestCase):
    def setUp(self):
        self.year = AcademicYear.objects.create(year='2025/2026', is_active=True, year_status='ACTIVE')
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.second_department = Department.objects.create(name=Department.DepartmentChoices.UPPER_PRIMARY)
        self.form = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.department)
        self.second_form = SchoolForm.objects.create(
            name='Basic 6', code='B6', department=self.second_department
        )

    def test_current_enrollment_is_created_from_student_profile(self):
        user = User.objects.create_user(
            username='enrollment.student',
            email='enrollment@student.com',
            password='password123',
            role=User.Role.STUDENT,
        )

        profile = user.student_profile
        profile.form = self.form
        profile.department = self.department
        profile.save()

        enrollment = StudentEnrollment.objects.get(student=profile, academic_year=self.year)
        self.assertEqual(enrollment.form, self.form)
        self.assertEqual(enrollment.department, self.department)
        self.assertTrue(enrollment.is_current)
        self.assertEqual(enrollment.status, StudentEnrollment.EnrollmentStatus.ACTIVE)
        self.assertEqual(profile.current_enrollment, enrollment)

    def test_changing_student_profile_updates_existing_enrollment_and_corrects_department(self):
        user = User.objects.create_user(
            username='enrollment.move',
            email='enrollment.move@student.com',
            password='password123',
            role=User.Role.STUDENT,
        )

        profile = user.student_profile
        profile.form = self.form
        profile.department = self.department
        profile.save()

        profile.form = self.second_form
        profile.department = self.department
        profile.save()
        profile.refresh_from_db()

        enrollment = StudentEnrollment.objects.get(student=profile, academic_year=self.year)
        self.assertEqual(StudentEnrollment.objects.filter(student=profile).count(), 1)
        self.assertEqual(enrollment.form, self.second_form)
        self.assertEqual(enrollment.department, self.second_department)
        self.assertEqual(profile.department, self.second_department)

    def test_inactive_student_marks_enrollment_non_current(self):
        user = User.objects.create_user(
            username='enrollment.inactive',
            email='enrollment.inactive@student.com',
            password='password123',
            role=User.Role.STUDENT,
        )

        profile = user.student_profile
        profile.form = self.form
        profile.department = self.department
        profile.save()

        profile.is_active = False
        profile.save()

        enrollment = StudentEnrollment.objects.get(student=profile, academic_year=self.year)
        self.assertFalse(enrollment.is_current)
        self.assertEqual(enrollment.status, StudentEnrollment.EnrollmentStatus.WITHDRAWN)
        self.assertIsNone(profile.current_enrollment)


class StudentEnrollmentAdminAccessTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.school = School.objects.create(
            name='Enrollment Admin Test School',
            subdomain='enrollment-admin-test-school',
        )
        set_current_school_id(self.school.id)

        self.admin_user = User.objects.create_superuser(
            username='admin',
            email='admin@test.com',
            password='adminpass123',
        )
        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2025, 9, 1),
            ended_at=date(2026, 8, 15),
            is_active=True,
            year_status='ACTIVE',
        )
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.department)
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
            starts_on=date(2025, 9, 1),
            ends_on=date(2025, 12, 15),
        )
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='JHS-MATH-01',
            department=self.department,
            is_core=True,
        )
        self.subject.forms.add(self.form)

        student_user = User.objects.create_user(
            username='admin.enrollment.student',
            email='admin.enrollment@student.com',
            password='password123',
            role=User.Role.STUDENT,
            first_name='Ada',
            last_name='Student',
        )
        self.profile = student_user.student_profile
        self.profile.form = self.form
        self.profile.department = self.department
        self.profile.save()

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_admin_index_exposes_student_enrollment_navigation(self):
        self.client.login(username='admin', password='adminpass123')
        response = self.client.get(reverse('portal_admin:index'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, reverse('portal_admin:academics_academicyear_changelist'))
        self.assertContains(response, 'Manage Academic Years')
        self.assertContains(response, reverse('portal_admin:academics_academicyear_change', args=[self.year.pk]))
        self.assertContains(response, 'Edit Active Year')
        self.assertContains(response, reverse('portal_admin:academics_academicterm_changelist'))
        self.assertContains(response, 'Manage Academic Terms')
        self.assertContains(response, reverse('portal_admin:academics_academicterm_change', args=[self.term.pk]))
        self.assertContains(response, 'Edit Active Term')
        self.assertContains(response, reverse('portal_admin:students_studentenrollment_changelist'))
        self.assertContains(response, 'Student Enrollments')
        self.assertContains(response, reverse('portal_admin:enroll_student'))
        self.assertContains(response, 'Enroll Student')

    def test_enroll_student_page_is_accessible(self):
        self.client.login(username='admin', password='adminpass123')
        response = self.client.get(reverse('portal_admin:enroll_student'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Student Admission')
        self.assertContains(response, 'Current Class / Form')

    def test_enroll_student_workflow_creates_profile_and_enrollment(self):
        self.client.login(username='admin', password='adminpass123')
        response = self.client.post(
            reverse('portal_admin:enroll_student'),
            data={
                'username': 'new.student',
                'email': 'new.student@test.com',
                'first_name': 'New',
                'last_name': 'Student',
                'other_names': 'Kwame',
                'password1': 'safe-password-123',
                'password2': 'safe-password-123',
                'form': self.form.pk,
                'admission_date': '2026-04-05',
            },
        )

        enrolled_user = User.objects.get(username='new.student')
        enrolled_profile = enrolled_user.student_profile
        enrolled_enrollment = StudentEnrollment.objects.get(student=enrolled_profile, academic_year=self.year)

        self.assertRedirects(
            response,
            reverse('portal_admin:students_studentprofile_change', args=[enrolled_profile.pk]),
        )
        self.assertEqual(enrolled_user.role, User.Role.STUDENT)
        self.assertTrue(enrolled_user.is_approved)
        self.assertEqual(enrolled_profile.form, self.form)
        self.assertEqual(enrolled_profile.department, self.department)
        self.assertEqual(enrolled_profile.admission_date.isoformat(), '2026-04-05')
        self.assertTrue(enrolled_enrollment.is_current)
        self.assertEqual(enrolled_enrollment.form, self.form)
        self.assertEqual(enrolled_enrollment.department, self.department)

    def test_student_change_page_links_to_enrollment_history(self):
        self.client.login(username='admin', password='adminpass123')
        response = self.client.get(
            reverse('portal_admin:students_studentprofile_change', args=[self.profile.pk])
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Current Enrollment')
        self.assertContains(response, 'Enrollment History')
        self.assertContains(
            response,
            reverse('portal_admin:students_studentenrollment_changelist') + f'?student__id__exact={self.profile.pk}',
        )

class GradeCalculationTests(TestCase):
    def setUp(self):
        self.year = AcademicYear.objects.create(year='2025/2026', is_active=True)
        self.term = AcademicTerm.objects.create(term='FIRST_TERM', year=self.year, is_active=True)
        self.form = SchoolForm.objects.create(name='Basic 9', code='B9')
        self.user = User.objects.create_user(username='stu', role=User.Role.STUDENT)
        self.student = self.user.student_profile
        self.dept = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.subject = Subject.objects.create(name='Integrated Science', code='SCI01', department=self.dept)

    def test_weighted_calculations(self):
        """Verify the 50/50 weighting logic."""
        # CA Subtotal = 15 + 15 + 15 + 15 = 60
        # Exam = 100
        # Expected: CA weighted = 50, Exam weighted = 50, Total = 100 (A1)
        res = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
            test_1=15,
            group_work=15,
            test_2=15,
            project_work=15,
            exam_score=100
        )
        self.assertEqual(res.ca_weighted, 50)
        self.assertEqual(res.exam_weighted, 50)
        self.assertEqual(res.total_score, 100)
        self.assertEqual(res.grade_letter, 'A1')
        self.assertEqual(res.entry_status, GradeResult.EntryStatus.COMPLETE)

    def test_empty_grade_row_stays_empty(self):
        """Blank grade rows should remain empty and uncalculated."""
        res = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
        )

        self.assertEqual(res.entry_status, GradeResult.EntryStatus.EMPTY)
        self.assertIsNone(res.total_score)
        self.assertEqual(res.grade_letter, '')

    def test_partial_grade_row_is_in_progress(self):
        """Partially entered grade rows should save as drafts."""
        res = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
            test_1=10,
            group_work=12,
        )

        self.assertEqual(res.entry_status, GradeResult.EntryStatus.IN_PROGRESS)
        self.assertIsNone(res.total_score)
        self.assertEqual(res.grade_letter, '')

    def test_grade_compatibility_properties_match_entry_status(self):
        """Legacy grade helpers should still work for teacher and student views."""
        partial = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
            test_1=10,
            group_work=12,
        )

        self.assertTrue(partial.has_any_scores)
        self.assertEqual(partial.completion_percentage, 40)
        self.assertFalse(partial.is_complete)

        complete_subject = Subject.objects.create(
            name='Computing',
            code='ICT01',
            department=self.dept,
        )
        complete = GradeResult.objects.create(
            student=self.student,
            subject=complete_subject,
            term=self.term,
            test_1=10,
            group_work=10,
            test_2=10,
            project_work=10,
            exam_score=80,
        )

        self.assertTrue(complete.has_any_scores)
        self.assertEqual(complete.completion_percentage, 100)
        self.assertTrue(complete.is_complete)

    def test_zero_scores_are_complete(self):
        """A real all-zero submission is complete, not empty."""
        zero_subject = Subject.objects.create(
            name='English Language',
            code='ENG-ZERO',
            department=self.dept,
        )
        res = GradeResult.objects.create(
            student=self.student,
            subject=zero_subject,
            term=self.term,
            test_1=0,
            group_work=0,
            test_2=0,
            project_work=0,
            exam_score=0,
        )

        self.assertEqual(res.entry_status, GradeResult.EntryStatus.COMPLETE)
        self.assertEqual(res.total_score, 0)
        self.assertEqual(res.grade_letter, 'F9')

    def test_failing_grade_calculation(self):
        """Verify that low scores result in an F9."""
        # CA Subtotal = 0
        # Exam = 20 (weighted to 10 out of 50)
        # Expected: Total = 10 (F9)
        res = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
            test_1=0, group_work=0, test_2=0, project_work=0,
            exam_score=20
        )
        self.assertEqual(res.total_score, 10)
        self.assertEqual(res.grade_letter, 'F9')

    def test_halfway_grade_calculation(self):
        """Verify mid-range scores (B3)."""
        # CA Subtotal = 36 (30 out of 50)
        # Exam = 60 (30 out of 50)
        # Total = 60 (B3)
        res = GradeResult.objects.create(
            student=self.student,
            subject=self.subject,
            term=self.term,
            test_1=10, group_work=10, test_2=10, project_work=6,
            exam_score=60
        )
        # (36/60)*50 = 30
        # (60/100)*50 = 30
        self.assertEqual(res.ca_weighted, 30)
        self.assertEqual(res.exam_weighted, 30)
        self.assertEqual(res.total_score, 60)
        self.assertEqual(res.grade_letter, 'B3')


class AttendanceFoundationTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(
            name='Attendance Test School',
            subdomain='attendance-test-school',
        )
        set_current_school_id(self.school.id)

        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2026, 1, 12),
            is_active=True,
        )
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
            starts_on=date(2026, 1, 12),
            ends_on=date(2026, 1, 23),
        )
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.department)

        self.teacher_user = User.objects.create_user(
            username='attendance.teacher',
            password='password123',
            role=User.Role.TEACHER,
            first_name='Ama',
            last_name='Teacher',
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.department
        self.teacher_profile.save()

        self.student_user = User.objects.create_user(
            username='attendance.student',
            password='password123',
            role=User.Role.STUDENT,
            first_name='Kojo',
            last_name='Student',
        )
        self.student = self.student_user.student_profile
        self.student.form = self.form
        self.student.department = self.department
        self.student.save()

        self.form_assignment = FormAssignmentToTeacher.objects.create(
            school=self.school,
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_calendar_generator_creates_weekday_rows_with_week_numbers(self):
        summary = generate_open_calendar_days(self.term)

        self.assertEqual(summary['created_count'], 10)
        self.assertEqual(summary['open_days_count'], 10)
        self.assertEqual(
            sorted(
                set(
                    SchoolCalendarDay.objects.filter(term=self.term)
                    .values_list('week_number', flat=True)
                )
            ),
            [1, 2],
        )
        self.assertEqual(
            SchoolCalendarDay.objects.get(term=self.term, date=date(2026, 1, 12)).week_number,
            1,
        )
        self.assertEqual(
            SchoolCalendarDay.objects.get(term=self.term, date=date(2026, 1, 23)).week_number,
            2,
        )

    def test_holiday_is_preserved_and_weekly_closing_uses_active_days_only(self):
        generate_open_calendar_days(self.term)

        holiday = SchoolCalendarDay.objects.get(term=self.term, date=date(2026, 1, 16))
        holiday.day_status = SchoolCalendarDay.DayStatus.HOLIDAY
        holiday.label = 'Founders Day'
        holiday.save()

        summary = generate_open_calendar_days(self.term)
        holiday.refresh_from_db()

        self.assertEqual(summary['preserved_exception_count'], 1)
        self.assertEqual(holiday.day_status, SchoolCalendarDay.DayStatus.HOLIDAY)
        self.assertEqual(holiday.label, 'Founders Day')

        records = []
        for current_date, status in (
            (date(2026, 1, 12), StudentAttendanceRecord.AttendanceStatus.PRESENT),
            (date(2026, 1, 13), StudentAttendanceRecord.AttendanceStatus.PRESENT),
            (date(2026, 1, 14), StudentAttendanceRecord.AttendanceStatus.ABSENT),
            (date(2026, 1, 15), StudentAttendanceRecord.AttendanceStatus.LATE),
        ):
            calendar_day = SchoolCalendarDay.objects.get(term=self.term, date=current_date)
            session = ClassAttendanceSession.objects.create(
                form_assignment=self.form_assignment,
                term=self.term,
                calendar_day=calendar_day,
                marked_by=self.teacher_profile,
                is_submitted=True,
            )
            records.append(
                StudentAttendanceRecord.objects.create(
                    session=session,
                    student=self.student,
                    enrollment=self.student.current_enrollment,
                    attendance_status=status,
                )
            )

        active_school_days = SchoolCalendarDay.objects.filter(
            term=self.term,
            week_number=1,
            day_status=SchoolCalendarDay.DayStatus.OPEN,
        ).count()

        self.assertEqual(active_school_days, 4)
        self.assertEqual(calculate_weekly_closing(records, active_school_days), '3/4')

    def test_compute_attendance_stats_handles_zero_open_days(self):
        stats = compute_attendance_stats(self.form_assignment)

        self.assertEqual(stats['term_summary']['active_days'], 0)
        self.assertEqual(stats['term_summary']['class_avg_pct'], 0)
        self.assertEqual(stats['term_summary']['avg_status'], 'low')
        self.assertEqual(len(stats['student_summaries']), 1)
        self.assertEqual(stats['student_summaries'][0]['active'], 0)
        self.assertEqual(stats['student_summaries'][0]['pct'], 0)

    def test_school_calendar_day_requires_label_for_holiday(self):
        calendar_day = SchoolCalendarDay(
            term=self.term,
            date=date(2026, 1, 12),
            day_status=SchoolCalendarDay.DayStatus.HOLIDAY,
        )

        with self.assertRaisesMessage(Exception, 'Holiday and closure days require a visible label.'):
            calendar_day.full_clean()

    def test_attendance_session_rejects_non_open_calendar_day(self):
        calendar_day = SchoolCalendarDay.objects.create(
            term=self.term,
            date=date(2026, 1, 12),
            day_status=SchoolCalendarDay.DayStatus.CLOSED,
            label='Mid-Term Break',
        )

        session = ClassAttendanceSession(
            form_assignment=self.form_assignment,
            term=self.term,
            calendar_day=calendar_day,
            marked_by=self.teacher_profile,
        )

        with self.assertRaisesMessage(Exception, 'Attendance sessions can only be created for open school days.'):
            session.full_clean()

    def test_attendance_record_rejects_enrollment_from_another_form(self):
        generate_open_calendar_days(self.term)
        other_form = SchoolForm.objects.create(name='Basic 9', code='B9', department=self.department)
        other_student_user = User.objects.create_user(
            username='attendance.other.student',
            password='password123',
            role=User.Role.STUDENT,
            first_name='Esi',
            last_name='Mismatch',
        )
        other_student = other_student_user.student_profile
        other_student.form = other_form
        other_student.department = self.department
        other_student.save()

        session = ClassAttendanceSession.objects.create(
            form_assignment=self.form_assignment,
            term=self.term,
            calendar_day=SchoolCalendarDay.objects.get(term=self.term, date=date(2026, 1, 12)),
            marked_by=self.teacher_profile,
        )

        record = StudentAttendanceRecord(
            session=session,
            student=other_student,
            enrollment=other_student.current_enrollment,
            attendance_status=StudentAttendanceRecord.AttendanceStatus.PRESENT,
        )

        with self.assertRaisesMessage(Exception, 'Attendance enrollment form must match the class attendance session form.'):
            record.full_clean()


class TeacherRosterApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name='Teacher API Test School',
            subdomain='teacher-api-test-school',
        )
        set_current_school_id(self.school.id)

        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2026, 1, 12),
            is_active=True,
        )
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
            starts_on=date(2026, 1, 12),
            ends_on=date(2026, 3, 27),
        )
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.department)

        self.teacher_user = User.objects.create_user(
            username='teacher.roster',
            password='password123',
            role=User.Role.TEACHER,
            first_name='Akua',
            last_name='Tutor',
            is_approved=True,
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.department
        self.teacher_profile.save()

        self.student_user = User.objects.create_user(
            username='student.roster',
            password='password123',
            role=User.Role.STUDENT,
            first_name='Yaw',
            last_name='Student',
        )
        self.student = self.student_user.student_profile
        self.student.form = self.form
        self.student.department = self.department
        self.student.guardian_name = 'Guardian Test'
        self.student.guardian_phone = '0240000000'
        self.student.save()

        self.form_assignment = FormAssignmentToTeacher.objects.create(
            school=self.school,
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.force_authenticate(user=self.teacher_user)

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_teacher_can_fetch_form_roster_without_school_validation_error(self):
        response = self.client.get(
            reverse('api_teacher_class_students'),
            {'assignment_id': self.form_assignment.id, 'type': 'FORM'},
            HTTP_HOST='teacher-api-test-school.localhost:8000',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['students']), 1)
        self.assertEqual(response.data['students'][0]['name'], 'Yaw Student')
        self.assertIn('remark_id', response.data['students'][0])


class TeacherSecurityApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name='Teacher Security Test School',
            subdomain='teacher-security-test-school',
        )
        set_current_school_id(self.school.id)

        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2026, 1, 12),
            is_active=True,
        )
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
            starts_on=date(2026, 1, 12),
            ends_on=date(2026, 3, 27),
        )
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)

        self.teacher_user = User.objects.create_user(
            username='teacher.security',
            password='StrongPass123!',
            role=User.Role.TEACHER,
            first_name='Efua',
            last_name='Teacher',
            is_approved=True,
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.department
        self.teacher_profile.save()

        self.student_user = User.objects.create_user(
            username='student.security',
            password='StrongPass123!',
            role=User.Role.STUDENT,
            first_name='Kojo',
            last_name='Student',
            is_approved=True,
        )

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_non_teacher_cannot_access_teacher_assignments_api(self):
        self.client.force_authenticate(user=self.student_user)

        response = self.client.get(
            reverse('api_teacher_assignments'),
            HTTP_HOST='teacher-security-test-school.localhost:8000',
        )

        self.assertEqual(response.status_code, 403)

    def test_profile_identity_change_requires_current_password(self):
        self.client.force_authenticate(user=self.teacher_user)

        response = self.client.patch(
            reverse('api_me'),
            {'email': 'new.teacher@test.com'},
            format='json',
            HTTP_HOST='teacher-security-test-school.localhost:8000',
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn('current_password', response.data)

        response = self.client.patch(
            reverse('api_me'),
            {
                'email': 'new.teacher@test.com',
                'current_password': 'StrongPass123!',
            },
            format='json',
            HTTP_HOST='teacher-security-test-school.localhost:8000',
        )

        self.assertEqual(response.status_code, 200)
        self.teacher_user.refresh_from_db()
        self.assertEqual(self.teacher_user.email, 'new.teacher@test.com')

    def test_teacher_password_change_blacklists_existing_refresh_tokens(self):
        from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

        refresh = RefreshToken.for_user(self.teacher_user)
        token_jti = refresh['jti']
        self.client.force_authenticate(user=self.teacher_user)

        response = self.client.post(
            reverse('api_teacher_change_password'),
            {
                'old_password': 'StrongPass123!',
                'new_password': 'NewStrongPass123!',
            },
            format='json',
            HTTP_HOST='teacher-security-test-school.localhost:8000',
        )

        self.assertEqual(response.status_code, 200)
        self.teacher_user.refresh_from_db()
        self.assertTrue(self.teacher_user.check_password('NewStrongPass123!'))

        outstanding = OutstandingToken.objects.get(jti=token_jti)
        self.assertTrue(BlacklistedToken.objects.filter(token=outstanding).exists())


class AttendanceAdminAccessTests(TestCase):
    def setUp(self):
        self.admin_user = User.objects.create_superuser(
            username='attendance.admin',
            email='attendance.admin@test.com',
            password='adminpass123',
        )
        self.year = AcademicYear.objects.create(year='2025/2026', is_active=True)
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.department)
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
            starts_on=date(2026, 1, 12),
            ends_on=date(2026, 1, 16),
        )
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='JHS-MATH-ATT',
            department=self.department,
            is_core=True,
        )
        self.subject.forms.add(self.form)

    def test_admin_can_generate_school_calendar_from_term_changelist(self):
        from django.contrib.messages.storage.fallback import FallbackStorage
        from django.test.client import RequestFactory
        from portal.admin import AcademicTermAdmin, admin_site

        request = RequestFactory().post(reverse('portal_admin:academics_academicterm_changelist'))
        request.user = self.admin_user
        request.session = self.client.session
        setattr(request, '_messages', FallbackStorage(request))

        admin = AcademicTermAdmin(AcademicTerm, admin_site)
        admin.generate_calendar_days_action(request, AcademicTerm.objects.filter(pk=self.term.pk))

        self.assertEqual(SchoolCalendarDay.objects.filter(term=self.term).count(), 5)

    def test_term_change_page_exposes_calendar_tools_and_generate_link(self):
        self.client.login(username='attendance.admin', password='adminpass123')
        response = self.client.get(
            reverse('portal_admin:academics_academicterm_change', args=[self.term.pk])
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Attendance Calendar')
        self.assertContains(response, 'Calendar Status')
        self.assertContains(response, 'Not generated yet')
        self.assertContains(
            response,
            reverse('portal_admin:academics_academicterm_generate_calendar', args=[self.term.pk]),
        )
        self.assertContains(response, 'Generate Calendar Days')
        self.assertContains(response, 'View Calendar Days')

    def test_term_change_page_generate_link_creates_calendar_and_redirects_back(self):
        self.client.login(username='attendance.admin', password='adminpass123')
        response = self.client.get(
            reverse('portal_admin:academics_academicterm_generate_calendar', args=[self.term.pk]),
            follow=True,
        )

        self.assertRedirects(
            response,
            reverse('portal_admin:academics_academicterm_change', args=[self.term.pk]),
        )
        self.assertEqual(SchoolCalendarDay.objects.filter(term=self.term).count(), 5)
        self.assertContains(response, 'Attendance calendar updated')
        self.assertContains(response, 'Generated')
        self.assertContains(response, '5 calendar days currently exist for this term')
        self.assertContains(response, 'Open school days')

    def test_inactive_year_and_term_can_be_reactivated_from_admin(self):
        self.client.login(username='attendance.admin', password='adminpass123')

        self.term.is_active = False
        self.term.save()
        self.year.is_active = False
        self.year.save()

        year_change_response = self.client.get(
            reverse('portal_admin:academics_academicyear_change', args=[self.year.pk])
        )
        term_change_response = self.client.get(
            reverse('portal_admin:academics_academicterm_change', args=[self.term.pk])
        )

        self.assertEqual(year_change_response.status_code, 200)
        self.assertEqual(term_change_response.status_code, 200)

        self.client.post(
            reverse('portal_admin:academics_academicyear_change', args=[self.year.pk]),
            data={
                'year': self.year.year,
                'is_active': 'on',
                '_save': 'Save',
            },
        )
        self.year.refresh_from_db()
        self.assertTrue(self.year.is_active)

        self.client.post(
            reverse('portal_admin:academics_academicterm_change', args=[self.term.pk]),
            data={
                'year': str(self.year.pk),
                'term': self.term.term,
                'starts_on': self.term.starts_on.isoformat(),
                'ends_on': self.term.ends_on.isoformat(),
                'ended_at': '',
                'is_active': 'on',
                '_save': 'Save',
            },
        )
        self.term.refresh_from_db()
        self.assertTrue(self.term.is_active)


class AcademicRolloverTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.school = School.objects.create(
            name='Academic Rollover Test School',
            subdomain='academic-rollover-test-school',
        )
        set_current_school_id(self.school.id)

        self.admin_user = User.objects.create_superuser(
            username='rollover.admin',
            email='rollover.admin@test.com',
            password='adminpass123',
        )
        self.year = AcademicYear.objects.create(
            year='2025/2026',
            starts_at=date(2025, 9, 1),
            ended_at=date(2026, 8, 15),
            is_active=True,
            year_status=AcademicYear.AcademicYearStatus.ACTIVE,
        )
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.THIRD_TERM,
            is_active=True,
            starts_on=date(2026, 4, 1),
            ends_on=date(2026, 4, 10),
        )

    def tearDown(self):
        clear_current_school_id()
        super().tearDown()

    def test_apply_academic_rollover_archives_year_after_third_term_end(self):
        status = apply_academic_rollover(today=date(2026, 4, 11))

        self.assertTrue(status.rolled_over)

        self.year.refresh_from_db()
        self.term.refresh_from_db()

        self.assertFalse(self.year.is_active)
        self.assertEqual(self.year.year_status, AcademicYear.AcademicYearStatus.ARCHIVED)
        self.assertFalse(self.term.is_active)
        self.assertTrue(self.term.is_locked)
        self.assertEqual(self.term.ended_at, date(2026, 4, 10))

    def test_setup_wizard_rolls_over_ended_third_term_and_starts_with_year_step(self):
        self.client.login(username='rollover.admin', password='adminpass123')

        response = self.client.get(reverse('portal_admin:setup_wizard'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Initial Setup: Academic Year')

        self.year.refresh_from_db()
        self.term.refresh_from_db()
        self.assertFalse(self.year.is_active)
        self.assertFalse(self.term.is_active)

    def test_term_add_view_redirects_to_setup_when_no_active_year_exists(self):
        apply_academic_rollover(today=date(2026, 4, 11))
        self.client.login(username='rollover.admin', password='adminpass123')

        response = self.client.get(reverse('portal_admin:academics_academicterm_add'), follow=True)

        self.assertRedirects(response, reverse('portal_admin:setup_wizard'))
        self.assertContains(response, 'Create and activate a new academic year before adding a new term.')

    def test_run_academic_rollover_command_reuses_same_service(self):
        output = StringIO()

        call_command('run_academic_rollover', stdout=output)

        self.year.refresh_from_db()
        self.term.refresh_from_db()

        self.assertFalse(self.year.is_active)
        self.assertFalse(self.term.is_active)
        self.assertIn('has ended', output.getvalue())

    def test_warning_status_surfaces_when_third_term_is_near_end(self):
        warning_term = AcademicTerm.objects.create(
            year=AcademicYear.objects.create(
                year='2026/2027',
                starts_at=date(2026, 9, 1),
                ended_at=date(2027, 8, 15),
                is_active=True,
                year_status=AcademicYear.AcademicYearStatus.ACTIVE,
            ),
            term=AcademicTerm.AcademicTermChoices.THIRD_TERM,
            is_active=True,
            starts_on=date(2027, 7, 1),
            ends_on=date(2027, 7, 7),
        )

        status = apply_academic_rollover(today=date(2027, 7, 1))

        self.assertFalse(status.rolled_over)
        self.assertTrue(status.warning_due)
        self.assertIn('Prepare the next academic year now.', status.warning_message)

        warning_term.refresh_from_db()
        self.assertTrue(warning_term.is_active)

    def test_apply_academic_rollover_closes_year_when_third_term_exists_but_is_not_active(self):
        self.term.is_active = False
        self.term.ended_at = date(2026, 4, 10)
        self.term.save()

        status = apply_academic_rollover(today=date(2026, 4, 11))

        self.assertTrue(status.rolled_over)
        self.year.refresh_from_db()
        self.assertFalse(self.year.is_active)
        self.assertEqual(self.year.year_status, AcademicYear.AcademicYearStatus.ARCHIVED)

    def test_setup_wizard_post_does_not_reactivate_ended_term(self):
        self.term.is_active = False
        self.term.ended_at = date(2026, 4, 10)
        self.term.save()

        self.client.login(username='rollover.admin', password='adminpass123')
        response = self.client.post(
            reverse('portal_admin:setup_wizard'),
            data={
                'step': 'term',
                'term': AcademicTerm.AcademicTermChoices.THIRD_TERM,
            },
            follow=True,
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Initial Setup: Academic Year')

        self.year.refresh_from_db()
        self.term.refresh_from_db()
        self.assertFalse(self.year.is_active)
        self.assertFalse(self.term.is_active)


class AcademicYearSetupWizardTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.admin_user = User.objects.create_superuser(
            username='setup.admin',
            email='setup.admin@test.com',
            password='adminpass123',
        )

    def test_setup_wizard_does_not_create_duplicate_year_for_same_label(self):
        existing_year = AcademicYear.objects.create(
            year='2025/2026',
            is_active=False,
            year_status=AcademicYear.AcademicYearStatus.INACTIVE,
        )
        self.client.login(username='setup.admin', password='adminpass123')

        response = self.client.post(
            reverse('portal_admin:setup_wizard'),
            data={
                'step': 'year',
                'year': '2025',
            },
            follow=True,
        )

        self.assertEqual(AcademicYear.objects.filter(year='2025/2026').count(), 1)
        existing_year.refresh_from_db()
        self.assertTrue(existing_year.is_active)
        self.assertContains(response, 'has been activated instead of creating a duplicate')

    def test_academic_year_model_rejects_duplicate_normalized_labels(self):
        AcademicYear.objects.create(
            year='2025/2026',
            is_active=True,
            year_status=AcademicYear.AcademicYearStatus.ACTIVE,
        )

        with self.assertRaisesMessage(ValidationError, 'already exists'):
            AcademicYear.objects.create(
                year='2025',
                is_active=False,
            )
