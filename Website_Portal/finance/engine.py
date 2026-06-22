from django.db import transaction
from django.conf import settings
from django.utils import timezone
from decimal import Decimal
from .models import StudentLedgerAccount, Transaction, FeeStructure, FeeCategory, BillingOperation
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
        status = status or Transaction.TransactionStatus.SUCCESS
        amount = Decimal(str(amount))
        ledger = StudentLedgerAccount.unfiltered_objects.select_for_update().get(pk=ledger.pk)
        
        # 1. Update Ledger Balance (ONLY IF SUCCESSFUL) FIRST
        if status == Transaction.TransactionStatus.SUCCESS:
            if transaction_type == Transaction.TransactionType.INVOICE:
                ledger.balance -= amount
            elif transaction_type == Transaction.TransactionType.PAYMENT:
                ledger.balance += amount
            elif transaction_type == Transaction.TransactionType.ADJUSTMENT:
                ledger.balance += amount
            elif transaction_type == Transaction.TransactionType.REFUND:
                ledger.balance -= amount
            
            ledger.save(update_fields=['balance', 'last_updated'])

        # 2. Create the Transaction Record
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
        
        return tx


class RolloverService:
    """
    Posts balance carry-forward as a true accounting event.
    The closing transaction zeroes the source period and the opening transaction
    restores the same balance in the destination period, so the ledger balance
    is unchanged after the pair posts.
    """

    @staticmethod
    @transaction.atomic
    def carry_forward_balance(ledger, closing_term, opening_term, source_label, target_label, reference_base, operator=None):
        ledger = StudentLedgerAccount.unfiltered_objects.select_for_update().get(pk=ledger.pk)
        balance = ledger.balance
        if balance == 0:
            return []

        close_reference = f"{reference_base}:CLOSE"
        open_reference = f"{reference_base}:OPEN"
        already_posted = Transaction.objects.filter(
            ledger=ledger,
            reference_number__in=[close_reference, open_reference],
        ).exists()
        if already_posted:
            return []

        amount = abs(balance)
        if balance < 0:
            close_type = Transaction.TransactionType.ADJUSTMENT
            open_type = Transaction.TransactionType.INVOICE
            close_description = f"Balance Carried Forward - {source_label} Close"
            open_description = f"Balance Brought Forward - {target_label} Open"
        else:
            close_type = Transaction.TransactionType.REFUND
            open_type = Transaction.TransactionType.ADJUSTMENT
            close_description = f"Credit Balance Carried Forward - {source_label} Close"
            open_description = f"Credit Balance Brought Forward - {target_label} Open"

        close_tx = TransactionService.process_transaction(
            ledger=ledger,
            amount=amount,
            transaction_type=close_type,
            status=Transaction.TransactionStatus.SUCCESS,
            description=close_description,
            reference=close_reference,
            operator=operator,
            term=closing_term,
        )
        open_tx = TransactionService.process_transaction(
            ledger=ledger,
            amount=amount,
            transaction_type=open_type,
            status=Transaction.TransactionStatus.SUCCESS,
            description=open_description,
            reference=open_reference,
            operator=operator,
            term=opening_term,
        )
        return [close_tx, open_tx]


class DebtAgingService:
    """
    Calculates debt aging from invoice dates.
    Payments and adjustments are ledger-level credits, so this uses FIFO:
    the oldest invoices are considered paid first and any remaining unpaid
    invoice amount keeps that invoice's original timestamp for aging.
    """

    BUCKETS = (
        ("Current", 0, 30),
        ("31-60 Days", 31, 60),
        ("61-90 Days", 61, 90),
        ("91-180 Days", 91, 180),
        ("180+ Days", 181, None),
    )

    @classmethod
    def bucket_for_age(cls, days_old):
        for name, minimum, maximum in cls.BUCKETS:
            if days_old >= minimum and (maximum is None or days_old <= maximum):
                return name
        return "Current"

    @classmethod
    def outstanding_invoice_portions(cls, ledger):
        invoices = list(Transaction.objects.filter(
            ledger=ledger,
            transaction_type=Transaction.TransactionType.INVOICE,
            status=Transaction.TransactionStatus.SUCCESS,
        ).order_by('timestamp', 'id'))

        credits = Transaction.objects.filter(
            ledger=ledger,
            transaction_type__in=[
                Transaction.TransactionType.PAYMENT,
                Transaction.TransactionType.ADJUSTMENT,
            ],
            status=Transaction.TransactionStatus.SUCCESS,
        ).order_by('timestamp', 'id')
        available_credit = sum((tx.amount for tx in credits), Decimal("0.00"))

        outstanding = []
        for invoice in invoices:
            unpaid = invoice.amount
            if available_credit > 0:
                applied = min(unpaid, available_credit)
                unpaid -= applied
                available_credit -= applied
            if unpaid > 0:
                outstanding.append((invoice, unpaid))
        return outstanding

    @classmethod
    def calculate_school_aging(cls, school, as_of=None):
        as_of = as_of or timezone.now()
        as_of_date = as_of.date()
        aggregate = {name: Decimal("0.00") for name, _minimum, _maximum in cls.BUCKETS}
        students = []

        ledgers = StudentLedgerAccount.objects.filter(
            school=school,
            balance__lt=0,
        ).select_related('student__user')

        for ledger in ledgers:
            student_buckets = {name: Decimal("0.00") for name in aggregate}
            oldest_unpaid_date = None
            for invoice, amount in cls.outstanding_invoice_portions(ledger):
                invoice_date = invoice.timestamp.date()
                days_old = max((as_of_date - invoice_date).days, 0)
                bucket = cls.bucket_for_age(days_old)
                student_buckets[bucket] += amount
                aggregate[bucket] += amount
                if oldest_unpaid_date is None or invoice_date < oldest_unpaid_date:
                    oldest_unpaid_date = invoice_date

            total = sum(student_buckets.values(), Decimal("0.00"))
            if total > 0:
                students.append({
                    'ledger_id': ledger.id,
                    'student_id': ledger.student_id,
                    'student_name': ledger.student.user.get_full_name(),
                    'admission_number': ledger.student.admission_number,
                    'total_outstanding': float(total),
                    'oldest_unpaid_invoice_date': oldest_unpaid_date.isoformat() if oldest_unpaid_date else None,
                    'buckets': {name: float(amount) for name, amount in student_buckets.items()},
                })

        return {
            'aggregate': [{'name': name, 'value': float(amount)} for name, amount in aggregate.items()],
            'students': students,
        }

class InvoiceGenerator:
    """
    Handles bulk and individual invoicing logic.
    """

    @staticmethod
    def apply_fees_to_student(student, term, form, operator=None, all_structures=None, existing_invoices=None, ledger=None):
        """
        Applies all applicable fee structures for a specific student, term, and form.
        Ensures idempotency (won't double-invoice the same category in the same term).
        
        Optional optimization parameters:
        - all_structures: List of FeeStructure records for the entire year.
        - existing_invoices: Set of (ledger_id, description, term_id) tuples.
        - ledger: Pre-fetched StudentLedgerAccount for the student.
        """
        # 1. Get ledger
        if not ledger:
            ledger, _ = StudentLedgerAccount.objects.get_or_create(
                student=student,
                defaults={'school': student.school}
            )
        
        # 2. Pick applicable fee structures
        if all_structures is not None:
            # Optimized filtering in memory
            candidates = [
                s for s in all_structures 
                if (s.form_id == form.id or s.form_id is None) and
                   (s.department_id == form.department_id or s.department_id is None)
            ]
        else:
            from django.db.models import Q
            candidates = FeeStructure.objects.filter(
                Q(form=form) | Q(form__isnull=True),
                Q(department=form.department) | Q(department__isnull=True),
                academic_year=term.year
            ).select_related('category', 'form', 'department')

        selected_by_category = {}
        for struct in sorted(
            candidates,
            key=lambda item: (
                1 if item.form_id == form.id else 0,
                1 if item.department_id == form.department_id else 0,
                item.id,
            ),
            reverse=True,
        ):
            is_boarding_student = student.enrollment_type == 'BOARDING'
            if struct.applicability == FeeStructure.Applicability.DAY_ONLY and is_boarding_student:
                continue
            if struct.applicability == FeeStructure.Applicability.BOARDING_ONLY and not is_boarding_student:
                continue
            selected_by_category.setdefault(struct.category_id, struct)

        structures = selected_by_category.values()

        count = 0
        billed = Decimal('0.00')

        for struct in structures:
            description = f"{struct.category.name} - {term.get_term_display()}"
            
            # Prevent duplicate invoicing
            if existing_invoices is not None:
                # Optimized check in memory
                already_invoiced = (ledger.id, description, term.id) in existing_invoices
            else:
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
                
                # Update in-memory existing_invoices if provided
                if existing_invoices is not None:
                    existing_invoices.add((ledger.id, description, term.id))
        
        return count, billed

    @staticmethod
    def carry_over_balance(student, new_term, operator=None):
        """
        Takes the current ledger balance and creates a 'Balance Brought Forward' 
        transaction for the new term if a debt or credit exists.
        """
        ledger, _ = StudentLedgerAccount.objects.get_or_create(
            student=student,
            defaults={'school': student.school}
        )
        
        current_balance = ledger.balance
        
        # Rollover any non-zero balance (both debts and credits)
        if current_balance != 0:
            # Global lookup for chronologically previous term, crossing year boundaries
            previous_term = AcademicTerm.objects.filter(
                school=new_term.school,
                starts_on__lt=new_term.starts_on
            ).order_by('-starts_on').first() if new_term.starts_on else None
            
            posted = RolloverService.carry_forward_balance(
                ledger=ledger,
                closing_term=previous_term,
                opening_term=new_term,
                source_label="Previous Term",
                target_label=new_term.get_term_display(),
                reference_base=f"TERM-ROLLOVER:{new_term.id}:LEDGER:{ledger.id}",
                operator=operator,
            )
            return bool(posted)
        return False

    @staticmethod
    def close_financial_year(current_year, operator=None):
        """
        Executes a bulk financial rollover for an entire academic year.
        Transitions all non-zero ledger balances into the first term of the next academic year.
        """
        from academics.models import AcademicYear, AcademicTerm
        
        # 1. Identify the Next Academic Year
        next_year = AcademicYear.objects.filter(
            school=current_year.school,
            starts_at__gt=current_year.starts_at
        ).order_by('starts_at').first()
        
        if not next_year:
            raise ValueError(f"Cannot close {current_year.year}: No subsequent academic year exists.")
            
        # 2. Identify the First Term of the Next Year
        first_term_next_year = AcademicTerm.objects.filter(
            year=next_year
        ).order_by('starts_on').first()
        
        if not first_term_next_year:
            raise ValueError(f"Cannot close {current_year.year}: The incoming year ({next_year.year}) has no terms defined.")
            
        # 3. Identify the Last Term of the Current Year (for closing references)
        last_term_current_year = AcademicTerm.objects.filter(
            year=current_year
        ).order_by('-starts_on').first()

        # 4. Perform the Rollover on all active ledgers with a balance
        ledgers = StudentLedgerAccount.objects.filter(
            school=current_year.school
        ).exclude(balance=0)
        
        count = 0
        for ledger in ledgers:
            posted = RolloverService.carry_forward_balance(
                ledger=ledger,
                closing_term=last_term_current_year,
                opening_term=first_term_next_year,
                source_label=f"{current_year.year} Close",
                target_label=f"{next_year.year} Open",
                reference_base=f"YEAR-ROLLOVER:{current_year.id}:LEDGER:{ledger.id}",
                operator=operator,
            )
            if posted:
                count += 1
                
        return count

    @staticmethod
    def generate_term_invoices(term, operator=None, billing_op=None):
        """
        Invoices all students in the school based on their form's fee structure for the year.
        Highly optimized for bulk execution and memory efficiency.
        """
        # 1. Fetch ALL relevant FeeStructures for the year once
        all_fee_structures = list(FeeStructure.objects.filter(
            school=term.school,
            academic_year=term.year
        ).select_related('category', 'form', 'department'))

        # 2. Fetch ALL existing Invoices for this term to avoid duplicate queries
        # We use values_list for memory efficiency
        existing_invoices = set(Transaction.objects.filter(
            school=term.school,
            term=term,
            transaction_type=Transaction.TransactionType.INVOICE
        ).values_list('ledger_id', 'description', 'term_id'))

        # 3. Identify students to be billed
        enrollment_qs = StudentEnrollment.objects.filter(
            school=term.school,
            academic_year=term.year,
            status='ACTIVE'
        ).select_related('student__user', 'form', 'form__department')
        
        total_students = enrollment_qs.count()
        
        if billing_op:
            billing_op.status = BillingOperation.Status.PROCESSING
            billing_op.total_students = total_students
            billing_op.save(update_fields=['status', 'total_students'])

        total_count = 0
        total_billed = Decimal('0.00')
        
        # 4. Process in chunks to prevent memory spikes (SIGKILL on low-tier hosting)
        CHUNK_SIZE = settings.IMPORT_CHUNK_SIZE
        
        for i in range(0, total_students, CHUNK_SIZE):
            chunk = enrollment_qs[i:i + CHUNK_SIZE]
            
            # Atomic transaction per chunk ensures database integrity without locking the whole table
            with transaction.atomic():
                for enrollment in chunk:
                    try:
                        # 1. Apply current term fees (it handles ledger creation internally if missing)
                        count, billed = InvoiceGenerator.apply_fees_to_student(
                            student=enrollment.student,
                            term=term,
                            form=enrollment.form,
                            operator=operator,
                            all_structures=all_fee_structures,
                            existing_invoices=existing_invoices,
                            ledger=None # Let it fetch/create per student to stay memory safe
                        )
                        total_count += count
                        total_billed += billed
                    except Exception as e:
                        if billing_op:
                            billing_op.error_log = (billing_op.error_log or "") + f"\nError Student {enrollment.student_id}: {str(e)}"
                            billing_op.save(update_fields=['error_log'])
                        continue

            # Update progress after each chunk
            if billing_op:
                processed = min(i + CHUNK_SIZE, total_students)
                billing_op.processed_students = processed
                billing_op.total_billed = total_billed
                billing_op.save(update_fields=['processed_students', 'total_billed'])

        if billing_op:
            billing_op.status = BillingOperation.Status.COMPLETED
            billing_op.completed_at = timezone.now()
            billing_op.save(update_fields=['status', 'completed_at'])

        return total_count, total_billed

class BillingService:
    """
    Provides unified fee breakdown and debt calculations.
    """

    @classmethod
    def get_term_fee_breakdown(cls, ledger, term):
        from .models import Transaction
        from decimal import Decimal

        term_invoices = Transaction.objects.filter(
            ledger=ledger,
            term=term,
            transaction_type=Transaction.TransactionType.INVOICE,
            status=Transaction.TransactionStatus.SUCCESS
        ).select_related('category')

        breakdown = []
        term_total = Decimal('0.00')

        for invoice in term_invoices:
            cat_name = invoice.category.name if invoice.category else (invoice.description or "General Fee")
            breakdown.append({
                'category': cat_name,
                'amount': float(invoice.amount)
            })
            term_total += invoice.amount

        # Calculate Arrears using FIFO logic
        outstanding = DebtAgingService.outstanding_invoice_portions(ledger)
        
        arrears = Decimal('0.00')
        for invoice, unpaid_amount in outstanding:
            if invoice.term_id != term.id:
                arrears += unpaid_amount

        credit_balance = ledger.balance if ledger.balance > 0 else Decimal('0.00')
        total_payable = abs(ledger.balance) if ledger.balance < 0 else Decimal('0.00')

        return {
            'breakdown': breakdown,
            'term_total': float(term_total),
            'arrears': float(arrears),
            'total_payable': float(total_payable),
            'credit_balance': float(credit_balance),
            'is_clear': ledger.balance >= 0,
            'currency': 'GH₵'
        }

