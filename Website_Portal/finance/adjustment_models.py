from django.db import models
from django.conf import settings
from decimal import Decimal

from finance.base_models import FinanceTenantAwareModel
from finance.billing_models import FeeCategory, StudentCharge
from finance.profile_models import StudentFinancialProfile

class FinancialAdjustment(FinanceTenantAwareModel):
    """
    Main model representing a financial adjustment request or applied concession.
    """
    class AdjustmentType(models.TextChoices):
        FIXED_AMOUNT = 'FIXED_AMOUNT', 'Fixed Amount Discount'
        PERCENTAGE = 'PERCENTAGE', 'Percentage Discount'
        SCHOLARSHIP = 'SCHOLARSHIP', 'Scholarship'
        STAFF_WARD = 'STAFF_WARD', 'Staff Ward Concession'
        COMPASSION = 'COMPASSION', 'Compassion / Hardship'
        WAIVER = 'WAIVER', 'Fee Waiver'
        PROMOTIONAL = 'PROMOTIONAL', 'Promotional Discount'
        CREDIT = 'CREDIT', 'Financial Credit'
        ADMIN = 'ADMIN', 'Administrative Adjustment'

    class AdjustmentStatus(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        PENDING_APPROVAL = 'PENDING_APPROVAL', 'Pending Approval'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'
        APPLIED = 'APPLIED', 'Applied'
        CANCELLED = 'CANCELLED', 'Cancelled'

    adjustment_number = models.CharField(max_length=50, unique=True)
    student_profile = models.ForeignKey(StudentFinancialProfile, on_delete=models.CASCADE, related_name='adjustments')
    adjustment_type = models.CharField(max_length=50, choices=AdjustmentType.choices)
    
    amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, help_text="Amount for Fixed type adjustments.")
    percentage = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True, help_text="Percentage (0-100) for Percentage type adjustments.")
    
    eligible_fee_categories = models.ManyToManyField(FeeCategory, blank=True, help_text="Fee categories this adjustment can apply to. If empty, applies to all.")
    
    effective_date = models.DateField(auto_now_add=True)
    expiry_date = models.DateField(null=True, blank=True)
    reason = models.TextField()
    
    status = models.CharField(max_length=30, choices=AdjustmentStatus.choices, default=AdjustmentStatus.DRAFT)
    
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='requested_adjustments')
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.RESTRICT, related_name='approved_adjustments', null=True, blank=True)

    class Meta:
        db_table = "finance_financialadjustment"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.adjustment_number} - {self.get_adjustment_type_display()} ({self.status})"

    def clean(self):
        from django.core.exceptions import ValidationError
        super().clean()
        if self.adjustment_type == self.AdjustmentType.PERCENTAGE or (self.percentage and not self.amount):
            if not self.percentage or self.percentage <= 0 or self.percentage > 100:
                raise ValidationError({"percentage": "Percentage must be between 0 and 100 for percentage adjustments."})
        else:
            if not self.amount or self.amount <= 0:
                raise ValidationError({"amount": "Amount must be strictly positive for fixed amount adjustments."})


class AdjustmentApplication(FinanceTenantAwareModel):
    """
    Immutable record tracking the application of a FinancialAdjustment onto a specific StudentCharge.
    """
    adjustment = models.ForeignKey(FinancialAdjustment, on_delete=models.CASCADE, related_name='applications')
    charge = models.ForeignKey(StudentCharge, on_delete=models.CASCADE, related_name='adjustment_applications')
    amount_applied = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "finance_adjustmentapplication"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "adjustment", "charge"],
                name="unique_adjustment_per_charge"
            )
        ]

    def __str__(self):
        return f"Applied {self.amount_applied} from {self.adjustment.adjustment_number} to {self.charge.id}"
