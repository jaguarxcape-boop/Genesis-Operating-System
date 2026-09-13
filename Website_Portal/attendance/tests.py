from django.test import TestCase, SimpleTestCase
from django.db.utils import IntegrityError
from accounts.models import School
from students.models import StudentProfile, StudentEnrollment
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Department
from staff.models import StaffProfile, FormAssignment
from attendance.models import (
    SchoolCalendarDay,
    ClassAttendanceSession,
    StudentAttendanceRecord,
    get_student_attendance_counts,
    compute_attendance_percentage,
)
import datetime

class AttendanceHardeningTests(TestCase):
    def setUp(self):
        # Create minimal tenant data
        self.school = School.objects.create(name="Test School", abbreviation="TS")
        
        # Need to set tenant context for TenantAwareModels
        from portal.tenant_context import set_current_school_id
        set_current_school_id(self.school.id)

        self.year = AcademicYear.objects.create(school=self.school, year="2025/2026")
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term="TERM_1")
        
        self.dept = Department.objects.create(school=self.school, name="Science")
        self.form = SchoolForm.objects.create(school=self.school, name="Form 1", department=self.dept)
        
        # Student
        from accounts.models import User
        user = User.objects.create(username="student1", role="STUDENT", school=self.school)
        self.student = StudentProfile.objects.get(user=user)
        self.student.admission_number = "TS/S/001"
        self.student.save()
        self.enrollment = StudentEnrollment.objects.create(school=self.school, student=self.student, academic_year=self.year, form=self.form)
        
        # Session
        self.day = SchoolCalendarDay.objects.create(
            school=self.school,
            term=self.term,
            date=datetime.date(2025, 10, 1),
            day_status="OPEN",
            week_number=1,
        )
        
        teacher_user = User.objects.create(username="teacher1", role="STAFF", school=self.school)
        self.teacher = StaffProfile.objects.get(user=teacher_user)
        self.teacher.employee_id = "TS/T/001"
        self.teacher.save()
        self.form_assign = FormAssignment.objects.create(school=self.school, form=self.form, teacher=self.teacher, term=self.term)
        
        self.session = ClassAttendanceSession.objects.create(school=self.school, form_assignment=self.form_assign, calendar_day=self.day, term=self.term)

    def test_unique_current_attendance_constraint(self):
        """Verify the DB prevents two is_current=True records for the same student/session"""
        
        # 1. Create the first record manually (bypassing save() versioning to test the raw DB constraint)
        StudentAttendanceRecord.objects.bulk_create([
            StudentAttendanceRecord(
                school=self.school,
                session=self.session,
                student=self.student,
                enrollment=self.enrollment,
                attendance_status="PRESENT",
                is_current=True
            )
        ])
        
        # 2. Try to create a second one with is_current=True using bulk_create (bypasses save())
        with self.assertRaises(IntegrityError):
            StudentAttendanceRecord.objects.bulk_create([
                StudentAttendanceRecord(
                    school=self.school,
                    session=self.session,
                    student=self.student,
                    enrollment=self.enrollment,
                    attendance_status="LATE",
                    is_current=True
                )
            ])
            
    def test_safe_save_versioning(self):
        """Verify that using .save() safely deprecates the old record"""
        record1 = StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="PRESENT",
            is_current=True
        )
        self.assertTrue(record1.is_current)
        
        # Now create a new one using .save() (via create)
        record2 = StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="LATE",
            is_current=True
        )
        
        # Refresh record1
        record1.refresh_from_db()
        self.assertFalse(record1.is_current)
        self.assertTrue(record2.is_current)

    def test_get_student_attendance_counts_excludes_superseded(self):
        """A corrected mark must appear once, as its current (PRESENT) value."""
        # Original mark
        StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="ABSENT",
            is_current=True,
        )
        # Correction (save() demotes the original to is_current=False)
        StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="PRESENT",
            is_current=True,
        )

        counts = get_student_attendance_counts(self.student, self.term, self.enrollment)
        self.assertEqual(counts["marked_days"], 1)
        self.assertEqual(counts["absent"], 0)
        self.assertEqual(counts["present"], 1)
        self.assertEqual(counts["attended_days"], 1)

    def test_duplicate_day_does_not_double_count_percentage(self):
        """A corrected event contributes exactly once to the percentage."""
        StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="LATE",
            is_current=True,
        )
        # Correction
        StudentAttendanceRecord.objects.create(
            school=self.school,
            session=self.session,
            student=self.student,
            enrollment=self.enrollment,
            attendance_status="MEDICAL",
            is_current=True,
        )

        counts = get_student_attendance_counts(self.student, self.term, self.enrollment)
        self.assertEqual(counts["marked_days"], 1)
        self.assertEqual(counts["attended_days"], 1)
        # One open day -> 100%, never 200% from the superseded record.
        self.assertEqual(
            compute_attendance_percentage(counts["attended_days"], counts["open_days"]),
            100.0,
        )


class AttendanceClassificationTests(SimpleTestCase):
    def test_canonical_status_sets(self):
        from attendance.models import (
            ATTENDED_STATUSES,
            ABSENT_STATUSES,
            EXCUSED_STATUSES,
            StudentAttendanceRecord,
        )

        S = StudentAttendanceRecord.AttendanceStatus
        self.assertEqual(ATTENDED_STATUSES, {S.PRESENT, S.LATE, S.MEDICAL})
        self.assertEqual(ABSENT_STATUSES, {S.ABSENT, S.UNAUTHORIZED_ABSENT})
        self.assertEqual(EXCUSED_STATUSES, {S.EXCUSED})

    def test_counts_as_attended_matches_canonical_set(self):
        from attendance.models import ATTENDED_STATUSES, StudentAttendanceRecord

        for value, _label in StudentAttendanceRecord.AttendanceStatus.choices:
            record = StudentAttendanceRecord(attendance_status=value)
            self.assertEqual(
                record.counts_as_attended,
                value in ATTENDED_STATUSES,
            )

    def test_compute_attendance_percentage(self):
        from attendance.models import compute_attendance_percentage

        self.assertEqual(compute_attendance_percentage(8, 10), 80.0)
        self.assertEqual(compute_attendance_percentage(0, 10), 0.0)
        self.assertEqual(compute_attendance_percentage(5, 0), 0.0)
