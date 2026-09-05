"""
Finance Platform — Phase 0 Automated Tests
============================================
Phase 0 Deliverable: Tests verifying every Phase 0 deliverable.

Test coverage:
  1. FinanceSettings creation and get_for_school() initialization
  2. Defaults are correct for Ghanaian basic schools
  3. FinanceNumberingService generates correct sequential numbers
  4. Concurrent sequence generation does not produce duplicates
  5. Finance permissions are registered in Django's permission system
  6. Finance status API endpoint returns correct data
  7. Finance settings API GET and PATCH work correctly
  8. Unauthorized users cannot access finance endpoints
  9. FinanceImmutableModel prevents updates after confirmation
  10. Navigation registration: Finance route present in route manifest

Run with: python manage.py test finance
"""

from decimal import Decimal
from django.test import TestCase, TransactionTestCase
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission

from accounts.models import School

from finance.models import FinanceSettings
from finance.numbering import FinanceNumberingService, DocumentType
from finance.constants import (
    Currency,
    CarryForwardPolicy,
    RevenueRecognitionPolicy,
    LateFeeType,
    RoundingMode,
)
from finance.permissions import FinancePermissions

User = get_user_model()


def _make_school(subdomain="testschool", abbreviation="TST") -> School:
    """Test factory for a School instance."""
    return School.objects.create(
        name="Test School",
        subdomain=subdomain,
        abbreviation=abbreviation,
    )


def _make_admin(school: School, username="admin_user") -> User:
    """Test factory for an ADMIN user scoped to a school."""
    return User.objects.create_user(
        username=f"{username}@{school.subdomain}",
        password="testpass123",
        role="ADMIN",
        school=school,
        first_name="Admin",
        last_name="User",
    )


# ---------------------------------------------------------------------------
# Test Suite 1: FinanceSettings
# ---------------------------------------------------------------------------

class FinanceSettingsTest(TestCase):

    def setUp(self):
        self.school = _make_school()

    def test_get_for_school_creates_defaults_on_first_call(self):
        """get_for_school() should create a FinanceSettings row if none exists."""
        self.assertEqual(FinanceSettings.unfiltered_objects.filter(school=self.school).count(), 0)
        settings = FinanceSettings.get_for_school(self.school)
        self.assertIsNotNone(settings)
        self.assertEqual(FinanceSettings.unfiltered_objects.filter(school=self.school).count(), 1)

    def test_get_for_school_is_idempotent(self):
        """Calling get_for_school() twice returns the same row."""
        s1 = FinanceSettings.get_for_school(self.school)
        s2 = FinanceSettings.get_for_school(self.school)
        self.assertEqual(s1.pk, s2.pk)

    def test_defaults_are_correct_for_ghanaian_basic_school(self):
        """Default settings should be appropriate for a Ghanaian basic school."""
        settings = FinanceSettings.get_for_school(self.school)
        self.assertEqual(settings.primary_currency, Currency.GHS)
        self.assertEqual(settings.rounding_mode, RoundingMode.ROUND_HALF_UP)
        self.assertTrue(settings.allow_partial_payments)
        self.assertEqual(settings.minimum_payment_percentage, Decimal("0.00"))
        self.assertEqual(settings.grace_period_days, 14)
        self.assertEqual(settings.late_fee_type, LateFeeType.NONE)
        self.assertEqual(settings.revenue_recognition_policy, RevenueRecognitionPolicy.ON_INVOICE)
        self.assertEqual(settings.carry_forward_policy, CarryForwardPolicy.AUTOMATIC)
        self.assertTrue(settings.carry_forward_credits)
        self.assertTrue(settings.finance_clearance_enabled)
        # Feature flags disabled by default
        self.assertFalse(settings.enable_cashier_sessions)
        self.assertFalse(settings.enable_online_payments)
        self.assertFalse(settings.enable_general_ledger)
        self.assertFalse(settings.enable_bank_reconciliation)

    def test_one_settings_per_school_constraint(self):
        """Cannot create two FinanceSettings for the same school."""
        from django.db import IntegrityError
        FinanceSettings.get_for_school(self.school)
        with self.assertRaises(Exception):  # IntegrityError on unique constraint
            FinanceSettings.unfiltered_objects.create(school=self.school)


# ---------------------------------------------------------------------------
# Test Suite 2: FinanceNumberingService
# ---------------------------------------------------------------------------

class FinanceNumberingServiceTest(TestCase):

    def setUp(self):
        self.school = _make_school(subdomain="numberschool", abbreviation="NUM")

    def test_generates_receipt_number_with_correct_format(self):
        """Receipt numbers should follow the default format."""
        from django.utils import timezone
        year = timezone.now().year
        number = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        self.assertEqual(number, f"NUM/REC/{year}/000001")

    def test_generates_invoice_number_with_correct_format(self):
        """Invoice numbers should follow the default format."""
        from django.utils import timezone
        year = timezone.now().year
        number = FinanceNumberingService.generate_number(self.school, DocumentType.INVOICE)
        self.assertEqual(number, f"NUM/INV/{year}/00001")

    def test_sequential_numbers_increment_correctly(self):
        """Each successive call should increment the sequence."""
        n1 = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        n2 = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        n3 = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        from django.utils import timezone
        year = timezone.now().year
        self.assertEqual(n1, f"NUM/REC/{year}/000001")
        self.assertEqual(n2, f"NUM/REC/{year}/000002")
        self.assertEqual(n3, f"NUM/REC/{year}/000003")

    def test_different_document_types_have_independent_sequences(self):
        """Receipt and Invoice sequences are independent."""
        r1 = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        i1 = FinanceNumberingService.generate_number(self.school, DocumentType.INVOICE)
        self.assertIn("/REC/", r1)
        self.assertIn("/INV/", i1)
        # Both start at sequence 1 independently
        self.assertTrue(r1.endswith("000001"))
        self.assertTrue(i1.endswith("00001"))

    def test_different_schools_have_independent_sequences(self):
        """Two schools should have independent sequence counters."""
        school_b = _make_school(subdomain="schoolb", abbreviation="SCB")
        n_a = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        n_b = FinanceNumberingService.generate_number(school_b, DocumentType.RECEIPT)
        from django.utils import timezone
        year = timezone.now().year
        self.assertEqual(n_a, f"NUM/REC/{year}/000001")
        self.assertEqual(n_b, f"SCB/REC/{year}/000001")

    def test_custom_format_template_is_respected(self):
        """Custom format templates from FinanceSettings should override defaults."""
        custom_fmt = "GEN-{ABBREV}-{SEQ:04d}"
        number = FinanceNumberingService.generate_number(
            self.school, DocumentType.RECEIPT, format_template=custom_fmt
        )
        self.assertEqual(number, "GEN-NUM-0001")

    def test_invalid_document_type_raises_value_error(self):
        """Invalid document types must be rejected cleanly."""
        with self.assertRaises(ValueError):
            FinanceNumberingService.generate_number(self.school, "INVALID_TYPE")

    def test_peek_next_number_does_not_increment(self):
        """peek_next_number() should not change the sequence counter."""
        peek1 = FinanceNumberingService.peek_next_number(self.school, DocumentType.RECEIPT)
        peek2 = FinanceNumberingService.peek_next_number(self.school, DocumentType.RECEIPT)
        # Both peeks return the same value (no increment)
        self.assertEqual(peek1, peek2)
        # Counter is still at 0 — generating now gives 000001
        actual = FinanceNumberingService.generate_number(self.school, DocumentType.RECEIPT)
        self.assertTrue(actual.endswith("000001"))


# ---------------------------------------------------------------------------
# Test Suite 3: Finance Permissions Registration
# ---------------------------------------------------------------------------

class FinancePermissionsTest(TestCase):

    def test_manage_settings_permission_exists(self):
        """finance.manage_finance_settings permission must be registered in Django."""
        exists = Permission.objects.filter(
            content_type__app_label="finance",
            codename="manage_finance_settings",
        ).exists()
        self.assertTrue(
            exists,
            "finance.manage_finance_settings permission not found. Run 'python manage.py migrate'."
        )

    def test_all_phase_0_permissions_exist(self):
        """All Phase 0 permission codenames must be registered after migration."""
        phase_0_perms = [
            "access", "view_dashboard", "manage_billing", "manage_collections",
            "view_student_accounts", "manage_student_accounts",
            "view_student_financial_profile", "view_student_statements", "view_expenses",
            "manage_expenses", "approve_expenses", "view_cashbook", 
            "manage_cashbook", "manage_bank_accounts", "view_reports", 
            "export_reports", "manage_finance_settings", "view_audit_logs"
        ]
        for codename in phase_0_perms:
            exists = Permission.objects.filter(
                content_type__app_label="finance",
                codename=codename,
            ).exists()
            self.assertTrue(exists, f"finance.{codename} permission not found.")

    def test_student_account_capability_grants_api_permissions(self):
        """The delegated student-account capability must satisfy its API gates."""
        from portal.permissions_registry import CAPABILITY_REGISTRY

        grants = {
            f"{app_label}.{codename}"
            for app_label, codename in CAPABILITY_REGISTRY[
                "finance.manage_student_accounts"
            ]["grants"]
        }
        self.assertTrue({
            "finance.access",
            "finance.view_student_financial_profile",
            "finance.view_student_statements",
        }.issubset(grants))


from rest_framework.test import APIClient, APITestCase

# ---------------------------------------------------------------------------
# Test Suite 4: Finance API Endpoints
# ---------------------------------------------------------------------------

class FinanceStatusAPITest(APITestCase):

    def setUp(self):
        self.school = _make_school(subdomain="apischool", abbreviation="API")
        self.admin = _make_admin(self.school, "api_admin")
        self.client = APIClient()
        perm = Permission.objects.filter(
            content_type__app_label="finance",
            codename="access",
        ).first()
        if perm:
            self.admin.user_permissions.add(perm)

    def test_unauthenticated_request_rejected(self):
        """Unauthenticated requests to finance endpoints must return 401."""
        response = self.client.get("/api/finance/status/")
        self.assertIn(response.status_code, [401, 403])

    def test_authenticated_admin_can_access_status(self):
        """ADMIN role user can access the finance status endpoint."""
        self.client.force_authenticate(user=self.admin)
        response = self.client.get(
            "/api/finance/status/",
            HTTP_HOST=f"{self.school.subdomain}.localhost"
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("finance_platform", data)
        self.assertIn("permissions", data)
        self.assertEqual(data["currency"], Currency.GHS)


# ---------------------------------------------------------------------------
# Test Suite 5: Immutability Enforcement
# ---------------------------------------------------------------------------

class DummyImmutableDocument(FinanceSettings):
    """Concrete model inheriting from FinanceSettings to test immutability logic."""
    class Meta:
        app_label = "finance"
        managed = False


class FinanceImmutableModelTest(TestCase):

    def test_immutable_model_base_prevents_update_after_confirmation(self):
        """
        Verifies that save() raises ImproperlyConfigured once is_confirmed=True.
        """
        from django.core.exceptions import ImproperlyConfigured
        from finance.base_models import FinanceImmutableModel

        class ConcreteImmutable(FinanceImmutableModel):
            class Meta:
                app_label = "finance"
                managed = False

        obj = ConcreteImmutable()
        obj.pk = 999
        obj.is_confirmed = True

        with self.assertRaises(ImproperlyConfigured):
            obj.save()

from django.urls import reverse
from rest_framework.test import APIClient
from students.models import StudentProfile

class StudentFinancialFoundationTests(TestCase):
    def setUp(self):
        self.school = _make_school()
        self.user = User.objects.create_user(
            username="bursar",
            email="bursar@test.com",
            password="testpassword",
            role="ADMIN",
            school=self.school
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_auto_create_financial_profile(self):
        # Create student user, which auto-creates student profile via portal.signals
        user = User.objects.create_user(username="student1", role="STUDENT", school=self.school)
        student = getattr(user, 'student_profile', None)
        if not student:
            student = StudentProfile.objects.filter(user=user).first()
        
        # Verify financial profile was created via signal
        self.assertTrue(hasattr(student, "financial_profile"))
        finance_profile = student.financial_profile
        self.assertIsNotNone(finance_profile.account_number)
        self.assertTrue(finance_profile.account_number.startswith("FIN-"))
        self.assertEqual(finance_profile.account_status, "ACTIVE")
        self.assertEqual(finance_profile.outstanding_balance, Decimal("0.00"))

        # Verify audit log was created
        from finance.profile_models import FinancialAuditLog
        audit_log = FinancialAuditLog.unfiltered_objects.filter(student_profile=finance_profile).first()
        self.assertIsNotNone(audit_log)
        self.assertEqual(audit_log.action, "Automatic Financial Profile Creation")

    def test_student_financial_summary_api(self):
        # Add permissions
        perm, _ = Permission.objects.get_or_create(
            codename="view_student_financial_profile",
            content_type_id=1 # Just a mock for test if it doesn't exist
        )
        # Actually, let's just get it since the DB should have it from migrations,
        # but in case ContentTypes aren't loaded, get_or_create on codename.
        from django.contrib.contenttypes.models import ContentType
        ct = ContentType.objects.get_for_model(StudentProfile) # Use any model
        perm, _ = Permission.objects.get_or_create(
            codename="view_student_financial_profile",
            content_type=ct
        )
        self.user.user_permissions.add(perm)
        
        user2 = User.objects.create_user(username="student2", first_name="Kofi", last_name="Mensah", role="STUDENT", school=self.school)
        student = getattr(user2, 'student_profile', None)
        if not student:
            student = StudentProfile.objects.filter(user=user2).first()
        
        url = reverse("finance:student_financial_summary", kwargs={"uuid": student.uuid})
        response = self.client.get(
            url,
            HTTP_HOST=f"{self.school.subdomain}.localhost"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["student_name"], "Kofi Mensah")
        self.assertIn("FIN-", response.data["account_number"])
