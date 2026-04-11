from django.test import TestCase
from django.urls import reverse

from .models import (
    AcademicTerm,
    AcademicYear,
    Department,
    GradeResult,
    SchoolForm,
    Subject,
    SubjectAssignmentToTeacher,
    User,
)


class AdminGradesExplorerTests(TestCase):
    def setUp(self):
        self.superuser = User.objects.create_superuser(
            username='portal_admin',
            email='admin@example.com',
            password='adminpass123',
        )
        self.client.force_login(self.superuser)

        self.year = AcademicYear.objects.create(year='2026/2027', is_active=True)
        self.term = AcademicTerm.objects.create(
            year=self.year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            is_active=True,
        )

        self.upper_primary = Department.objects.create(name=Department.DepartmentChoices.UPPER_PRIMARY)
        self.jhs = Department.objects.create(name=Department.DepartmentChoices.JHS)

        self.form_upper = SchoolForm.objects.create(name='Basic 5', code='B5', department=self.upper_primary)
        self.form_upper_two = SchoolForm.objects.create(name='Basic 6', code='B6', department=self.upper_primary)
        self.form_jhs = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.jhs)

        self.math = Subject.objects.create(
            name=Subject.SubjectName.MATHEMATICS,
            code='UP-MATH',
            department=self.upper_primary,
        )
        self.math.forms.add(self.form_upper)

        self.english = Subject.objects.create(
            name=Subject.SubjectName.ENGLISH_LANGUAGE,
            code='UP-ENG',
            department=self.upper_primary,
        )
        self.english.forms.add(self.form_upper_two)

        self.science = Subject.objects.create(
            name=Subject.SubjectName.INTEGRATED_SCIENCE,
            code='JHS-SCI',
            department=self.jhs,
        )
        self.science.forms.add(self.form_jhs)

        self.teacher_user = User.objects.create_user(
            username='explorer_teacher',
            email='explorer_teacher@example.com',
            password='teacherpass123',
            role=User.Role.TEACHER,
            first_name='Ena',
            last_name='Teacher',
        )
        self.teacher = self.teacher_user.teacher_profile
        self.teacher.department = self.upper_primary
        self.teacher.save()

        self.math_assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher,
            subject=self.math,
            form=self.form_upper,
            term=self.term,
        )

        self.student_one = self._create_student(
            username='student_one',
            first_name='Ama',
            last_name='Owusu',
            form=self.form_upper,
            department=self.upper_primary,
        )
        self.student_two = self._create_student(
            username='student_two',
            first_name='Kofi',
            last_name='Mensah',
            form=self.form_upper,
            department=self.upper_primary,
        )
        self.student_three = self._create_student(
            username='student_three',
            first_name='Esi',
            last_name='Boateng',
            form=self.form_jhs,
            department=self.jhs,
        )

        self.math_grade_one = self._set_grade(
            self.student_one,
            self.math,
            test_1=12,
            group_work=11,
            test_2=13,
            project_work=12,
            exam_score=75,
        )
        self.math_grade_two = self._set_grade(
            self.student_two,
            self.math,
            test_1=10,
            group_work=8,
        )
        self._set_grade(
            self.student_three,
            self.science,
            test_1=13,
            group_work=13,
            test_2=12,
            project_work=12,
            exam_score=80,
        )

    def _create_student(self, *, username, first_name, last_name, form, department):
        user = User.objects.create_user(
            username=username,
            email=f'{username}@example.com',
            password='studentpass123',
            role=User.Role.STUDENT,
            first_name=first_name,
            last_name=last_name,
        )
        profile = user.student_profile
        profile.form = form
        profile.department = department
        profile.save()
        return profile

    def _set_grade(self, student, subject, **scores):
        grade, _ = GradeResult.objects.get_or_create(
            student=student,
            subject=subject,
            term=self.term,
        )
        for field, value in scores.items():
            setattr(grade, field, value)
        grade.save()
        return grade

    def test_admin_dashboard_view_grades_links_to_explorer(self):
        response = self.client.get(reverse('portal_admin:index'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, reverse('portal_admin:grades_dashboard'))

    def test_grades_dashboard_lists_departments(self):
        response = self.client.get(reverse('portal_admin:grades_dashboard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Departmental Grades')
        self.assertContains(response, self.upper_primary.name)
        self.assertContains(response, self.jhs.name)

    def test_department_view_lists_only_its_forms(self):
        response = self.client.get(reverse('portal_admin:grades_department', args=[self.upper_primary.pk]))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, self.form_upper.name)
        self.assertContains(response, self.form_upper_two.name)
        self.assertNotContains(response, self.form_jhs.name)

    def test_form_view_lists_only_subjects_for_that_form(self):
        response = self.client.get(
            reverse('portal_admin:grades_form', args=[self.upper_primary.pk, self.form_upper.pk])
        )
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, self.math.name)
        self.assertNotContains(response, self.english.name)
        self.assertNotContains(response, self.science.name)

    def test_subject_view_shows_only_matching_student_rows(self):
        response = self.client.get(
            reverse(
                'portal_admin:grades_subject',
                args=[self.upper_primary.pk, self.form_upper.pk, self.math.pk],
            )
        )
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Student Grades')
        self.assertContains(response, 'Ama Owusu')
        self.assertContains(response, 'Kofi Mensah')
        self.assertNotContains(response, 'Esi Boateng')
        self.assertContains(response, 'Open Raw Grade Records')

    def test_form_and_subject_views_still_show_legacy_mismatched_grade_rows(self):
        self.math.department = self.jhs
        self.math.save(update_fields=['department'])
        self.math.forms.set([self.form_jhs])

        form_response = self.client.get(
            reverse('portal_admin:grades_form', args=[self.upper_primary.pk, self.form_upper.pk])
        )
        self.assertEqual(form_response.status_code, 200)
        self.assertContains(form_response, self.math.name)
        self.assertContains(form_response, 'no longer linked to this form')

        subject_response = self.client.get(
            reverse(
                'portal_admin:grades_subject',
                args=[self.upper_primary.pk, self.form_upper.pk, self.math.pk],
            )
        )
        self.assertEqual(subject_response.status_code, 200)
        self.assertContains(subject_response, 'Ama Owusu')
        self.assertContains(subject_response, 'Kofi Mensah')
        self.assertContains(subject_response, 'Data integrity warning')

    def test_subject_view_uses_assignment_context_after_student_moves_forms(self):
        self.student_one.form = self.form_jhs
        self.student_one.department = self.jhs
        self.student_one.save()
        self.math_grade_one.refresh_from_db()

        self.assertEqual(self.math_grade_one.assignment, self.math_assignment)

        response = self.client.get(
            reverse(
                'portal_admin:grades_subject',
                args=[self.upper_primary.pk, self.form_upper.pk, self.math.pk],
            )
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Ama Owusu')
