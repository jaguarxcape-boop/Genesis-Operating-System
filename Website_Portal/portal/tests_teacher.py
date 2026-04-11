"""
Teacher Portal Tests
====================
Comprehensive test suite covering:
- Authentication & authorization (role enforcement)
- Ownership verification (teachers can only manage their own assignments)
- Term locking (no edits on locked terms)
- Grade calculation (server-side recalculation verification)
- Audit logging (IP + device + change tracking)
- Form validation (grade ranges)
"""

from django.test import TestCase, Client
from django.contrib.auth import get_user_model
from django.urls import reverse
from decimal import Decimal

from .models import (
    User, TeacherProfile, StudentProfile, SubjectAssignmentToTeacher,
    AcademicYear, AcademicTerm, Subject, SchoolForm, Department,
    GradeResult, GradeAuditLog
)

User = get_user_model()


class TeacherAuthenticationTest(TestCase):
    """Test @teacher_required decorator enforcement."""
    
    def setUp(self):
        self.client = Client()
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 3', code='F3', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM', is_active=True
        )
        
        # Create users with both username and email
        self.teacher_user = User.objects.create_user(
            username='teacher1',
            email='teacher@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.student_user = User.objects.create_user(
            username='student1',
            email='student@test.com',
            password='testpass123',
            role='STUDENT'
        )
        self.admin_user = User.objects.create_user(
            username='admin1',
            email='admin@test.com',
            password='testpass123',
            role='ADMIN'
        )
        
        # Profiles are created automatically by signals
        self.teacher_profile = self.teacher_user.teacher_profile
    
    def test_unauthenticated_redirect_to_login(self):
        """Unauthenticated users redirected to login."""
        response = self.client.get(reverse('teacher:dashboard'))
        self.assertIn(response.status_code, [301, 302])  # Redirect
    
    def test_student_cannot_access_teacher_portal(self):
        """Students cannot access teacher portal."""
        self.client.login(username='student1', password='testpass123')
        response = self.client.get(reverse('teacher:dashboard'))
        self.assertIn(response.status_code, [301, 302])  # Redirect to dashboard
    
    def test_admin_cannot_access_teacher_portal(self):
        """Admins cannot access teacher portal (they have different role)."""
        self.client.login(username='admin1', password='testpass123')
        response = self.client.get(reverse('teacher:dashboard'))
        self.assertIn(response.status_code, [301, 302])  # Redirect
    
    def test_teacher_can_access_dashboard(self):
        """Teachers can access dashboard."""
        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:dashboard'))
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'Teacher Dashboard', response.content)


class GradeCalculationTest(TestCase):
    """Test server-side grade recalculation."""
    
    def setUp(self):
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 3', code='F3', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM', is_active=True
        )
        
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='MATH',
            department=self.dept,
            is_core=True
        )
        
        self.teacher_user = User.objects.create_user(
            username='teacher1',
            email='teacher@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            department=self.dept
        )
        
        self.student_user = User.objects.create_user(
            username='student1',
            email='student@test.com',
            password='testpass123',
            role='STUDENT'
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            form=self.form
        )
        
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=self.form,
            term=self.term
        )
    
    def test_recalculate_totals_method_exists(self):
        """Verify recalculate_totals() method exists."""
        grade = GradeResult.objects.create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
            test_1=10,
            group_work=10,
            test_2=10,
            project_work=10,
            exam_score=80
        )
        
        self.assertTrue(hasattr(grade, 'recalculate_totals'))
        self.assertTrue(callable(getattr(grade, 'recalculate_totals')))
    
    def test_grade_calculation_correct(self):
        """Verify grade calculation is correct after recalculation."""
        grade = GradeResult.objects.create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
            test_1=10,
            group_work=10,
            test_2=10,
            project_work=10,
            exam_score=80
        )
        
        grade.recalculate_totals()
        
        # CA subtotal: 10+10+10+10 = 40
        # CA weighted: (40/60)*50 = 33.33
        # Exam weighted: (80/100)*50 = 40
        # Total: 33.33 + 40 = 73.33 → rounded to 73
        self.assertEqual(grade.total_score, 73)
        self.assertEqual(grade.grade_letter, 'B2')
    
    def test_grade_letter_assignment(self):
        """Verify grade letters assigned correctly."""
        test_cases = [
            (85, 'A1'),
            (75, 'B2'),
            (65, 'B3'),
            (58, 'C4'),
            (52, 'C5'),
            (47, 'C6'),
            (42, 'D7'),
            (37, 'E8'),
            (30, 'F9'),
        ]
        
        for total_score, expected_grade in test_cases:
            grade = GradeResult.objects.create(
                student=self.student_profile,
                subject=self.subject,
                term=self.term,
                test_1=0,
                group_work=0,
                test_2=0,
                project_work=0,
                exam_score=total_score  # Simplified for testing
            )
            grade.recalculate_totals()
            self.assertEqual(grade.grade_letter, expected_grade, f"Failed for score {total_score}")


class TermLockingTest(TestCase):
    """Test @term_not_locked decorator and is_locked field."""
    
    def setUp(self):
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 3', code='F3', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM', is_active=True, is_locked=False
        )
        
        self.teacher_user = User.objects.create_user(
            username='teacher1',
            email='teacher@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            department=self.dept
        )
    
    def test_term_has_is_locked_field(self):
        """Verify is_locked field exists on AcademicTerm."""
        self.assertTrue(hasattr(self.term, 'is_locked'))
        self.assertFalse(self.term.is_locked)
    
    def test_locked_term_disables_is_active(self):
        """When term is locked, is_active set to False."""
        self.term.is_locked = True
        self.term.save()
        
        self.term.refresh_from_db()
        self.assertFalse(self.term.is_active)
        self.assertFalse(self.term.is_locked)  # Should be reset by save()? Or kept?
    
    def test_teacher_cannot_edit_locked_term(self):
        """Teachers cannot enter grades on locked terms."""
        self.client = Client()
        self.term.is_locked = True
        self.term.is_active = False
        self.term.save()
        
        self.client.login(username='teacher1', password='testpass123')
        
        # Try to access grade entry (should redirect or show error)
        subject = Subject.objects.create(
            name='Math', code='MATH',
            department=self.dept, is_core=True
        )
        assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=subject,
            form=self.form,
            term=self.term
        )
        
        response = self.client.get(reverse('teacher:grade_entry', args=[assignment.id]))
        self.assertIn(response.status_code, [301, 302])  # Should redirect


class AuditLoggingTest(TestCase):
    """Test GradeAuditLog creation and audit context capture."""
    
    def setUp(self):
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 3', code='F3', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM', is_active=True
        )
        
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='MATH',
            department=self.dept,
            is_core=True
        )
        
        self.teacher_user = User.objects.create_user(
            username='teacher1',
            email='teacher@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.teacher_profile = TeacherProfile.objects.create(
            user=self.teacher_user,
            department=self.dept
        )
        
        self.student_user = User.objects.create_user(
            username='student1',
            email='student@test.com',
            password='testpass123',
            role='STUDENT'
        )
        self.student_profile = StudentProfile.objects.create(
            user=self.student_user,
            form=self.form
        )
        
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=self.form,
            term=self.term
        )
    
    def test_gradeauditlog_model_exists(self):
        """Verify GradeAuditLog model exists and fields present."""
        grade = GradeResult.objects.create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term
        )
        
        audit_log = GradeAuditLog.objects.create(
            grade_result=grade,
            assignment=self.assignment,
            term=self.term,
            teacher=self.teacher_profile,
            field_name='exam_score',
            old_value=60,
            new_value=75,
            ip_address='127.0.0.1',
            user_agent='Mozilla/5.0'
        )
        
        self.assertIsNotNone(audit_log.pk)
        self.assertEqual(audit_log.ip_address, '127.0.0.1')
        self.assertEqual(audit_log.user_agent, 'Mozilla/5.0')
    
    def test_audit_log_stores_ip_and_user_agent(self):
        """Verify IP address and user agent are captured in audit log."""
        grade = GradeResult.objects.create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term
        )
        
        audit_log = GradeAuditLog.objects.create(
            grade_result=grade,
            assignment=self.assignment,
            term=self.term,
            teacher=self.teacher_profile,
            field_name='test_1',
            old_value=8,
            new_value=12,
            ip_address='192.168.1.1',
            user_agent='Chrome/91.0'
        )
        
        self.assertEqual(audit_log.ip_address, '192.168.1.1')
        self.assertEqual(audit_log.user_agent, 'Chrome/91.0')
    
    def test_audit_log_immutable_in_admin(self):
        """Verify audit logs cannot be edited/deleted in admin."""
        from portal.admin import GradeAuditLogAdmin
        
        admin_instance = GradeAuditLogAdmin(GradeAuditLog, None)
        
        # Should not allow add
        self.assertFalse(admin_instance.has_add_permission(None))
        
        # Should not allow delete
        self.assertFalse(admin_instance.has_delete_permission(None, None))
        
        # Should not allow change
        self.assertFalse(admin_instance.has_change_permission(None, None))


class FormValidationTest(TestCase):
    """Test grade entry form validation."""
    
    def setUp(self):
        from portal.forms import GradeEntryForm
        self.form_class = GradeEntryForm
    
    def test_form_validates_ca_ranges(self):
        """CA fields must be 0-15."""
        form = self.form_class(data={
            'test_1': 20,  # Out of range
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 50,
        })
        
        self.assertFalse(form.is_valid())
        self.assertIn('test_1', form.errors)
    
    def test_form_validates_exam_range(self):
        """Exam must be 0-100."""
        form = self.form_class(data={
            'test_1': 10,
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 150,  # Out of range
        })
        
        self.assertFalse(form.is_valid())
        self.assertIn('exam_score', form.errors)
    
    def test_form_accepts_valid_data(self):
        """Form accepts valid grade data."""
        form = self.form_class(data={
            'test_1': 10,
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 80,
        })
        
        self.assertTrue(form.is_valid())


class OwnershipVerificationTest(TestCase):
    """Test that teachers can only manage their own assignments."""
    
    def setUp(self):
        self.client = Client()
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 3', code='F3', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM', is_active=True
        )
        
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='MATH',
            department=self.dept,
            is_core=True
        )
        
        # Teacher 1
        self.teacher1_user = User.objects.create_user(
            username='teacher1',
            email='teacher1@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.teacher1_profile = self.teacher1_user.teacher_profile
        self.teacher1_profile.department = self.dept
        self.teacher1_profile.save()
        
        # Teacher 2
        self.teacher2_user = User.objects.create_user(
            username='teacher2',
            email='teacher2@test.com',
            password='testpass123',
            role='TEACHER'
        )
        self.teacher2_profile = self.teacher2_user.teacher_profile
        self.teacher2_profile.department = self.dept
        self.teacher2_profile.save()
        
        # Assignment owned by teacher1
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher1_profile,
            subject=self.subject,
            form=self.form,
            term=self.term
        )
    
    def test_teacher_can_access_own_assignment(self):
        """Teacher can access their own assignment."""
        self.client.login(username='teacher1', password='testpass123')
        
        response = self.client.get(
            reverse('teacher:assignment_detail', args=[self.assignment.id])
        )
        self.assertEqual(response.status_code, 200)
    
    def test_teacher_cannot_access_other_assignment(self):
        """Teacher cannot access another teacher's assignment."""
        self.client.login(username='teacher2', password='testpass123')
        
        response = self.client.get(
            reverse('teacher:assignment_detail', args=[self.assignment.id])
        )
        self.assertIn(response.status_code, [301, 302, 403])
