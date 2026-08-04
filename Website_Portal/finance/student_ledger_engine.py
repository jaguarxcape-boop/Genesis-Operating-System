from decimal import Decimal
from itertools import chain
from operator import attrgetter

from finance.billing_models import StudentCharge
from finance.payment_models import StudentPayment
from finance.adjustment_models import FinancialAdjustment

class StudentLedgerService:
    @staticmethod
    def get_student_statement(student_profile, filters=None):
        """
        Dynamically generates the complete chronological statement of account
        for a student by combining charges, payments, and adjustments.
        """
        if filters is None:
            filters = {}

        # 1. Fetch Charges
        charges_qs = StudentCharge.objects.filter(student_profile=student_profile)
        if 'academic_year' in filters and filters['academic_year']:
            charges_qs = charges_qs.filter(academic_year_id=filters['academic_year'])
        if 'term' in filters and filters['term']:
            charges_qs = charges_qs.filter(term_id=filters['term'])
        if 'fee_category' in filters and filters['fee_category']:
            charges_qs = charges_qs.filter(fee_category_id=filters['fee_category'])
        
        # 2. Fetch Payments
        payments_qs = StudentPayment.objects.filter(student_profile=student_profile, status=StudentPayment.PaymentStatus.COMPLETED)
        if 'payment_method' in filters and filters['payment_method']:
            payments_qs = payments_qs.filter(payment_method=filters['payment_method'])
            
        # 3. Fetch Adjustments
        from finance.adjustment_models import AdjustmentApplication
        adj_apps = AdjustmentApplication.objects.filter(
            charge__student_profile=student_profile,
            adjustment__status=FinancialAdjustment.AdjustmentStatus.APPLIED
        )
        
        # Convert to common format
        ledger_entries = []
        
        # Process Charges
        for charge in charges_qs:
            ledger_entries.append({
                'id': f"charge_{charge.id}",
                'date': charge.created_at,
                'ref_no': f"INV-{charge.id}",
                'type': 'CHARGE',
                'description': f"{charge.fee_category.name} ({charge.term.get_term_display()} {charge.academic_year.year})",
                'debit': float(charge.amount),
                'credit': float('0.00'),
                'method': '-',
                'status': charge.status,
                'created_by': '-', # Or created_by name if available
                'academic_year': charge.academic_year.year,
                'term': charge.term.get_term_display(),
                'fee_category': charge.fee_category.name,
            })
            
        # Process Payments
        for payment in payments_qs:
            ledger_entries.append({
                'id': f"payment_{payment.id}",
                'date': payment.created_at,
                'ref_no': payment.receipt_number,
                'type': 'PAYMENT',
                'description': f"Payment - {payment.get_payment_method_display()}",
                'debit': float('0.00'),
                'credit': float(payment.amount),
                'method': payment.get_payment_method_display(),
                'status': payment.status,
                'created_by': payment.collected_by.get_full_name() if payment.collected_by else 'System',
                'academic_year': '-',
                'term': '-',
                'fee_category': '-',
            })
            
        # Process Adjustments
        for app in adj_apps:
            adj = app.adjustment
            ledger_entries.append({
                'id': f"adj_app_{app.id}",
                'date': app.created_at,
                'ref_no': adj.adjustment_number,
                'type': 'ADJUSTMENT',
                'description': f"{adj.get_adjustment_type_display()} applied to {app.charge.fee_category.name}",
                'debit': float('0.00'),
                'credit': float(app.amount_applied),
                'method': '-',
                'status': adj.status,
                'created_by': adj.approved_by.get_full_name() if adj.approved_by else (adj.requested_by.get_full_name() if adj.requested_by else 'System'),
                'academic_year': app.charge.academic_year.year,
                'term': app.charge.term.get_term_display(),
                'fee_category': app.charge.fee_category.name,
            })

        # Sort chronologically
        ledger_entries.sort(key=lambda x: x['date'])
        
        # Calculate running balance and summary
        running_balance = Decimal('0.00')
        total_charges = Decimal('0.00')
        total_payments = Decimal('0.00')
        total_adjustments = Decimal('0.00')
        last_payment_date = None
        
        for entry in ledger_entries:
            if entry['type'] == 'CHARGE':
                running_balance += Decimal(str(entry['debit']))
                total_charges += Decimal(str(entry['debit']))
            elif entry['type'] == 'PAYMENT':
                running_balance -= Decimal(str(entry['credit']))
                total_payments += Decimal(str(entry['credit']))
                if not last_payment_date or entry['date'] > last_payment_date:
                    last_payment_date = entry['date']
            elif entry['type'] == 'ADJUSTMENT':
                running_balance -= Decimal(str(entry['credit']))
                total_adjustments += Decimal(str(entry['credit']))
                
            entry['balance'] = float(running_balance)
            entry['date'] = entry['date'].isoformat()
            
        # Payment Status
        payment_status = 'Pending'
        if running_balance <= 0 and total_charges > 0:
            payment_status = 'Paid in Full'
        elif running_balance > 0 and total_payments > 0:
            payment_status = 'Partially Paid'
            
        summary = {
            'total_charges': float(total_charges),
            'total_payments': float(total_payments),
            'total_adjustments': float(total_adjustments),
            'current_outstanding': float(running_balance),
            'last_payment_date': last_payment_date.isoformat() if last_payment_date else None,
            'payment_status': payment_status,
        }
        
        outstanding_charges = []
        for charge in charges_qs:
            if charge.outstanding_balance > 0:
                outstanding_charges.append({
                    'id': charge.id,
                    'fee_category': charge.fee_category.name,
                    'amount_due': float(charge.outstanding_balance),
                    'due_date': charge.due_date.isoformat() if charge.due_date else None,
                    'status': charge.get_status_display()
                })
                
        return {
            'entries': ledger_entries,
            'summary': summary,
            'outstanding_charges': outstanding_charges
        }
