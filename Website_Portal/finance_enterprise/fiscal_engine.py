"""
Phase 9 — Financial Periods & Fiscal Controls Engine
======================================================
Implements strict fiscal lifecycle management.
"""

from typing import Tuple, Optional
from datetime import date
from django.db import transaction
from django.core.exceptions import ValidationError

from finance_enterprise.accounting_models import (
    FiscalYear, 
    FiscalYearStatus, 
    AccountingPeriod, 
    AccountingPeriodStatus,
    PeriodActionLog,
    PeriodActionType,
    JournalEntry,
    JournalEntryStatus
)
from finance_enterprise.posting_models import FinancialEvent, FinancialEventStatus

class PeriodValidationService:
    @staticmethod
    def can_close_period(period: AccountingPeriod) -> Tuple[bool, Optional[str]]:
        """
        Validates if an accounting period can be safely closed.
        Checks for:
        1. DRAFT journals within the period dates.
        2. FAILED financial events within the period dates.
        """
        if period.status != AccountingPeriodStatus.OPEN:
            return False, f"Period is currently {period.status}. Only OPEN periods can be closed."

        # Check for DRAFT Journals
        unposted_journals = JournalEntry.objects.filter(
            school=period.school,
            journal_date__range=(period.start_date, period.end_date),
            status=JournalEntryStatus.DRAFT
        ).exists()

        if unposted_journals:
            return False, "Cannot close period: Unposted (DRAFT) journals exist within this date range."

        # Check for FAILED Financial Events
        failed_events = FinancialEvent.objects.filter(
            school=period.school,
            created_at__date__range=(period.start_date, period.end_date),
            status=FinancialEventStatus.FAILED
        ).exists()

        if failed_events:
            return False, "Cannot close period: FAILED financial events exist within this date range. Please retry or resolve them."

        return True, None


class PeriodClosingService:
    @staticmethod
    @transaction.atomic
    def close_period(period: AccountingPeriod, user, reason: str = "") -> Tuple[bool, str]:
        """
        Closes an accounting period if validation passes.
        """
        can_close, error_msg = PeriodValidationService.can_close_period(period)
        if not can_close:
            return False, error_msg

        period.status = AccountingPeriodStatus.CLOSED
        period.save(update_fields=['status'])

        PeriodActionLog.objects.create(
            school=period.school,
            period=period,
            action=PeriodActionType.CLOSED,
            reason=reason or "Standard period close",
            created_by=user
        )

        return True, "Period closed successfully."

    @staticmethod
    @transaction.atomic
    def reopen_period(period: AccountingPeriod, user, reason: str) -> Tuple[bool, str]:
        """
        Reopens a closed period. Requires a reason.
        """
        if period.status != AccountingPeriodStatus.CLOSED:
            return False, f"Period is {period.status}. Only CLOSED periods can be reopened."
            
        if not reason:
            return False, "A reason is strictly required to reopen a financial period."

        period.status = AccountingPeriodStatus.OPEN
        period.save(update_fields=['status'])

        PeriodActionLog.objects.create(
            school=period.school,
            period=period,
            action=PeriodActionType.REOPENED,
            reason=reason,
            created_by=user
        )

        return True, "Period reopened successfully."

    @staticmethod
    @transaction.atomic
    def lock_period(period: AccountingPeriod, user, reason: str = "") -> Tuple[bool, str]:
        """
        Permanently locks an accounting period.
        """
        if period.status != AccountingPeriodStatus.CLOSED:
            return False, f"Period must be CLOSED before it can be LOCKED."

        period.status = AccountingPeriodStatus.LOCKED
        period.save(update_fields=['status'])

        PeriodActionLog.objects.create(
            school=period.school,
            period=period,
            action=PeriodActionType.LOCKED,
            reason=reason or "Period permanently locked",
            created_by=user
        )

        return True, "Period locked successfully."


class FiscalCalendarService:
    @staticmethod
    @transaction.atomic
    def close_fiscal_year(fiscal_year: FiscalYear, user, reason: str = "") -> Tuple[bool, str]:
        """
        Closes a fiscal year. Requires all periods in the year to be CLOSED or LOCKED.
        """
        open_periods = fiscal_year.periods.filter(status=AccountingPeriodStatus.OPEN).exists()
        if open_periods:
            return False, "Cannot close Fiscal Year: There are still OPEN accounting periods."
            
        fiscal_year.status = FiscalYearStatus.CLOSED
        fiscal_year.save(update_fields=['status'])
        
        PeriodActionLog.objects.create(
            school=fiscal_year.school,
            fiscal_year=fiscal_year,
            action=PeriodActionType.CLOSED,
            reason=reason or "Fiscal year closed",
            created_by=user
        )
        
        return True, "Fiscal Year closed successfully."
