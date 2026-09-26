from django.test import TestCase, override_settings
from django.utils import timezone
from datetime import timedelta
from decimal import Decimal
from rest_framework.test import APIClient

from academics.models import (
    AcademicYear, AcademicTerm, Subject, SchoolForm,
    GradeResult, DailyAssessment, DailyAssessmentScore
)
from staff.models import StaffProfile, SubjectAssignment
from students.models import StudentProfile, StudentEnrollment
from accounts.models import School, User
from portal.tenant_context import set_current_school_id, clear_current_school_id


@override_settings(ALLOWED_HOSTS=['*'])
class DailyAssessmentTests(TestCase):
    def setUp(self):
        # 1. School & Context
        self.school = School.objects.create(name="St. Louis SHS", abbreviation="SLS", subdomain="sls")
        set_current_school_id(self.school.id)
        
        # 2. Teacher User
        self.teacher_user = User.objects.create_user(
            school=self.school,
            username="teacher@sls", password="password", role="STAFF",
            first_name="Kwame", last_name="Asante"
        )
        self.teacher = self.teacher_user.staff_profile
        
        # 3. Academics
        self.year = AcademicYear.objects.create(
            school=self.school, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(), ended_at=timezone.now().date() + timedelta(days=365)
        )
        self.term = AcademicTerm.objects.create(
            school=self.school, year=self.year, term="FIRST_TERM",
            is_active=True, starts_on=self.year.starts_at
        )
        self.form = SchoolForm.objects.create(school=self.school, name="Form 2 Gold")
        self.subject = Subject.objects.create(school=self.school, name="Mathematics")
        self.subject.forms.add(self.form)
        self.assignment = SubjectAssignment.objects.create(
            school=self.school, teacher=self.teacher, subject=self.subject,
            term=self.term, form=self.form
        )
        
        # 4. Students
        self.student1_user = User.objects.create_user(
            school=self.school,
            username="s1@sls", password="password", role="STUDENT",
            first_name="Kofi", last_name="Boateng"
        )
        self.s1 = self.student1_user.student_profile
        self.s1.form = self.form
        self.s1.save()
        StudentEnrollment.objects.create(
            school=self.school, student=self.s1, academic_year=self.year,
            form=self.form, status='ACTIVE'
        )

        self.student2_user = User.objects.create_user(
            school=self.school,
            username="s2@sls", password="password", role="STUDENT",
            first_name="Ama", last_name="Serwaa"
        )
        self.s2 = self.student2_user.student_profile
        self.s2.form = self.form
        self.s2.save()
        StudentEnrollment.objects.create(
            school=self.school, student=self.s2, academic_year=self.year,
            form=self.form, status='ACTIVE'
        )

        self.client = APIClient()
        self.client.force_authenticate(user=self.teacher_user)

    def tearDown(self):
        clear_current_school_id()

    def test_create_and_score_daily_assessment(self):
        # 1. Create a daily assessment
        assessment = DailyAssessment.objects.create(
            school=self.school,
            subject_assignment=self.assignment,
            term=self.term,
            title="Algebra Drill 1",
            max_score=Decimal('10.0'),
            date_administered=timezone.now().date(),
            target_sba_component='test_1'
        )

        # 2. Bulk record scores via API
        url = f"/api/academics/daily-assessments/{assessment.id}/scores/"
        payload = {
            "scores": [
                {"student_id": self.s1.id, "score": 8.0, "is_absent": False, "quick_note": "Great work"},
                {"student_id": self.s2.id, "score": 9.5, "is_absent": False, "quick_note": "Near perfect"}
            ]
        }
        res = self.client.post(url, payload, format='json', HTTP_HOST="sls.testserver")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['success'])

        # 3. Check analytics endpoint
        analytics_url = f"/api/academics/daily-assessments/{assessment.id}/analytics/"
        res_analytics = self.client.get(analytics_url, HTTP_HOST="sls.testserver")
        self.assertEqual(res_analytics.status_code, 200)
        self.assertEqual(res_analytics.data['total_assessed'], 2)
        self.assertEqual(res_analytics.data['average_score'], 8.75)
        self.assertEqual(res_analytics.data['mastery_level'], 'MASTERED')

    def test_sba_rollup(self):
        # Create 2 daily assessments
        a1 = DailyAssessment.objects.create(
            school=self.school, subject_assignment=self.assignment, term=self.term,
            title="Quiz 1", max_score=Decimal('10.0')
        )
        DailyAssessmentScore.objects.create(school=self.school, assessment=a1, student=self.s1, score=Decimal('10.0'))
        DailyAssessmentScore.objects.create(school=self.school, assessment=a1, student=self.s2, score=Decimal('6.0'))

        a2 = DailyAssessment.objects.create(
            school=self.school, subject_assignment=self.assignment, term=self.term,
            title="Quiz 2", max_score=Decimal('10.0')
        )
        DailyAssessmentScore.objects.create(school=self.school, assessment=a2, student=self.s1, score=Decimal('8.0'))
        DailyAssessmentScore.objects.create(school=self.school, assessment=a2, student=self.s2, score=Decimal('8.0'))

        # Roll up to test_1 (straight average scaled to 20 points)
        rollup_url = "/api/academics/daily-assessments/rollup-sba/"
        payload = {
            "assessment_ids": [a1.id, a2.id],
            "target_component": "test_1",
            "method": "AVERAGE",
            "target_max_weight": 20.0
        }
        res = self.client.post(rollup_url, payload, format='json', HTTP_HOST="sls.testserver")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data['success'])

        # s1: (10/10 + 8/10)/2 = 90% -> 90% * 20 = 18.0
        grade_s1 = GradeResult.unfiltered_objects.get(student=self.s1, subject=self.subject, term=self.term)
        self.assertEqual(float(grade_s1.test_1), 18.0)

        # s2: (6/10 + 8/10)/2 = 70% -> 70% * 20 = 14.0
        grade_s2 = GradeResult.unfiltered_objects.get(student=self.s2, subject=self.subject, term=self.term)
        self.assertEqual(float(grade_s2.test_1), 14.0)

    def test_pacing_and_next_day_action_deck(self):
        # 1. First test where s2 struggles
        t1 = DailyAssessment.objects.create(
            school=self.school, subject_assignment=self.assignment, term=self.term,
            title="Indices Drill 1", max_score=Decimal('10.0'), date_administered=timezone.now().date() - timedelta(days=2)
        )
        DailyAssessmentScore.objects.create(school=self.school, assessment=t1, student=self.s1, score=Decimal('9.0'))
        DailyAssessmentScore.objects.create(school=self.school, assessment=t1, student=self.s2, score=Decimal('3.0'), quick_note="[SIGN_ERROR]")

        # 2. Second test where s2 struggles again (repeat struggler) and s1 is absent
        t2 = DailyAssessment.objects.create(
            school=self.school, subject_assignment=self.assignment, term=self.term,
            title="Indices Drill 2", max_score=Decimal('10.0'), date_administered=timezone.now().date()
        )
        DailyAssessmentScore.objects.create(school=self.school, assessment=t2, student=self.s1, score=None, is_absent=True)
        DailyAssessmentScore.objects.create(school=self.school, assessment=t2, student=self.s2, score=Decimal('3.5'), quick_note="[SIGN_ERROR] [INCOMPLETE]")

        # 3. Check analytics on t2
        res = self.client.get(f"/api/academics/daily-assessments/{t2.id}/analytics/", HTTP_HOST="sls.testserver")
        self.assertEqual(res.status_code, 200)
        data = res.data

        # Verify pacing: 3.5 / 10 = 35% (< 40% -> RETEACH_FULL)
        self.assertEqual(data['pacing_recommendation']['status'], 'RETEACH_FULL')
        self.assertEqual(data['pacing_recommendation']['review_minutes'], 15)

        # Verify friction tags aggregation
        tags = {item['tag']: item['count'] for item in data['friction_tags']}
        self.assertEqual(tags.get('Sign Errors'), 1)

        # Verify repeat struggler flag on s2
        struggling_s2 = next((s for s in data['struggling_students'] if s['id'] == self.s2.id), None)
        self.assertIsNotNone(struggling_s2)
        self.assertTrue(struggling_s2['is_repeat_struggler'])
        self.assertEqual(struggling_s2['prior_test_title'], "Indices Drill 1")

        # Verify absentee queue
        self.assertEqual(len(data['absentees']), 1)
        self.assertEqual(data['absentees'][0]['id'], self.s1.id)

        # 4. Check term-summary endpoint
        res_summary = self.client.get(f"/api/academics/daily-assessments/term-summary/?assignment_id={self.assignment.id}", HTTP_HOST="sls.testserver")
        self.assertEqual(res_summary.status_code, 200)
        self.assertEqual(len(res_summary.data['timeline']), 2)

