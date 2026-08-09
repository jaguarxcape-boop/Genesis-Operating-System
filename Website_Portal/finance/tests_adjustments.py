from decimal import Decimal
from django.test import TestCase
from django.contrib.auth import get_user_model

from accounts.models import School
from academics.models import AcademicYear, AcademicTerm
from finance.billing_models import FeeCategory, StudentCharge
from finance.profile_models import StudentFinancialProfile
from finance.adjustment_models import FinancialAdjustment, AdjustmentApplication
from finance.adjustment_engine import AdjustmentService

User = get_user_model()

class FinancialAdjustmentTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="Test School", abbreviation="TST")
        self.user = User.objects.create_user(
            username="admin@tst",
            username_handle="admin@tst",
            password="password",
            school=self.school,
            role=User.Role.ADMIN
        )
        self.year = AcademicYear.objects.create(school=self.school, year="2025/2026", is_active=True)
        self.term = AcademicTerm.objects.create(school=self.school, year=self.year, term="FIRST_TERM", is_active=True)

        self.student = User.objects.create_user(
            username="student1",
            username_handle="student1@tst",
            password="password",
            school=self.school,
            role=User.Role.STUDENT
        )
        self.student_profile = self.student.student_profile
        self.student_profile.admission_number = "TST-S-2601"
        self.student_profile.date_of_birth = "2010-01-01"
        self.student_profile.save()
        
        self.fin_profile = StudentFinancialProfile.unfiltered_objects.get(student=self.student_profile)
        
        self.tuition_cat = FeeCategory.objects.create(school=self.school, name="Tuition")
        self.transport_cat = FeeCategory.objects.create(school=self.school, name="Transport")

        # Two charges for the student
        self.charge1 = StudentCharge.objects.create(
            school=self.school,
            student_profile=self.fin_profile,
            fee_category=self.tuition_cat,
            academic_year=self.year,
            term=self.term,
            amount=Decimal('500.00')
        )
        self.charge2 = StudentCharge.objects.create(
            school=self.school,
            student_profile=self.fin_profile,
            fee_category=self.transport_cat,
            academic_year=self.year,
            term=self.term,
            amount=Decimal('200.00')
        )

    def test_request_fixed_adjustment(self):
        adj, error = AdjustmentService.request_adjustment(
            school=self.school,
            student_profile_id=self.fin_profile.account_number,
            user=self.user,
            adjustment_type=FinancialAdjustment.AdjustmentType.SCHOLARSHIP,
            reason="Merit Scholarship",
            amount=Decimal('250.00'),
            eligible_categories=[self.tuition_cat]
        )
        self.assertIsNone(error)
        self.assertIsNotNone(adj)
        self.assertEqual(adj.status, FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL)
        eligible_ids = adj.eligible_fee_categories.through.objects.filter(financialadjustment_id=adj.id).values_list('feecategory_id', flat=True)
        self.assertIn(self.tuition_cat.id, eligible_ids)

    def test_approve_and_apply_fixed_adjustment(self):
        adj, _ = AdjustmentService.request_adjustment(
            school=self.school,
            student_profile_id=self.fin_profile.account_number,
            user=self.user,
            adjustment_type=FinancialAdjustment.AdjustmentType.FIXED_AMOUNT,
            reason="General Discount",
            amount=Decimal('600.00')
        )
        
        approved_adj, error = AdjustmentService.approve_and_apply_adjustment(
            school=self.school,
            adjustment_id=adj.id,
            approver=self.user
        )
        
        self.assertIsNone(error)
        self.assertEqual(approved_adj.status, FinancialAdjustment.AdjustmentStatus.APPLIED)

        self.charge1.refresh_from_db()
        self.charge2.refresh_from_db()

        # Outstanding is 500 + 200 = 700. Discount is 600.
        # It applies to older charges first. They have same timestamp but let's assume it exhausts on charge1 then moves to charge2
        total_adjusted = self.charge1.adjusted_amount + self.charge2.adjusted_amount
        self.assertEqual(total_adjusted, Decimal('600.00'))
        
        if self.charge1.adjusted_amount == Decimal('500.00'):
            self.assertEqual(self.charge1.status, StudentCharge.ChargeStatus.PAID)
            self.assertEqual(self.charge2.adjusted_amount, Decimal('100.00'))
            self.assertEqual(self.charge2.status, StudentCharge.ChargeStatus.PARTIALLY_PAID)

    def test_approve_and_apply_percentage_adjustment(self):
        adj, _ = AdjustmentService.request_adjustment(
            school=self.school,
            student_profile_id=self.fin_profile.account_number,
            user=self.user,
            adjustment_type=FinancialAdjustment.AdjustmentType.PERCENTAGE,
            reason="Staff Ward Discount",
            percentage=Decimal('50.00')
        )

        approved_adj, error = AdjustmentService.approve_and_apply_adjustment(
            school=self.school,
            adjustment_id=adj.id,
            approver=self.user
        )
        
        self.assertIsNone(error)
        
        self.charge1.refresh_from_db()
        self.charge2.refresh_from_db()

        # 50% of 500 = 250
        # 50% of 200 = 100
        self.assertEqual(self.charge1.adjusted_amount, Decimal('250.00'))
        self.assertEqual(self.charge2.adjusted_amount, Decimal('100.00'))
        self.assertEqual(self.charge1.outstanding_balance, Decimal('250.00'))
        self.assertEqual(self.charge2.outstanding_balance, Decimal('100.00'))
