"""
Teacher Portal Tests (Simplified)
==================================
Key tests for teacher portal security and functionality.
"""

from datetime import date
from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.db.models.deletion import ProtectedError
from django.test import TestCase, Client
from django.contrib.auth import get_user_model
from django.urls import reverse

from .attendance import generate_open_calendar_days
from .models import (
    User, Subject, AcademicYear, AcademicTerm, SchoolForm,
    ClassAttendanceSession, ClassTeacherRemark, Department, StudentAttendanceRecord,
    StudentProfile, SubjectAssignmentToTeacher, FormAssignmentToTeacher, GradeResult,
    GradeAuditLog, SchoolCalendarDay
)

User = get_user_model()


class TeacherPortalBasicTest(TestCase):
    """Basic teacher portal functionality tests."""
    
    def setUp(self):
        """Set up test data."""
        self.client = Client()
        
        # Create department and form
        self.dept = Department.objects.create(name='Math Department')
        self.form = SchoolForm.objects.create(
            name='Form 1', code='F1', department=self.dept
        )
        
        # Create academic year and term
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term='FIRST_TERM',
            is_active=True
        )
        
        # Create subject
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='MATH',
            department=self.dept,
            is_core=True
        )
        self.subject.forms.add(self.form)
        
        # Create users (profiles auto-created by signals)
        self.teacher_user = User.objects.create_user(
            username='teacher1',
            email='teacher@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Terry',
            last_name='Teacher',
        )
        
        self.student_user = User.objects.create_user(
            username='student1',
            email='student@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Sam',
            last_name='Student',
        )
        
        # Update teacher profile with department
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.dept
        self.teacher_profile.save()
        
        # Update student profile with form
        self.student_profile = self.student_user.student_profile
        self.student_profile.form = self.form
        self.student_profile.department = self.dept
        self.student_profile.save()
        
        # Create assignment
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=self.form,
            term=self.term
        )

    def _prepare_attendance_calendar(self):
        self.term.starts_on = date(2024, 1, 8)
        self.term.ends_on = date(2024, 1, 12)
        self.term.save()
        generate_open_calendar_days(self.term)
    
    def test_teacher_can_access_dashboard(self):
        """Teacher dashboard router redirects to the canonical teacher dashboard."""
        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('dashboard'))
        self.assertRedirects(response, reverse('teacher:dashboard'))

        teacher_response = self.client.get(reverse('teacher:dashboard'))
        self.assertEqual(teacher_response.status_code, 200)
        self.assertIn(b'Teacher Dashboard', teacher_response.content)
        self.assertIn(b'Logout', teacher_response.content)
        self.assertEqual(teacher_response.context['class_teacher_cards'], [])
        self.assertNotContains(teacher_response, 'Class Teacher Responsibilities')
    
    def test_unauthenticated_cannot_access(self):
        """Unauthenticated users cannot access teacher portal."""
        response = self.client.get(reverse('dashboard'))
        self.assertIn(response.status_code, [301, 302])
    
    def test_student_cannot_access_teacher_portal(self):
        """Students see student dashboard, not teacher dashboard."""
        self.client.login(username='student1', password='testpass123')
        response = self.client.get(reverse('dashboard'))
        # Students can access dashboard, but see student content
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'Student', response.content)

    def test_teacher_shared_profile_redirects_to_namespaced_profile(self):
        """Shared teacher profile URL redirects to the canonical teacher namespace."""
        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('profile'))
        self.assertRedirects(response, reverse('teacher:profile'))

    def test_teacher_shared_assignment_routes_redirect_to_namespaced_routes(self):
        """Teacher-facing shared assignment URLs remain as compatibility redirects."""
        self.client.login(username='teacher1', password='testpass123')

        detail_response = self.client.get(reverse('assignment_detail', args=[self.assignment.id]))
        self.assertRedirects(detail_response, reverse('teacher:assignment_detail', args=[self.assignment.id]))

        grade_entry_response = self.client.get(reverse('grade_entry', args=[self.assignment.id]))
        self.assertRedirects(grade_entry_response, reverse('teacher:grade_entry', args=[self.assignment.id]))

    def test_teacher_can_logout_from_portal_navigation(self):
        """Teachers should be able to sign out directly from their portal navigation."""
        self.client.login(username='teacher1', password='testpass123')

        response = self.client.post(reverse('logout'))

        self.assertRedirects(response, reverse('login'))
        dashboard_response = self.client.get(reverse('teacher:dashboard'))
        self.assertEqual(dashboard_response.status_code, 302)

    def test_legacy_bulk_grade_entry_redirects_into_secured_route(self):
        """Deprecated grade-entry URLs must funnel back into the canonical secured route."""
        self.client.login(username='teacher1', password='testpass123')

        response = self.client.get(reverse('bulk_grade_entry', args=[self.assignment.id]))

        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, reverse('grade_entry', args=[self.assignment.id]))

    def test_teacher_can_submit_all_zero_scores_as_completed_grade(self):
        """Blank rows and real zero scores must now be distinguishable."""
        self.client.login(username='teacher1', password='testpass123')

        entry_response = self.client.get(reverse('teacher:grade_entry', args=[self.assignment.id]))
        self.assertEqual(entry_response.status_code, 200)

        formset = entry_response.context['formset']
        grade = formset.queryset.get()

        response = self.client.post(
            reverse('teacher:grade_entry', args=[self.assignment.id]),
            data={
                'grades-TOTAL_FORMS': str(formset.total_form_count()),
                'grades-INITIAL_FORMS': str(formset.initial_form_count()),
                'grades-MIN_NUM_FORMS': '0',
                'grades-MAX_NUM_FORMS': '1000',
                'grades-0-id': str(grade.id),
                'grades-0-test_1': '0',
                'grades-0-group_work': '0',
                'grades-0-test_2': '0',
                'grades-0-project_work': '0',
                'grades-0-exam_score': '0',
            },
        )

        self.assertRedirects(response, reverse('teacher:dashboard'))

        grade.refresh_from_db()
        self.assertEqual(grade.entry_status, GradeResult.EntryStatus.COMPLETE)
        self.assertEqual(grade.total_score, 0)
        self.assertEqual(grade.grade_letter, 'F9')
        self.assertEqual(grade.assignment, self.assignment)
        self.assertEqual(grade.enrollment, self.student_profile.current_enrollment)
        self.assertEqual(GradeAuditLog.objects.filter(grade_result=grade).count(), 5)
        first_audit = GradeAuditLog.objects.filter(grade_result=grade).order_by('changed_at').first()
        self.assertEqual(first_audit.student_name_snapshot, self.student_user.get_full_name())
        self.assertEqual(first_audit.student_admission_number_snapshot, self.student_profile.admission_number)
        self.assertEqual(first_audit.subject_code_snapshot, self.subject.code)
        self.assertEqual(first_audit.form_name_snapshot, self.form.name)
        self.assertEqual(first_audit.term_name_snapshot, self.term.get_term_display())
        self.assertEqual(first_audit.academic_year_snapshot, self.year.year)

        dashboard_response = self.client.get(reverse('teacher:dashboard'))
        self.assertContains(dashboard_response, 'Complete: 1/1')

    def test_teacher_can_change_password_without_creating_grade_audit_log(self):
        """Password changes should succeed and should not be written to GradeAuditLog."""
        self.client.login(username='teacher1', password='testpass123')

        response = self.client.post(
            reverse('teacher:change_password'),
            data={
                'old_password': 'testpass123',
                'new_password1': 'newsecurepass456',
                'new_password2': 'newsecurepass456',
            },
        )

        self.assertRedirects(response, reverse('teacher:profile'))

        self.teacher_user.refresh_from_db()
        self.assertTrue(self.teacher_user.check_password('newsecurepass456'))
        self.assertEqual(GradeAuditLog.objects.count(), 0)

        profile_response = self.client.get(reverse('teacher:profile'))
        self.assertEqual(profile_response.status_code, 200)

    def test_dashboard_groups_multiple_forms_under_one_subject(self):
        """Normalized per-form assignments should still render as one grouped subject section."""
        second_form = SchoolForm.objects.create(name='Form 2', code='F2', department=self.dept)
        self.subject.forms.add(second_form)

        second_student_user = User.objects.create_user(
            username='student2',
            email='student2@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Sally',
            last_name='Second',
        )
        second_student = second_student_user.student_profile
        second_student.form = second_form
        second_student.department = self.dept
        second_student.save()

        SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=second_form,
            term=self.term,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:dashboard'))

        self.assertEqual(len(response.context['assignment_groups']), 1)
        self.assertEqual(len(response.context['assignment_groups'][0]['assignments']), 2)
        self.assertContains(response, 'Form 1')
        self.assertContains(response, 'Form 2')

    def test_dashboard_shows_class_teacher_section_for_form_tutor(self):
        """Class teachers should see a dedicated class-responsibility section."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:dashboard'))

        self.assertContains(response, 'Class Teacher Responsibilities')
        self.assertEqual(len(response.context['class_teacher_cards']), 1)

        card = response.context['class_teacher_cards'][0]
        self.assertEqual(card['form'], self.form)
        self.assertEqual(card['student_count'], 1)
        self.assertEqual(card['subject_count'], 1)
        self.assertEqual(card['empty_rows'], 1)
        self.assertEqual(card['completed_rows'], 0)
        self.assertEqual(card['in_progress_rows'], 0)
        self.assertEqual(card['contact_gap_count'], 1)
        self.assertEqual(card['attention_count'], 1)
        self.assertEqual(response.context['class_teacher_overview']['assignment_count'], 1)
        self.assertEqual(response.context['class_teacher_overview']['student_count'], 1)
        self.assertEqual(response.context['class_teacher_overview']['attention_count'], 1)
        self.assertContains(response, reverse('teacher:class_overview', args=[form_assignment.id]))

    def test_dashboard_flags_today_attendance_not_marked_yet(self):
        """Class-teacher cards should clearly flag when today's attendance is still unmarked."""
        today = date(2024, 1, 10)
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self.term.starts_on = today
        self.term.ends_on = today
        self.term.save()
        SchoolCalendarDay.objects.create(term=self.term, date=today, day_status=SchoolCalendarDay.DayStatus.OPEN)

        self.client.login(username='teacher1', password='testpass123')
        with patch('portal.class_teacher_context.timezone.localdate', return_value=today):
            response = self.client.get(reverse('teacher:dashboard'))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Today not yet marked')
        self.assertContains(response, "still need today's attendance")
        card = response.context['class_teacher_cards'][0]
        self.assertEqual(card['attendance_today_label'], 'Today not yet marked')
        self.assertTrue(card['attendance_today_needs_action'])
        self.assertEqual(response.context['class_teacher_overview']['attendance_pending_count'], 1)
        self.assertContains(response, reverse('teacher:class_attendance', args=[form_assignment.id]))

    def test_class_teacher_can_view_class_overview(self):
        """A class teacher should get a read-only overview for their assigned class."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_overview', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Class Register Preview')
        self.assertContains(response, self.form.name)
        self.assertContains(response, self.student_user.get_full_name())

        overview = response.context['class_overview']
        self.assertEqual(overview['form_assignment'], form_assignment)
        self.assertEqual(overview['student_count'], 1)
        self.assertEqual(overview['subject_count'], 1)
        self.assertEqual(overview['ready_subject_count'], 0)
        self.assertEqual(overview['contact_gap_count'], 1)
        self.assertEqual(overview['attention_count'], 1)
        self.assertEqual(len(overview['student_preview']), 1)
        self.assertEqual(len(overview['subject_readiness']), 1)
        self.assertEqual(overview['subject_readiness'][0]['empty_rows'], 1)
        self.assertContains(response, reverse('teacher:class_students', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_contacts', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_marks', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_remarks', args=[form_assignment.id]))

    def test_class_overview_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's overview page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        other_teacher_user = User.objects.create_user(
            username='teacher2',
            email='teacher2@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Tina',
            last_name='TeacherTwo',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher2', password='testpass123')
        response = self.client.get(reverse('teacher:class_overview', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_teacher_can_view_class_students(self):
        """A class teacher should get a read-only class register for their class."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_students', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Class Register')
        self.assertContains(response, self.student_user.get_full_name())

        class_students = response.context['class_students']
        self.assertEqual(class_students['form_assignment'], form_assignment)
        self.assertEqual(class_students['student_count'], 1)
        self.assertEqual(class_students['contact_gap_count'], 1)
        self.assertEqual(class_students['students_with_no_marks_count'], 1)
        self.assertEqual(class_students['students_with_mark_follow_up_count'], 0)
        self.assertEqual(len(class_students['student_rows']), 1)
        self.assertEqual(class_students['student_rows'][0]['mark_status_label'], 'No Marks Yet')
        self.assertContains(response, reverse('teacher:class_contacts', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_marks', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_remarks', args=[form_assignment.id]))

    def test_class_students_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's register page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        other_teacher_user = User.objects.create_user(
            username='teacher3',
            email='teacher3@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Theo',
            last_name='TeacherThree',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher3', password='testpass123')
        response = self.client.get(reverse('teacher:class_students', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_students_only_shows_active_enrolled_students(self):
        """The class register should only show active students enrolled in the class for the active year."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        inactive_student_user = User.objects.create_user(
            username='student_inactive',
            email='student_inactive@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Ian',
            last_name='Inactive',
        )
        inactive_student = inactive_student_user.student_profile
        inactive_student.form = self.form
        inactive_student.department = self.dept
        inactive_student.is_active = False
        inactive_student.save()

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_students', args=[form_assignment.id]))

        self.assertContains(response, self.student_user.get_full_name())
        self.assertNotContains(response, inactive_student_user.get_full_name())
        self.assertEqual(response.context['class_students']['student_count'], 1)

    def test_class_teacher_can_view_class_contacts(self):
        """A class teacher should get a read-only guardian contact page for their class."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_contacts', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Guardian Contact Register')
        self.assertContains(response, self.student_user.get_full_name())

        class_contacts = response.context['class_contacts']
        self.assertEqual(class_contacts['form_assignment'], form_assignment)
        self.assertEqual(class_contacts['student_count'], 1)
        self.assertEqual(class_contacts['complete_count'], 0)
        self.assertEqual(class_contacts['incomplete_count'], 0)
        self.assertEqual(class_contacts['critical_phone_gap_count'], 1)
        self.assertEqual(len(class_contacts['contact_rows']), 1)
        self.assertEqual(class_contacts['contact_rows'][0]['contact_status_label'], 'Critical Gap')
        self.assertContains(response, reverse('teacher:class_marks', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_remarks', args=[form_assignment.id]))

    def test_class_contacts_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's contacts page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        other_teacher_user = User.objects.create_user(
            username='teacher4',
            email='teacher4@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Tara',
            last_name='TeacherFour',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher4', password='testpass123')
        response = self.client.get(reverse('teacher:class_contacts', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_contacts_classifies_complete_and_incomplete_contacts(self):
        """The contacts page should distinguish complete, incomplete, and critical contact states."""
        self.student_profile.guardian_name = 'Grace Student'
        self.student_profile.guardian_phone = '0240000000'
        self.student_profile.guardian_relationship = self.student_profile.RelationshipChoices.MOTHER
        self.student_profile.guardian_email = 'grace@example.com'
        self.student_profile.save()

        second_student_user = User.objects.create_user(
            username='student_contact_partial',
            email='student_contact_partial@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Paula',
            last_name='Partial',
        )
        second_student = second_student_user.student_profile
        second_student.form = self.form
        second_student.department = self.dept
        second_student.guardian_name = 'Peter Partial'
        second_student.guardian_phone = '0201234567'
        second_student.save()

        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_contacts', args=[form_assignment.id]))

        class_contacts = response.context['class_contacts']
        self.assertEqual(class_contacts['student_count'], 2)
        self.assertEqual(class_contacts['complete_count'], 1)
        self.assertEqual(class_contacts['incomplete_count'], 1)
        self.assertEqual(class_contacts['critical_phone_gap_count'], 0)
        self.assertContains(response, 'Complete')
        self.assertContains(response, 'Incomplete')

    def test_class_teacher_can_view_class_marks(self):
        """A class teacher should get a read-only marks readiness page for their class."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_marks', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Subject Mark Readiness')
        self.assertContains(response, self.student_user.get_full_name())

        class_marks = response.context['class_marks']
        self.assertEqual(class_marks['form_assignment'], form_assignment)
        self.assertEqual(class_marks['subject_count'], 1)
        self.assertEqual(class_marks['ready_subject_count'], 0)
        self.assertEqual(class_marks['incomplete_subject_count'], 1)
        self.assertEqual(class_marks['not_started_subject_count'], 1)
        self.assertEqual(class_marks['students_needing_follow_up_count'], 1)
        self.assertEqual(len(class_marks['subject_readiness']), 1)
        self.assertEqual(class_marks['subject_readiness'][0]['status_label'], 'Not Started')
        self.assertEqual(len(class_marks['student_follow_up_rows']), 1)
        self.assertEqual(class_marks['student_follow_up_rows'][0]['mark_status_label'], 'No Marks Yet')
        self.assertContains(response, reverse('teacher:class_remarks', args=[form_assignment.id]))

    def test_class_marks_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's marks page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        other_teacher_user = User.objects.create_user(
            username='teacher5',
            email='teacher5@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Tammy',
            last_name='TeacherFive',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher5', password='testpass123')
        response = self.client.get(reverse('teacher:class_marks', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_marks_shows_ready_subject_when_all_rows_complete(self):
        """The marks page should mark a subject as ready when all expected rows are complete."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        enrollment = self.student_profile.enrollments.get(is_current=True)
        grade, _ = GradeResult.objects.get_or_create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
            defaults={
                'assignment': self.assignment,
                'enrollment': enrollment,
            },
        )
        grade.assignment = self.assignment
        grade.enrollment = enrollment
        grade.test_1 = 12
        grade.group_work = 11
        grade.test_2 = 10
        grade.project_work = 9
        grade.exam_score = 80
        grade.save()

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_marks', args=[form_assignment.id]))

        class_marks = response.context['class_marks']
        self.assertEqual(class_marks['ready_subject_count'], 1)
        self.assertEqual(class_marks['incomplete_subject_count'], 0)
        self.assertEqual(class_marks['students_needing_follow_up_count'], 0)
        self.assertEqual(class_marks['subject_readiness'][0]['status_label'], 'Ready')
        self.assertContains(response, 'All currently enrolled students have complete marks for the active term.')

    def test_class_marks_only_counts_active_enrolled_students(self):
        """Inactive students in the same form should not inflate marks readiness counts."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        inactive_student_user = User.objects.create_user(
            username='student_marks_inactive',
            email='student_marks_inactive@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Mina',
            last_name='Missing',
        )
        inactive_student = inactive_student_user.student_profile
        inactive_student.form = self.form
        inactive_student.department = self.dept
        inactive_student.is_active = False
        inactive_student.save()

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_marks', args=[form_assignment.id]))

        self.assertEqual(response.context['class_marks']['student_count'], 1)
        self.assertEqual(response.context['class_marks']['subject_readiness'][0]['total_students'], 1)

    def test_class_teacher_can_view_class_attendance(self):
        """A class teacher should see the weekly attendance register with closing columns."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self._prepare_attendance_calendar()
        holiday = SchoolCalendarDay.objects.get(term=self.term, date=date(2024, 1, 12))
        holiday.day_status = SchoolCalendarDay.DayStatus.HOLIDAY
        holiday.label = 'Founders Day'
        holiday.save()

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_attendance', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Attendance Register')
        self.assertContains(response, 'Week 1')
        self.assertContains(response, 'Closing')
        self.assertContains(response, 'Founders Day')

        class_attendance = response.context['class_attendance']
        self.assertEqual(class_attendance['form_assignment'], form_assignment)
        self.assertEqual(class_attendance['student_count'], 1)
        self.assertEqual(class_attendance['week_count'], 1)
        self.assertEqual(class_attendance['open_days_count'], 4)
        self.assertEqual(class_attendance['exception_days_count'], 1)
        self.assertEqual(class_attendance['student_rows'][0]['weekly_rows'][0]['closing_value'], '0/4')
        self.assertContains(response, reverse('teacher:class_students', args=[form_assignment.id]))
        self.assertContains(response, reverse('teacher:class_remarks', args=[form_assignment.id]))

    def test_class_attendance_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's attendance page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self._prepare_attendance_calendar()

        other_teacher_user = User.objects.create_user(
            username='teacher7',
            email='teacher7@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Tess',
            last_name='TeacherSeven',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher7', password='testpass123')
        response = self.client.get(reverse('teacher:class_attendance', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_teacher_can_save_attendance_and_weekly_closing_respects_holiday(self):
        """Attendance save should create daily records and compute weekly closing using active days only."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self._prepare_attendance_calendar()
        holiday = SchoolCalendarDay.objects.get(term=self.term, date=date(2024, 1, 12))
        holiday.day_status = SchoolCalendarDay.DayStatus.HOLIDAY
        holiday.label = 'Founders Day'
        holiday.save()

        enrollment = self.student_profile.current_enrollment
        editable_days = list(
            SchoolCalendarDay.objects.filter(
                term=self.term,
                day_status=SchoolCalendarDay.DayStatus.OPEN,
            ).order_by('date')
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.post(
            reverse('teacher:class_attendance', args=[form_assignment.id]),
            data={
                f'attendance-{enrollment.pk}-{editable_days[0].pk}': StudentAttendanceRecord.AttendanceStatus.PRESENT,
                f'attendance-{enrollment.pk}-{editable_days[1].pk}': StudentAttendanceRecord.AttendanceStatus.PRESENT,
                f'attendance-{enrollment.pk}-{editable_days[2].pk}': StudentAttendanceRecord.AttendanceStatus.ABSENT,
                f'attendance-{enrollment.pk}-{editable_days[3].pk}': StudentAttendanceRecord.AttendanceStatus.LATE,
            },
            follow=True,
        )

        self.assertContains(response, 'Attendance register saved')
        self.assertEqual(ClassAttendanceSession.objects.filter(form_assignment=form_assignment).count(), 4)
        self.assertEqual(StudentAttendanceRecord.objects.filter(student=self.student_profile).count(), 4)
        self.assertEqual(
            StudentAttendanceRecord.objects.filter(student=self.student_profile, attendance_status=StudentAttendanceRecord.AttendanceStatus.LATE).count(),
            1,
        )
        self.assertEqual(response.context['class_attendance']['student_rows'][0]['weekly_rows'][0]['closing_value'], '3/4')
        self.assertTrue(
            ClassAttendanceSession.objects.filter(
                form_assignment=form_assignment,
                student_records__student=self.student_profile,
                is_submitted=True,
            ).exists()
        )

    def test_locked_term_makes_class_attendance_read_only(self):
        """Locked terms should show the register but block attendance changes."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self._prepare_attendance_calendar()
        self.term.is_locked = True
        self.term.save()

        enrollment = self.student_profile.current_enrollment
        editable_day = SchoolCalendarDay.objects.filter(
            term=self.term,
            day_status=SchoolCalendarDay.DayStatus.OPEN,
        ).order_by('date').first()

        self.client.login(username='teacher1', password='testpass123')
        get_response = self.client.get(reverse('teacher:class_attendance', args=[form_assignment.id]))
        self.assertContains(get_response, 'read-only')
        self.assertNotContains(get_response, 'Save Attendance')

        post_response = self.client.post(
            reverse('teacher:class_attendance', args=[form_assignment.id]),
            data={
                f'attendance-{enrollment.pk}-{editable_day.pk}': StudentAttendanceRecord.AttendanceStatus.PRESENT,
            },
            follow=True,
        )

        self.assertContains(post_response, 'Attendance is read-only')
        self.assertFalse(StudentAttendanceRecord.objects.filter(student=self.student_profile).exists())

    def test_class_teacher_can_view_class_remarks(self):
        """A class teacher should get a remarks and conduct sheet for their class."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_remarks', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Class Teacher Remarks Sheet')
        self.assertContains(response, self.student_user.get_full_name())

        class_remarks = response.context['class_remarks']
        self.assertEqual(class_remarks['form_assignment'], form_assignment)
        self.assertEqual(class_remarks['student_count'], 1)
        self.assertEqual(class_remarks['complete_count'], 0)
        self.assertEqual(class_remarks['draft_count'], 0)
        self.assertEqual(class_remarks['empty_count'], 1)
        self.assertEqual(class_remarks['missing_conduct_count'], 1)
        self.assertEqual(len(class_remarks['remark_rows']), 1)
        self.assertEqual(class_remarks['remark_rows'][0]['remark_status'], ClassTeacherRemark.EntryStatus.EMPTY)

    def test_class_remarks_hides_other_teachers_assignments(self):
        """Teachers must not be able to open another class teacher's remarks page."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        other_teacher_user = User.objects.create_user(
            username='teacher6',
            email='teacher6@test.com',
            password='testpass123',
            role='TEACHER',
            first_name='Tobi',
            last_name='TeacherSix',
        )
        other_teacher_profile = other_teacher_user.teacher_profile
        other_teacher_profile.department = self.dept
        other_teacher_profile.save()

        self.client.login(username='teacher6', password='testpass123')
        response = self.client.get(reverse('teacher:class_remarks', args=[form_assignment.id]))

        self.assertEqual(response.status_code, 404)

    def test_class_teacher_can_save_complete_remark_and_conduct(self):
        """Saving conduct and remark should create a complete class teacher remark record."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.post(
            reverse('teacher:class_remarks', args=[form_assignment.id]),
            data={
                'remarks-TOTAL_FORMS': '1',
                'remarks-INITIAL_FORMS': '1',
                'remarks-MIN_NUM_FORMS': '0',
                'remarks-MAX_NUM_FORMS': '1000',
                'remarks-0-student_id': str(self.student_profile.pk),
                'remarks-0-enrollment_id': str(self.student_profile.enrollments.get(is_current=True).pk),
                'remarks-0-conduct_rating': ClassTeacherRemark.ConductRating.GOOD,
                'remarks-0-remark': 'Shows steady effort and participates well in class.',
            },
            follow=True,
        )

        self.assertContains(response, 'Class teacher remarks saved')
        remark = ClassTeacherRemark.objects.get(student=self.student_profile, term=self.term)
        self.assertEqual(remark.form_assignment, form_assignment)
        self.assertEqual(remark.conduct_rating, ClassTeacherRemark.ConductRating.GOOD)
        self.assertEqual(remark.status, ClassTeacherRemark.EntryStatus.COMPLETE)
        self.assertEqual(remark.remark, 'Shows steady effort and participates well in class.')

    def test_class_teacher_remark_is_draft_when_only_remark_is_saved(self):
        """A saved remark without conduct should remain in draft status."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )

        self.client.login(username='teacher1', password='testpass123')
        self.client.post(
            reverse('teacher:class_remarks', args=[form_assignment.id]),
            data={
                'remarks-TOTAL_FORMS': '1',
                'remarks-INITIAL_FORMS': '1',
                'remarks-MIN_NUM_FORMS': '0',
                'remarks-MAX_NUM_FORMS': '1000',
                'remarks-0-student_id': str(self.student_profile.pk),
                'remarks-0-enrollment_id': str(self.student_profile.enrollments.get(is_current=True).pk),
                'remarks-0-conduct_rating': '',
                'remarks-0-remark': 'Needs encouragement to complete homework on time.',
            },
        )

        remark = ClassTeacherRemark.objects.get(student=self.student_profile, term=self.term)
        self.assertEqual(remark.status, ClassTeacherRemark.EntryStatus.DRAFT)

    def test_class_remarks_page_preloads_saved_values(self):
        """Existing conduct and remark values should load back into the remarks sheet."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        ClassTeacherRemark.objects.create(
            student=self.student_profile,
            enrollment=self.student_profile.enrollments.get(is_current=True),
            term=self.term,
            form_assignment=form_assignment,
            conduct_rating=ClassTeacherRemark.ConductRating.VERY_GOOD,
            remark='Consistent attitude and good classroom behavior.',
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:class_remarks', args=[form_assignment.id]))

        class_remarks = response.context['class_remarks']
        self.assertEqual(class_remarks['complete_count'], 1)
        self.assertContains(response, 'Consistent attitude and good classroom behavior.')
        self.assertContains(response, 'Very Good')

    def test_locked_term_makes_class_remarks_read_only(self):
        """Locked terms should allow viewing remarks but block saving changes."""
        form_assignment = FormAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            form=self.form,
            term=self.term,
            is_active=True,
        )
        self.term.is_locked = True
        self.term.save()

        self.client.login(username='teacher1', password='testpass123')
        get_response = self.client.get(reverse('teacher:class_remarks', args=[form_assignment.id]))
        self.assertContains(get_response, 'Term Locked')
        self.assertNotContains(get_response, 'Save Remarks')

        post_response = self.client.post(
            reverse('teacher:class_remarks', args=[form_assignment.id]),
            data={
                'remarks-TOTAL_FORMS': '1',
                'remarks-INITIAL_FORMS': '1',
                'remarks-MIN_NUM_FORMS': '0',
                'remarks-MAX_NUM_FORMS': '1000',
                'remarks-0-student_id': str(self.student_profile.pk),
                'remarks-0-enrollment_id': str(self.student_profile.enrollments.get(is_current=True).pk),
                'remarks-0-conduct_rating': ClassTeacherRemark.ConductRating.GOOD,
                'remarks-0-remark': 'Locked term attempt',
            },
            follow=True,
        )

        self.assertContains(post_response, 'read-only')
        self.assertFalse(ClassTeacherRemark.objects.filter(student=self.student_profile, term=self.term).exists())

    def test_assignment_detail_only_shows_students_for_that_form(self):
        """Single-form assignment pages must not bleed across classes."""
        second_form = SchoolForm.objects.create(name='Form 2', code='F2', department=self.dept)
        self.subject.forms.add(second_form)

        second_student_user = User.objects.create_user(
            username='student2b',
            email='student2b@test.com',
            password='testpass123',
            role='STUDENT',
            first_name='Casey',
            last_name='ClassTwo',
        )
        second_student = second_student_user.student_profile
        second_student.form = second_form
        second_student.department = self.dept
        second_student.save()

        second_assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=second_form,
            term=self.term,
        )

        self.client.login(username='teacher1', password='testpass123')
        response = self.client.get(reverse('teacher:assignment_detail', args=[self.assignment.id]))

        self.assertContains(response, self.student_user.get_full_name())
        self.assertNotContains(response, second_student_user.get_full_name())
        self.assertEqual(response.context['total_students'], 1)
        self.assertEqual(second_assignment.form, second_form)

    def test_duplicate_subject_form_term_assignment_is_rejected(self):
        """No second teacher should be able to claim the same grading surface."""
        other_teacher_user = User.objects.create_user(
            username='teacher2',
            email='teacher2@test.com',
            password='testpass123',
            role='TEACHER'
        )
        other_teacher = other_teacher_user.teacher_profile
        other_teacher.department = self.dept
        other_teacher.save()

        with self.assertRaises(ValidationError):
            SubjectAssignmentToTeacher.objects.create(
                teacher=other_teacher,
                subject=self.subject,
                form=self.form,
                term=self.term,
            )


class GradeCalculationTest(TestCase):
    """Test grade calculation and recalculate_totals method."""
    
    def setUp(self):
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 1', code='F1', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.year, term='FIRST_TERM', is_active=True)
        self.subject = Subject.objects.create(
            name='Math', code='MAT', department=self.dept, is_core=True
        )
        self.subject.forms.add(self.form)
        
        self.student_user = User.objects.create_user(
            username='student1', email='st@test.com',
            password='pass', role='STUDENT'
        )
        self.student_profile = self.student_user.student_profile
        self.student_profile.form = self.form
        self.student_profile.save()

    def _primary_subject_grade(self, **scores):
        """
        Core subjects are pre-seeded by signals once a student is placed in a form.
        Reuse that row so the tests reflect real application behavior.
        """
        grade, _ = GradeResult.objects.get_or_create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
        )
        for field in GradeResult.RAW_SCORE_FIELDS:
            setattr(grade, field, scores.get(field))
        grade.save()
        return grade
    
    def test_recalculate_totals_method_exists(self):
        """Verify recalculate_totals method exists and works."""
        grade = self._primary_subject_grade(
            test_1=10, group_work=10, test_2=10, project_work=10,
            exam_score=80
        )
        
        self.assertTrue(hasattr(grade, 'recalculate_totals'))
        grade.recalculate_totals()
        self.assertEqual(grade.total_score, 73)
        self.assertEqual(grade.grade_letter, 'B2')
    
    def test_grade_letters_correct(self):
        """Verify grade letter assignments."""
        # Test cases: (CA subtotal, exam_score, expected_grade_letter)
        # Calculation: (CA/60)*50 + (Exam/100)*50, then map to letter
        test_cases = [
            (36, 80, 'B2'),   # (36/60)*50 + (80/100)*50 = 30 + 40 = 70 → B2
            (30, 50, 'C5'),   # (30/60)*50 + (50/100)*50 = 25 + 25 = 50 → C5
            (60, 100, 'A1'),  # (60/60)*50 + (100/100)*50 = 50 + 50 = 100 → A1
        ]
        
        for idx, (ca_total_value, exam_value, expected_grade) in enumerate(test_cases):
            # Create a unique subject for each test case to avoid UNIQUE constraint violation
            subject = Subject.objects.create(
                code=f"TEST_{idx}",
                name=f"Test Subject {idx}",
                department=self.dept,
                is_core=False
            )
            
            # To get CA total of X, distribute equally across components
            grade = GradeResult.objects.create(
                student=self.student_profile,
                subject=subject,
                term=self.term,
                test_1=ca_total_value / 4,
                group_work=ca_total_value / 4,
                test_2=ca_total_value / 4,
                project_work=ca_total_value / 4,
                exam_score=exam_value
            )
            grade.recalculate_totals()
            self.assertEqual(grade.grade_letter, expected_grade)

    def test_blank_grade_rows_stay_empty(self):
        """Brand-new grade rows should be empty instead of fake zeroes."""
        grade = self._primary_subject_grade()

        self.assertEqual(grade.entry_status, GradeResult.EntryStatus.EMPTY)
        self.assertIsNone(grade.total_score)
        self.assertEqual(grade.grade_letter, '')

    def test_partial_grade_rows_are_in_progress(self):
        """Partial input should save as a draft row."""
        grade = self._primary_subject_grade(
            test_1=8,
            group_work=7,
        )

        self.assertEqual(grade.entry_status, GradeResult.EntryStatus.IN_PROGRESS)
        self.assertIsNone(grade.total_score)
        self.assertEqual(grade.grade_letter, '')


class AuditLoggingTest(TestCase):
    """Test audit logging with IP and device tracking."""
    
    def setUp(self):
        self.dept = Department.objects.create(name='Sciences')
        self.form = SchoolForm.objects.create(name='Form 1', code='F1', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.year, term='FIRST_TERM', is_active=True)
        self.subject = Subject.objects.create(
            name='Math', code='MAT', department=self.dept, is_core=True
        )
        self.subject.forms.add(self.form)
        
        self.teacher_user = User.objects.create_user(
            username='teacher1', email='t@test.com',
            password='pass', role='TEACHER'
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.dept
        self.teacher_profile.save()
        
        self.student_user = User.objects.create_user(
            username='student1', email='st@test.com',
            password='pass', role='STUDENT'
        )
        self.student_profile = self.student_user.student_profile
        self.student_profile.form = self.form
        self.student_profile.department = self.dept
        self.student_profile.save()
        
        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile, subject=self.subject,
            form=self.form,
            term=self.term
        )
    
    def test_audit_log_tracks_ip_and_agent(self):
        """Verify audit log captures IP and user agent."""
        from portal.audit import create_grade_audit_log

        grade, _ = GradeResult.objects.get_or_create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
        )

        grade.assignment = self.assignment
        grade.enrollment = self.student_profile.current_enrollment
        grade.save()

        audit_log = create_grade_audit_log(
            grade_result=grade,
            assignment=self.assignment,
            term=self.term,
            teacher=self.teacher_profile,
            field_name='exam_score',
            old_value=60,
            new_value=75,
            ip_address='192.168.1.1',
            user_agent='Mozilla/5.0 Chrome'
        )
        
        self.assertEqual(audit_log.ip_address, '192.168.1.1')
        self.assertEqual(audit_log.user_agent, 'Mozilla/5.0 Chrome')
        self.assertEqual(audit_log.old_value, 60)
        self.assertEqual(audit_log.new_value, 75)
        self.assertEqual(
            audit_log.student_name_snapshot,
            self.student_user.get_full_name() or self.student_user.username,
        )
        self.assertEqual(audit_log.student_admission_number_snapshot, self.student_profile.admission_number)
        self.assertEqual(audit_log.subject_name_snapshot, self.subject.name)
        self.assertEqual(audit_log.subject_code_snapshot, self.subject.code)
        self.assertEqual(
            audit_log.teacher_name_snapshot,
            self.teacher_user.get_full_name() or self.teacher_user.username,
        )
        self.assertEqual(audit_log.teacher_employee_id_snapshot, self.teacher_profile.employee_id)
        self.assertEqual(audit_log.form_name_snapshot, self.form.name)
        self.assertEqual(audit_log.form_code_snapshot, self.form.code)
        self.assertEqual(audit_log.term_name_snapshot, self.term.get_term_display())
        self.assertEqual(audit_log.academic_year_snapshot, self.year.year)
    
    def test_audit_log_immutable_in_admin(self):
        """Verify audit logs are read-only in admin."""
        from portal.admin import GradeAuditLogAdmin
        
        admin = GradeAuditLogAdmin(GradeAuditLog, None)
        self.assertFalse(admin.has_add_permission(None))
        self.assertFalse(admin.has_delete_permission(None, None))
        self.assertFalse(admin.has_change_permission(None, None))

    def test_grade_result_admin_surfaces_are_read_only(self):
        """Unsafe direct grade editing paths in admin must remain closed."""
        from portal.admin import GradeResultAdmin, GradeResultInline, admin_site

        grade_admin = GradeResultAdmin(GradeResult, admin_site)
        self.assertFalse(grade_admin.has_add_permission(None))
        self.assertFalse(grade_admin.has_delete_permission(None, None))
        self.assertFalse(grade_admin.has_change_permission(None, None))

        grade_inline = GradeResultInline(StudentProfile, admin_site)
        self.assertFalse(grade_inline.has_add_permission(None, None))
        self.assertFalse(grade_inline.has_delete_permission(None, None))
        self.assertEqual(tuple(grade_inline.readonly_fields), grade_inline.fields)


class HistoricalRecordProtectionTest(TestCase):
    """Historical grade records must block destructive deletes."""

    def setUp(self):
        from portal.audit import create_grade_audit_log

        self.dept = Department.objects.create(name='Upper Primary')
        self.form = SchoolForm.objects.create(name='Basic 6', code='B6', department=self.dept)
        self.year = AcademicYear.objects.create(year='2024/2025', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.year, term='FIRST_TERM', is_active=True)
        self.subject = Subject.objects.create(
            name='Mathematics',
            code='MATH-6',
            department=self.dept,
            is_core=True,
        )
        self.subject.forms.add(self.form)

        self.teacher_user = User.objects.create_user(
            username='historyteacher',
            password='pass123',
            role='TEACHER',
            first_name='Helen',
            last_name='History',
        )
        self.teacher_profile = self.teacher_user.teacher_profile
        self.teacher_profile.department = self.dept
        self.teacher_profile.save()

        self.student_user = User.objects.create_user(
            username='historicstudent',
            password='pass123',
            role='STUDENT',
            first_name='Henry',
            last_name='Student',
        )
        self.student_profile = self.student_user.student_profile
        self.student_profile.form = self.form
        self.student_profile.department = self.dept
        self.student_profile.save()

        self.assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher_profile,
            subject=self.subject,
            form=self.form,
            term=self.term,
        )

        self.grade, _ = GradeResult.objects.get_or_create(
            student=self.student_profile,
            subject=self.subject,
            term=self.term,
        )
        self.grade.assignment = self.assignment
        self.grade.enrollment = self.student_profile.current_enrollment
        self.grade.test_1 = 10
        self.grade.group_work = 10
        self.grade.test_2 = 10
        self.grade.project_work = 10
        self.grade.exam_score = 80
        self.grade.save()

        self.audit_log = create_grade_audit_log(
            grade_result=self.grade,
            assignment=self.assignment,
            term=self.term,
            teacher=self.teacher_profile,
            field_name='exam_score',
            old_value=70,
            new_value=80,
            ip_address='127.0.0.1',
            user_agent='TestAgent/1.0',
        )

    def test_grade_result_blocks_deleting_student_subject_term_assignment_and_enrollment(self):
        protected_objects = [
            self.student_profile,
            self.subject,
            self.term,
            self.assignment,
            self.student_profile.current_enrollment,
        ]

        for obj in protected_objects:
            with self.subTest(model=obj.__class__.__name__):
                with self.assertRaises(ProtectedError):
                    obj.delete()

    def test_audit_log_blocks_deleting_grade_result(self):
        with self.assertRaises(ProtectedError):
            self.grade.delete()


class TermLockingTest(TestCase):
    """Test term locking functionality."""
    
    def setUp(self):
        self.year = AcademicYear.objects.create(year='2024', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year, term='FIRST_TERM',
            is_active=True, is_locked=False
        )
    
    def test_term_has_is_locked_field(self):
        """Verify is_locked field exists."""
        self.assertTrue(hasattr(self.term, 'is_locked'))
        self.assertFalse(self.term.is_locked)
    
    def test_locking_term_deactivates_it(self):
        """When term locked, deactivate it."""
        self.term.is_locked = True
        self.term.save()
        self.term.refresh_from_db()
        
        # After locking, term should be deactivated
        self.assertFalse(self.term.is_active)


class FormValidationTest(TestCase):
    """Test grade entry form validation."""
    
    def test_form_validates_ranges(self):
        """Form validates grade ranges."""
        from portal.forms import GradeEntryForm
        
        # Invalid CA (>15)
        form = GradeEntryForm(data={
            'test_1': 20,
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 50,
        })
        self.assertFalse(form.is_valid())
        self.assertIn('test_1', form.errors)
        
        # Invalid exam (>100)
        form = GradeEntryForm(data={
            'test_1': 10,
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 150,
        })
        self.assertFalse(form.is_valid())
        self.assertIn('exam_score', form.errors)
        
        # Valid
        form = GradeEntryForm(data={
            'test_1': 10,
            'group_work': 10,
            'test_2': 10,
            'project_work': 10,
            'exam_score': 80,
        })
        self.assertTrue(form.is_valid())

    def test_form_allows_blank_pending_components(self):
        """Blank inputs are valid and mean not entered yet."""
        from portal.forms import GradeEntryForm

        form = GradeEntryForm(data={
            'test_1': '',
            'group_work': '',
            'test_2': '',
            'project_work': '',
            'exam_score': '',
        })
        self.assertTrue(form.is_valid())


class SubjectAssignmentAdminTest(TestCase):
    """Admin workflow tests for normalized teacher assignments."""

    def setUp(self):
        self.client = Client()
        self.admin_user = User.objects.create_superuser(
            username='admin',
            email='admin@test.com',
            password='adminpass123',
        )

        self.dept = Department.objects.create(name='Admin Department')
        self.form_one = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.dept)
        self.form_two = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.dept)
        self.term_year = AcademicYear.objects.create(year='2025', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.term_year, term='FIRST_TERM', is_active=True)

        self.subject = Subject.objects.create(
            name='Science',
            code='SCI',
            department=self.dept,
            is_core=True,
        )
        self.subject.forms.add(self.form_one, self.form_two)

        self.teacher_user = User.objects.create_user(
            username='bulkteacher',
            email='bulkteacher@test.com',
            password='pass12345',
            role='TEACHER',
        )
        self.teacher = self.teacher_user.teacher_profile
        self.teacher.department = self.dept
        self.teacher.save()

    def test_admin_bulk_helper_creates_one_assignment_per_form(self):
        """Admin add view should split one request into normalized assignment rows."""
        self.client.login(username='admin', password='adminpass123')

        response = self.client.post(
            reverse('portal_admin:portal_subjectassignmenttoteacher_add'),
            data={
                'teacher': self.teacher.id,
                'subject': self.subject.id,
                'term': self.term.id,
                'forms_to_assign': [self.form_one.id, self.form_two.id],
                '_save': 'Save',
            },
        )

        self.assertEqual(response.status_code, 302)
        self.assertEqual(
            SubjectAssignmentToTeacher.objects.filter(
                teacher=self.teacher,
                subject=self.subject,
                term=self.term,
            ).count(),
            2,
        )
        self.assertTrue(
            SubjectAssignmentToTeacher.objects.filter(
                teacher=self.teacher,
                subject=self.subject,
                term=self.term,
                form=self.form_one,
            ).exists()
        )
        self.assertTrue(
            SubjectAssignmentToTeacher.objects.filter(
                teacher=self.teacher,
                subject=self.subject,
                term=self.term,
                form=self.form_two,
            ).exists()
        )

    def test_admin_bulk_helper_blocks_conflicting_form_assignment(self):
        """Admin should surface a friendly validation error for conflicts."""
        other_teacher_user = User.objects.create_user(
            username='otherteacher',
            email='otherteacher@test.com',
            password='pass12345',
            role='TEACHER',
        )
        other_teacher = other_teacher_user.teacher_profile
        other_teacher.department = self.dept
        other_teacher.save()

        SubjectAssignmentToTeacher.objects.create(
            teacher=other_teacher,
            subject=self.subject,
            form=self.form_one,
            term=self.term,
        )

        self.client.login(username='admin', password='adminpass123')
        response = self.client.post(
            reverse('portal_admin:portal_subjectassignmenttoteacher_add'),
            data={
                'teacher': self.teacher.id,
                'subject': self.subject.id,
                'term': self.term.id,
                'forms_to_assign': [self.form_one.id],
                '_save': 'Save',
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, other_teacher.user.get_full_name() or other_teacher.user.username)


class SubjectAssignmentValidationTest(TestCase):
    """Model-level validation for normalized subject assignments."""

    def setUp(self):
        self.dept = Department.objects.create(name='Validation Department')
        self.other_dept = Department.objects.create(name='Other Department')
        self.form = SchoolForm.objects.create(name='Basic 9', code='B9', department=self.dept)
        self.other_form = SchoolForm.objects.create(name='Basic 10', code='B10', department=self.other_dept)
        self.year = AcademicYear.objects.create(year='2026', is_active=True)
        self.term = AcademicTerm.objects.create(year=self.year, term='FIRST_TERM', is_active=True)

        self.subject = Subject.objects.create(
            name='History',
            code='HIS',
            department=self.dept,
            is_core=True,
        )
        self.subject.forms.add(self.form)

        teacher_user = User.objects.create_user(
            username='validator-teacher',
            email='validator@test.com',
            password='pass12345',
            role='TEACHER',
        )
        self.teacher = teacher_user.teacher_profile
        self.teacher.department = self.dept
        self.teacher.save()

    def test_assignment_rejects_form_not_attached_to_subject(self):
        """A teacher assignment must use a form already linked to the subject."""
        with self.assertRaises(ValidationError):
            SubjectAssignmentToTeacher.objects.create(
                teacher=self.teacher,
                subject=self.subject,
                form=self.other_form,
                term=self.term,
            )

    def test_assignment_rejects_teacher_department_mismatch(self):
        """Teacher and subject departments must align."""
        other_teacher_user = User.objects.create_user(
            username='wrongdept',
            email='wrongdept@test.com',
            password='pass12345',
            role='TEACHER',
        )
        other_teacher = other_teacher_user.teacher_profile
        other_teacher.department = self.other_dept
        other_teacher.save()

        with self.assertRaises(ValidationError):
            SubjectAssignmentToTeacher.objects.create(
                teacher=other_teacher,
                subject=self.subject,
                form=self.form,
                term=self.term,
            )

    def test_assignment_rejects_form_department_mismatch(self):
        """Form and subject departments must align even if linked accidentally."""
        self.subject.forms.add(self.other_form)

        with self.assertRaises(ValidationError):
            SubjectAssignmentToTeacher.objects.create(
                teacher=self.teacher,
                subject=self.subject,
                form=self.other_form,
                term=self.term,
            )
