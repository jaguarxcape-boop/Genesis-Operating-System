from django.db import models
from decimal import Decimal
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel, FinanceImmutableModel

class BankAccount(FinanceAuditableModel):
    """
    Represents a physical bank account, mobile money account, or petty cash.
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
    
    opening_balance = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    current_balance = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE)
    is_default_collection = models.BooleanField(default=False)

    class Meta:
        db_table = 'finance_bank_account'
        unique_together = ('school', 'account_number', 'bank_name')

    def __str__(self):
        return f"{self.bank_name} - {self.account_number}"
