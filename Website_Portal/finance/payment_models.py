from django.db import models
from decimal import Decimal
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.utils.translation import gettext_lazy as _

from finance.base_models import FinanceTenantAwareModel
from finance.profile_models import StudentFinancialProfile
from finance.billing_models import StudentCharge
from accounts.models import User


class StudentPayment(FinanceTenantAwareModel):
    """
    Represents a payment made by a student for outstanding charges.
    Immutable once completed.
    """
    class PaymentMethod(models.TextChoices):
        CASH = 'CASH', _('Cash')
        MOBILE_MONEY = 'MOBILE_MONEY', _('Mobile Money')
        BANK_TRANSFER = 'BANK_TRANSFER', _('Bank Transfer')
        BANK_DRAFT = 'BANK_DRAFT', _('Bank Draft')
        CHEQUE = 'CHEQUE', _('Cheque')
        ONLINE = 'ONLINE', _('Online Payment')

    class PaymentStatus(models.TextChoices):
        COMPLETED = 'COMPLETED', _('Completed')
        REVERSED = 'REVERSED', _('Reversed')

    student_profile = models.ForeignKey(
        StudentFinancialProfile, 
        on_delete=models.CASCADE, 
        related_name="payments"
    )
    receipt_number = models.CharField(
        max_length=50, 
        db_index=True,
        help_text=_("Unique official receipt number for this payment.")
    )
    payment_reference = models.CharField(
        max_length=100, 
        blank=True,
        help_text=_("External reference like Momo Transaction ID or Cheque Number.")
    )
    payment_date = models.DateField(auto_now_add=True)
    amount = models.DecimalField(
        max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))]
    )
    
    cashier_session = models.ForeignKey(
        'finance.CashierSession',
        on_delete=models.PROTECT,
        null=True, blank=True,
        related_name='payments',
        help_text="The cashier session during which this payment was collected."
    )
    
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    
    collected_by = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        related_name="collected_payments"
    )
    status = models.CharField(
        max_length=20, 
        choices=PaymentStatus.choices, 
        default=PaymentStatus.COMPLETED
    )
    notes = models.TextField(blank=True, null=True)

    class Meta:
        db_table = "finance_studentpayment"
        ordering = ["-payment_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "receipt_number"],
                name="unique_receipt_number_per_school"
            )
        ]
        permissions = [
            ("record_payment", "Can record student payments"),
            ("view_payments", "Can view payments"),
            ("view_receipts", "Can view receipts"),
            ("reprint_receipts", "Can reprint receipts"),
            ("view_payment_history", "Can view payment history"),
        ]

    def __str__(self):
        return f"{self.receipt_number} - {self.student_profile.account_number} - {self.amount}"


class PaymentAllocation(FinanceTenantAwareModel):
    """
    Maps a portion of a StudentPayment to a specific StudentCharge.
    """
    payment = models.ForeignKey(
        StudentPayment, 
        on_delete=models.CASCADE, 
        related_name="allocations"
    )
    charge = models.ForeignKey(
        StudentCharge, 
        on_delete=models.CASCADE, 
        related_name="allocations"
    )
    amount_allocated = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        db_table = "finance_paymentallocation"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "payment", "charge"],
                name="unique_allocation_per_payment_and_charge"
            )
        ]

    def __str__(self):
        return f"Allocated {self.amount_allocated} from {self.payment.receipt_number} to {self.charge}"

    def clean(self):
        super().clean()
        if self.amount_allocated <= 0:
            raise ValidationError("Allocated amount must be greater than zero.")


class PaymentReversalRequest(FinanceTenantAwareModel):
    """
    Workflow tracker for payment reversals.
    """
    class ReversalStatus(models.TextChoices):
        PENDING = 'PENDING', _('Pending')
        APPROVED = 'APPROVED', _('Approved')
        REJECTED = 'REJECTED', _('Rejected')

    payment = models.OneToOneField(
        StudentPayment, 
        on_delete=models.CASCADE, 
        related_name="reversal_request"
    )
    requested_by = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        related_name="requested_reversals"
    )
    reason = models.TextField()
    status = models.CharField(
        max_length=20, 
        choices=ReversalStatus.choices, 
        default=ReversalStatus.PENDING
    )
    approved_by = models.ForeignKey(
        User, 
        on_delete=models.SET_NULL, 
        null=True, 
        blank=True,
        related_name="approved_reversals"
    )
    approved_at = models.DateTimeField(blank=True, null=True)
    rejection_reason = models.TextField(blank=True, null=True)

    class Meta:
        db_table = "finance_paymentreversal"
        permissions = [
            ("reverse_payment", "Can initiate payment reversal"),
            ("approve_payment_reversal", "Can approve reversals"),
        ]

    def __str__(self):
        return f"Reversal for {self.payment.receipt_number} - {self.status}"
