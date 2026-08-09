from django.test import TestCase
from django.db.utils import IntegrityError
from accounts.models import School
from students.models import StudentProfile, StudentEnrollment
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Department
from staff.models import StaffProfile, FormAssignment
from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord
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
        self.day = SchoolCalendarDay.objects.create(school=self.school, term=self.term, date=datetime.date(2025, 10, 1), day_status="OPEN")
        
        teacher_user = User.objects.create(username="teacher1", role="TEACHER", school=self.school)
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
