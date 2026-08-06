from django.db import models
from decimal import Decimal
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel
from finance.bank_models import BankAccount
from accounts.models import User

class CashbookEntrySource(models.TextChoices):
    PAYMENT = 'PAYMENT', 'Student Payment'
    EXPENSE = 'EXPENSE', 'Expense'
    MANUAL = 'MANUAL', 'Manual Entry'

class CashbookEntry(FinanceAuditableModel):
    date = models.DateField()
    reference = models.CharField(max_length=100, blank=True, null=True)
    description = models.CharField(max_length=500)
    
    money_in = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    money_out = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    running_balance = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    
    source = models.CharField(max_length=20, choices=CashbookEntrySource.choices, default=CashbookEntrySource.MANUAL)
    bank_account = models.ForeignKey(BankAccount, on_delete=models.RESTRICT, related_name="cashbook_entries")
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="cashbook_entries")

    class Meta:
        db_table = "finance_cashbookentry"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"{self.date} - {self.description} - In: {self.money_in}, Out: {self.money_out}"
