from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone
from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from portal.models import SchoolForm, StudentProfile as PortalStudentProfile
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge
from finance.profile_models import StudentFinancialProfile
from finance.payment_models import StudentPayment, PaymentAllocation, PaymentReversalRequest
from finance.payment_engine import PaymentService
from finance.numbering import FinanceNumberingService, DocumentType

User = get_user_model()


class PaymentFoundationTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="Genesis Basic", subdomain="genesis", abbreviation="GEN")

        # Enable the cashier sessions feature flag (default is False) so the
        # module's feature-flag enforcement (S3) does not block these tests.
        from finance.settings_model import FinanceSettings
        _settings = FinanceSettings.get_for_school(self.school)
        _settings.enable_cashier_sessions = True
        _settings.save()
        
        self.admin = User.objects.create_user(
            username="admin@genesis",
            username_handle="admin@genesis", 
            email="admin@genesis.com", 
            password="testpass",
            role=User.Role.ADMIN
        )

        self.year = AcademicYear.objects.create(school=self.school, year="2026/2027", is_active=True, starts_at="2026-09-01", ended_at="2027-07-31")
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term='FIRST_TERM', is_active=True, starts_on="2026-09-01")
        self.form = SchoolForm.objects.create(school=self.school, name="Primary 4")
        
        self.category_tuition = FeeCategory.objects.create(school=self.school, name="Tuition")
        self.category_pta = FeeCategory.objects.create(school=self.school, name="PTA")

        self.portal_student = PortalStudentProfile.objects.create(
            school=self.school, user=self.admin, admission_number="GEN/S/2026/0001", form=self.form, is_active=True
        )
        
        self.fin_profile = StudentFinancialProfile.unfiltered_objects.get(
            school=self.school, student=self.portal_student
        )
        
        # Give student charges
        self.charge1 = StudentCharge.objects.create(
            school=self.school, student_profile=self.fin_profile, fee_category=self.category_tuition,
            academic_year=self.year, term=self.term, amount=Decimal('500.00'), paid_amount=Decimal('0.00')
        )
        self.charge2 = StudentCharge.objects.create(
            school=self.school, student_profile=self.fin_profile, fee_category=self.category_pta,
            academic_year=self.year, term=self.term, amount=Decimal('100.00'), paid_amount=Decimal('0.00')
        )

        self.fin_profile.outstanding_balance = Decimal('600.00')
        self.fin_profile.save()

        # Open a Cashier Session for the admin to record payments
        from finance.cashier_engine import CashierService
        CashierService.open_session(self.school, self.admin, Decimal('0.00'))

    def test_record_payment_success(self):
        """Test a successful full and partial allocation payment."""
        allocations = [
            {"charge_id": self.charge1.id, "amount": "500.00"},
            {"charge_id": self.charge2.id, "amount": "50.00"}
        ]
        
        # Execute service
        payment, error = PaymentService.record_payment(
            school=self.school,
            student_profile_id=self.portal_student.id,
            user=self.admin,
            amount=Decimal('550.00'),
            payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=allocations
        )
        
        self.assertIsNone(error)
        self.assertIsNotNone(payment)
        
        # Verify Payment and allocations created
        self.assertEqual(payment.amount, Decimal('550.00'))
        self.assertEqual(PaymentAllocation.unfiltered_objects.filter(payment=payment).count(), 2)
        
        # Verify Charges updated
        self.charge1.refresh_from_db()
        self.charge2.refresh_from_db()
        self.assertEqual(self.charge1.paid_amount, Decimal('500.00'))
        self.assertEqual(self.charge1.status, StudentCharge.ChargeStatus.PAID)
        self.assertEqual(self.charge2.paid_amount, Decimal('50.00'))
        self.assertEqual(self.charge2.status, StudentCharge.ChargeStatus.PARTIALLY_PAID)
        
        # Verify profile updated
        self.fin_profile.refresh_from_db()
        self.assertEqual(self.fin_profile.outstanding_balance, Decimal('50.00'))
        self.assertEqual(self.fin_profile.credit_balance, Decimal('0.00'))

    def test_record_payment_overpayment(self):
        """Test a payment that exceeds the allocation and generates credit."""
        allocations = [
            {"charge_id": self.charge2.id, "amount": "100.00"}
        ]
        
        payment, error = PaymentService.record_payment(
            school=self.school,
            student_profile_id=self.portal_student.id,
            user=self.admin,
            amount=Decimal('150.00'),
            payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=allocations
        )
        
        self.assertIsNone(error)
        
        self.fin_profile.refresh_from_db()
        # Outstanding drops by 100
        self.assertEqual(self.fin_profile.outstanding_balance, Decimal('500.00'))
        # Extra 50 becomes credit
        self.assertEqual(self.fin_profile.credit_balance, Decimal('50.00'))

    def test_payment_reversal_flow(self):
        """Test the reversal request and approval workflow."""
        allocations = [
            {"charge_id": self.charge2.id, "amount": "50.00"}
        ]
        payment, error = PaymentService.record_payment(
            school=self.school, student_profile_id=self.portal_student.id,
            user=self.admin, amount=Decimal('50.00'), payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=allocations
        )
        
        # Verify outstanding went down
        self.fin_profile.refresh_from_db()
        self.assertEqual(self.fin_profile.outstanding_balance, Decimal('550.00'))
        
        # Request reversal
        request, req_error = PaymentService.request_reversal(self.school, payment.id, self.admin, "Mistake")
        self.assertIsNone(req_error)
        self.assertEqual(request.status, PaymentReversalRequest.ReversalStatus.PENDING)
        
        # Approve reversal
        success, app_error = PaymentService.approve_reversal(self.school, request.id, self.admin)
        self.assertIsNone(app_error)
        
        # Verify balances rolled back
        self.fin_profile.refresh_from_db()
        self.assertEqual(self.fin_profile.outstanding_balance, Decimal('600.00'))
        
        # Verify charge rolled back
        self.charge2.refresh_from_db()
        self.assertEqual(self.charge2.paid_amount, Decimal('0.00'))
        self.assertEqual(self.charge2.status, StudentCharge.ChargeStatus.PENDING)
        
        # Verify payment status
        payment.refresh_from_db()
        self.assertEqual(payment.status, StudentPayment.PaymentStatus.REVERSED)
