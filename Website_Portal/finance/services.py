from django.db import transaction
from django.utils import timezone
from .models import StudentLedgerAccount, Transaction, AcademicYear, AcademicTerm

class FinancialRolloverManager:
    """
    Handles the movement of student debts and credits between academic sessions.
    """

    @staticmethod
    @transaction.atomic
    def carry_forward_balances(school, target_year, performed_by):
        """
        Calculates all outstanding balances and carries them forward as starting 
        transactions in the new academic year.
        """
        if target_year.year_status != 'ACTIVE':
            return False, "Target year must be active to carry forward balances."

        # Get the first term of the new year
        target_term = AcademicTerm.objects.filter(year=target_year, term='FIRST_TERM').first()
        if not target_term:
            return False, "First term of the new year must be configured before rollover."

        ledgers = StudentLedgerAccount.objects.filter(school=school)
        processed_count = 0

        for ledger in ledgers:
            current_balance = ledger.balance
            
            if current_balance == 0:
                continue
            
            # Create a "Carried Forward" transaction
            # If balance is negative (-200), it's a DEBT (INVOICE type)
            # If balance is positive (50), it's a CREDIT (PAYMENT type)
            
            description = f"Balance Carried Forward from previous session ({current_balance} GH₵)"
            
            # We don't actually CHANGE the ledger balance (it's cumulative), 
            # but we create an audit transaction to mark the transition in the new term.
            Transaction.objects.create(
                school=school,
                ledger=ledger,
                amount=abs(current_balance),
                transaction_type=Transaction.TransactionType.INVOICE if current_balance < 0 else Transaction.TransactionType.PAYMENT,
                description=description,
                term=target_term,
                recorded_by=performed_by,
                status=Transaction.TransactionStatus.SUCCESS
            )
            processed_count += 1

        return True, f"Successfully carried forward {processed_count} balances to {target_year.year}."
