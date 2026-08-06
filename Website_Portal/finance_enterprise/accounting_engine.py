import logging
from django.db import transaction
from django.core.exceptions import ValidationError
from django.utils import timezone
from decimal import Decimal
from django.db.models import Sum

from finance_enterprise.accounting_models import JournalEntry, JournalEntryStatus, AccountingPeriodStatus

logger = logging.getLogger("finance")

class JournalPostingService:
    """
    Handles the validation and posting of Journal Entries.
    """

    @classmethod
    @transaction.atomic
    def post_journal(cls, journal_entry_id, posted_by_user):
        """
        Validates and posts a DRAFT journal entry.
        Raises ValidationError if validation fails.
        """
        try:
            # Lock the journal entry row to prevent concurrent posting
            journal = JournalEntry.unfiltered_objects.select_for_update().get(id=journal_entry_id)
        except JournalEntry.DoesNotExist:
            raise ValidationError("Journal entry not found.")

        # 1. Status Validation
        if journal.status != JournalEntryStatus.DRAFT:
            raise ValidationError(f"Only DRAFT journals can be posted. Current status: {journal.status}")

        # 2. Period Validation
        if journal.period.status != AccountingPeriodStatus.OPEN:
            raise ValidationError(f"Cannot post to a {journal.period.status} accounting period.")
            
        if not (journal.period.start_date <= journal.date <= journal.period.end_date):
            raise ValidationError("Journal date does not fall within the accounting period dates.")

        # 3. Double-Entry Validation
        lines = journal.lines.all()
        if not lines.exists():
            raise ValidationError("Journal entry must have at least one line to post.")

        total_debits = lines.aggregate(Sum('debit'))['debit__sum'] or Decimal('0.00')
        total_credits = lines.aggregate(Sum('credit'))['credit__sum'] or Decimal('0.00')

        if total_debits != total_credits:
            raise ValidationError(f"Journal does not balance. Total Debits ({total_debits}) != Total Credits ({total_credits}).")

        if total_debits <= 0:
            raise ValidationError("Journal entry must have a positive value.")

        # 4. Execute Posting
        journal.status = JournalEntryStatus.POSTED
        journal.posted_by = posted_by_user
        journal.posted_at = timezone.now()
        
        # FinanceImmutableModel requires `is_confirmed = True` to lock it
        journal.is_confirmed = True
        
        journal.save(update_fields=['status', 'posted_by', 'posted_at', 'is_confirmed'])
        
        logger.info(f"[JournalPostingService] Successfully posted Journal {journal.journal_number}")
        
        return journal


class LedgerBalanceService:
    """
    Service to calculate balances for the General Ledger.
    """

    @classmethod
    def get_account_balance(cls, account_id, period_id=None):
        """
        Calculates the net movement and running balance for a specific account.
        Render Free Optimization: Uses DB aggregation instead of iterating in memory.
        """
        from finance_enterprise.accounting_models import JournalLine, Account, JournalEntryStatus

        qs = JournalLine.unfiltered_objects.filter(
            account_id=account_id,
            entry__status=JournalEntryStatus.POSTED
        )
        
        if period_id:
            qs = qs.filter(entry__period_id=period_id)

        agg = qs.aggregate(
            total_debit=Sum('debit'),
            total_credit=Sum('credit')
        )
        
        total_debit = agg['total_debit'] or Decimal('0.00')
        total_credit = agg['total_credit'] or Decimal('0.00')
        
        # We need the normal_balance to determine net sign
        # We fetch it efficiently
        account = Account.unfiltered_objects.get(id=account_id)
        if account.normal_balance == 'DEBIT':
            balance = total_debit - total_credit
        else:
            balance = total_credit - total_debit

        return {
            "total_debit": total_debit,
            "total_credit": total_credit,
            "balance": balance
        }
