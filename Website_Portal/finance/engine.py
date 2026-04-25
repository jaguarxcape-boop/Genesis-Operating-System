from django.db import transaction
from decimal import Decimal
from .models import StudentLedgerAccount, Transaction, FeeStructure, FeeCategory
from students.models import StudentEnrollment, StudentProfile
from academics.models import AcademicTerm

class TransactionService:
    """
    Handles secure, atomic financial operations.
    Ensures every transaction balance is mirrored in the Account.
    """

    @staticmethod
    @transaction.atomic
    def process_transaction(ledger, amount, transaction_type, description, payment_method=None, reference=None, operator=None, term=None, category=None, status=None):
        # 1. Create the Transaction Record
        status = status or Transaction.TransactionStatus.SUCCESS
        
        tx = Transaction.objects.create(
            school=ledger.school,
            ledger=ledger,
            amount=amount,
            transaction_type=transaction_type,
            status=status,
            description=description,
            payment_method=payment_method,
            reference_number=reference,
            recorded_by=operator,
            term=term,
            category=category
        )

        # 2. Update Ledger Balance (ONLY IF SUCCESSFUL)
        if status == Transaction.TransactionStatus.SUCCESS:
            if transaction_type == Transaction.TransactionType.INVOICE:
                ledger.balance -= amount
            elif transaction_type == Transaction.TransactionType.PAYMENT:
                ledger.balance += amount
            elif transaction_type == Transaction.TransactionType.ADJUSTMENT:
                ledger.balance += amount
            elif transaction_type == Transaction.TransactionType.REFUND:
                ledger.balance -= amount
            
            ledger.save()
        
        return tx

class InvoiceGenerator:
    """
    Handles bulk and individual invoicing logic.
    """

    @staticmethod
    def apply_fees_to_student(student, term, form, operator=None):
        """
        Applies all applicable fee structures for a specific student, term, and form.
        Ensures idempotency (won't double-invoice the same category in the same term).
        """
        # Get ledger or create it
        ledger, _ = StudentLedgerAccount.objects.get_or_create(
            student=student,
            defaults={'school': student.school}
        )
        
        # Find fee structures for this student's form in this academic year
        structures = FeeStructure.objects.filter(
            form=form,
            academic_year=term.year
        )

        count = 0
        billed = Decimal('0.00')

        for struct in structures:
            # 1. Check Applicability
            is_boarding_student = student.enrollment_type == 'BOARDING'
            
            if struct.applicability == FeeStructure.Applicability.DAY_ONLY and is_boarding_student:
                continue
            if struct.applicability == FeeStructure.Applicability.BOARDING_ONLY and not is_boarding_student:
                continue

            description = f"{struct.category.name} - {term.get_term_display()}"
            
            # Prevent duplicate invoicing for the same category/term/student
            already_invoiced = Transaction.objects.filter(
                ledger=ledger,
                transaction_type=Transaction.TransactionType.INVOICE,
                description=description,
                term=term
            ).exists()

            if not already_invoiced:
                TransactionService.process_transaction(
                    ledger=ledger,
                    amount=struct.amount,
                    transaction_type=Transaction.TransactionType.INVOICE,
                    description=description,
                    term=term,
                    operator=operator,
                    category=struct.category
                )
                count += 1
                billed += struct.amount
        
        return count, billed

    @staticmethod
    def carry_over_balance(student, new_term, operator=None):
        """
        Takes the current ledger balance and creates a 'Balance Brought Forward' 
        transaction for the new term if a debt exists.
        """
        ledger, _ = StudentLedgerAccount.objects.get_or_create(
            student=student,
            defaults={'school': student.school}
        )
        
        current_balance = ledger.balance
        
        # Only rollover negative balances (debts)
        if current_balance < 0:
            arrears_amount = abs(current_balance)
            
            # Prevent double rollover for the same term
            already_rolled = Transaction.objects.filter(
                ledger=ledger,
                transaction_type=Transaction.TransactionType.ADJUSTMENT,
                description__icontains="Balance Brought Forward",
                term=new_term
            ).exists()

            if not already_rolled:
                # We record a 'virtual' adjustment to tag the debt to the new term
                # This doesn't change the actual ledger balance (since it's already negative),
                # but it provides the 'Context' for the new term's report card.
                Transaction.objects.create(
                    school=ledger.school,
                    ledger=ledger,
                    amount=arrears_amount,
                    transaction_type=Transaction.TransactionType.INVOICE,
                    status=Transaction.TransactionStatus.SUCCESS,
                    description=f"Arrears Brought Forward from Previous Term",
                    term=new_term,
                    recorded_by=operator
                )
                return True
        return False

    @staticmethod
    def generate_term_invoices(term, operator=None, perform_rollover=False):
        """
        Invoices all students in the school based on their form's fee structure for the year.
        Typically run at the start of a term.
        """
        active_enrollments = StudentEnrollment.objects.filter(
            academic_year=term.year,
            status='ACTIVE'
        ).select_related('student', 'form')

        total_count = 0
        total_billed = Decimal('0.00')
        rollover_count = 0

        for enrollment in active_enrollments:
            # 1. Handle Rollover if requested
            if perform_rollover:
                if InvoiceGenerator.carry_over_balance(enrollment.student, term, operator):
                    rollover_count += 1

            # 2. Apply current term fees
            count, billed = InvoiceGenerator.apply_fees_to_student(
                student=enrollment.student,
                term=term,
                form=enrollment.form,
                operator=operator
            )
            total_count += count
            total_billed += billed

        return total_count, total_billed, rollover_count
