import uuid
from decimal import Decimal
from unittest.mock import patch, MagicMock

from django.test import TestCase, override_settings
from django.utils import timezone
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient
from rest_framework import status

from accounts.models import School, User
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Department
from students.models import StudentProfile, DisciplinaryIncident, ConductTransaction, DisciplinaryAppealTask
from finance.gateway_models import PaymentGateway, PaymentTransaction
from finance.billing_models import StudentCharge, FeeCategory
from finance.profile_models import StudentFinancialProfile
from portal.tenant_context import set_current_school_id, clear_current_school_id


@override_settings(ALLOWED_HOSTS=['*'])
class Step3SecurityRemediationTests(TestCase):
    """
    Comprehensive regression tests for Step 3 Security & Access-Control Remediation:
    - V4: Disciplinary appeals authorization, status checks, and URL handling
    - V5: Guardian email verification & OTP parent-student ownership authorization
    - V10: Online payment initialization caller ownership and capability authorization
    """

    def setUp(self):
        # 1. Tenant School A
        self.school_a = School.objects.create(
            name="School Alpha",
            subdomain="alpha",
            results_withholding_threshold=Decimal("20.00")
        )
        set_current_school_id(self.school_a.id)

        # 2. Academic structure for School A
        self.year_a = AcademicYear.objects.create(
            school=self.school_a,
            year="2025/2026",
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=364),
            is_active=True
        )
        self.term_a = AcademicTerm.objects.create(
            school=self.school_a,
            year=self.year_a,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            starts_on=timezone.now().date(),
            ends_on=timezone.now().date() + timezone.timedelta(days=90),
            is_active=True
        )
        self.dept_a = Department.objects.create(school=self.school_a, name="General")
        self.form_a = SchoolForm.objects.create(school=self.school_a, name="Form 1", code="F1", department=self.dept_a)

        # 3. Users in School A
        # Admin
        self.admin_user = User.objects.create_user(
            username="admin@alpha",
            email="admin@alpha.edu",
            password="Password123!",
            school=self.school_a,
            role=User.Role.ADMIN,
            is_approved=True
        )
        # Teacher (unprivileged)
        self.teacher_user = User.objects.create_user(
            username="teacher@alpha",
            email="teacher@alpha.edu",
            password="Password123!",
            school=self.school_a,
            role=User.Role.STAFF,
            is_approved=True
        )
        # Staff with manage_collections
        self.collections_staff = User.objects.create_user(
            username="cashier@alpha",
            email="cashier@alpha.edu",
            password="Password123!",
            school=self.school_a,
            role=User.Role.STAFF,
            is_approved=True
        )
        perm = Permission.objects.filter(codename="manage_collections").first()
        if perm:
            self.collections_staff.user_permissions.add(perm)

        # Student 1
        self.student_user_1 = User.objects.create_user(
            username="student1@alpha",
            email="student1@alpha.edu",
            password="Password123!",
            school=self.school_a,
            role=User.Role.STUDENT,
            is_approved=True
        )
        self.student_profile_1 = self.student_user_1.student_profile
        self.student_profile_1.admission_number = "STU/A/001"
        self.student_profile_1.guardian_name = "Kofi Mensah"
        self.student_profile_1.guardian_email = "kofi.mensah@example.com"
        self.student_profile_1.save()

        # Student 2
        self.student_user_2 = User.objects.create_user(
            username="student2@alpha",
            email="student2@alpha.edu",
            password="Password123!",
            school=self.school_a,
            role=User.Role.STUDENT,
            is_approved=True
        )
        self.student_profile_2 = self.student_user_2.student_profile
        self.student_profile_2.admission_number = "STU/A/002"
        self.student_profile_2.guardian_name = "Akua Osei"
        self.student_profile_2.guardian_email = "akua.osei@example.com"
        self.student_profile_2.save()

        # Parent 1 (linked to Student 1 via guardian_email)
        self.parent_user_1 = User.objects.create_user(
            username="parent1@alpha",
            email="kofi.mensah@example.com",
            password="Password123!",
            school=self.school_a,
            role=User.Role.PARENT,
            is_approved=True
        )

        # Parent 2 (linked to Student 2 via guardian_email)
        self.parent_user_2 = User.objects.create_user(
            username="parent2@alpha",
            email="akua.osei@example.com",
            password="Password123!",
            school=self.school_a,
            role=User.Role.PARENT,
            is_approved=True
        )

        # 4. Disciplinary Incidents for School A
        self.incident_1_resolved = DisciplinaryIncident.objects.create(
            school=self.school_a,
            student=self.student_profile_1,
            term=self.term_a,
            form=self.form_a,
            title="Lateness",
            description="Arrived 20 minutes late to assembly",
            status=DisciplinaryIncident.Status.RESOLVED,
            reported_by=self.admin_user
        )
        self.incident_1_investigating = DisciplinaryIncident.objects.create(
            school=self.school_a,
            student=self.student_profile_1,
            term=self.term_a,
            form=self.form_a,
            title="Uniform Infraction",
            description="Wrong shoes worn",
            status=DisciplinaryIncident.Status.UNDER_INVESTIGATION,
            reported_by=self.admin_user
        )
        self.incident_2_resolved = DisciplinaryIncident.objects.create(
            school=self.school_a,
            student=self.student_profile_2,
            term=self.term_a,
            form=self.form_a,
            title="Class Disturbance",
            description="Talking during test",
            status=DisciplinaryIncident.Status.RESOLVED,
            reported_by=self.admin_user
        )

        # 5. Finance Setup for School A
        self.gateway_a = PaymentGateway.objects.create(
            school=self.school_a,
            provider=PaymentGateway.Provider.PAYSTACK,
            is_active=True,
            is_default=True
        )
        self.fee_cat_a = FeeCategory.objects.create(
            school=self.school_a,
            name="Tuition"
        )
        self.fin_profile_1 = self.student_profile_1.financial_profile
        self.fin_profile_2 = self.student_profile_2.financial_profile
        self.charge_1 = StudentCharge.objects.create(
            school=self.school_a,
            student_profile=self.fin_profile_1,
            fee_category=self.fee_cat_a,
            academic_year=self.year_a,
            term=self.term_a,
            amount=Decimal("200.00"),
            status=StudentCharge.ChargeStatus.PENDING
        )
        self.charge_2 = StudentCharge.objects.create(
            school=self.school_a,
            student_profile=self.fin_profile_2,
            fee_category=self.fee_cat_a,
            academic_year=self.year_a,
            term=self.term_a,
            amount=Decimal("300.00"),
            status=StudentCharge.ChargeStatus.PENDING
        )

        # 6. Tenant School B (Cross-Tenant)
        self.school_b = School.objects.create(
            name="School Beta",
            subdomain="beta",
            results_withholding_threshold=Decimal("20.00")
        )
        set_current_school_id(self.school_b.id)
        self.year_b = AcademicYear.objects.create(
            school=self.school_b,
            year="2025/2026",
            starts_at=timezone.now().date(),
            ended_at=timezone.now().date() + timezone.timedelta(days=364),
            is_active=True
        )
        self.term_b = AcademicTerm.objects.create(
            school=self.school_b,
            year=self.year_b,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
            starts_on=timezone.now().date(),
            ends_on=timezone.now().date() + timezone.timedelta(days=90),
            is_active=True
        )
        self.dept_b = Department.objects.create(school=self.school_b, name="General B")
        self.form_b = SchoolForm.objects.create(school=self.school_b, name="Form 1", code="F1", department=self.dept_b)
        self.student_user_b = User.objects.create_user(
            username="student_b@beta",
            email="student_b@beta.edu",
            password="Password123!",
            school=self.school_b,
            role=User.Role.STUDENT,
            is_approved=True
        )
        self.student_profile_b = self.student_user_b.student_profile
        self.student_profile_b.admission_number = "STU/B/001"
        self.student_profile_b.guardian_name = "Kofi Boateng"
        self.student_profile_b.guardian_email = "boateng@example.com"
        self.student_profile_b.save()
        self.incident_b = DisciplinaryIncident.objects.create(
            school=self.school_b,
            student=self.student_profile_b,
            term=self.term_b,
            form=self.form_b,
            title="School B Incident",
            description="Beta incident",
            status=DisciplinaryIncident.Status.RESOLVED,
            reported_by=self.student_user_b
        )
        self.fee_cat_b = FeeCategory.objects.create(school=self.school_b, name="Tuition B")
        self.fin_profile_b = self.student_profile_b.financial_profile
        self.charge_b = StudentCharge.objects.create(
            school=self.school_b,
            student_profile=self.fin_profile_b,
            fee_category=self.fee_cat_b,
            academic_year=self.year_b,
            term=self.term_b,
            amount=Decimal("150.00"),
            status=StudentCharge.ChargeStatus.PENDING
        )

        set_current_school_id(self.school_a.id)
        self.client = APIClient()
        self.client.defaults['HTTP_HOST'] = f"{self.school_a.subdomain}.testserver"

    def tearDown(self):
        clear_current_school_id()

    # =========================================================================
    # V4: Disciplinary Appeals Tests
    # =========================================================================

    def test_v4_student_can_appeal_own_resolved_incident(self):
        """A student should successfully submit an appeal for their own resolved incident."""
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "I had a valid medical reason for lateness."})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.incident_1_resolved.refresh_from_db()
        self.assertEqual(self.incident_1_resolved.status, DisciplinaryIncident.Status.APPEALED)
        self.assertTrue(hasattr(self.incident_1_resolved, 'appeal_task'))
        self.assertEqual(self.incident_1_resolved.appeal_task.status, DisciplinaryAppealTask.Status.PENDING)

    def test_v4_student_cannot_appeal_other_student_incident(self):
        """A student attempting to appeal another student's incident must receive 403 Forbidden."""
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_2_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Trying to appeal someone else's incident."})

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Permission denied", response.data.get("detail", ""))

    def test_v4_student_cannot_appeal_non_resolved_incident(self):
        """An incident that is still UNDER_INVESTIGATION cannot be appealed (HTTP 400)."""
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_1_investigating.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Premature appeal."})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Only resolved incidents can be appealed", response.data.get("detail", ""))

    def test_v4_student_cannot_appeal_already_appealed_incident(self):
        """An incident that is already in APPEALED status cannot be appealed again (HTTP 400)."""
        # First appeal
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        res1 = self.client.post(url, {"appeal_reason": "First appeal reason."})
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        # Second appeal attempt
        res2 = self.client.post(url, {"appeal_reason": "Second appeal attempt."})
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("already been submitted", res2.data.get("detail", ""))

    def test_v4_appeal_requires_non_empty_reason(self):
        """Submitting an appeal with empty or whitespace reason must be rejected with HTTP 400."""
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "   "})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Please provide a reason", response.data.get("detail", ""))

    def test_v4_parent_can_appeal_linked_ward_incident(self):
        """A parent whose email matches the student's guardian_email can appeal the ward's incident."""
        self.client.force_authenticate(user=self.parent_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Parent contesting lateness due to family emergency."})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.incident_1_resolved.refresh_from_db()
        self.assertEqual(self.incident_1_resolved.status, DisciplinaryIncident.Status.APPEALED)

    def test_v4_parent_cannot_appeal_unlinked_student_incident(self):
        """A parent cannot appeal an incident for a student that is not their child (HTTP 403)."""
        self.client.force_authenticate(user=self.parent_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_2_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Parent trying to appeal another child's record."})

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("Permission denied", response.data.get("detail", ""))

    def test_v4_unprivileged_teacher_cannot_appeal(self):
        """A teacher without manage_discipline permission cannot appeal an incident (HTTP 403)."""
        self.client.force_authenticate(user=self.teacher_user)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Teacher contesting incident."})

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_v4_admin_can_appeal_incident(self):
        """An administrator can appeal an incident (HTTP 201)."""
        self.client.force_authenticate(user=self.admin_user)
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Administrative appeal override."})

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_v4_cross_tenant_incident_lookup_denied(self):
        """Looking up or appealing an incident from another tenant school returns 404."""
        self.client.force_authenticate(user=self.student_user_1)
        url = f"/api/admin/students/disciplinary/{self.incident_b.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Cross-tenant probe."})

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_v4_unauthenticated_request_denied(self):
        """Unauthenticated requests to the appeal endpoint return 401."""
        url = f"/api/admin/students/disciplinary/{self.incident_1_resolved.id}/appeal/"
        response = self.client.post(url, {"appeal_reason": "Anonymous appeal."})

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    # =========================================================================
    # V5: Guardian Verification Ownership Tests
    # =========================================================================

    def test_v5_student_can_request_and_verify_own_guardian_email(self):
        """A student can initiate guardian verification and verify OTP for their own profile."""
        self.client.force_authenticate(user=self.student_user_1)

        # 1. Request verification
        req_url = "/api/student/guardian-email/request-verification/"
        res_req = self.client.post(req_url, {})
        self.assertEqual(res_req.status_code, status.HTTP_200_OK)

        self.student_profile_1.refresh_from_db()
        otp = self.student_profile_1.guardian_email_otp
        self.assertTrue(bool(otp))

        # 2. Verify OTP
        verify_url = "/api/student/guardian-email/verify-otp/"
        res_ver = self.client.post(verify_url, {"code": otp})
        self.assertEqual(res_ver.status_code, status.HTTP_200_OK)

        self.student_profile_1.refresh_from_db()
        self.assertTrue(self.student_profile_1.is_guardian_email_verified)

    def test_v5_parent_can_request_and_verify_linked_ward(self):
        """A parent can specify their own ward's student_id to request and verify."""
        self.client.force_authenticate(user=self.parent_user_1)

        # 1. Request with student_id of linked ward
        req_url = "/api/student/guardian-email/request-verification/"
        res_req = self.client.post(req_url, {"student_id": self.student_profile_1.id})
        self.assertEqual(res_req.status_code, status.HTTP_200_OK)

        self.student_profile_1.refresh_from_db()
        otp = self.student_profile_1.guardian_email_otp
        self.assertTrue(bool(otp))

        # 2. Verify OTP with student_id of linked ward
        verify_url = "/api/student/guardian-email/verify-otp/"
        res_ver = self.client.post(verify_url, {"student_id": self.student_profile_1.id, "code": otp})
        self.assertEqual(res_ver.status_code, status.HTTP_200_OK)

        self.student_profile_1.refresh_from_db()
        self.assertTrue(self.student_profile_1.is_guardian_email_verified)

    def test_v5_parent_cannot_target_unlinked_student_in_same_school(self):
        """A parent specifying an unlinked student's ID must be denied with HTTP 403."""
        self.client.force_authenticate(user=self.parent_user_1)

        # Parent 1 tries to target Student 2
        req_url = "/api/student/guardian-email/request-verification/"
        res_req = self.client.post(req_url, {"student_id": self.student_profile_2.id})
        self.assertEqual(res_req.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("not authorized", res_req.data.get("detail", ""))

        # Parent 1 tries to verify OTP for Student 2
        verify_url = "/api/student/guardian-email/verify-otp/"
        res_ver = self.client.post(verify_url, {"student_id": self.student_profile_2.id, "code": "123456"})
        self.assertEqual(res_ver.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("not authorized", res_ver.data.get("detail", ""))

    def test_v5_parent_targeting_cross_tenant_student_returns_404(self):
        """A parent specifying a student ID from another school receives HTTP 404 (tenant isolation)."""
        self.client.force_authenticate(user=self.parent_user_1)
        req_url = "/api/student/guardian-email/request-verification/"
        res_req = self.client.post(req_url, {"student_id": self.student_profile_b.id})

        self.assertEqual(res_req.status_code, status.HTTP_404_NOT_FOUND)

    def test_v5_parent_targeting_nonexistent_student_returns_404(self):
        """A parent specifying a non-existent student ID receives HTTP 404."""
        self.client.force_authenticate(user=self.parent_user_1)
        req_url = "/api/student/guardian-email/request-verification/"
        res_req = self.client.post(req_url, {"student_id": 99999})

        self.assertEqual(res_req.status_code, status.HTTP_404_NOT_FOUND)

    def test_v5_student_payload_cannot_override_identity(self):
        """If a student includes student_id for another student, it is ignored and uses own profile."""
        self.client.force_authenticate(user=self.student_user_1)
        req_url = "/api/student/guardian-email/request-verification/"
        # Student 1 includes Student 2's ID
        res_req = self.client.post(req_url, {"student_id": self.student_profile_2.id})
        self.assertEqual(res_req.status_code, status.HTTP_200_OK)

        # Check that OTP was generated for Student 1, NOT Student 2
        self.student_profile_1.refresh_from_db()
        self.student_profile_2.refresh_from_db()
        self.assertTrue(bool(self.student_profile_1.guardian_email_otp))
        self.assertIsNone(self.student_profile_2.guardian_email_otp)

    # =========================================================================
    # V10: Online Payment Initialization Ownership Tests
    # =========================================================================

    @patch("finance.gateway_engine.GatewayRouter.get_provider")
    def test_v10_student_can_init_own_charges(self, mock_get_provider):
        """A student can initialize payment for their own charge (HTTP 201)."""
        mock_provider = MagicMock()
        mock_provider.initialize_payment.return_value = {
            "checkout_url": "https://checkout.paystack.com/test",
            "reference": "TX-12345"
        }
        mock_get_provider.return_value = mock_provider

        self.client.force_authenticate(user=self.student_user_1)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_1.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data.get("reference"), "TX-12345")

    def test_v10_student_cannot_init_other_student_charges(self):
        """A student cannot initialize payment for another student's charge (HTTP 403)."""
        self.client.force_authenticate(user=self.student_user_1)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_2.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("own charges", response.data.get("detail", ""))

    @patch("finance.gateway_engine.GatewayRouter.get_provider")
    def test_v10_parent_can_init_linked_ward_charges(self, mock_get_provider):
        """A parent can initialize payment for their linked child's charges (HTTP 201)."""
        mock_provider = MagicMock()
        mock_provider.initialize_payment.return_value = {
            "checkout_url": "https://checkout.paystack.com/test",
            "reference": "TX-PARENT-1"
        }
        mock_get_provider.return_value = mock_provider

        self.client.force_authenticate(user=self.parent_user_1)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_1.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_v10_parent_cannot_init_unlinked_student_charges(self):
        """A parent cannot initialize payment for an unlinked student's charges (HTTP 403)."""
        self.client.force_authenticate(user=self.parent_user_1)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_2.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("linked ward", response.data.get("detail", ""))

    @patch("finance.gateway_engine.GatewayRouter.get_provider")
    def test_v10_admin_can_init_any_student_charges_in_school(self, mock_get_provider):
        """An admin can initialize payments for students in their school (HTTP 201)."""
        mock_provider = MagicMock()
        mock_provider.initialize_payment.return_value = {
            "checkout_url": "https://checkout.paystack.com/test",
            "reference": "TX-ADMIN-1"
        }
        mock_get_provider.return_value = mock_provider

        self.client.force_authenticate(user=self.admin_user)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_1.id, self.charge_2.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_v10_unprivileged_teacher_cannot_init_charges(self):
        """A teacher without manage_collections cannot initialize charges (HTTP 403)."""
        self.client.force_authenticate(user=self.teacher_user)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_1.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("permission", response.data.get("detail", "").lower())

    def test_v10_cross_tenant_charge_id_denied(self):
        """Supplying a charge from a different tenant school returns HTTP 400."""
        self.client.force_authenticate(user=self.student_user_1)
        url = "/api/finance/online-payments/init/"
        response = self.client.post(url, {"charge_ids": [self.charge_b.id]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
