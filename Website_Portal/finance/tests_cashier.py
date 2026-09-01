import uuid
from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model
from django.utils import timezone

from accounts.models import School
from students.models import StudentProfile
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge
from finance.profile_models import StudentFinancialProfile
from finance.payment_models import StudentPayment
from finance.cashier_models import CashierSession
from finance.cashier_engine import CashierService
from finance.payment_engine import PaymentService
from finance.numbering import FinanceNumberingService

User = get_user_model()


class CashierSessionTests(TestCase):
    def setUp(self):
        # 1. Setup Tenant (School)
        self.school = School.objects.create(name="Genesis Base School", abbreviation="GEN")

        # Enable the cashier sessions feature flag (default is False) so the
        # module's feature-flag enforcement (S3) does not block these tests.
        from finance.settings_model import FinanceSettings
        _settings = FinanceSettings.get_for_school(self.school)
        _settings.enable_cashier_sessions = True
        _settings.save()
        
        # 2. Setup Cashier
        self.cashier = User.objects.create_user(
            username="bursar",
            username_handle="bursar@gen.genesisos.com", 
            password="password",
            email="bursar@test.com",
            school=self.school,
            role=User.Role.STAFF
        )
        
        self.supervisor = User.objects.create_user(
            username="admin",
            username_handle="admin@gen.genesisos.com", 
            password="password",
            email="admin@test.com",
            school=self.school,
            role=User.Role.ADMIN
        )

        # 3. Setup Student and Charge
        self.student = User.objects.create_user(
            username="student1",
            username_handle="student1@gen.genesisos.com",
            password="password",
            email="student1@test.com",
            school=self.school,
            role=User.Role.STUDENT
        )
        self.student_profile = self.student.student_profile
        self.student_profile.admission_number = "GEN/S/2026/0001"
        self.student_profile.date_of_birth = "2010-01-01"
        self.student_profile.save()
        self.fin_profile = StudentFinancialProfile.unfiltered_objects.get(student=self.student_profile)
        
        from academics.models import AcademicYear, AcademicTerm
        self.year = AcademicYear.objects.create(school=self.school, year="2026/2027", is_active=True, starts_at="2026-09-01", ended_at="2027-07-31")
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term='FIRST_TERM', is_active=True, starts_on="2026-09-01")
        
        self.category = FeeCategory.objects.create(school=self.school, name="Tuition")
        
        self.charge = StudentCharge.objects.create(
            school=self.school,
            student_profile=self.fin_profile,
            fee_category=self.category,
            academic_year=self.year,
            term=self.term,
            amount=Decimal('500.00')
        )
        self.fin_profile.outstanding_balance = Decimal('500.00')
        self.fin_profile.save()

    def test_open_single_session_allowed(self):
        session, error = CashierService.open_session(self.school, self.cashier, Decimal('50.00'))
        self.assertIsNotNone(session)
        self.assertIsNone(error)
        self.assertEqual(session.status, CashierSession.SessionStatus.OPEN)
        self.assertEqual(session.opening_float, Decimal('50.00'))

    def test_prevent_multiple_open_sessions(self):
        CashierService.open_session(self.school, self.cashier, Decimal('50.00'))
        session2, error = CashierService.open_session(self.school, self.cashier, Decimal('100.00'))
        self.assertIsNone(session2)
        self.assertEqual(error, "You already have an open cashier session.")

    def test_payment_linked_to_session(self):
        session, _ = CashierService.open_session(self.school, self.cashier, Decimal('0.00'))
        
        payment, _ = PaymentService.record_payment(
            school=self.school,
            user=self.cashier,
            student_profile_id=self.student_profile.id,
            amount=Decimal('200.00'),
            payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=[{"charge_id": self.charge.id, "amount": Decimal('200.00')}]
        )
        
        self.assertIsNotNone(payment)
        self.assertEqual(payment.cashier_session, session)

    def test_payment_rejected_without_session(self):
        payment, error = PaymentService.record_payment(
            school=self.school,
            user=self.cashier,
            student_profile_id=self.student_profile.id,
            amount=Decimal('200.00'),
            payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=[{"charge_id": self.charge.id, "amount": Decimal('200.00')}]
        )
        self.assertIsNone(payment)
        self.assertEqual(error, "You must have an open cashier session to record payments.")

    def test_session_summary_and_close_balanced(self):
        session, _ = CashierService.open_session(self.school, self.cashier, Decimal('50.00'))
        
        PaymentService.record_payment(
            school=self.school,
            user=self.cashier,
            student_profile_id=self.student_profile.id,
            amount=Decimal('200.00'),
            payment_method=StudentPayment.PaymentMethod.CASH,
            allocations=[{"charge_id": self.charge.id, "amount": Decimal('200.00')}]
        )
        
        summary, _ = CashierService.get_session_summary(self.school, session.id)
        self.assertEqual(summary['total_cash_collected'], Decimal('200.00'))
        self.assertEqual(summary['expected_cash'], Decimal('250.00'))
        
        closed_session, error = CashierService.close_session(
            school=self.school,
            session_id=session.id,
            user=self.cashier,
            actual_cash=Decimal('250.00'),
            notes="All good"
        )
        
        self.assertEqual(closed_session.status, CashierSession.SessionStatus.BALANCED)
        self.assertEqual(closed_session.cash_variance, Decimal('0.00'))

    def test_close_with_discrepancy_and_review(self):
        session, _ = CashierService.open_session(self.school, self.cashier, Decimal('50.00'))
        
        closed_session, _ = CashierService.close_session(
            school=self.school,
            session_id=session.id,
            user=self.cashier,
            actual_cash=Decimal('40.00'),
            notes="Short"
        )
        
        self.assertEqual(closed_session.status, CashierSession.SessionStatus.DISCREPANCY)
        self.assertEqual(closed_session.cash_variance, Decimal('-10.00'))
        
        reviewed, error = CashierService.review_session(
            school=self.school,
            session_id=session.id,
            reviewer=self.supervisor,
            resolution_notes="Approved shortage"
        )
        self.assertEqual(reviewed.status, CashierSession.SessionStatus.REVIEWED)
        self.assertEqual(reviewed.review_notes, "Approved shortage")

    def test_feature_flag_disabled_blocks_open_session(self):
        """S3: When enable_cashier_sessions is False, session opening is blocked."""
        from finance.settings_model import FinanceSettings
        settings = FinanceSettings.get_for_school(self.school)
        settings.enable_cashier_sessions = False
        settings.save()

        session, error = CashierService.open_session(self.school, self.cashier, Decimal('50.00'))
        self.assertIsNone(session)
        self.assertIn("not enabled", error.lower())

    def test_cross_school_same_session_number_allowed(self):
        """B1: Two schools sharing an abbreviation can both open #0001 sessions."""
        # Second school with the SAME abbreviation (only subdomain must be unique).
        school2 = School.objects.create(
            name="Adom Academy", subdomain="adom", abbreviation="GEN"
        )
        from finance.settings_model import FinanceSettings
        s2_settings = FinanceSettings.get_for_school(school2)
        s2_settings.enable_cashier_sessions = True
        s2_settings.save()

        cashier2 = User.objects.create_user(
            username="bursar2",
            username_handle="bursar2@adom.genesisos.com",
            password="password",
            email="bursar2@test.com",
            school=school2,
            role=User.Role.STAFF
        )

        # Both schools should be able to open their FIRST session (#0001 each).
        session1, err1 = CashierService.open_session(self.school, self.cashier, Decimal('0.00'))
        session2, err2 = CashierService.open_session(school2, cashier2, Decimal('0.00'))

        self.assertIsNone(err1, f"school1 open failed: {err1}")
        self.assertIsNone(err2, f"school2 open failed: {err2}")
        self.assertEqual(session1.session_number, session2.session_number)
        self.assertNotEqual(session1.school_id, session2.school_id)

    def test_summary_buckets_bank_draft_and_online(self):
        """B4/B5: Bank Draft lands in the bank bucket; Online is a display-only
        bucket and must NOT affect expected_cash/cash_variance."""
        session, _ = CashierService.open_session(self.school, self.cashier, Decimal('50.00'))

        from finance.payment_engine import PaymentService
        # Bank Draft payment
        PaymentService.record_payment(
            school=self.school,
            user=self.cashier,
            student_profile_id=self.student_profile.id,
            amount=Decimal('100.00'),
            payment_method=StudentPayment.PaymentMethod.BANK_DRAFT,
            allocations=[{"charge_id": self.charge.id, "amount": Decimal('100.00')}]
        )
        # Online payment (display-only, NOT in the till)
        PaymentService.record_payment(
            school=self.school,
            user=self.cashier,
            student_profile_id=self.student_profile.id,
            amount=Decimal('80.00'),
            payment_method=StudentPayment.PaymentMethod.ONLINE,
            allocations=[{"charge_id": self.charge.id, "amount": Decimal('80.00')}]
        )

        summary, _ = CashierService.get_session_summary(self.school, session.id)

        # Bank Draft counted under bank
        self.assertEqual(summary['total_bank_collected'], Decimal('100.00'))
        # Online surfaced in its own display bucket
        self.assertEqual(summary['total_online_collected'], Decimal('80.00'))
        # Buckets sum to the grand total
        total_parts = (
            summary['total_cash_collected']
            + summary['total_momo_collected']
            + summary['total_bank_collected']
            + summary['total_online_collected']
        )
        self.assertEqual(total_parts, summary['total_collected'])
        # Online must NOT affect expected cash (still just float + cash)
        self.assertEqual(summary['expected_cash'], Decimal('50.00'))
