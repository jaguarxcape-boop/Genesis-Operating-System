from django.db import models
from decimal import Decimal
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel
from finance.bank_models import BankAccount
from accounts.models import User

class ExpenseCategory(models.TextChoices):
    SALARIES = 'SALARIES', 'Salaries'
    FUEL = 'FUEL', 'Fuel'
    STATIONERY = 'STATIONERY', 'Stationery'
    UTILITIES = 'UTILITIES', 'Utilities'
    FEEDING = 'FEEDING', 'Feeding'
    REPAIRS = 'REPAIRS', 'Repairs'
    TRANSPORT = 'TRANSPORT', 'Transport'
    SPORTS = 'SPORTS', 'Sports'
    CLEANING = 'CLEANING', 'Cleaning'
    EXAMINATION = 'EXAMINATION', 'Examination'
    MAINTENANCE = 'MAINTENANCE', 'Maintenance'
    MISCELLANEOUS = 'MISCELLANEOUS', 'Miscellaneous'

class ExpenseStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending Approval'
    APPROVED = 'APPROVED', 'Approved'
    REJECTED = 'REJECTED', 'Rejected'
    PAID = 'PAID', 'Paid'

class ExpensePaymentMethod(models.TextChoices):
    CASH = 'CASH', 'Cash'
    MOMO = 'MOMO', 'Mobile Money'
    BANK = 'BANK', 'Bank Deposit/Transfer'
    CHEQUE = 'CHEQUE', 'Cheque'

class Expense(FinanceAuditableModel):
    date = models.DateField()
    category = models.CharField(max_length=50, choices=ExpenseCategory.choices)
    amount = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    payment_method = models.CharField(max_length=20, choices=ExpensePaymentMethod.choices, default=ExpensePaymentMethod.CASH)
    bank_account = models.ForeignKey(BankAccount, on_delete=models.RESTRICT, related_name="expenses", null=True, blank=True)
    
    description = models.CharField(max_length=500)
    attachment = models.FileField(upload_to='finance/expenses/', null=True, blank=True)
    receipt_number = models.CharField(max_length=100, blank=True, null=True)
    
    status = models.CharField(max_length=20, choices=ExpenseStatus.choices, default=ExpenseStatus.PENDING)
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_expenses")

    class Meta:
        db_table = "finance_expense"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"{self.date} - {self.category} - {self.amount}"
