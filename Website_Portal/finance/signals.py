from decimal import Decimal
import logging
from django.db import models
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.db import transaction

from students.models import StudentProfile
from finance.profile_models import StudentFinancialProfile, FinancialAuditLog
from finance.billing_models import StudentCharge
from finance.payment_models import StudentPayment
from finance.numbering import FinanceNumberingService, DocumentType

logger = logging.getLogger("finance")


def recalculate_student_balance(student_financial_profile):
    """
    Recalculates and persists the denormalized outstanding balance for a student
    across all academic years and terms (incorporating all cross-term arrears).
    """
    if not student_financial_profile:
        return
    try:
        total = StudentCharge.objects.filter(
            student_profile=student_financial_profile,
            status__in=[
                StudentCharge.ChargeStatus.PENDING,
                StudentCharge.ChargeStatus.PARTIALLY_PAID,
            ]
        ).aggregate(
            total=models.Sum('amount') - models.Sum('paid_amount') - models.Sum('adjusted_amount')
        )['total'] or Decimal('0.00')
        new_balance = max(Decimal('0.00'), Decimal(str(total)).quantize(Decimal('0.01')))
        if student_financial_profile.outstanding_balance != new_balance:
            student_financial_profile.outstanding_balance = new_balance
            student_financial_profile.save(update_fields=['outstanding_balance'])
    except Exception as e:
        logger.error(f"[Finance Signals] Balance sync failed for profile {student_financial_profile.id}: {e}")


@receiver(post_save, sender=StudentCharge)
@receiver(post_delete, sender=StudentCharge)
def on_student_charge_change(sender, instance, **kwargs):
    if instance.student_profile_id:
        recalculate_student_balance(instance.student_profile)


@receiver(post_save, sender=StudentPayment)
@receiver(post_delete, sender=StudentPayment)
def on_student_payment_change(sender, instance, **kwargs):
    if instance.student_profile_id:
        recalculate_student_balance(instance.student_profile)


@receiver(post_save, sender=StudentProfile)
def create_student_financial_profile(sender, instance, created, **kwargs):
    """
    Listens for new StudentProfile creations and automatically sets up their
    Financial Profile and Account Number.
    """
    if not created or getattr(instance, '_skip_signals', False):
        return

    # Must have an active school context
    school = getattr(instance, 'school', None)
    if not school:
        logger.warning(f"[Finance Signals] StudentProfile {instance.id} created without a school. Skipping financial profile creation.")
        return

    # Use transaction.on_commit to ensure the profile is created only after the StudentProfile is fully committed
    # OR we can just run it inline, but wrapping in an atomic block ensures safety.
    def _create_profile():
        with transaction.atomic():
            # Generate the unique account number
            account_number = FinanceNumberingService.generate_number(
                school=school,
                document_type=DocumentType.ACCOUNT
            )

            # Create the profile
            financial_profile = StudentFinancialProfile.objects.create(
                school=school,
                student=instance,
                account_number=account_number,
                account_status=StudentFinancialProfile.AccountStatus.ACTIVE,
                outstanding_balance=0.00,
                credit_balance=0.00,
                financial_hold=False
            )

            # Record Audit Log
            FinancialAuditLog.objects.create(
                school=school,
                user=None,  # System action
                student_profile=financial_profile,
                action="Automatic Financial Profile Creation",
                previous_values={},
                new_values={
                    "account_number": account_number,
                    "account_status": financial_profile.account_status,
                }
            )

            logger.info(f"[Finance Signals] Created StudentFinancialProfile {account_number} for student {instance.id}")

    # It's safer to execute this synchronously in the current transaction 
    # so that the financial profile exists immediately for the API.
    try:
        _create_profile()
    except Exception as e:
        logger.error(f"[Finance Signals] Failed to create financial profile for student {instance.id}: {e}")
