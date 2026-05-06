from django.db import transaction
from django.db.models import F

from academics.models import AcademicTerm, AcademicYear

from .engine import RolloverService
from .models import StudentLedgerAccount


class FinancialRolloverManager:
    """
    Handles the movement of student debts and credits between academic sessions.
    """

    @staticmethod
    @transaction.atomic
    def carry_forward_balances(school, target_year, performed_by):
        """
        Carries outstanding balances into an active target year as close/open
        accounting pairs, preserving the net StudentLedgerAccount balance.
        """
        if target_year.year_status != AcademicYear.AcademicYearStatus.ACTIVE:
            return False, "Target year must be active to carry forward balances."

        target_term = AcademicTerm.objects.filter(
            year=target_year,
            term=AcademicTerm.AcademicTermChoices.FIRST_TERM,
        ).order_by(
            F('starts_on').asc(nulls_last=True),
            'id',
        ).first()
        if not target_term:
            return False, "First term of the new year must be configured before rollover."

        source_year = AcademicYear.objects.filter(
            school=school,
            starts_at__lt=target_year.starts_at,
        ).order_by('-starts_at').first()
        source_label = source_year.year if source_year else "previous session"
        closing_term = None
        if source_year:
            closing_term = AcademicTerm.objects.filter(year=source_year).order_by(
                F('starts_on').desc(nulls_last=True),
                F('ends_on').desc(nulls_last=True),
                '-id',
            ).first()

        processed_count = 0
        ledgers = StudentLedgerAccount.objects.filter(school=school).exclude(balance=0)

        for ledger in ledgers:
            posted = RolloverService.carry_forward_balance(
                ledger=ledger,
                closing_term=closing_term,
                opening_term=target_term,
                source_label=source_label,
                target_label=target_year.year,
                reference_base=f"YEAR-ROLLOVER:{target_year.id}:LEDGER:{ledger.id}",
                operator=performed_by,
            )
            if posted:
                processed_count += 1

        return True, f"Successfully carried forward {processed_count} balances to {target_year.year}."
