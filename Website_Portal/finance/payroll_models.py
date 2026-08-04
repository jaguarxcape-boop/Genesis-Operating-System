from django.db import models
from django.core.validators import MinValueValidator
from decimal import Decimal
import datetime
from django.utils import timezone

from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel, FinanceImmutableModel
from staff.models import StaffProfile
from accounts.models import User

class SalaryComponent(FinanceAuditableModel):
    class ComponentType(models.TextChoices):
        BASIC = 'BASIC', 'Basic Salary'
        ALLOWANCE = 'ALLOWANCE', 'Allowance'
        DEDUCTION = 'DEDUCTION', 'Deduction'
        BONUS = 'BONUS', 'Bonus'
    
    class AmountType(models.TextChoices):
        FIXED = 'FIXED', 'Fixed Amount'
        PERCENTAGE = 'PERCENTAGE', 'Percentage of Basic'

    name = models.CharField(max_length=100)
    type = models.CharField(max_length=20, choices=ComponentType.choices)
    amount_type = models.CharField(max_length=20, choices=AmountType.choices, default=AmountType.FIXED)
    value = models.DecimalField(max_digits=12, decimal_places=2, help_text="Amount or Percentage")
    is_taxable = models.BooleanField(default=True, help_text="Subject to PAYE tax")
    is_pensionable = models.BooleanField(default=True, help_text="Subject to SSNIT/Pension")
    
    class Meta:
        db_table = 'finance_salary_component'
        unique_together = ('school', 'name')

    def __str__(self):
        return f"{self.school.name} - {self.name} ({self.type})"


class SalaryStructure(FinanceAuditableModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    components = models.ManyToManyField(SalaryComponent, related_name="structures", blank=True)

    class Meta:
        db_table = 'finance_salary_structure'
        unique_together = ('school', 'name')

    def __str__(self):
        return f"{self.school.name} - {self.name}"


class StaffSalaryAssignment(FinanceAuditableModel):
    staff = models.OneToOneField(StaffProfile, on_delete=models.CASCADE, related_name="salary_assignment")
    structure = models.ForeignKey(SalaryStructure, on_delete=models.PROTECT, related_name="assignments")
    basic_salary = models.DecimalField(max_digits=12, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])
    
    class Meta:
        db_table = 'finance_staff_salary_assignment'

    def __str__(self):
        return f"{self.staff.user.get_full_name()} - {self.structure.name}"


class StatutoryDeductionRule(FinanceAuditableModel):
    """
    Configuration for PAYE bands and SSNIT rates.
    """
    class RuleType(models.TextChoices):
        PAYE = 'PAYE', 'Income Tax (PAYE)'
        SSNIT_TIER1 = 'SSNIT_TIER1', 'SSNIT Tier 1 (Employer+Employee)'
        SSNIT_TIER2 = 'SSNIT_TIER2', 'SSNIT Tier 2'
        SSNIT_TIER3 = 'SSNIT_TIER3', 'SSNIT Tier 3 (Provident)'

    rule_type = models.CharField(max_length=20, choices=RuleType.choices)
    name = models.CharField(max_length=100)
    employee_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), help_text="Percentage for employee")
    employer_rate = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal('0.00'), help_text="Percentage for employer")
    
    # For PAYE, we can store a JSON of bands. Example: 
    # [{"limit": 490, "rate": 0}, {"limit": 110, "rate": 5}, {"limit": 130, "rate": 10}, {"limit": 3166.67, "rate": 17.5}, {"limit": 16000, "rate": 25}, {"limit": "UNLIMITED", "rate": 30}]
    tax_bands = models.JSONField(blank=True, null=True, help_text="JSON representation of tax bands")
    
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'finance_statutory_deduction_rule'

    def __str__(self):
        return f"{self.name} - {self.rule_type}"


class PayrollPeriod(FinanceAuditableModel):
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        VALIDATED = 'VALIDATED', 'Validated'
        APPROVED = 'APPROVED', 'Approved'
        POSTED = 'POSTED', 'Posted'

    month = models.PositiveSmallIntegerField(choices=[(i, datetime.date(2000, i, 1).strftime('%B')) for i in range(1, 13)])
    year = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    
    total_gross = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    total_net = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    total_deductions = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    total_employer_liabilities = models.DecimalField(max_digits=15, decimal_places=2, default=Decimal('0.00'))
    
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_payrolls")
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'finance_payroll_period'
        unique_together = ('school', 'month', 'year')
        ordering = ['-year', '-month']
        permissions = [
            ("view_payroll", "Can view payroll"),
            ("manage_payroll", "Can manage payroll"),
            ("process_payroll", "Can process payroll"),
            ("approve_payroll", "Can approve payroll"),
            ("view_salary_structures", "Can view salary structures"),
            ("manage_salary_structures", "Can manage salary structures"),
            ("view_payslips", "Can view payslips"),
            ("view_payroll_history", "Can view payroll history"),
        ]

    def __str__(self):
        return f"{self.school.name} - {self.get_month_display()} {self.year}"


class PayrollRun(FinanceAuditableModel):
    """
    Groups payroll items for a specific run. Could be multiple runs per period if batching.
    We will map 1:1 with period for simplicity.
    """
    period = models.OneToOneField(PayrollPeriod, on_delete=models.CASCADE, related_name="run")
    run_date = models.DateTimeField(auto_now_add=True)
    generated_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)

    class Meta:
        db_table = 'finance_payroll_run'

    def __str__(self):
        return f"Run for {self.period}"


class EmployeeLoan(FinanceAuditableModel):
    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="loans")
    principal = models.DecimalField(max_digits=12, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    monthly_deduction = models.DecimalField(max_digits=12, decimal_places=2)
    is_active = models.BooleanField(default=True)
    
    class Meta:
        db_table = 'finance_employee_loan'


class PayrollItem(FinanceImmutableModel):
    """
    Individual payslip for a staff member.
    """
    run = models.ForeignKey(PayrollRun, on_delete=models.CASCADE, related_name="items")
    staff = models.ForeignKey(StaffProfile, on_delete=models.CASCADE, related_name="payslips")
    
    basic_salary = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_allowances = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    gross_salary = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    
    paye_tax = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    ssnit_employee = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    ssnit_employer = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tier2_employee = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    tier2_employer = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    
    other_deductions = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    loan_deductions = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    total_deductions = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    
    net_salary = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))
    
    # Store a snapshot of the breakdown for rendering payslips immutably
    breakdown = models.JSONField(default=dict)

    class Meta:
        db_table = 'finance_payroll_item'
        unique_together = ('run', 'staff')

    def __str__(self):
        return f"{self.staff.user.get_full_name()} - {self.run.period}"

class PayGrade(FinanceAuditableModel):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True, null=True)
    base_salary = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal('0.00'))

    class Meta:
        db_table = 'finance_pay_grade'
        unique_together = ('school', 'name')

    def __str__(self):
        return f"{self.school.name} - {self.name}"

class SalaryScale(FinanceAuditableModel):
    name = models.CharField(max_length=100)
    grades = models.ManyToManyField(PayGrade, related_name="scales")
    
    class Meta:
        db_table = 'finance_salary_scale'
        unique_together = ('school', 'name')

    def __str__(self):
        return f"{self.school.name} - {self.name}"

class PayrollPolicy(FinanceAuditableModel):
    class PayrollFrequency(models.TextChoices):
        MONTHLY = 'MONTHLY', 'Monthly'
        BI_WEEKLY = 'BI_WEEKLY', 'Bi-Weekly'
        WEEKLY = 'WEEKLY', 'Weekly'

    frequency = models.CharField(max_length=20, choices=PayrollFrequency.choices, default=PayrollFrequency.MONTHLY)
    requires_maker_checker = models.BooleanField(default=True, help_text="Require approval before posting")
    lock_date_day = models.PositiveSmallIntegerField(default=25, help_text="Day of the month payroll locks")

    class Meta:
        db_table = 'finance_payroll_policy'

    def __str__(self):
        return f"{self.school.name} Payroll Policy"

class PayrollApproval(FinanceAuditableModel):
    class ApprovalStatus(models.TextChoices):
        REQUESTED = 'REQUESTED', 'Requested'
        REVIEWING = 'REVIEWING', 'Reviewing'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    period = models.OneToOneField(PayrollPeriod, on_delete=models.CASCADE, related_name="approval_workflow")
    status = models.CharField(max_length=20, choices=ApprovalStatus.choices, default=ApprovalStatus.REQUESTED)
    requested_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, related_name="requested_payrolls")
    requested_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_payrolls")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    comments = models.TextField(blank=True, null=True)

    class Meta:
        db_table = 'finance_payroll_approval'

    def __str__(self):
        return f"Approval workflow for {self.period}"
