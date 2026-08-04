import hashlib
from django.db import models
from decimal import Decimal
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel, FinanceImmutableModel
from finance.accounting_models import Account, JournalEntry, JournalLine

class BankAccount(FinanceAuditableModel):
    """
    Represents a physical bank account or mobile money account.
    Linked to a specific Asset account in the General Ledger.
    """
    class AccountType(models.TextChoices):
        BANK = 'BANK', 'Bank Account'
        MOBILE_MONEY = 'MOBILE_MONEY', 'Mobile Money'
        CASH = 'CASH', 'Petty Cash'

    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        INACTIVE = 'INACTIVE', 'Inactive'
        FROZEN = 'FROZEN', 'Frozen'

    name = models.CharField(max_length=150)
    bank_name = models.CharField(max_length=150)
    account_number = models.CharField(max_length=100)
    account_type = models.CharField(max_length=20, choices=AccountType.choices, default=AccountType.BANK)
    currency = models.CharField(max_length=3, default='GHS')
    
    ledger_account = models.OneToOneField(
        Account,
        on_delete=models.PROTECT,
        related_name='bank_account_detail',
        help_text="The General Ledger asset account for this bank."
    )
    
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    is_default_collection = models.BooleanField(default=False)

    class Meta:
        db_table = 'finance_bank_account'
        unique_together = ('school', 'account_number', 'bank_name')

    def __str__(self):
        return f"{self.bank_name} - {self.account_number}"

class BankStatement(FinanceAuditableModel):
    """
    Represents an imported bank statement file (e.g., CSV upload).
    """
    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name='statements')
    upload_date = models.DateTimeField(auto_now_add=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    
    opening_balance = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    closing_balance = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    
    file_hash = models.CharField(max_length=64, help_text="SHA-256 hash to prevent duplicate imports")
    imported_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True)

    class Meta:
        db_table = 'finance_bank_statement'
        unique_together = ('school', 'file_hash')

    def __str__(self):
        return f"Statement for {self.bank_account.name} ({self.start_date} to {self.end_date})"

class BankTransaction(FinanceAuditableModel):
    """
    A single transaction line imported from a bank statement.
    """
    statement = models.ForeignKey(BankStatement, on_delete=models.CASCADE, related_name='transactions')
    date = models.DateField()
    description = models.CharField(max_length=500)
    reference = models.CharField(max_length=150, blank=True)
    amount = models.DecimalField(max_digits=15, decimal_places=2, help_text="Positive for deposits, negative for withdrawals")
    
    is_reconciled = models.BooleanField(default=False)
    
    class Meta:
        db_table = 'finance_bank_transaction'

    def __str__(self):
        return f"{self.date} - {self.amount} - {self.reference}"

class ReconciliationSession(FinanceAuditableModel):
    """
    A workflow session for reconciling a bank account up to a certain date.
    """
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        COMPLETED = 'COMPLETED', 'Completed'

    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name='reconciliation_sessions')
    statement_end_date = models.DateField()
    statement_closing_balance = models.DecimalField(max_digits=15, decimal_places=2)
    
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    
    started_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, related_name='reconciliation_started')
    completed_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True, related_name='reconciliation_completed', blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'finance_reconciliation_session'

    def __str__(self):
        return f"Recon: {self.bank_account.name} ending {self.statement_end_date}"

class ReconciliationEntry(FinanceImmutableModel):
    """
    The linkage between a bank transaction and a GL journal line (or entry).
    """
    session = models.ForeignKey(ReconciliationSession, on_delete=models.CASCADE, related_name='entries')
    bank_transaction = models.ForeignKey(BankTransaction, on_delete=models.PROTECT, related_name='reconciliation_entries')
    
    journal_line = models.ForeignKey(JournalLine, on_delete=models.PROTECT, related_name='reconciliation_entries')
    
    amount_matched = models.DecimalField(max_digits=15, decimal_places=2)
    matched_by = models.ForeignKey('accounts.User', on_delete=models.SET_NULL, null=True)
    is_auto_matched = models.BooleanField(default=False)

    class Meta:
        db_table = 'finance_reconciliation_entry'

    def __str__(self):
        return f"Match: {self.bank_transaction.id} <-> {self.journal_line.id} ({self.amount_matched})"
