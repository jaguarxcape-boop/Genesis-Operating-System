from django.db import transaction
from django.utils import timezone
from decimal import Decimal
from finance.budget_models import Budget, BudgetLine, BudgetRevision, BudgetTransfer
from finance.posting_models import FinancialEvent, FinancialEventType


class BudgetService:
    @staticmethod
    def submit_budget(budget):
        """Submit a budget for approval."""
        if budget.status != Budget.BudgetStatus.DRAFT:
            raise ValueError("Only DRAFT budgets can be submitted.")
        budget.status = Budget.BudgetStatus.SUBMITTED
        budget.save()
        return budget

    @staticmethod
    def approve_budget(budget, approver):
        """Approve a submitted budget."""
        with transaction.atomic():
            if budget.status not in (Budget.BudgetStatus.SUBMITTED, Budget.BudgetStatus.REVISED):
                raise ValueError("Only SUBMITTED or REVISED budgets can be approved.")

            budget.status = Budget.BudgetStatus.APPROVED
            budget.approved_by = approver
            budget.approved_date = timezone.now()
            budget.save()
            return budget

    @staticmethod
    def reject_budget(budget, reason):
        """Reject a submitted budget."""
        if budget.status != Budget.BudgetStatus.SUBMITTED:
            raise ValueError("Only SUBMITTED budgets can be rejected.")
        budget.status = Budget.BudgetStatus.REJECTED
        budget.rejection_reason = reason
        budget.save()
        return budget

    @staticmethod
    def check_budget_availability(budget_line):
        """
        Check remaining budget for a line item.
        Returns dict with availability info. Used as a soft warning check.
        """
        remaining = budget_line.remaining
        utilization = budget_line.utilization_percentage
        return {
            'budget_line_id': budget_line.id,
            'description': budget_line.description,
            'effective_budget': str(budget_line.effective_budget),
            'committed': str(budget_line.committed_amount),
            'actual': str(budget_line.actual_amount),
            'remaining': str(remaining),
            'utilization_pct': str(utilization),
            'over_budget': remaining < 0,
            'warning': utilization >= 80,
        }

    @staticmethod
    def record_commitment(budget_line, amount):
        """Record a commitment (e.g. when a PO is approved) against a budget line."""
        budget_line.committed_amount += Decimal(str(amount))
        budget_line.save()

    @staticmethod
    def record_actual(budget_line, amount):
        """Record actual spending (e.g. when a journal entry posts) against a budget line."""
        budget_line.actual_amount += Decimal(str(amount))
        budget_line.save()

    @staticmethod
    def process_transfer(transfer, approver):
        """Approve and execute a budget transfer between lines."""
        with transaction.atomic():
            if transfer.status != BudgetTransfer.TransferStatus.PENDING:
                raise ValueError("Only PENDING transfers can be processed.")

            from_line = transfer.from_line
            to_line = transfer.to_line
            amount = transfer.amount

            if from_line.remaining < amount:
                raise ValueError(
                    f"Insufficient budget in source line. "
                    f"Available: {from_line.remaining}, Requested: {amount}"
                )

            # Create revision records
            BudgetRevision.objects.create(
                school=from_line.school,
                budget=from_line.budget,
                budget_line=from_line,
                revision_type=BudgetRevision.RevisionType.TRANSFER,
                original_amount=from_line.effective_budget,
                new_amount=from_line.effective_budget - amount,
                reason=f"Transfer to {to_line.description}: {transfer.reason}",
                approved_by=approver,
            )
            BudgetRevision.objects.create(
                school=to_line.school,
                budget=to_line.budget,
                budget_line=to_line,
                revision_type=BudgetRevision.RevisionType.TRANSFER,
                original_amount=to_line.effective_budget,
                new_amount=to_line.effective_budget + amount,
                reason=f"Transfer from {from_line.description}: {transfer.reason}",
                approved_by=approver,
            )

            # Update the budget lines
            from_line.revised_amount = from_line.effective_budget - amount
            from_line.save()
            to_line.revised_amount = to_line.effective_budget + amount
            to_line.save()

            # Approve the transfer
            transfer.status = BudgetTransfer.TransferStatus.APPROVED
            transfer.approved_by = approver
            transfer.approved_date = timezone.now()
            transfer.save(update_fields=['status', 'approved_by', 'approved_date'])

            # Emit financial event
            FinancialEvent.objects.create(
                school=from_line.school,
                event_type=FinancialEventType.BUDGET_TRANSFER,
                source_reference=f"BT-{transfer.id}",
                payload={
                    'transfer_id': transfer.id,
                    'from_line_id': from_line.id,
                    'to_line_id': to_line.id,
                    'amount': str(amount),
                }
            )

            return transfer


class BudgetMonitoringService:
    @staticmethod
    def get_budget_summary(budget):
        """
        Returns an aggregated summary of budget utilization for all lines.
        """
        lines = budget.lines.all()
        summary = {
            'budget_id': budget.id,
            'budget_name': budget.name,
            'status': budget.status,
            'total_budgeted': Decimal('0.00'),
            'total_revised': Decimal('0.00'),
            'total_committed': Decimal('0.00'),
            'total_actual': Decimal('0.00'),
            'total_remaining': Decimal('0.00'),
            'lines': [],
        }

        for line in lines:
            line_data = {
                'id': line.id,
                'description': line.description,
                'department': line.department_name or '',
                'budgeted': str(line.budgeted_amount),
                'revised': str(line.revised_amount),
                'effective': str(line.effective_budget),
                'committed': str(line.committed_amount),
                'actual': str(line.actual_amount),
                'remaining': str(line.remaining),
                'utilization_pct': str(line.utilization_percentage),
                'over_budget': line.remaining < 0,
            }
            summary['lines'].append(line_data)
            summary['total_budgeted'] += line.budgeted_amount
            summary['total_revised'] += line.revised_amount
            summary['total_committed'] += line.committed_amount
            summary['total_actual'] += line.actual_amount
            summary['total_remaining'] += line.remaining

        # Convert decimals to strings for JSON
        for key in ['total_budgeted', 'total_revised', 'total_committed', 'total_actual', 'total_remaining']:
            summary[key] = str(summary[key])

        overall_budget = Decimal(summary['total_budgeted']) if Decimal(summary['total_revised']) == 0 else Decimal(summary['total_revised'])
        if overall_budget > 0:
            summary['overall_utilization_pct'] = str(
                round(((Decimal(summary['total_committed']) + Decimal(summary['total_actual'])) / overall_budget) * 100, 2)
            )
        else:
            summary['overall_utilization_pct'] = '0.00'

        return summary
