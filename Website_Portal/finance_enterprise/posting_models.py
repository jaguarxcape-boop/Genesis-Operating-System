from django.db import models
from django.core.exceptions import ValidationError
from finance.base_models import FinanceTenantAwareModel, FinanceImmutableModel

class FinancialEventType(models.TextChoices):
    STUDENT_CHARGE_APPLIED = 'STUDENT_CHARGE_APPLIED', 'Student Charge Applied'
    PAYMENT_RECEIVED = 'PAYMENT_RECEIVED', 'Payment Received'
    PAYMENT_REVERSED = 'PAYMENT_REVERSED', 'Payment Reversed'
    ADJUSTMENT_APPROVED = 'ADJUSTMENT_APPROVED', 'Adjustment Approved'
    GOODS_RECEIPT = 'GOODS_RECEIPT', 'Goods Receipt'
    SUPPLIER_INVOICE_APPROVED = 'SUPPLIER_INVOICE_APPROVED', 'Supplier Invoice Approved'
    SUPPLIER_PAYMENT = 'SUPPLIER_PAYMENT', 'Supplier Payment'
    ASSET_ACQUISITION = 'ASSET_ACQUISITION', 'Asset Acquisition'
    DEPRECIATION_RUN = 'DEPRECIATION_RUN', 'Depreciation Run'
    ASSET_DISPOSAL = 'ASSET_DISPOSAL', 'Asset Disposal'
    GRANT_RECEIPT = 'GRANT_RECEIPT', 'Grant Receipt'
    GRANT_EXPENDITURE = 'GRANT_EXPENDITURE', 'Grant Expenditure'
    BUDGET_TRANSFER = 'BUDGET_TRANSFER', 'Budget Transfer'

class PostingRule(FinanceTenantAwareModel):
    """
    Configuration mapping operational events to specific GL accounts.
    """
    event_type = models.CharField(max_length=50, choices=FinancialEventType.choices)
    priority = models.IntegerField(default=10, help_text="Higher numbers are evaluated first.")
    
    debit_account = models.ForeignKey(
        'finance_enterprise.Account', 
        on_delete=models.PROTECT, 
        related_name='debit_rules'
    )
    credit_account = models.ForeignKey(
        'finance_enterprise.Account', 
        on_delete=models.PROTECT, 
        related_name='credit_rules'
    )
    
    is_active = models.BooleanField(default=True)
    description = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ['-priority', 'event_type']
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'event_type'], 
                condition=models.Q(is_active=True), 
                name='unique_active_rule_per_event'
            )
        ]

    def __str__(self):
        return f"{self.event_type} -> Dr {self.debit_account.account_code} / Cr {self.credit_account.account_code}"
    
    def clean(self):
        super().clean()
        if self.debit_account_id == self.credit_account_id:
            raise ValidationError("Debit and Credit accounts must be different.")
        if not self.debit_account.is_active or not self.credit_account.is_active:
            raise ValidationError("Both accounts must be active to create a posting rule.")


class FinancialEventStatus(models.TextChoices):
    PENDING = 'PENDING', 'Pending'
    POSTED = 'POSTED', 'Posted'
    FAILED = 'FAILED', 'Failed'
    IGNORED = 'IGNORED', 'Ignored'

class FinancialEvent(FinanceImmutableModel):
    """
    An immutable log of operational events that require accounting treatment.
    """
    event_type = models.CharField(max_length=50, choices=FinancialEventType.choices)
    source_reference = models.CharField(max_length=100, help_text="ID or ref of the source transaction")
    payload = models.JSONField(help_text="Context data such as amount, user_id, etc.")
    
    status = models.CharField(
        max_length=20, 
        choices=FinancialEventStatus.choices, 
        default=FinancialEventStatus.PENDING
    )
    
    journal_entry = models.ForeignKey(
        'finance_enterprise.JournalEntry',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='financial_events'
    )
    
    error_message = models.TextField(blank=True, null=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.event_type} - {self.source_reference} [{self.status}]"
