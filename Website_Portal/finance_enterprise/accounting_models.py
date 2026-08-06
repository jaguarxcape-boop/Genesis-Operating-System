from django.db import models
from django.core.exceptions import ValidationError
from decimal import Decimal

from finance.base_models import FinanceAuditableModel, FinanceImmutableModel, FinanceTenantAwareModel
from academics.models import AcademicYear, AcademicTerm

class AccountType(models.TextChoices):
    ASSET = 'ASSET', 'Asset'
    LIABILITY = 'LIABILITY', 'Liability'
    EQUITY = 'EQUITY', 'Equity'
    REVENUE = 'REVENUE', 'Revenue'
    EXPENSE = 'EXPENSE', 'Expense'

class NormalBalance(models.TextChoices):
    DEBIT = 'DEBIT', 'Debit'
    CREDIT = 'CREDIT', 'Credit'

class Account(FinanceAuditableModel):
    """
    Chart of Accounts (COA) Account.
    Hierarchical structure representing the general ledger accounts.
    """
    account_code = models.CharField(max_length=50)
    name = models.CharField(max_length=200)
    parent = models.ForeignKey(
        'self', on_delete=models.RESTRICT, null=True, blank=True, related_name='children'
    )
    account_type = models.CharField(max_length=20, choices=AccountType.choices)
    normal_balance = models.CharField(max_length=10, choices=NormalBalance.choices)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    level = models.IntegerField(default=1, help_text="Depth level in the hierarchy")
    display_order = models.IntegerField(default=0)

    class Meta:
        db_table = "finance_account"
        ordering = ["account_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "account_code"], name="unique_account_code_per_school"
            )
        ]

    def __str__(self):
        return f"{self.account_code} - {self.name}"

    def clean(self):
        super().clean()
        if self.parent:
            if self.parent.school_id != self.school_id:
                raise ValidationError({"parent": "Parent account must belong to the same school."})
            if self.parent.id == self.id:
                raise ValidationError({"parent": "Account cannot be its own parent."})

    def save(self, *args, **kwargs):
        if self.parent:
            self.level = self.parent.level + 1
        else:
            self.level = 1
        super().save(*args, **kwargs)


class FiscalYearStatus(models.TextChoices):
    OPEN = 'OPEN', 'Open'
    CLOSED = 'CLOSED', 'Closed'
    ARCHIVED = 'ARCHIVED', 'Archived'

class FiscalYear(FinanceAuditableModel):
    """
    Fiscal Year independent of the Academic Year to control financial operations.
    """
    name = models.CharField(max_length=50, help_text="e.g., FY 2026")
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=20, choices=FiscalYearStatus.choices, default=FiscalYearStatus.OPEN)

    class Meta:
        db_table = "finance_fiscalyear"
        ordering = ["-start_date"]

    def __str__(self):
        return f"{self.name} ({self.status})"

    def clean(self):
        super().clean()
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "End date cannot be earlier than start date."})


class AccountingPeriodStatus(models.TextChoices):
    OPEN = 'OPEN', 'Open'
    CLOSED = 'CLOSED', 'Closed'
    LOCKED = 'LOCKED', 'Locked'

class AccountingPeriod(FinanceAuditableModel):
    """
    Accounting period representing a segment of time (e.g., a term or a year).
    """
    name = models.CharField(max_length=100, help_text="e.g., Q1 2026, Term 1 2026")
    start_date = models.DateField()
    end_date = models.DateField()
    fiscal_year = models.ForeignKey(FiscalYear, on_delete=models.RESTRICT, null=True, blank=True, related_name='periods')
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.RESTRICT, null=True, blank=True)
    term = models.ForeignKey(AcademicTerm, on_delete=models.RESTRICT, null=True, blank=True)
    status = models.CharField(max_length=20, choices=AccountingPeriodStatus.choices, default=AccountingPeriodStatus.OPEN)

    class Meta:
        db_table = "finance_accountingperiod"
        ordering = ["-start_date"]

    def __str__(self):
        return f"{self.name} ({self.status})"

    def clean(self):
        super().clean()
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "End date cannot be earlier than start date."})


class PeriodActionType(models.TextChoices):
    OPENED = 'OPENED', 'Opened'
    CLOSED = 'CLOSED', 'Closed'
    LOCKED = 'LOCKED', 'Locked'
    REOPENED = 'REOPENED', 'Reopened'

class PeriodActionLog(FinanceImmutableModel):
    """
    Audit log for actions taken on Accounting Periods or Fiscal Years.
    """
    period = models.ForeignKey(AccountingPeriod, on_delete=models.CASCADE, null=True, blank=True, related_name='action_logs')
    fiscal_year = models.ForeignKey(FiscalYear, on_delete=models.CASCADE, null=True, blank=True, related_name='action_logs')
    action = models.CharField(max_length=20, choices=PeriodActionType.choices)
    reason = models.TextField(blank=True, null=True)
    
    class Meta:
        db_table = "finance_periodactionlog"
        ordering = ["-created_at"]

    def __str__(self):
        target = self.period if self.period else self.fiscal_year
        return f"{self.action} on {target} by {self.created_by}"


class JournalEntryStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    POSTED = 'POSTED', 'Posted'
    CANCELLED = 'CANCELLED', 'Cancelled'

class JournalEntry(FinanceImmutableModel):
    """
    General Ledger Journal Entry (Header).
    Uses FinanceImmutableModel to freeze it once confirmed/posted.
    """
    journal_number = models.CharField(max_length=50, unique=True, editable=False)
    date = models.DateField()
    description = models.CharField(max_length=500)
    reference = models.CharField(max_length=100, blank=True, null=True, help_text="External reference (e.g., Invoice #, Receipt #)")
    period = models.ForeignKey(AccountingPeriod, on_delete=models.RESTRICT, related_name="journals")
    status = models.CharField(max_length=20, choices=JournalEntryStatus.choices, default=JournalEntryStatus.DRAFT)
    posted_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="posted_journals"
    )
    posted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "finance_journalentry"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"{self.journal_number} - {self.date}"

    def clean(self):
        super().clean()
        if self.period and self.date:
            if not (self.period.start_date <= self.date <= self.period.end_date):
                raise ValidationError({"date": "Journal date must fall within the selected accounting period."})


class JournalLine(FinanceTenantAwareModel):
    """
    A single debit or credit line in a Journal Entry.
    """
    entry = models.ForeignKey(JournalEntry, on_delete=models.CASCADE, related_name="lines")
    account = models.ForeignKey(Account, on_delete=models.RESTRICT, related_name="journal_lines")
    description = models.CharField(max_length=500, blank=True, null=True)
    debit = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    credit = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = "finance_journalline"
        ordering = ["id"]

    def __str__(self):
        return f"{self.entry.journal_number} - {self.account.account_code}: Dr {self.debit}, Cr {self.credit}"

    def clean(self):
        super().clean()
        if self.debit < 0 or self.credit < 0:
            raise ValidationError("Debit and Credit amounts must be positive.")
        if self.debit > 0 and self.credit > 0:
            raise ValidationError("A journal line cannot have both a debit and a credit. Use separate lines.")
        if self.debit == 0 and self.credit == 0:
            raise ValidationError("A journal line must have either a debit or a credit amount.")
