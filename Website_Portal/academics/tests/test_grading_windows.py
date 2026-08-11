from django.test import TestCase, override_settings
from django.utils import timezone
from datetime import timedelta
from academics.models import AcademicYear, AcademicTerm, GradingWindow, Subject, GradingCriteria, GradeResult, GradeAuditLog, SchoolForm
from staff.models import StaffProfile, SubjectAssignment
from students.models import StudentProfile, StudentEnrollment
from accounts.models import School, User
from decimal import Decimal

@override_settings(ALLOWED_HOSTS=['*'])
class GradingWindowTests(TestCase):
    def setUp(self):
        # 1. Setup Tenant (School)
        self.school = School.objects.create(name="Test School", abbreviation="TS", subdomain="ts")
        
        # 2. Setup Users
        self.teacher_user = User.objects.create_user(username="teacher@ts", password="password", role="STAFF", first_name="T", last_name="T")
        self.teacher = self.teacher_user.staff_profile
        
        self.unassigned_user = User.objects.create_user(username="other@ts", password="password", role="STAFF", first_name="O", last_name="O")
        self.unassigned_teacher = self.unassigned_user.staff_profile
        
        # 3. Setup Academics
        self.year = AcademicYear.objects.create(school=self.school, year="2025/2026", is_active=True, starts_at=timezone.now().date(), ended_at=timezone.now().date() + timedelta(days=365))
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term="FIRST_TERM", is_active=True, is_locked=False, starts_on=self.year.starts_at)
        
        self.form = SchoolForm.objects.create(school=self.school, name="Form 1")
        self.subject = Subject.objects.create(school=self.school, name="Math")
        
        # 4. Setup Students & Enrollment
        self.student_user = User.objects.create_user(username="student@ts", password="password", role="STUDENT", first_name="S", last_name="S")
        self.student = self.student_user.student_profile
        self.enrollment = StudentEnrollment.objects.create(school=self.school, student=self.student, academic_year=self.year, form=self.form)
        
        # 5. Setup Assignment & GradeResult
        self.assignment = SubjectAssignment.objects.create(school=self.school, teacher=self.teacher, subject=self.subject, term=self.term, form=self.form)
        self.grade = GradeResult.objects.create(
            school=self.school, student=self.student, subject=self.subject, term=self.term, assignment=self.assignment,
            test_1=Decimal('10.0')
        )
        
        from rest_framework.test import APIClient
        self.client = APIClient()
        self.client.force_authenticate(user=self.teacher_user)

    def _submit_grades(self, scores):
        from django.urls import reverse
        return self.client.post(reverse("api_teacher_submit_grades"), {
            "grades": [
                {
                    "grade_id": self.grade.id,
                    "scores": scores
                }
            ]
        }, content_type="application/json", HTTP_HOST="ts.testserver")

    def test_1_locked_term_rejected(self):
        self.term.is_locked = True
        self.term.save()
        response = self._submit_grades({"test_1": 15})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['error_count'], 1)
        self.assertIn("Term is locked", response.json()['errors'][0])

    def test_2_no_window_rejected(self):
        response = self._submit_grades({"test_1": 15})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['error_count'], 1)
        self.assertIn("No active grading window", response.json()['errors'][0])

    def test_3_ca_window_accepted(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        response = self._submit_grades({"test_1": 15})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['updated_count'], 1)
        self.grade.refresh_from_db()
        self.assertEqual(self.grade.test_1, Decimal('15.0'))

    def test_4_ca_window_exam_rejected(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        response = self._submit_grades({"test_1": 15, "exam_score": 80})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['error_count'], 1)
        self.assertIn("Exam scores cannot be modified", response.json()['errors'][0])

    def test_5_exam_window_accepted(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), exam_editing_allowed=True)
        response = self._submit_grades({"exam_score": 80})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['updated_count'], 1)

    def test_6_teacher_not_assigned(self):
        self.client.force_authenticate(user=self.unassigned_user)
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        response = self._submit_grades({"test_1": 15})
        self.assertEqual(response.json()['error_count'], 1)
        self.assertIn("Permission denied", response.json()['errors'][0])

    def test_7_grade_audit_created(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        response = self._submit_grades({"test_1": 12})
        self.assertEqual(response.json().get('updated_count'), 1, response.json())
        audits = GradeAuditLog.unfiltered_objects.filter(grade_result=self.grade)
        self.assertEqual(audits.count(), 1)
        self.assertEqual(audits.first().old_value, Decimal('10.0'))
        self.assertEqual(audits.first().new_value, Decimal('12.0'))

    def test_8_noop_no_audit(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        self._submit_grades({"test_1": 10})
        audits = GradeAuditLog.objects.filter(grade_result=self.grade)
        self.assertEqual(audits.count(), 0)

    def test_9_multiple_changed_fields(self):
        GradingWindow.objects.create(term=self.term, school=self.school, name="W", starts_at=timezone.now() - timedelta(hours=1), ends_at=timezone.now() + timedelta(hours=1), ca_editing_allowed=True)
        response = self._submit_grades({"test_1": 12, "test_2": 15})
        self.assertEqual(response.json().get('updated_count'), 1, response.json())
        audits = GradeAuditLog.unfiltered_objects.filter(grade_result=self.grade)
        self.assertEqual(audits.count(), 2)

    def test_10_tenant_isolation(self):
        school2 = School.objects.create(name="School 2", abbreviation="S2", subdomain="s2")
        grade2 = GradeResult.objects.create(school=school2, student=self.student, subject=self.subject, term=self.term)
        GradeAuditLog.objects.create(school=school2, grade_result=grade2, assignment=self.assignment, term=self.term, field_name="test_1")
        
        audits_ts = GradeAuditLog.objects.filter(school=self.school)
        self.assertEqual(audits_ts.count(), 0)
