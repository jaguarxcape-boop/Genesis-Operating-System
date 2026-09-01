import logging
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.db import transaction

from students.models import StudentProfile
from finance.profile_models import StudentFinancialProfile, FinancialAuditLog
from finance.numbering import FinanceNumberingService, DocumentType

logger = logging.getLogger("finance")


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
