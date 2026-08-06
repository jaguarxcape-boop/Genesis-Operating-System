import logging
from decimal import Decimal
from django.db import transaction
from django.core.exceptions import ValidationError
from django.utils import timezone

from finance.payroll_models import (
    PayrollPeriod, PayrollRun, PayrollItem, StaffSalaryAssignment, 
    StatutoryDeductionRule, EmployeeLoan, PayrollApproval, PayrollPolicy
)
from finance.cashbook_models import CashbookEntry, CashbookEntrySource

from staff.models import StaffProfile

logger = logging.getLogger("finance")

class PayrollGenerationService:
    """
    Handles calculating gross pay, statutory deductions, and net pay.
    Optimized for Render Free by batching the run per school.
    """
    
    @classmethod
    @transaction.atomic
    def generate_draft_payroll(cls, period):
        if period.status != PayrollPeriod.Status.DRAFT:
            raise ValidationError("Can only generate items for a DRAFT payroll period.")
            
        # Create or clear run
        run, created = PayrollRun.objects.get_or_create(period=period)
        if not created:
            run.items.all().delete()
            
        school = period.school
        
        # Load statutory rules for this school, fallback to generic?
        # In a real app we might have system defaults, here we fetch school specific ones.
        paye_rule = StatutoryDeductionRule.objects.filter(school=school, rule_type=StatutoryDeductionRule.RuleType.PAYE, is_active=True).first()
        tier1_rule = StatutoryDeductionRule.objects.filter(school=school, rule_type=StatutoryDeductionRule.RuleType.SSNIT_TIER1, is_active=True).first()
        tier2_rule = StatutoryDeductionRule.objects.filter(school=school, rule_type=StatutoryDeductionRule.RuleType.SSNIT_TIER2, is_active=True).first()
        
        assignments = StaffSalaryAssignment.objects.filter(
            school=school, 
            staff__is_active=True
        ).select_related('staff', 'structure').prefetch_related('structure__components')
        
        total_gross = Decimal('0.00')
        total_net = Decimal('0.00')
        total_deductions = Decimal('0.00')
        total_employer_liab = Decimal('0.00')
        
        items_to_create = []
        
        for assignment in assignments:
            basic = assignment.basic_salary
            total_allowances = Decimal('0.00')
            other_deductions = Decimal('0.00')
            taxable_allowances = Decimal('0.00')
            
            breakdown = {
                'basic': float(basic),
                'allowances': [],
                'deductions': []
            }
            
            for comp in assignment.structure.components.all():
                comp_val = comp.value
                if comp.amount_type == 'PERCENTAGE':
                    comp_val = basic * (comp.value / Decimal('100'))
                    
                if comp.type == 'ALLOWANCE':
                    total_allowances += comp_val
                    if comp.is_taxable:
                        taxable_allowances += comp_val
                    breakdown['allowances'].append({'name': comp.name, 'amount': float(comp_val)})
                elif comp.type == 'DEDUCTION':
                    other_deductions += comp_val
                    breakdown['deductions'].append({'name': comp.name, 'amount': float(comp_val)})
                    
            gross_salary = basic + total_allowances
            
            # Statutory: SSNIT Employee (Tier 1 is total 18.5%, Tier 2 is 5%. Employee typically pays 5.5% SSNIT)
            ssnit_employee = Decimal('0.00')
            ssnit_employer = Decimal('0.00')
            tier2_employee = Decimal('0.00')
            tier2_employer = Decimal('0.00')
            
            if tier1_rule:
                ssnit_employee = basic * (tier1_rule.employee_rate / Decimal('100'))
                ssnit_employer = basic * (tier1_rule.employer_rate / Decimal('100'))
            else:
                # Default mock for Ghana: 5.5% employee, 13% employer
                ssnit_employee = basic * Decimal('0.055')
                ssnit_employer = basic * Decimal('0.13')
                
            if tier2_rule:
                tier2_employee = basic * (tier2_rule.employee_rate / Decimal('100'))
                tier2_employer = basic * (tier2_rule.employer_rate / Decimal('100'))
                
            # PAYE (Taxable Income = Basic + Taxable Allowances - SSNIT Employee)
            taxable_income = basic + taxable_allowances - ssnit_employee
            paye_tax = Decimal('0.00')
            if paye_rule and paye_rule.tax_bands:
                # Advanced calculation would iterate bands
                # For simplicity if rule exists but simple:
                paye_tax = taxable_income * Decimal('0.10') # Mock simple 10%
            else:
                paye_tax = taxable_income * Decimal('0.15') if taxable_income > 500 else Decimal('0.00')
                
            # Loans
            loans = EmployeeLoan.objects.filter(school=school, staff=assignment.staff, is_active=True)
            loan_deductions = Decimal('0.00')
            for loan in loans:
                loan_deductions += loan.monthly_deduction
                
            tot_deds = ssnit_employee + tier2_employee + paye_tax + other_deductions + loan_deductions
            net_salary = gross_salary - tot_deds
            
            items_to_create.append(PayrollItem(
                school=school,
                run=run,
                staff=assignment.staff,
                basic_salary=basic,
                total_allowances=total_allowances,
                gross_salary=gross_salary,
                paye_tax=paye_tax,
                ssnit_employee=ssnit_employee,
                ssnit_employer=ssnit_employer,
                tier2_employee=tier2_employee,
                tier2_employer=tier2_employer,
                other_deductions=other_deductions,
                loan_deductions=loan_deductions,
                total_deductions=tot_deds,
                net_salary=net_salary,
                breakdown=breakdown
            ))
            
            total_gross += gross_salary
            total_net += net_salary
            total_deductions += tot_deds
            total_employer_liab += (ssnit_employer + tier2_employer)
            
        PayrollItem.objects.bulk_create(items_to_create)
        
        period.total_gross = total_gross
        period.total_net = total_net
        period.total_deductions = total_deductions
        period.total_employer_liabilities = total_employer_liab
        period.status = PayrollPeriod.Status.VALIDATED
        period.save()
        
        return period

class PayrollApprovalService:
    """
    Handles approving the payroll and triggering journal entries.
    """
    
    @classmethod
    @transaction.atomic
    def request_approval(cls, period, user, comments=""):
        if period.status != PayrollPeriod.Status.VALIDATED:
            raise ValidationError("Only VALIDATED payrolls can be submitted for approval.")
            
        policy = PayrollPolicy.objects.filter(school=period.school).first()
        requires_approval = policy.requires_maker_checker if policy else True

        if not requires_approval:
            # Auto-approve if policy allows
            return cls.approve_and_post(period, user, comments="Auto-approved by policy")

        # Create or update approval workflow
        approval, _ = PayrollApproval.objects.get_or_create(period=period)
        approval.status = PayrollApproval.ApprovalStatus.REQUESTED
        approval.requested_by = user
        approval.requested_at = timezone.now()
        approval.comments = comments
        approval.save()
        return approval

    @classmethod
    @transaction.atomic
    def approve_and_post(cls, period, user, comments=""):
        if period.status != PayrollPeriod.Status.VALIDATED:
            raise ValidationError("Only VALIDATED payrolls can be approved.")

        try:
            approval = period.approval_workflow
            if approval.requested_by == user:
                raise ValidationError("Maker cannot be the Checker. Another authorized user must approve.")
        except PayrollApproval.DoesNotExist:
            approval = PayrollApproval.objects.create(
                period=period,
                status=PayrollApproval.ApprovalStatus.REQUESTED,
                requested_by=user,
                requested_at=timezone.now()
            )

        approval.status = PayrollApproval.ApprovalStatus.APPROVED
        approval.reviewed_by = user
        approval.reviewed_at = timezone.now()
        if comments:
            approval.comments = f"{approval.comments or ''}\nApproval Note: {comments}"
        approval.save()
            
        period.status = PayrollPeriod.Status.APPROVED
        period.approved_by = user
        period.approved_at = timezone.now()
        
        cls._emit_payroll_event(period, user)
        
        period.status = PayrollPeriod.Status.POSTED
        period.save()
        
        return period

    @classmethod
    @transaction.atomic
    def reject_approval(cls, period, user, comments):
        if period.status != PayrollPeriod.Status.VALIDATED:
            raise ValidationError("Only VALIDATED payrolls can be rejected.")

        try:
            approval = period.approval_workflow
        except PayrollApproval.DoesNotExist:
            raise ValidationError("No approval workflow found.")

        approval.status = PayrollApproval.ApprovalStatus.REJECTED
        approval.reviewed_by = user
        approval.reviewed_at = timezone.now()
        approval.comments = f"{approval.comments or ''}\nRejection Note: {comments}"
        approval.save()

        period.status = PayrollPeriod.Status.DRAFT
        period.save()
        
        return period
        
    @classmethod
    def _emit_payroll_event(cls, period, user):
        school = period.school
        total_net = period.total_net

        # Generate Cashbook Entry
        try:
            from finance.bank_models import BankAccount
            bank_account = BankAccount.objects.filter(school=school, is_default_collection=True).first()
            if not bank_account:
                bank_account = BankAccount.objects.filter(school=school, status=BankAccount.Status.ACTIVE).first()
            
            if bank_account:
                bank_account.current_balance -= total_net
                bank_account.save(update_fields=['current_balance'])
                
                CashbookEntry.objects.create(
                    school=school,
                    date=timezone.now().date(),
                    reference=f"PAYROLL-{period.year}-{period.month:02d}",
                    description=f"Payroll for {period.get_month_display()} {period.year}",
                    money_in=Decimal('0.00'),
                    money_out=total_net,
                    running_balance=bank_account.current_balance,
                    source=CashbookEntrySource.PAYROLL,
                    bank_account=bank_account,
                    user=user
                )
        except Exception as e:
            import logging
            logger = logging.getLogger("finance")
            logger.warning(f"CashbookEntry failed for payroll {period.year}-{period.month:02d}: {e}")
        
        total_ssnit = period.run.items.aggregate(
            tot=models.Sum('ssnit_employee') + models.Sum('ssnit_employer')
        )['tot'] or Decimal('0.00')
        
        total_paye = period.run.items.aggregate(
            tot=models.Sum('paye_tax')
        )['tot'] or Decimal('0.00')
        
        total_net = period.total_net
        total_gross = period.total_gross
        
        payload = {
            "period_month": period.month,
            "period_year": period.year,
            "total_gross": str(total_gross),
            "total_net": str(total_net),
            "total_paye": str(total_paye),
            "total_ssnit": str(total_ssnit),
            "total_employer_liabilities": str(period.total_employer_liabilities)
        }
        

