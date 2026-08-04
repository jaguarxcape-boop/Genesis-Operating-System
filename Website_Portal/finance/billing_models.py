from django.db import models
from django.core.exceptions import ValidationError
from finance.base_models import FinanceTenantAwareModel
from academics.models import AcademicYear, AcademicTerm, Department
from portal.models import SchoolForm
from finance.profile_models import StudentFinancialProfile

class FeeCategory(FinanceTenantAwareModel):
    """
    Defines standard institutional fee buckets (e.g., Tuition, PTA, ICT).
    """
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    is_active = models.BooleanField(default=True)
    display_order = models.IntegerField(default=0)

    class Meta:
        db_table = "finance_feecategory"
        ordering = ["display_order", "name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "name"], name="unique_feecategory_name_per_school")
        ]
        permissions = [
            ("view_fee_categories", "Can view fee categories"),
            ("manage_fee_categories", "Can create, edit, archive fee categories"),
            ("view_fee_structures", "Can view fee structures"),
            ("manage_fee_structures", "Can create and edit fee structures"),
            ("generate_student_charges", "Can generate charges"),
            ("cancel_student_charge", "Can cancel generated charges"),
            ("view_student_charges", "Can view student charges"),
        ]

    def __str__(self):
        return self.name


class FeeStructure(FinanceTenantAwareModel):
    """
    Represents the complete fee configuration for a specific academic period and department or class.
    """
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name="fee_structures")
    term = models.ForeignKey(AcademicTerm, on_delete=models.CASCADE, related_name="fee_structures")
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="fee_structures", blank=True, null=True)
    school_form = models.ForeignKey(SchoolForm, on_delete=models.CASCADE, related_name="fee_structures", blank=True, null=True)

    class Meta:
        db_table = "finance_feestructure"

    def __str__(self):
        target = self.department.name if self.department else (self.school_form.name if self.school_form else "General")
        return f"{target} Fees - {self.term.get_term_display()} {self.academic_year.year}"

    def clean(self):
        super().clean()
        errors = {}
        if not self.department_id and not self.school_form_id:
            errors["department"] = "A fee structure must target either an Academic Department or a specific Class/Form."
        if self.term_id and self.academic_year_id:
            if self.term.year_id != self.academic_year_id:
                errors["term"] = "The selected term does not belong to the selected academic year."
        if errors:
            raise ValidationError(errors)


class FeeItem(FinanceTenantAwareModel):
    """
    The individual line items inside a FeeStructure.
    """
    fee_structure = models.ForeignKey(FeeStructure, on_delete=models.CASCADE, related_name="items")
    fee_category = models.ForeignKey(FeeCategory, on_delete=models.RESTRICT)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    is_mandatory = models.BooleanField(default=True)
    effective_date = models.DateField(blank=True, null=True)
    expiry_date = models.DateField(blank=True, null=True)
    notes = models.CharField(max_length=255, blank=True, null=True)

    class Meta:
        db_table = "finance_feeitem"
        constraints = [
            models.UniqueConstraint(
                fields=["school", "fee_structure", "fee_category"],
                name="unique_feeitem_category_per_structure"
            )
        ]

    def __str__(self):
        return f"{self.fee_category.name}: {self.amount}"

    def clean(self):
        super().clean()
        if self.effective_date and self.expiry_date and self.effective_date > self.expiry_date:
            raise ValidationError({"expiry_date": "Expiry date cannot be before effective date."})


class StudentCharge(FinanceTenantAwareModel):
    """
    The individual financial obligation assigned to a student.
    """
    class ChargeStatus(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        PARTIALLY_PAID = 'PARTIALLY_PAID', 'Partially Paid'
        PAID = 'PAID', 'Paid'
        CANCELLED = 'CANCELLED', 'Cancelled'

    student_profile = models.ForeignKey(StudentFinancialProfile, on_delete=models.CASCADE, related_name="charges")
    fee_category = models.ForeignKey(FeeCategory, on_delete=models.RESTRICT)
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.RESTRICT)
    term = models.ForeignKey(AcademicTerm, on_delete=models.RESTRICT)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    adjusted_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, help_text="Total adjustments applied.")
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0.00, help_text="Amount paid so far.")
    charge_date = models.DateField(auto_now_add=True)
    due_date = models.DateField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=ChargeStatus.choices, default=ChargeStatus.PENDING)
    notes = models.TextField(blank=True, null=True)

    class Meta:
        db_table = "finance_studentcharge"
        ordering = ["-charge_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["school", "student_profile", "fee_category", "academic_year", "term"],
                name="unique_student_charge_per_term"
            )
        ]

    def __str__(self):
        return f"{self.student_profile.account_number} - {self.fee_category.name}: {self.amount}"

    @property
    def net_amount(self):
        return self.amount - self.adjusted_amount

    @property
    def outstanding_balance(self):
        return self.net_amount - self.paid_amount

    def update_status(self):
        if self.outstanding_balance <= 0:
            self.status = self.ChargeStatus.PAID
        elif self.paid_amount > 0 or self.adjusted_amount > 0:
            self.status = self.ChargeStatus.PARTIALLY_PAID
        else:
            self.status = self.ChargeStatus.PENDING
        self.save(update_fields=['status'])
