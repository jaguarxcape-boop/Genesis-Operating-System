import logging
from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from django.db import models

from finance.billing_models import StudentCharge
from finance.payment_models import StudentPayment, PaymentAllocation, PaymentReversalRequest
from finance.profile_models import StudentFinancialProfile, FinancialAuditLog
from finance.numbering import FinanceNumberingService, DocumentType

logger = logging.getLogger('genesis_os_audit')


class PaymentService:
    """
    Engine for handling student payments, allocation, and reversals.
    """

    @staticmethod
    @transaction.atomic
    def record_payment(school, student_profile_id, user, amount, payment_method, allocations, payment_reference="", notes=""):
        """
        Records a payment and allocates it across specified charges.
        allocations is a list of dicts: [{"charge_id": 1, "amount": 100.00}]
        
        Optimizations for Render Free:
        - Uses single database transaction.
        - Only fetches charges strictly necessary for the allocation.
        """
        from finance.cashier_engine import CashierService
        
        amount = Decimal(str(amount))
        if amount <= 0:
            return None, "Payment amount must be greater than zero."

        if not allocations:
            return None, "At least one allocation must be provided."

        from finance.settings_model import FinanceSettings
        finance_settings = FinanceSettings.get_for_school(school)

        active_session = None
        if finance_settings.enable_cashier_sessions:
            active_session = CashierService.get_active_session(school, user)
            if not active_session:
                return None, "You must have an open cashier session to record payments."

        try:
            student_financial_profile = StudentFinancialProfile.unfiltered_objects.select_for_update().get(
                school=school, 
                student_id=student_profile_id
            )
        except StudentFinancialProfile.DoesNotExist:
            return None, "Financial profile not found for this student."

        total_allocated = sum(Decimal(str(a["amount"])) for a in allocations)
        if total_allocated > amount:
            return None, "Total allocated amount cannot exceed the payment amount."

        charge_ids = [a["charge_id"] for a in allocations]
        charges = StudentCharge.unfiltered_objects.select_for_update().filter(
            school=school, 
            student_profile=student_financial_profile, 
            id__in=charge_ids
        )
        
        charge_map = {c.id: c for c in charges}

        allocations_to_create = []
        charges_to_update = []
        
        receipt_number = FinanceNumberingService.generate_number(school, DocumentType.RECEIPT)
        
        payment = StudentPayment.objects.create(
            school=school,
            student_profile=student_financial_profile,
            receipt_number=receipt_number,
            payment_reference=payment_reference,
            amount=amount,
            payment_method=payment_method,
            cashier_session=active_session,
            collected_by=user,
            notes=notes
        )

        for alloc in allocations:
            charge = charge_map.get(alloc["charge_id"])
            if not charge:
                return None, f"Charge ID {alloc['charge_id']} not found or does not belong to this student."
            
            alloc_amount = Decimal(str(alloc["amount"]))
            if alloc_amount <= 0:
                continue

            outstanding = charge.amount - charge.paid_amount - charge.adjusted_amount
            if alloc_amount > outstanding:
                return None, f"Cannot allocate {alloc_amount} to charge {charge.id}. Outstanding is {outstanding}."

            # Update charge
            charge.paid_amount += alloc_amount
            if (charge.amount - charge.paid_amount - charge.adjusted_amount) <= 0:
                charge.status = StudentCharge.ChargeStatus.PAID
            elif charge.paid_amount > 0 or charge.adjusted_amount > 0:
                charge.status = StudentCharge.ChargeStatus.PARTIALLY_PAID
            
            charges_to_update.append(charge)
            
            allocations_to_create.append(
                PaymentAllocation(
                    school=school,
                    payment=payment,
                    charge=charge,
                    amount_allocated=alloc_amount
                )
            )

        if allocations_to_create:
            PaymentAllocation.unfiltered_objects.bulk_create(allocations_to_create)

        if charges_to_update:
            StudentCharge.unfiltered_objects.bulk_update(charges_to_update, ["paid_amount", "status"])

        # Update profile balances
        prev_balance = student_financial_profile.outstanding_balance
        prev_credit = student_financial_profile.credit_balance
        
        # We simply recalculate the outstanding balance dynamically from the source of truth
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
        
        # If the payment amount was greater than the allocations, the rest is unallocated credit.
        unallocated = amount - total_allocated
        if unallocated > 0:
            student_financial_profile.credit_balance += unallocated

        student_financial_profile.save(update_fields=["outstanding_balance", "credit_balance"])

        # Log Audit
        FinancialAuditLog.objects.create(
            school=school,
            user=user,
            student_profile=student_financial_profile,
            action="Payment Recorded",
            previous_values={
                "outstanding_balance": str(prev_balance),
                "credit_balance": str(prev_credit)
            },
            new_values={
                "payment_id": payment.id,
                "receipt_number": payment.receipt_number,
                "amount": str(amount),
                "outstanding_balance": str(student_financial_profile.outstanding_balance),
                "credit_balance": str(student_financial_profile.credit_balance)
            }
        )

        logger.info(f"[PaymentService] Payment {payment.receipt_number} recorded for student {student_profile_id}.")

        from finance.cashbook_models import CashbookEntry, CashbookEntrySource
        from finance.bank_models import BankAccount
        
        # Get default bank account or first active
        bank_account = BankAccount.objects.filter(school=school, is_default_collection=True).first()
        if not bank_account:
            bank_account = BankAccount.objects.filter(school=school, status=BankAccount.Status.ACTIVE).first()
        
        if bank_account:
            bank_account.current_balance += amount
            bank_account.save(update_fields=['current_balance'])
            
            CashbookEntry.objects.create(
                school=school,
                date=timezone.now().date(),
                reference=payment.receipt_number,
                description=f"Fee collection from {student_financial_profile.student_id}",
                money_in=amount,
                money_out=Decimal('0.00'),
                running_balance=bank_account.current_balance,
                source=CashbookEntrySource.PAYMENT,
                bank_account=bank_account,
                user=user
            )

        return payment, None

    @staticmethod
    @transaction.atomic
    def request_reversal(school, payment_id, user, reason):
        """
        Initiates a reversal request for a payment.
        """
        try:
            payment = StudentPayment.unfiltered_objects.get(school=school, id=payment_id)
        except StudentPayment.DoesNotExist:
            return None, "Payment not found."

        if payment.status == StudentPayment.PaymentStatus.REVERSED:
            return None, "Payment is already reversed."

        if hasattr(payment, 'reversal_request') and payment.reversal_request.status == PaymentReversalRequest.ReversalStatus.PENDING:
            return None, "A reversal request is already pending for this payment."

        request = PaymentReversalRequest.objects.create(
            school=school,
            payment=payment,
            requested_by=user,
            reason=reason
        )

        FinancialAuditLog.objects.create(
            school=school,
            user=user,
            student_profile=payment.student_profile,
            action="Payment Reversal Requested",
            previous_values={},
            new_values={
                "payment_id": payment.id,
                "receipt_number": payment.receipt_number,
                "reason": reason
            }
        )

        return request, None

    @staticmethod
    @transaction.atomic
    def approve_reversal(school, request_id, user):
        """
        Approves a reversal request and rolls back balances and charges.
        """
        try:
            request = PaymentReversalRequest.unfiltered_objects.select_for_update().get(
                school=school, 
                id=request_id, 
                status=PaymentReversalRequest.ReversalStatus.PENDING
            )
        except PaymentReversalRequest.DoesNotExist:
            return None, "Reversal request not found or not in pending state."

        payment = request.payment
        if payment.status == StudentPayment.PaymentStatus.REVERSED:
            return None, "Payment is already reversed."

        student_profile = StudentFinancialProfile.unfiltered_objects.select_for_update().get(id=payment.student_profile_id)
        
        allocations = list(PaymentAllocation.unfiltered_objects.filter(payment=payment).select_related('charge'))
        
        charges_to_update = []
        total_allocated = Decimal('0.00')

        for alloc in allocations:
            charge = alloc.charge
            charge.paid_amount -= alloc.amount_allocated
            total_allocated += alloc.amount_allocated
            
            if charge.paid_amount <= 0:
                charge.paid_amount = Decimal('0.00')
                charge.status = StudentCharge.ChargeStatus.PENDING
            elif charge.paid_amount < charge.amount:
                charge.status = StudentCharge.ChargeStatus.PARTIALLY_PAID
            
            charges_to_update.append(charge)

        if charges_to_update:
            StudentCharge.unfiltered_objects.bulk_update(charges_to_update, ["paid_amount", "status"])

        # Reverse the balances
        prev_balance = student_profile.outstanding_balance
        prev_credit = student_profile.credit_balance

        # We simply recalculate the outstanding balance dynamically from the source of truth
        total_due = StudentCharge.unfiltered_objects.filter(
            student_profile=student_profile,
            status__in=[
                StudentCharge.ChargeStatus.PENDING,
                StudentCharge.ChargeStatus.PARTIALLY_PAID
            ]
        ).aggregate(
            total=models.Sum('amount') - models.Sum('paid_amount') - models.Sum('adjusted_amount')
        )['total'] or 0
        
        student_profile.outstanding_balance = Decimal(str(total_due)).quantize(Decimal('0.01'))
        
        unallocated = payment.amount - total_allocated
        if unallocated > 0:
            student_profile.credit_balance -= unallocated
            # Prevent negative credit
            if student_profile.credit_balance < 0:
                student_profile.credit_balance = Decimal('0.00')

        student_profile.save(update_fields=["outstanding_balance", "credit_balance"])

        # Mark payment as reversed
        payment.status = StudentPayment.PaymentStatus.REVERSED
        payment.save(update_fields=["status"])

        # Update request
        request.status = PaymentReversalRequest.ReversalStatus.APPROVED
        request.approved_by = user
        request.approved_at = timezone.now()
        request.save(update_fields=["status", "approved_by", "approved_at"])

        FinancialAuditLog.objects.create(
            school=school,
            user=user,
            student_profile=student_profile,
            action="Payment Reversal Approved",
            previous_values={
                "outstanding_balance": str(prev_balance),
                "credit_balance": str(prev_credit),
                "payment_status": StudentPayment.PaymentStatus.COMPLETED
            },
            new_values={
                "payment_id": payment.id,
                "receipt_number": payment.receipt_number,
                "outstanding_balance": str(student_profile.outstanding_balance),
                "credit_balance": str(student_profile.credit_balance),
                "payment_status": StudentPayment.PaymentStatus.REVERSED
            }
        )

        logger.info(f"[PaymentService] Reversal approved for payment {payment.receipt_number}.")
        
        from finance.cashbook_models import CashbookEntry, CashbookEntrySource
        from finance.bank_models import BankAccount
        
        # Reverse cashbook entry
        # Ideally we find the original cashbook entry's bank account, but we can just use the default
        bank_account = BankAccount.objects.filter(school=school, is_default_collection=True).first()
        if not bank_account:
            bank_account = BankAccount.objects.filter(school=school, status=BankAccount.Status.ACTIVE).first()
            
        if bank_account:
            bank_account.current_balance -= payment.amount
            bank_account.save(update_fields=['current_balance'])
            
            CashbookEntry.objects.create(
                school=school,
                date=timezone.now().date(),
                reference=f"REV-{payment.receipt_number}",
                description=f"Reversal of payment {payment.receipt_number}",
                money_in=Decimal('0.00'),
                money_out=payment.amount,
                running_balance=bank_account.current_balance,
                source=CashbookEntrySource.PAYMENT,
                bank_account=bank_account,
                user=user
            )

        return True, None
