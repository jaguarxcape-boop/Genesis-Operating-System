import logging
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from django.db import models

from finance.billing_models import StudentCharge, FeeCategory
from finance.adjustment_models import FinancialAdjustment, AdjustmentApplication
from finance.profile_models import StudentFinancialProfile, FinancialAuditLog
from finance.numbering import FinanceNumberingService, DocumentType

logger = logging.getLogger('genesis_os_audit')

class AdjustmentService:
    """
    Engine for handling financial adjustments (scholarships, discounts, waivers).
    """

    @staticmethod
    @transaction.atomic
    def request_adjustment(school, student_profile_id, user, adjustment_type, reason, amount=None, percentage=None, eligible_categories=None):
        """
        Creates a new draft or pending approval adjustment.
        """
        if adjustment_type == 'FEE_WAIVER':
            adjustment_type = FinancialAdjustment.AdjustmentType.WAIVER

        try:
            profile = StudentFinancialProfile.unfiltered_objects.get(school=school, account_number=student_profile_id)
        except StudentFinancialProfile.DoesNotExist:
            profile = StudentFinancialProfile.unfiltered_objects.filter(
                models.Q(account_number=student_profile_id) |
                models.Q(student__admission_number=student_profile_id),
                school=school
            ).first()
            if not profile:
                return None, f"Student financial profile '{student_profile_id}' not found."

        adj_number = FinanceNumberingService.generate_number(school, DocumentType.ADJUSTMENT)

        adjustment = FinancialAdjustment.objects.create(
            school=school,
            adjustment_number=adj_number,
            student_profile=profile,
            adjustment_type=adjustment_type,
            amount=amount or 0,
            percentage=percentage,
            reason=reason,
            status=FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL,
            requested_by=user
        )

        if eligible_categories:
            adjustment.eligible_fee_categories.set(eligible_categories)

        FinancialAuditLog.objects.create(
            school=school,
            student_profile=profile,
            user=user,
            action=f"ADJUSTMENT_REQUESTED",
            new_values={"details": f"Adjustment {adj_number} requested for {adjustment_type}."}
        )

        return adjustment, None

    @staticmethod
    @transaction.atomic
    def approve_and_apply_adjustment(school, adjustment_id, approver):
        """
        Approves and immediately applies an adjustment to eligible charges.
        """
        try:
            adjustment = FinancialAdjustment.unfiltered_objects.select_for_update().get(
                id=adjustment_id, school=school
            )
        except FinancialAdjustment.DoesNotExist:
            return None, "Adjustment not found."

        if adjustment.status != FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL:
            return None, f"Cannot approve adjustment in {adjustment.status} status."

        # Bypass tenant manager for M2M by querying the through model directly
        eligible_category_ids = list(adjustment.eligible_fee_categories.through.objects.filter(
            financialadjustment_id=adjustment.id
        ).values_list('feecategory_id', flat=True))
        
        charges_query = StudentCharge.unfiltered_objects.select_for_update().filter(
            school=school,
            student_profile=adjustment.student_profile,
            status__in=[StudentCharge.ChargeStatus.PENDING, StudentCharge.ChargeStatus.PARTIALLY_PAID]
        ).order_by('charge_date') # Oldest first

        if eligible_category_ids:
            charges_query = charges_query.filter(fee_category_id__in=eligible_category_ids)
        
        charges = list(charges_query)
        if not charges:
            # If no charges to apply to, we could still approve it for future, but MVP we'll just mark it APPLIED with 0 impact.
            pass

        remaining_fixed_amount = Decimal(str(adjustment.amount)) if adjustment.amount else Decimal('0.00')
        is_percentage = bool(
            adjustment.adjustment_type == FinancialAdjustment.AdjustmentType.PERCENTAGE or
            (adjustment.percentage and adjustment.percentage > 0 and (not adjustment.amount or adjustment.amount == 0))
        )

        applications = []
        for charge in charges:
            outstanding = charge.outstanding_balance
            if outstanding <= 0:
                continue
                
            apply_amount = Decimal('0.00')

            if is_percentage:
                # Percentage is applied to the original full amount of the charge
                pct = Decimal(str(adjustment.percentage)) / Decimal('100.00')
                apply_amount = charge.amount * pct
                # Cap the application to the outstanding balance to prevent negative balances
                if apply_amount > outstanding:
                    apply_amount = outstanding
            else:
                if remaining_fixed_amount <= 0:
                    break
                apply_amount = remaining_fixed_amount if remaining_fixed_amount <= outstanding else outstanding
                remaining_fixed_amount -= apply_amount

            if apply_amount > 0:
                charge.adjusted_amount += apply_amount
                # Calculate status manually to avoid extra save() from update_status()
                if (charge.amount - charge.paid_amount - charge.adjusted_amount) <= 0:
                    charge.status = StudentCharge.ChargeStatus.PAID
                elif charge.paid_amount > 0 or charge.adjusted_amount > 0:
                    charge.status = StudentCharge.ChargeStatus.PARTIALLY_PAID
                else:
                    charge.status = StudentCharge.ChargeStatus.PENDING
                charge.save(update_fields=['adjusted_amount', 'status'])
                
                applications.append(
                    AdjustmentApplication(
                        school=school,
                        adjustment=adjustment,
                        charge=charge,
                        amount_applied=apply_amount
                    )
                )

        if applications:
            AdjustmentApplication.objects.bulk_create(applications)
            
            student_financial_profile = charges[0].student_profile
            # Recalculate from source of truth to avoid race conditions
            total_due = StudentCharge.unfiltered_objects.filter(
                student_profile=student_financial_profile,
                status__in=[
                    StudentCharge.ChargeStatus.PENDING,
                    StudentCharge.ChargeStatus.PARTIALLY_PAID
                ]
            ).aggregate(
                total=models.Sum('amount') - models.Sum('paid_amount') - models.Sum('adjusted_amount')
            )['total'] or 0
            
            student_financial_profile.outstanding_balance = Decimal(str(total_due)).quantize(Decimal('0.01'))
            student_financial_profile.save(update_fields=['outstanding_balance'])

        adjustment.status = FinancialAdjustment.AdjustmentStatus.APPLIED
        adjustment.approved_by = approver
        adjustment.save(update_fields=['status', 'approved_by'])

        FinancialAuditLog.objects.create(
            school=school,
            student_profile=adjustment.student_profile,
            user=approver,
            action=f"ADJUSTMENT_APPROVED_APPLIED",
            new_values={"details": f"Adjustment {adjustment.adjustment_number} approved and applied."}
        )
        

        return adjustment, None

    @staticmethod
    @transaction.atomic
    def reject_adjustment(school, adjustment_id, approver, notes=""):
        try:
            adjustment = FinancialAdjustment.unfiltered_objects.select_for_update().get(
                id=adjustment_id, school=school
            )
        except FinancialAdjustment.DoesNotExist:
            return None, "Adjustment not found."

        if adjustment.status != FinancialAdjustment.AdjustmentStatus.PENDING_APPROVAL:
            return None, "Only pending adjustments can be rejected."

        adjustment.status = FinancialAdjustment.AdjustmentStatus.REJECTED
        adjustment.approved_by = approver
        adjustment.save(update_fields=['status', 'approved_by'])

        FinancialAuditLog.objects.create(
            school=school,
            student_profile=adjustment.student_profile,
            user=approver,
            action=f"ADJUSTMENT_REJECTED",
            new_values={"details": f"Adjustment {adjustment.adjustment_number} rejected. Notes: {notes}"}
        )
        return adjustment, None
