import json
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from django.urls import reverse

from .integrity import CATEGORY_LABELS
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


class AdminGradesIntegrityTests(TestCase):
    def setUp(self):
        self.superuser = User.objects.create_superuser(
            username='integrity_admin',
            email='integrity-admin@example.com',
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

        self.form_upper = SchoolForm.objects.create(name='Basic 6A', code='B6A', department=self.upper_primary)
        self.form_upper_two = SchoolForm.objects.create(name='Basic 6B', code='B6B', department=self.upper_primary)
        self.form_jhs = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.jhs)

        self.teacher_user = User.objects.create_user(
            username='upper_teacher',
            email='upper_teacher@example.com',
            password='teacherpass123',
            role=User.Role.TEACHER,
            first_name='Efua',
            last_name='Asante',
        )
        self.teacher = self.teacher_user.teacher_profile
        self.teacher.department = self.upper_primary
        self.teacher.save()

        self.other_teacher_user = User.objects.create_user(
            username='other_teacher',
            email='other_teacher@example.com',
            password='teacherpass123',
            role=User.Role.TEACHER,
            first_name='Yaw',
            last_name='Mensah',
        )
        self.other_teacher = self.other_teacher_user.teacher_profile
        self.other_teacher.department = self.upper_primary
        self.other_teacher.save()

        self.math = Subject.objects.create(
            name=Subject.SubjectName.MATHEMATICS,
            code='UP-MATH-INT',
            department=self.upper_primary,
        )
        self.math.forms.add(self.form_upper)

        self.english = Subject.objects.create(
            name=Subject.SubjectName.ENGLISH_LANGUAGE,
            code='UP-ENG-INT',
            department=self.upper_primary,
        )
        self.english.forms.add(self.form_upper_two)

        self.math_assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.teacher,
            subject=self.math,
            form=self.form_upper,
            term=self.term,
        )
        self.english_assignment = SubjectAssignmentToTeacher.objects.create(
            teacher=self.other_teacher,
            subject=self.english,
            form=self.form_upper_two,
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
            first_name='Kojo',
            last_name='Agyeman',
            form=self.form_upper_two,
            department=self.upper_primary,
        )

        self.math_grade = self._set_grade(
            student=self.student_one,
            subject=self.math,
            test_1=12,
            group_work=11,
            test_2=13,
            project_work=12,
            exam_score=75,
        )
        self.english_grade = self._set_grade(
            student=self.student_two,
            subject=self.english,
            test_1=10,
            group_work=10,
            test_2=11,
            project_work=10,
            exam_score=70,
        )

        self.math.department = self.jhs
        self.math.save(update_fields=['department'])
        self.math.forms.set([self.form_jhs])

        self.english.forms.clear()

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

    def _set_grade(self, *, student, subject, **scores):
        grade, _ = GradeResult.objects.get_or_create(
            student=student,
            subject=subject,
            term=self.term,
        )
        for field, value in scores.items():
            setattr(grade, field, value)
        grade.save()
        return grade

    def test_integrity_page_lists_detected_mismatches(self):
        response = self.client.get(reverse('portal_admin:grades_integrity'), {'term': self.term.pk})

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Grades Integrity')
        self.assertContains(response, CATEGORY_LABELS['assignment_subject_department_mismatch'])
        self.assertContains(response, CATEGORY_LABELS['grade_without_valid_assignment'])
        self.assertContains(response, self.math.get_name_display())
        self.assertContains(response, self.form_upper.name)
        self.assertContains(response, 'Ama Owusu')

    def test_integrity_page_filters_to_selected_form(self):
        response = self.client.get(
            reverse('portal_admin:grades_integrity'),
            {
                'term': self.term.pk,
                'department': self.upper_primary.pk,
                'form': self.form_upper.pk,
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, self.form_upper.name)
        self.assertContains(response, self.math.name)
        self.assertNotContains(response, self.english.name)
        self.assertNotContains(response, 'Kojo Agyeman')

    def test_audit_grade_integrity_command_outputs_json_summary(self):
        stdout = StringIO()

        call_command(
            'audit_grade_integrity',
            '--term',
            str(self.term.pk),
            '--department',
            str(self.upper_primary.pk),
            '--format',
            'json',
            stdout=stdout,
        )

        payload = json.loads(stdout.getvalue())
        self.assertEqual(payload['scope']['term_id'], self.term.pk)
        self.assertEqual(payload['scope']['department_id'], self.upper_primary.pk)
        self.assertGreaterEqual(payload['summary']['total_issue_count'], 1)
        self.assertTrue(
            any(
                issue['category'] == 'grade_without_valid_assignment'
                for issue in payload['issues']
            )
        )
