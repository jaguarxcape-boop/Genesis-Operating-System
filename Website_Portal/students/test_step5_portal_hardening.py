"""
STEP 5 - Final hardening regression tests for the Student Portal.

These tests protect behaviour verified during Steps 1-4 and the Step 5 changes:

* Finalized results are visible to students (results API + dashboard).
* Student self-scoping (Student A -> own data = ALLOW; -> Student B = DENY).
* Tenant isolation (School A student -> School B data = DENY).
* Parent/guardian ownership (own child = ALLOW; unrelated child = DENY).
* Payment authorization (own charge = ALLOW; another student's charge = DENY).
* API error handling (non-student roles get a clean 404, never a 500).
* Canonical current placement (StudentEnrollment) + historical context.
"""
import datetime
from decimal import Decimal
from unittest.mock import patch, MagicMock

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import (
    AcademicYear, AcademicTerm, SchoolForm, Department, Subject, GradeResult,
)
from students.models import StudentProfile, StudentEnrollment
from attendance.models import (
    SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord,
)
from staff.models import FormAssignment
from finance.gateway_models import PaymentGateway
from finance.billing_models import StudentCharge, FeeCategory
from portal.tenant_context import set_current_school_id, clear_current_school_id


@override_settings(ALLOWED_HOSTS=['*'])
class Step5StudentOwnershipTests(TestCase):
    """Student self-access, cross-tenant isolation, finalized visibility."""

    @classmethod
    def setUpTestData(cls):
        cls.school_a = School.objects.create(
            name="School Alpha", subdomain="alpha",
            results_withholding_threshold=Decimal("20.00"),
        )
        set_current_school_id(cls.school_a.id)

        cls.year_a = AcademicYear.objects.create(
            school=cls.school_a, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + datetime.timedelta(days=364),
        )
        cls.term_a = AcademicTerm.objects.create(
            school=cls.school_a, year=cls.year_a, term="FIRST_TERM",
            is_active=True, results_released=False,
            starts_on=timezone.now().date(),
        )
        # An unreleased term holding a grade that must stay hidden.
        cls.term_unreleased = AcademicTerm.objects.create(
            school=cls.school_a, year=cls.year_a, term="SECOND_TERM",
            is_active=False, results_released=False,
        )
        cls.dept_a = Department.objects.create(school=cls.school_a, name="General")
        cls.form_a = SchoolForm.objects.create(
            school=cls.school_a, name="Form 1", code="F1", department=cls.dept_a,
        )
        cls.math = Subject.objects.create(school=cls.school_a, name="Mathematics")
        cls.english = Subject.objects.create(school=cls.school_a, name="English")

        cls.user1 = User.objects.create_user(
            username="student1@alpha", email="student1@alpha.edu",
            password="Password123!", school=cls.school_a,
            role=User.Role.STUDENT, is_approved=True,
        )
        cls.student1 = cls.user1.student_profile
        cls.student1.admission_number = "STU/A/001"
        cls.student1.guardian_name = "Kofi Mensah"
        cls.student1.guardian_email = "kofi.mensah@example.com"
        cls.student1.save()
        cls.enroll1 = StudentEnrollment.objects.create(
            school=cls.school_a, student=cls.student1, academic_year=cls.year_a,
            form=cls.form_a, is_current=True,
        )

        cls.user2 = User.objects.create_user(
            username="student2@alpha", email="student2@alpha.edu",
            password="Password123!", school=cls.school_a,
            role=User.Role.STUDENT, is_approved=True,
        )
        cls.student2 = cls.user2.student_profile
        cls.student2.admission_number = "STU/A/002"
        cls.student2.guardian_email = "akua.osei@example.com"
        cls.student2.save()
        cls.enroll2 = StudentEnrollment.objects.create(
            school=cls.school_a, student=cls.student2, academic_year=cls.year_a,
            form=cls.form_a, is_current=True,
        )

        # Student 1: a FINALIZED released grade + a hidden unreleased grade.
        cls.grade1_finalized = GradeResult.objects.create(
            school=cls.school_a, student=cls.student1, subject=cls.math,
            term=cls.term_a, enrollment=cls.enroll1,
            test_1=Decimal("10"), test_2=Decimal("10"), group_work=Decimal("10"),
            project_work=Decimal("10"), exam_score=Decimal("60"),
            entry_status=GradeResult.EntryStatus.FINALIZED,
        )
        cls.grade1_hidden = GradeResult.objects.create(
            school=cls.school_a, student=cls.student1, subject=cls.english,
            term=cls.term_unreleased, enrollment=cls.enroll1,
            test_1=Decimal("10"), test_2=Decimal("10"), group_work=Decimal("10"),
            project_work=Decimal("10"), exam_score=Decimal("40"),
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        cls.grade2 = GradeResult.objects.create(
            school=cls.school_a, student=cls.student2, subject=cls.math,
            term=cls.term_a, enrollment=cls.enroll2,
            test_1=Decimal("5"), test_2=Decimal("5"), group_work=Decimal("5"),
            project_work=Decimal("5"), exam_score=Decimal("30"),
            entry_status=GradeResult.EntryStatus.COMPLETE,
        )
        # Now that grades exist, release the term (model validation requires it).
        cls.term_a.results_released = True
        cls.term_a.save()
        cls.term_a.refresh_from_db()
        # Attendance scaffolding (one open day, one current record each).
        cls.day = SchoolCalendarDay.objects.create(
            school=cls.school_a, term=cls.term_a,
            date=datetime.date(2025, 10, 1), day_status="OPEN", week_number=1,
        )
        cls.teacher_user = User.objects.create_user(
            username="teacher1@alpha", email="teacher1@alpha.edu",
            password="Password123!", school=cls.school_a,
            role=User.Role.STAFF, is_approved=True,
        )
        cls.teacher = cls.teacher_user.staff_profile
        cls.form_assign = FormAssignment.objects.create(
            school=cls.school_a, form=cls.form_a, teacher=cls.teacher,
            term=cls.term_a,
        )
        cls.session = ClassAttendanceSession.objects.create(
            school=cls.school_a, form_assignment=cls.form_assign,
            calendar_day=cls.day, term=cls.term_a,
        )
        StudentAttendanceRecord.objects.create(
            school=cls.school_a, session=cls.session, student=cls.student1,
            enrollment=cls.enroll1, attendance_status="PRESENT", is_current=True,
        )
        StudentAttendanceRecord.objects.create(
            school=cls.school_a, session=cls.session, student=cls.student2,
            enrollment=cls.enroll2, attendance_status="ABSENT", is_current=True,
        )

        # Second tenant for isolation checks.
        cls.school_b = School.objects.create(
            name="School Beta", subdomain="beta",
            results_withholding_threshold=Decimal("20.00"),
        )
        set_current_school_id(cls.school_b.id)
        cls.year_b = AcademicYear.objects.create(
            school=cls.school_b, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
        )
        cls.term_b = AcademicTerm.objects.create(
            school=cls.school_b, year=cls.year_b, term="FIRST_TERM",
            is_active=True, results_released=False,
            starts_on=timezone.now().date(),
        )
        cls.dept_b = Department.objects.create(school=cls.school_b, name="General B")
        cls.form_b = SchoolForm.objects.create(
            school=cls.school_b, name="Form 1", code="F1", department=cls.dept_b,
        )
        cls.subject_b = Subject.objects.create(school=cls.school_b, name="Science")
        cls.user_b = User.objects.create_user(
            username="student_b@beta", email="student_b@beta.edu",
            password="Password123!", school=cls.school_b,
            role=User.Role.STUDENT, is_approved=True,
        )
        cls.student_b = cls.user_b.student_profile
        cls.student_b.admission_number = "STU/B/001"
        cls.student_b.guardian_email = "guardian_b@example.com"
        cls.student_b.save()
        cls.enroll_b = StudentEnrollment.objects.create(
            school=cls.school_b, student=cls.student_b, academic_year=cls.year_b,
            form=cls.form_b, is_current=True,
        )
        cls.grade_b = GradeResult.objects.create(
            school=cls.school_b, student=cls.student_b, subject=cls.subject_b,
            term=cls.term_b, enrollment=cls.enroll_b,
            test_1=Decimal("9"), test_2=Decimal("9"), group_work=Decimal("9"),
            project_work=Decimal("9"), exam_score=Decimal("50"),
            entry_status=GradeResult.EntryStatus.FINALIZED,
        )
        cls.term_b.results_released = True
        cls.term_b.save()
        cls.term_b.refresh_from_db()

        # A School A parent whose email matches a School B ward.
        cls.cross_school_parent = User.objects.create_user(
            username="crossparent@alpha", email="guardian_b@example.com",
            password="Password123!", school=cls.school_a,
            role=User.Role.PARENT, is_approved=True,
        )
        # A non-student staff/admin account (bypasses the session permission,
        # so the view-level student guard is what must reject it).
        cls.admin_user = User.objects.create_user(
            username="admin@alpha", email="admin@alpha.edu",
            password="Password123!", school=cls.school_a,
            role=User.Role.ADMIN, is_approved=True, is_staff=True,
        )
        set_current_school_id(cls.school_a.id)

    def setUp(self):
        set_current_school_id(self.school_a.id)

    def tearDown(self):
        clear_current_school_id()
    # --- Student self-access ------------------------------------------------
    def _client(self, user, subdomain="alpha"):
        # Tenant context is resolved by middleware from the Host subdomain for
        # force-authenticated test clients, so it must match the user's school.
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults["HTTP_HOST"] = f"{subdomain}.testserver"
        return client

    def test_student_results_include_own_finalized_grade(self):
        resp = self._client(self.user1).get("/api/student/results/")
        self.assertEqual(resp.status_code, 200)
        subjects = [
            r["subject"]
            for y in resp.json()["years"]
            for t in y.get("terms", [])
            for r in t.get("results", [])
        ]
        self.assertIn("Mathematics", subjects)

    def test_student_results_exclude_unreleased_term(self):
        resp = self._client(self.user1).get("/api/student/results/")
        subjects = [
            r["subject"]
            for y in resp.json()["years"]
            for t in y.get("terms", [])
            for r in t.get("results", [])
        ]
        self.assertNotIn("English", subjects)

    def test_student_results_never_expose_other_student(self):
        """Student A's response contains only Student A's scores."""
        resp = self._client(self.user1).get("/api/student/results/")
        scores = [
            r["total"]
            for y in resp.json()["years"]
            for t in y.get("terms", [])
            for r in t.get("results", [])
        ]
        # Student 2 scored 30.0; Student 1 only has a finalized 60.0 subject.
        self.assertNotIn(30.0, scores)

    def test_dashboard_recent_grades_include_finalized(self):
        resp = self._client(self.user1).get("/api/dashboard/")
        self.assertEqual(resp.status_code, 200)
        subjects = [g["subject"] for g in resp.json()["recent_grades"]]
        self.assertIn("Mathematics", subjects)

    def test_attendance_endpoint_returns_only_own_records(self):
        resp = self._client(self.user1).get("/api/student/attendance/")
        self.assertEqual(resp.status_code, 200)
        records = resp.json()["attendance"]
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]["status"], "Present")

    # --- Tenant isolation ---------------------------------------------------
    def test_cross_tenant_results_isolated(self):
        """School B student only ever sees School B data via the results API."""
        set_current_school_id(self.school_b.id)
        resp = self._client(self.user_b, subdomain="beta").get("/api/student/results/")
        self.assertEqual(resp.status_code, 200)
        subjects = [
            r["subject"]
            for y in resp.json()["years"]
            for t in y.get("terms", [])
            for r in t.get("results", [])
        ]
        self.assertIn("Science", subjects)
        self.assertNotIn("Mathematics", subjects)

    def test_cross_tenant_profile_lookup_is_empty(self):
        """A School B context never resolves School A profiles."""
        set_current_school_id(self.school_b.id)
        self.assertFalse(
            StudentProfile.objects.filter(id=self.student1.id).exists()
        )

    # --- API error handling -------------------------------------------------
    def test_student_endpoints_never_500_for_non_student_role(self):
        client = self._client(self.cross_school_parent)
        for url in (
            "/api/student/attendance/",
            "/api/student/subjects/",
            "/api/student/results/",
            "/api/student/remarks/",
        ):
            resp = client.get(url)
            self.assertIn(
                resp.status_code, (403, 404),
                f"{url} returned {resp.status_code} for a non-student role: {getattr(resp, 'data', None)}",
            )

    def test_student_endpoints_return_404_for_admin_without_profile(self):
        """Admin bypasses the session permission, so the view guard must 404."""
        client = self._client(self.admin_user)
        for url in (
            "/api/student/attendance/",
            "/api/student/subjects/",
            "/api/student/results/",
            "/api/student/remarks/",
        ):
            resp = client.get(url)
            self.assertEqual(
                resp.status_code, 404,
                f"{url} returned {resp.status_code} for a non-student admin",
            )
@override_settings(
    ALLOWED_HOSTS=['*'],
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
)
class Step5ParentGuardianOwnershipTests(TestCase):
    """Parent/guardian ownership: own child ALLOW, others DENY, cross-school DENY."""

    @classmethod
    def setUpTestData(cls):
        cls.school = School.objects.create(name="Sunrise Academy", subdomain="sunrise")
        set_current_school_id(cls.school.id)
        cls.year = AcademicYear.objects.create(
            school=cls.school, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
        )
        cls.term = AcademicTerm.objects.create(
            school=cls.school, year=cls.year, term="FIRST_TERM",
            is_active=True, starts_on=timezone.now().date(),
        )

        def make_student(username, guardian_email):
            u = User.objects.create_user(
                username=username, email=f"{username}@sunrise.edu",
                password="Password123!", school=cls.school,
                role=User.Role.STUDENT, is_approved=True,
            )
            s = u.student_profile
            s.guardian_email = guardian_email
            s.save()
            return u, s

        cls.child1_user, cls.child1 = make_student("child1", "parent1@example.com")
        cls.child2_user, cls.child2 = make_student("child2", "parent2@example.com")

        cls.parent1 = User.objects.create_user(
            username="parent1", email="parent1@example.com",
            password="Password123!", school=cls.school,
            role=User.Role.PARENT, is_approved=True,
        )
        cls.parent2 = User.objects.create_user(
            username="parent2", email="parent2@example.com",
            password="Password123!", school=cls.school,
            role=User.Role.PARENT, is_approved=True,
        )

        # Another tenant with a ward sharing Parent 1's email address.
        cls.other_school = School.objects.create(name="Other School", subdomain="other")
        set_current_school_id(cls.other_school.id)
        cls.other_year = AcademicYear.objects.create(
            school=cls.other_school, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
        )
        other_user = User.objects.create_user(
            username="otherchild", email="other@other.edu",
            password="Password123!", school=cls.other_school,
            role=User.Role.STUDENT, is_approved=True,
        )
        cls.other_child = other_user.student_profile
        cls.other_child.guardian_email = "parent1@example.com"
        cls.other_child.save()
        set_current_school_id(cls.school.id)

    def setUp(self):
        set_current_school_id(self.school.id)

    def tearDown(self):
        clear_current_school_id()

    def _client(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        client.defaults["HTTP_HOST"] = "sunrise.testserver"
        return client

    URL = "/api/student/guardian-email/request-verification/"

    def test_parent_can_verify_own_child(self):
        resp = self._client(self.parent1).post(
            self.URL, {"student_id": self.child1.id}, format="json"
        )
        self.assertEqual(resp.status_code, 200)

    def test_parent_resolves_own_child_without_explicit_id(self):
        resp = self._client(self.parent1).post(self.URL, {}, format="json")
        self.assertEqual(resp.status_code, 200)

    def test_parent_cannot_verify_unrelated_child(self):
        resp = self._client(self.parent1).post(
            self.URL, {"student_id": self.child2.id}, format="json"
        )
        self.assertEqual(resp.status_code, 403)

    def test_parent_cannot_verify_ward_in_another_school(self):
        resp = self._client(self.parent1).post(
            self.URL, {"student_id": self.other_child.id}, format="json"
        )
        self.assertEqual(resp.status_code, 404)
@override_settings(ALLOWED_HOSTS=['*'])
class Step5PaymentAuthorizationTests(TestCase):
    """Student may only initialize payments for their own charges."""

    @classmethod
    def setUpTestData(cls):
        cls.school = School.objects.create(
            name="Pay School", subdomain="payschool",
            results_withholding_threshold=Decimal("20.00"),
        )
        set_current_school_id(cls.school.id)
        cls.year = AcademicYear.objects.create(
            school=cls.school, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
        )
        cls.term = AcademicTerm.objects.create(
            school=cls.school, year=cls.year, term="FIRST_TERM",
            is_active=True, starts_on=timezone.now().date(),
        )
        PaymentGateway.objects.create(
            school=cls.school, provider=PaymentGateway.Provider.PAYSTACK,
            is_active=True, is_default=True,
        )
        cls.fee = FeeCategory.objects.create(school=cls.school, name="Tuition")

        def make_student(username):
            u = User.objects.create_user(
                username=username, email=f"{username}@pay.edu",
                password="Password123!", school=cls.school,
                role=User.Role.STUDENT, is_approved=True,
            )
            return u, u.student_profile

        cls.user1, cls.student1 = make_student("payer1")
        cls.user2, cls.student2 = make_student("payer2")

        cls.charge1 = StudentCharge.objects.create(
            school=cls.school, student_profile=cls.student1.financial_profile,
            fee_category=cls.fee, academic_year=cls.year, term=cls.term,
            amount=Decimal("200.00"), status=StudentCharge.ChargeStatus.PENDING,
        )
        cls.charge2 = StudentCharge.objects.create(
            school=cls.school, student_profile=cls.student2.financial_profile,
            fee_category=cls.fee, academic_year=cls.year, term=cls.term,
            amount=Decimal("300.00"), status=StudentCharge.ChargeStatus.PENDING,
        )

    def setUp(self):
        set_current_school_id(self.school.id)

    def tearDown(self):
        clear_current_school_id()

    URL = "/api/finance/online-payments/init/"

    @patch("finance.gateway_engine.GatewayRouter.get_provider")
    def test_student_can_init_own_charge(self, mock_get_provider):
        provider = MagicMock()
        provider.initialize_payment.return_value = {
            "checkout_url": "https://checkout.example.com/x",
            "reference": "TX-OWN-1",
        }
        mock_get_provider.return_value = provider

        client = APIClient()
        client.force_authenticate(user=self.user1)
        client.defaults["HTTP_HOST"] = "payschool.testserver"
        resp = client.post(self.URL, {"charge_ids": [self.charge1.id]}, format="json")
        self.assertEqual(resp.status_code, 201)

    def test_student_cannot_init_other_student_charge(self):
        client = APIClient()
        client.force_authenticate(user=self.user1)
        client.defaults["HTTP_HOST"] = "payschool.testserver"
        resp = client.post(self.URL, {"charge_ids": [self.charge2.id]}, format="json")
        self.assertEqual(resp.status_code, 403)
@override_settings(ALLOWED_HOSTS=['*'])
class Step5EnrollmentCanonicalTests(TestCase):
    """Current placement resolves from StudentEnrollment; history is preserved."""

    @classmethod
    def setUpTestData(cls):
        cls.school = School.objects.create(name="Placement School", subdomain="placement")
        set_current_school_id(cls.school.id)
        cls.this_year = AcademicYear.objects.create(
            school=cls.school, year="2025/2026", is_active=True,
            starts_at=timezone.now().date(),
        )
        cls.prev_year = AcademicYear.objects.create(
            school=cls.school, year="2024/2025", is_active=False,
            starts_at=timezone.now().date() - datetime.timedelta(days=365),
        )
        cls.jhs1 = SchoolForm.objects.create(school=cls.school, name="JHS 1", code="J1")
        cls.jhs2 = SchoolForm.objects.create(school=cls.school, name="JHS 2", code="J2")

        cls.user = User.objects.create_user(
            username="moving@placement", email="moving@placement.edu",
            password="Password123!", school=cls.school,
            role=User.Role.STUDENT, is_approved=True,
        )
        cls.student = cls.user.student_profile
        cls.student.admission_number = "PL/S/001"
        cls.student.save()

        cls.historical = StudentEnrollment.objects.create(
            school=cls.school, student=cls.student, academic_year=cls.prev_year,
            form=cls.jhs1, is_current=False,
            status=StudentEnrollment.EnrollmentStatus.PROMOTED,
        )
        cls.current = StudentEnrollment.objects.create(
            school=cls.school, student=cls.student, academic_year=cls.this_year,
            form=cls.jhs2, is_current=True,
        )
        # Diverge the legacy cache to prove the enrollment is authoritative.
        StudentProfile.objects.filter(pk=cls.student.pk).update(form=cls.jhs1)

    def setUp(self):
        set_current_school_id(self.school.id)

    def tearDown(self):
        clear_current_school_id()

    def _client(self):
        client = APIClient()
        client.force_authenticate(user=self.user)
        client.defaults["HTTP_HOST"] = "placement.testserver"
        return client

    def test_profile_endpoint_uses_current_enrollment(self):
        client = self._client()
        resp = client.get("/api/profile/")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["current_enrollment"]["form"], "JHS 2")

    def test_historical_enrollment_context_preserved(self):
        client = self._client()
        resp = client.get("/api/profile/")
        forms = {row["form"] for row in resp.json()["enrollment_history"]}
        self.assertIn("JHS 1", forms)
        self.assertIn("JHS 2", forms)
        # The historical enrollment keeps its own form, not the current one.
        self.historical.refresh_from_db()
        self.assertEqual(self.historical.form_id, self.jhs1.id)

    def test_current_form_property_prefers_enrollment(self):
        self.assertEqual(self.student.current_form, self.jhs2)






