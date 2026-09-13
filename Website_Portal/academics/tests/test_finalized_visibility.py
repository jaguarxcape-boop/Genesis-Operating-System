from decimal import Decimal
from datetime import timedelta
from django.test import TestCase, override_settings
from django.utils import timezone
from django.urls import reverse
from rest_framework.test import APIClient

from academics.models import (
    AcademicYear, AcademicTerm, Subject, GradeResult, SchoolForm,
)
from academics.engine import RankingManager, ResultAggregator
from accounts.models import School, User
from portal.tenant_context import set_current_school_id, clear_current_school_id
from students.models import StudentProfile, StudentEnrollment


@override_settings(ALLOWED_HOSTS=['*'])
class FinalizedGradesVisibilityTests(TestCase):
    """
    Regression tests verifying that FINALIZED grades are visible to students,
    included in rankings, positions, report cards, and dashboards.
    """

    def setUp(self):
        # 1. School & Tenant Context
        self.school = School.objects.create(name="Alpha Academy", abbreviation="AA", subdomain="aa")
        set_current_school_id(self.school.id)

        # 2. Academics setup
        self.year = AcademicYear.objects.create(
            school=self.school,
            year="2025/2026",
            is_active=True,
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timedelta(days=365)
        )
        self.term = AcademicTerm.objects.create(
            school=self.school,
            year=self.year,
            term="FIRST_TERM",
            is_active=True,
            is_locked=False,
            starts_on=self.year.starts_at,
            results_released=False,
        )
        self.form = SchoolForm.objects.create(school=self.school, name="Form 1A")
        self.subject_math = Subject.objects.create(school=self.school, name="Mathematics")
        self.subject_eng = Subject.objects.create(school=self.school, name="English")

        # 3. Two students
        self.user1 = User.objects.create_user(
            username="student1@aa", password="password", role="STUDENT", first_name="Kwame", last_name="Mensah"
        )
        self.student1 = self.user1.student_profile
        self.enrollment1 = StudentEnrollment.objects.create(
            school=self.school, student=self.student1, academic_year=self.year, form=self.form
        )

        self.user2 = User.objects.create_user(
            username="student2@aa", password="password", role="STUDENT", first_name="Ama", last_name="Osei"
        )
        self.student2 = self.user2.student_profile
        self.enrollment2 = StudentEnrollment.objects.create(
            school=self.school, student=self.student2, academic_year=self.year, form=self.form
        )

    def tearDown(self):
        clear_current_school_id()

    def _create_grade(self, student, subject, enrollment, entry_status, exam_score=Decimal('50.0')):
        """Helper to create a fully scored GradeResult preserving entry_status."""
        return GradeResult.objects.create(
            school=self.school,
            student=student,
            subject=subject,
            term=self.term,
            enrollment=enrollment,
            test_1=Decimal('10.0'),
            test_2=Decimal('10.0'),
            group_work=Decimal('10.0'),
            project_work=Decimal('10.0'),
            exam_score=exam_score,
            entry_status=entry_status,
        )

    def test_released_statuses_constant(self):
        """Verify RELEASED_STATUSES contains COMPLETE and FINALIZED only."""
        self.assertIn(GradeResult.EntryStatus.COMPLETE, GradeResult.RELEASED_STATUSES)
        self.assertIn(GradeResult.EntryStatus.FINALIZED, GradeResult.RELEASED_STATUSES)
        self.assertNotIn(GradeResult.EntryStatus.IN_PROGRESS, GradeResult.RELEASED_STATUSES)
        self.assertNotIn(GradeResult.EntryStatus.EMPTY, GradeResult.RELEASED_STATUSES)

    def test_ranking_manager_includes_finalized_grades(self):
        """
        RankingManager must include both COMPLETE and FINALIZED grades in subject positions.
        Student 1 has FINALIZED math grade with higher exam score.
        Student 2 has COMPLETE math grade with lower exam score.
        """
        self._create_grade(
            self.student1, self.subject_math, self.enrollment1,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('60.0')
        )
        self._create_grade(
            self.student2, self.subject_math, self.enrollment2,
            GradeResult.EntryStatus.COMPLETE, exam_score=Decimal('40.0')
        )

        positions = RankingManager.get_form_positions(self.term, self.form)
        self.assertIn(self.student1.id, positions)
        self.assertIn(self.student2.id, positions)
        # Student 1 (FINALIZED, higher score) should be rank 1
        self.assertEqual(positions[self.student1.id][self.subject_math.id], 1)
        # Student 2 (COMPLETE, lower score) should be rank 2
        self.assertEqual(positions[self.student2.id][self.subject_math.id], 2)

    def test_overall_ranking_includes_finalized_grades(self):
        """Overall form ranking must calculate averages from both COMPLETE and FINALIZED grades."""
        self._create_grade(
            self.student1, self.subject_math, self.enrollment1,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('60.0')
        )
        self._create_grade(
            self.student2, self.subject_math, self.enrollment2,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('40.0')
        )

        ranking = RankingManager.get_overall_form_ranking(self.term, self.form)
        self.assertIn(self.student1.id, ranking)
        self.assertIn(self.student2.id, ranking)
        self.assertEqual(ranking[self.student1.id]['rank'], 1)
        self.assertEqual(ranking[self.student2.id]['rank'], 2)

    def test_result_aggregator_includes_finalized(self):
        """ResultAggregator report card data must include FINALIZED grades."""
        self._create_grade(
            self.student1, self.subject_math, self.enrollment1,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('60.0')
        )
        self._create_grade(
            self.student1, self.subject_eng, self.enrollment1,
            GradeResult.EntryStatus.COMPLETE, exam_score=Decimal('50.0')
        )

        data = ResultAggregator.get_report_card_data(self.student1.id, self.term.id)
        self.assertIsNotNone(data)
        subject_ids = [g['subject_id'] for g in data['results']]
        self.assertIn(self.subject_math.id, subject_ids)
        self.assertIn(self.subject_eng.id, subject_ids)

    def test_academic_term_allows_release_with_finalized_grades(self):
        """AcademicTerm allows results_released=True when only FINALIZED grades exist."""
        self._create_grade(
            self.student1, self.subject_math, self.enrollment1,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('50.0')
        )
        self.term.results_released = True
        self.term.save()
        self.term.refresh_from_db()
        self.assertTrue(self.term.results_released)

    def test_student_results_api_returns_finalized_grades(self):
        """Student results API view includes FINALIZED grades in its response."""
        self._create_grade(
            self.student1, self.subject_math, self.enrollment1,
            GradeResult.EntryStatus.FINALIZED, exam_score=Decimal('55.0')
        )
        self.term.results_released = True
        self.term.save()

        client = APIClient()
        client.force_authenticate(user=self.user1)
        response = client.get(reverse("api_student_results"), HTTP_HOST="aa.testserver")
        self.assertEqual(response.status_code, 200)
        resp_data = response.json()
        self.assertIn("years", resp_data)
        self.assertTrue(len(resp_data["years"]) > 0)
        found_subjects = [
            r["subject"]
            for y in resp_data["years"]
            for t in y.get("terms", [])
            for r in t.get("results", [])
        ]
        self.assertIn("Mathematics", found_subjects)
