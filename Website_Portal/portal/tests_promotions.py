from django.core.exceptions import ValidationError
from django.test import Client, TestCase
from django.urls import reverse

from .models import AcademicYear, Department, PromotionDecision, SchoolForm, StudentEnrollment, User
from .promotion import apply_promotion_decisions, build_promotion_candidates, save_promotion_decisions


class PromotionWorkflowTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.admin_user = User.objects.create_superuser(
            username='promotion.admin',
            email='promotion.admin@test.com',
            password='adminpass123',
        )
        self.department = Department.objects.create(name=Department.DepartmentChoices.JHS)
        self.form_basic_7 = SchoolForm.objects.create(name='Basic 7', code='B7', department=self.department)
        self.form_basic_8 = SchoolForm.objects.create(name='Basic 8', code='B8', department=self.department)
        self.form_basic_9 = SchoolForm.objects.create(name='Basic 9', code='B9', department=self.department)
        self.form_basic_7.next_form = self.form_basic_8
        self.form_basic_7.save()
        self.form_basic_8.next_form = self.form_basic_9
        self.form_basic_8.save()

        self.source_year = AcademicYear.objects.create(
            year='2025/2026',
            is_active=False,
            year_status=AcademicYear.AcademicYearStatus.ARCHIVED,
        )
        self.destination_year = AcademicYear.objects.create(
            year='2026/2027',
            is_active=True,
            year_status=AcademicYear.AcademicYearStatus.ACTIVE,
        )

        self.student_one = self._create_student('promo.one', 'Ada', 'Agyeman', self.form_basic_7)
        self.student_two = self._create_student('promo.two', 'Kwame', 'Boateng', self.form_basic_7)
        self.final_student = self._create_student('promo.final', 'Esi', 'Mensah', self.form_basic_9)

        self.enrollment_one = StudentEnrollment.objects.get(student=self.student_one, academic_year=self.source_year)
        self.enrollment_two = StudentEnrollment.objects.get(student=self.student_two, academic_year=self.source_year)
        self.final_enrollment = StudentEnrollment.objects.get(student=self.final_student, academic_year=self.source_year)

    def _create_student(self, username, first_name, last_name, form):
        user = User.objects.create_user(
            username=username,
            password='password123',
            role=User.Role.STUDENT,
            first_name=first_name,
            last_name=last_name,
        )
        student = user.student_profile
        student._skip_enrollment_sync = True
        student.form = form
        student.department = form.department
        student.save(update_fields=['form', 'department'])
        student._skip_enrollment_sync = False
        StudentEnrollment.objects.create(
            student=student,
            academic_year=self.source_year,
            form=form,
            department=form.department,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            is_current=True,
        )
        return student

    def test_build_promotion_candidates_uses_next_form_default(self):
        candidates = build_promotion_candidates(self.source_year, self.form_basic_7, self.destination_year)

        self.assertEqual(len(candidates), 2)
        self.assertEqual(candidates[0]['decision'], PromotionDecision.Decision.PROMOTE)
        self.assertEqual(candidates[0]['to_form'], self.form_basic_8)

    def test_apply_promotion_decisions_supports_promotion_and_repetition(self):
        save_promotion_decisions(
            form=self.form_basic_7,
            source_year=self.source_year,
            destination_year=self.destination_year,
            rows=[
                {
                    'enrollment_id': self.enrollment_one.pk,
                    'decision': PromotionDecision.Decision.PROMOTE,
                    'to_form_id': self.form_basic_8.pk,
                    'remarks': 'Ready for the next class.',
                },
                {
                    'enrollment_id': self.enrollment_two.pk,
                    'decision': PromotionDecision.Decision.REPEAT,
                    'to_form_id': self.form_basic_7.pk,
                    'remarks': 'Needs another year in the same form.',
                },
            ],
            decided_by=self.admin_user,
        )

        summary = apply_promotion_decisions(
            form=self.form_basic_7,
            source_year=self.source_year,
            destination_year=self.destination_year,
            decided_by=self.admin_user,
        )

        self.assertEqual(summary[PromotionDecision.Decision.PROMOTE], 1)
        self.assertEqual(summary[PromotionDecision.Decision.REPEAT], 1)

        self.enrollment_one.refresh_from_db()
        self.enrollment_two.refresh_from_db()
        self.assertEqual(self.enrollment_one.status, StudentEnrollment.EnrollmentStatus.PROMOTED)
        self.assertEqual(self.enrollment_two.status, StudentEnrollment.EnrollmentStatus.REPEATED)
        self.assertFalse(self.enrollment_one.is_current)
        self.assertFalse(self.enrollment_two.is_current)

        new_one = StudentEnrollment.objects.get(student=self.student_one, academic_year=self.destination_year)
        new_two = StudentEnrollment.objects.get(student=self.student_two, academic_year=self.destination_year)
        self.assertEqual(new_one.form, self.form_basic_8)
        self.assertEqual(new_two.form, self.form_basic_7)
        self.assertTrue(new_one.is_current)
        self.assertTrue(new_two.is_current)

        self.student_one.refresh_from_db()
        self.student_two.refresh_from_db()
        self.assertEqual(self.student_one.form, self.form_basic_8)
        self.assertEqual(self.student_two.form, self.form_basic_7)

    def test_apply_promotion_decisions_marks_terminal_students_as_alumni(self):
        save_promotion_decisions(
            form=self.form_basic_9,
            source_year=self.source_year,
            destination_year=self.destination_year,
            rows=[
                {
                    'enrollment_id': self.final_enrollment.pk,
                    'decision': PromotionDecision.Decision.COMPLETE,
                    'to_form_id': None,
                    'remarks': 'Completed final year.',
                },
            ],
            decided_by=self.admin_user,
        )

        summary = apply_promotion_decisions(
            form=self.form_basic_9,
            source_year=self.source_year,
            destination_year=self.destination_year,
            decided_by=self.admin_user,
        )

        self.assertEqual(summary[PromotionDecision.Decision.COMPLETE], 1)
        self.final_enrollment.refresh_from_db()
        self.assertEqual(self.final_enrollment.status, StudentEnrollment.EnrollmentStatus.COMPLETED)
        self.assertFalse(StudentEnrollment.objects.filter(student=self.final_student, academic_year=self.destination_year).exists())

        self.final_student.refresh_from_db()
        self.assertTrue(self.final_student.is_alumnus)
        self.assertIsNone(self.final_student.form)

    def test_apply_promotion_decisions_blocks_duplicate_destination_enrollment(self):
        save_promotion_decisions(
            form=self.form_basic_7,
            source_year=self.source_year,
            destination_year=self.destination_year,
            rows=[
                {
                    'enrollment_id': self.enrollment_one.pk,
                    'decision': PromotionDecision.Decision.PROMOTE,
                    'to_form_id': self.form_basic_8.pk,
                    'remarks': '',
                },
            ],
            decided_by=self.admin_user,
        )
        StudentEnrollment.objects.create(
            student=self.student_one,
            academic_year=self.destination_year,
            form=self.form_basic_8,
            department=self.form_basic_8.department,
            status=StudentEnrollment.EnrollmentStatus.ACTIVE,
            is_current=False,
        )

        with self.assertRaisesMessage(ValidationError, 'already has an enrollment'):
            apply_promotion_decisions(
                form=self.form_basic_7,
                source_year=self.source_year,
                destination_year=self.destination_year,
                decided_by=self.admin_user,
            )

    def test_admin_promotions_pages_render_and_save_drafts(self):
        self.client.login(username='promotion.admin', password='adminpass123')

        dashboard_response = self.client.get(reverse('portal_admin:promotions_dashboard'))
        self.assertEqual(dashboard_response.status_code, 200)
        self.assertContains(dashboard_response, 'Promotions')
        self.assertContains(dashboard_response, self.form_basic_7.name)

        form_response = self.client.get(reverse('portal_admin:promotions_form', args=[self.form_basic_7.pk]))
        self.assertEqual(form_response.status_code, 200)
        self.assertContains(form_response, self.student_one.user.get_full_name())
        self.assertContains(form_response, 'Bulk Promote to Basic 8')

        post_data = {
            'promotion-TOTAL_FORMS': '2',
            'promotion-INITIAL_FORMS': '2',
            'promotion-MIN_NUM_FORMS': '0',
            'promotion-MAX_NUM_FORMS': '1000',
            'promotion-0-enrollment_id': str(self.enrollment_one.pk),
            'promotion-0-decision': PromotionDecision.Decision.PROMOTE,
            'promotion-0-to_form': str(self.form_basic_8.pk),
            'promotion-0-remarks': 'Promote',
            'promotion-1-enrollment_id': str(self.enrollment_two.pk),
            'promotion-1-decision': PromotionDecision.Decision.REPEAT,
            'promotion-1-to_form': str(self.form_basic_7.pk),
            'promotion-1-remarks': 'Repeat',
            'action': 'save',
        }
        save_response = self.client.post(
            reverse('portal_admin:promotions_form', args=[self.form_basic_7.pk]),
            data=post_data,
            follow=True,
        )

        self.assertEqual(save_response.status_code, 200)
        self.assertEqual(
            PromotionDecision.objects.filter(from_form=self.form_basic_7, to_academic_year=self.destination_year).count(),
            2,
        )
