from django.db import models
from django.utils.translation import gettext_lazy as _

from accounts.models import User
from students.models import StudentProfile
from finance.base_models import FinanceTenantAwareModel


class StudentFinancialProfile(FinanceTenantAwareModel):
    """
    Core financial identity for a student.
    Created automatically when a student is admitted.
    Stores only the high-level financial status and balances.
    """
    class AccountStatus(models.TextChoices):
        ACTIVE = 'ACTIVE', _('Active')
        ON_HOLD = 'ON_HOLD', _('On Hold')
        SUSPENDED = 'SUSPENDED', _('Suspended')
        CLOSED = 'CLOSED', _('Closed')

    student = models.OneToOneField(
        StudentProfile,
        on_delete=models.CASCADE,
        related_name='financial_profile',
        help_text=_("The student this financial profile belongs to.")
    )
    account_number = models.CharField(
        max_length=50,
        db_index=True,
        help_text=_("The unique financial account number for this student.")
    )
    account_status = models.CharField(
        max_length=20,
        choices=AccountStatus.choices,
        default=AccountStatus.ACTIVE,
        help_text=_("Current standing of this financial account.")
    )
    outstanding_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        help_text=_("Total amount owed by the student.")
    )
    credit_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0.00,
        help_text=_("Total overpaid or credited amount available for future bills.")
    )
    financial_hold = models.BooleanField(
        default=False,
        help_text=_("If true, restricts student from certain actions (e.g., viewing results) due to debt.")
    )
    notes = models.TextField(
        blank=True,
        help_text=_("Internal notes regarding this student's financial status.")
    )
    
    # Metadata handled by FinanceTenantAwareModel (created_at, updated_at)

    class Meta:
        db_table = "finance_student_profile"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "account_number"],
                name="unique_finance_account_number_per_school"
            )
        ]
        permissions = [
            ("view_student_financial_profile", "Can view student financial profiles"),
            ("create_student_financial_profile", "Can create student financial profiles"),
            ("edit_student_financial_profile", "Can edit student financial profile metadata"),
            ("view_financial_status", "Can view student financial status"),
        ]

    def __str__(self):
        return f"{self.student.user.get_full_name()} ({self.account_number})"


class FinancialAuditLog(FinanceTenantAwareModel):
    """
    Dedicated audit log for financial actions to keep business domain events
    separated from general security/authentication events.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="financial_audit_logs",
        help_text=_("The user who performed the action. Null for system actions.")
    )
    student_profile = models.ForeignKey(
        StudentFinancialProfile,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="audit_logs",
        help_text=_("The student financial profile this action relates to, if applicable.")
    )
    action = models.CharField(
        max_length=255,
        help_text=_("Short description of the action performed.")
    )
    previous_values = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("State of the object before the action.")
    )
    new_values = models.JSONField(
        default=dict,
        blank=True,
        help_text=_("State of the object after the action.")
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True
    )
    user_agent = models.TextField(
        blank=True
    )

    class Meta:
        db_table = "finance_audit_log"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action} by {self.user} at {self.created_at}"
