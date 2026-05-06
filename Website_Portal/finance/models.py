from django.conf import settings
from decimal import Decimal
from django.core.exceptions import ValidationError
from portal.mixins import TenantAwareModel
from django.db import models

class FeeCategory(TenantAwareModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    is_compulsory = models.BooleanField(default=True)
    
    class Meta:
        verbose_name_plural = "Fee Categories"
        db_table = 'finance_feecategory'
        constraints = [
            models.UniqueConstraint(fields=['school', 'name'], name='unique_fee_category_per_school')
        ]

    def __str__(self):
        return self.name

class FeeStructure(TenantAwareModel):
    """
    Defines the standard debt applied to students in a specific form/year.
    """
    class Applicability(models.TextChoices):
        ALL = 'ALL', 'All Students'
        DAY_ONLY = 'DAY_ONLY', 'Day Students Only'
        BOARDING_ONLY = 'BOARDING_ONLY', 'Boarding Students Only'

    category = models.ForeignKey(FeeCategory, on_delete=models.CASCADE, related_name='structures')
    academic_year = models.ForeignKey('academics.AcademicYear', on_delete=models.CASCADE)
    department = models.ForeignKey('academics.Department', on_delete=models.CASCADE, null=True, blank=True, related_name='fee_structures')
    form = models.ForeignKey('academics.SchoolForm', on_delete=models.CASCADE, null=True, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2, help_text="Amount in GH₵")
    applicability = models.CharField(max_length=20, choices=Applicability.choices, default=Applicability.ALL)

    def clean(self):
        super().clean()
        errors = {}

        if self.category_id and self.category.school_id != self.school_id:
            errors['category'] = "The selected fee category belongs to a different institution."
        if self.academic_year_id and self.academic_year.school_id != self.school_id:
            errors['academic_year'] = "The selected academic year belongs to a different institution."
        if self.form_id and self.form.school_id != self.school_id:
            errors['form'] = "The selected form belongs to a different institution."
        if self.department_id and self.department.school_id != self.school_id:
            errors['department'] = "The selected department belongs to a different institution."

        if self.form_id and self.department_id and self.form.department_id != self.department_id:
            errors['department'] = "Fee structure department must match the selected form's department."

        if not errors and self.school_id and self.category_id and self.academic_year_id:
            duplicate = FeeStructure.unfiltered_objects.filter(
                school_id=self.school_id,
                category_id=self.category_id,
                academic_year_id=self.academic_year_id,
                form_id=self.form_id,
                department_id=self.department_id,
            ).exclude(pk=self.pk)
            if duplicate.exists():
                target = self.form.name if self.form_id else (self.department.name if self.department_id else "all students")
                raise ValidationError(
                    f"A fee structure for {self.category.name} already exists for {target} in {self.academic_year.year}."
                )

        if errors:
            raise ValidationError(errors)

    class Meta:
        db_table = 'finance_feestructure'
        constraints = [
            models.UniqueConstraint(
                fields=['school', 'category', 'academic_year'],
                condition=models.Q(form__isnull=True, department__isnull=True),
                name='uniq_fee_structure_general',
            ),
            models.UniqueConstraint(
                fields=['school', 'category', 'academic_year', 'department'],
                condition=models.Q(form__isnull=True, department__isnull=False),
                name='uniq_fee_structure_department',
            ),
            models.UniqueConstraint(
                fields=['school', 'category', 'academic_year', 'form'],
                condition=models.Q(form__isnull=False, department__isnull=True),
                name='uniq_fee_structure_form',
            ),
            models.UniqueConstraint(
                fields=['school', 'category', 'academic_year', 'form', 'department'],
                condition=models.Q(form__isnull=False, department__isnull=False),
                name='uniq_fee_structure_form_department',
            ),
        ]

    def __str__(self):
        target = self.form.name if self.form else (self.department.name if self.department else "Unassigned")
        return f"{self.category.name} - {target} ({self.academic_year.year})"

class StudentLedgerAccount(TenantAwareModel):
    """
    The financial identity of a student. Tracks current balance and summary stats.
    """
    student = models.OneToOneField('students.StudentProfile', on_delete=models.CASCADE, related_name='ledger')
    balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'), help_text="Negative means debt, positive means credit.")
    last_updated = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'finance_studentledgeraccount'

    def __str__(self):
        return f"Ledger: {self.student.user.get_full_name()} (Bal: {self.balance})"

class Transaction(TenantAwareModel):
    """
    Immutable record of every financial movement.
    """
    class TransactionType(models.TextChoices):
        INVOICE = 'INVOICE', 'Invoice (Debit)'
        PAYMENT = 'PAYMENT', 'Payment (Credit)'
        ADJUSTMENT = 'ADJUSTMENT', 'Adjustment / Waiver'
        REFUND = 'REFUND', 'Refund'

    class TransactionStatus(models.TextChoices):
        SUCCESS = 'SUCCESS', 'Success'
        FAILED = 'FAILED', 'Failed'
        PENDING = 'PENDING', 'Pending'

    class PaymentMethod(models.TextChoices):
        CASH = 'CASH', 'Cash'
        BANK_TRANSFER = 'BANK_TRANSFER', 'Bank Transfer'
        MOBILE_MONEY = 'MOBILE_MONEY', 'Mobile Money'
        CHEQUE = 'CHEQUE', 'Cheque'
        SCHOLARSHIP = 'SCHOLARSHIP', 'Scholarship / Grant'
        OTHER = 'OTHER', 'Other'

    ledger = models.ForeignKey(StudentLedgerAccount, on_delete=models.CASCADE, related_name='transactions')
    transaction_type = models.CharField(max_length=20, choices=TransactionType.choices)
    status = models.CharField(max_length=20, choices=TransactionStatus.choices, default=TransactionStatus.SUCCESS)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices, blank=True, null=True)
    reference_number = models.CharField(max_length=100, blank=True, null=True, help_text="Receipt ID, Tx ID, or Cheque No.")
    description = models.CharField(max_length=255)
    
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)
    
    # Context (Optional)
    category = models.ForeignKey(FeeCategory, on_delete=models.SET_NULL, null=True, blank=True, related_name='transactions')
    term = models.ForeignKey('academics.AcademicTerm', on_delete=models.SET_NULL, null=True, blank=True)

    class Meta:
        db_table = 'finance_transaction'
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.transaction_type} - {self.amount} GH₵ ({self.ledger.student.user.last_name})"

class StaffPayrollProfile(TenantAwareModel):
    """
    Defines the salary structure for a staff member.
    """
    staff = models.OneToOneField('staff.TeacherProfile', on_delete=models.CASCADE, related_name='payroll_profile')
    base_salary = models.DecimalField(max_digits=12, decimal_places=2)
    bank_name = models.CharField(max_length=100, blank=True)
    account_number = models.CharField(max_length=50, blank=True)
    ssf_number = models.CharField(max_length=50, blank=True, verbose_name="Social Security Number")
    tax_id = models.CharField(max_length=50, blank=True)
    
    is_active = models.BooleanField(default=True)
    
    class Meta:
        db_table = 'finance_staffpayrollprofile'

    def __str__(self):
        return f"Payroll: {self.staff.user.get_full_name()}"

class SalaryPayment(TenantAwareModel):
    """
    Historical record of monthly salary payments.
    """
    profile = models.ForeignKey(StaffPayrollProfile, on_delete=models.CASCADE, related_name='payments')
    month = models.DateField(help_text="The month this salary covers (set to 1st of month)")
    
    gross_salary = models.DecimalField(max_digits=12, decimal_places=2)
    allowances = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    deductions = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    net_salary = models.DecimalField(max_digits=12, decimal_places=2, editable=False)
    
    payment_date = models.DateField(auto_now_add=True)
    reference = models.CharField(max_length=100, blank=True)

    class Meta:
        db_table = 'finance_salarypayment'
        unique_together = ('school', 'profile', 'month')

    def save(self, *args, **kwargs):
        self.net_salary = self.gross_salary + self.allowances - self.deductions
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Salary: {self.profile.staff.user.last_name} ({self.month.strftime('%B %Y')})"

class BillingOperation(TenantAwareModel):
    """
    Tracks the status and outcome of a bulk billing (invoicing) task.
    Prevents duplicate runs and provides progress feedback.
    """
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        PROCESSING = 'PROCESSING', 'Processing'
        COMPLETED = 'COMPLETED', 'Completed'
        FAILED = 'FAILED', 'Failed'

    term = models.ForeignKey('academics.AcademicTerm', on_delete=models.CASCADE)
    operation_type = models.CharField(max_length=50, default="TERM_INVOICE")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    
    total_students = models.PositiveIntegerField(default=0)
    processed_students = models.PositiveIntegerField(default=0)
    total_billed = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    
    error_log = models.TextField(blank=True, null=True)
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'finance_billingoperation'
        ordering = ['-created_at']

    def __str__(self):
        return f"Billing: {self.term} ({self.status})"
