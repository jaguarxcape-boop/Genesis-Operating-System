from django.db import models
from django.core.validators import MinValueValidator
from decimal import Decimal
from finance.base_models import FinanceAuditableModel, FinanceImmutableModel
from accounts.models import User


class Budget(FinanceAuditableModel):
    class BudgetType(models.TextChoices):
        ANNUAL = 'ANNUAL', 'Annual Budget'
        DEPARTMENTAL = 'DEPARTMENTAL', 'Departmental Budget'
        PROJECT = 'PROJECT', 'Project Budget'

    class BudgetStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        SUBMITTED = 'SUBMITTED', 'Submitted for Approval'
        APPROVED = 'APPROVED', 'Approved'
        REVISED = 'REVISED', 'Revised'
        CLOSED = 'CLOSED', 'Closed'
        REJECTED = 'REJECTED', 'Rejected'

    name = models.CharField(max_length=200)
    fiscal_year = models.ForeignKey(
        'finance.FiscalYear', on_delete=models.PROTECT, related_name='budgets'
    )
    budget_type = models.CharField(max_length=20, choices=BudgetType.choices, default=BudgetType.ANNUAL)
    department_name = models.CharField(max_length=100, blank=True, null=True)
    description = models.TextField(blank=True, null=True)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=BudgetStatus.choices, default=BudgetStatus.DRAFT)

    approved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_budgets'
    )
    approved_date = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True, null=True)

    class Meta:
        permissions = [
            ("view_budgets", "Can view budgets"),
            ("manage_budgets", "Can manage budgets"),
            ("approve_budgets", "Can approve budgets"),
            ("transfer_budget", "Can transfer budget between lines"),
        ]

    def __str__(self):
        return f"{self.name} ({self.fiscal_year})"


class BudgetLine(FinanceAuditableModel):
    budget = models.ForeignKey(Budget, on_delete=models.CASCADE, related_name='lines')
    account = models.ForeignKey(
        'finance.Account', on_delete=models.PROTECT, related_name='budget_lines',
        null=True, blank=True
    )
    department_name = models.CharField(max_length=100, blank=True, null=True)
    description = models.CharField(max_length=255)
    budgeted_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    revised_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    committed_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    actual_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    @property
    def effective_budget(self):
        """Returns revised amount if set, otherwise budgeted amount."""
        return self.revised_amount if self.revised_amount > 0 else self.budgeted_amount

    @property
    def remaining(self):
        return self.effective_budget - self.committed_amount - self.actual_amount

    @property
    def utilization_percentage(self):
        eff = self.effective_budget
        if eff <= 0:
            return Decimal('0.00')
        return round(((self.committed_amount + self.actual_amount) / eff) * 100, 2)

    def __str__(self):
        return f"{self.description} — GHS {self.budgeted_amount}"


class BudgetRevision(FinanceImmutableModel):
    class RevisionType(models.TextChoices):
        INCREASE = 'INCREASE', 'Increase'
        DECREASE = 'DECREASE', 'Decrease'
        TRANSFER = 'TRANSFER', 'Transfer'

    budget = models.ForeignKey(Budget, on_delete=models.CASCADE, related_name='revisions')
    budget_line = models.ForeignKey(BudgetLine, on_delete=models.CASCADE, related_name='revisions')
    revision_type = models.CharField(max_length=20, choices=RevisionType.choices)
    original_amount = models.DecimalField(max_digits=15, decimal_places=2)
    new_amount = models.DecimalField(max_digits=15, decimal_places=2)
    reason = models.TextField()
    approved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_revisions'
    )

    def __str__(self):
        return f"Revision {self.revision_type} on {self.budget_line.description}"


class BudgetTransfer(FinanceImmutableModel):
    class TransferStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending Approval'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    from_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name='transfers_out')
    to_line = models.ForeignKey(BudgetLine, on_delete=models.PROTECT, related_name='transfers_in')
    amount = models.DecimalField(max_digits=15, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))])
    reason = models.TextField()
    status = models.CharField(max_length=20, choices=TransferStatus.choices, default=TransferStatus.PENDING)
    approved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_transfers'
    )
    approved_date = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"Transfer GHS {self.amount} from {self.from_line.description} → {self.to_line.description}"
