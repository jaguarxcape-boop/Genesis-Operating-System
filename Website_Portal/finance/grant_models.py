from django.db import models
from django.core.validators import MinValueValidator
from decimal import Decimal
from finance.base_models import FinanceAuditableModel, FinanceImmutableModel


class Grant(FinanceAuditableModel):
    class FundingSource(models.TextChoices):
        GES_CAPITATION = 'GES_CAPITATION', 'GES Capitation Grant'
        GETFUND = 'GETFUND', 'GETFund'
        NGO = 'NGO', 'NGO Funding'
        PTA = 'PTA', 'PTA Project'
        OLD_STUDENTS = 'OLD_STUDENTS', 'Old Students Association'
        CORPORATE = 'CORPORATE', 'Corporate Sponsorship'
        RESEARCH = 'RESEARCH', 'Research Grant'
        OTHER = 'OTHER', 'Other'

    class GrantStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        COMPLETED = 'COMPLETED', 'Completed'
        SUSPENDED = 'SUSPENDED', 'Suspended'
        CLOSED = 'CLOSED', 'Closed'

    name = models.CharField(max_length=200)
    grant_code = models.CharField(max_length=50, blank=True, null=True)
    funding_source = models.CharField(max_length=20, choices=FundingSource.choices)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, validators=[MinValueValidator(0)])
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=GrantStatus.choices, default=GrantStatus.ACTIVE)
    conditions = models.TextField(blank=True, null=True, help_text="Grant conditions and restrictions")
    contact_person = models.CharField(max_length=100, blank=True, null=True)
    description = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("view_grants", "Can view grants"),
            ("manage_grants", "Can manage grants"),
        ]

    @property
    def total_spent(self):
        return self.allocations.aggregate(total=models.Sum('spent_amount'))['total'] or Decimal('0.00')

    @property
    def remaining_balance(self):
        return self.total_amount - self.total_spent

    def __str__(self):
        return f"{self.name} ({self.get_funding_source_display()})"


class GrantAllocation(FinanceAuditableModel):
    grant = models.ForeignKey(Grant, on_delete=models.CASCADE, related_name='allocations')
    account = models.ForeignKey(
        'finance.Account', on_delete=models.PROTECT, related_name='grant_allocations',
        null=True, blank=True
    )
    description = models.CharField(max_length=255)
    allocated_amount = models.DecimalField(max_digits=15, decimal_places=2, validators=[MinValueValidator(0)])
    spent_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    @property
    def remaining_amount(self):
        return self.allocated_amount - self.spent_amount

    @property
    def utilization_percentage(self):
        if self.allocated_amount <= 0:
            return Decimal('0.00')
        return round((self.spent_amount / self.allocated_amount) * 100, 2)

    def __str__(self):
        return f"{self.description} — GHS {self.allocated_amount}"


class FundTransaction(FinanceImmutableModel):
    class TransactionType(models.TextChoices):
        RECEIPT = 'RECEIPT', 'Fund Receipt'
        EXPENDITURE = 'EXPENDITURE', 'Fund Expenditure'

    grant = models.ForeignKey(Grant, on_delete=models.PROTECT, related_name='transactions')
    allocation = models.ForeignKey(
        GrantAllocation, on_delete=models.PROTECT, related_name='transactions',
        null=True, blank=True
    )
    transaction_type = models.CharField(max_length=20, choices=TransactionType.choices)
    amount = models.DecimalField(max_digits=15, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    description = models.TextField()
    reference_number = models.CharField(max_length=100, blank=True, null=True)
    transaction_date = models.DateField()

    journal_entry = models.ForeignKey(
        'finance.JournalEntry', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='fund_transactions'
    )

    def __str__(self):
        return f"{self.transaction_type} — {self.grant.name} — GHS {self.amount}"
