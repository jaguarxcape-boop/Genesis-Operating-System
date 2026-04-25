import os
import django
import sys
from decimal import Decimal
from finance.models import Transaction, StudentLedgerAccount, FeeStructure
from students.models import StudentProfile
from academics.models import AcademicYear
from django.db import transaction
# Setup Django
sys.path.append(os.getcwd())
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()
def reset_and_rebill():
    print("Starting Global Financial Reset...")
    with transaction.atomic():
        # 1. Wipe all transactions
        tx_count = Transaction.unfiltered_objects.all().count()
        Transaction.unfiltered_objects.all().delete()
        print(f"Wiped {tx_count} transactions.")
        
        # 2. Reset all ledger balances
        ledger_count = StudentLedgerAccount.unfiltered_objects.all().count()
        StudentLedgerAccount.unfiltered_objects.all().update(balance=Decimal('0.00'))
        print(f"Reset {ledger_count} student ledgers to GHS 0.00.")
        
        # 3. Identify context for rebilling
        active_year = AcademicYear.unfiltered_objects.filter(is_active=True).first()
        if not active_year:
            print("ERROR: No active academic year found. Rebilling aborted.")
            return

        print(f"Rebilling for Academic Year: {active_year}")
        
        # 4. Perform rebilling
        students = StudentProfile.unfiltered_objects.filter(is_active=True).select_related('user', 'ledger', 'form')
        
        processed = 0
        invoiced_total = 0
        
        for student in students:
            if not student.form:
                continue
                
            # Find fee structure for this student's class
            structures = FeeStructure.unfiltered_objects.filter(
                academic_year=active_year,
                form=student.form
            )
            
            student_debt = Decimal('0.00')
            
            for fs in structures:
                # Create the fresh invoice
                Transaction.objects.create(
                    school=student.school,
                    ledger=student.ledger,
                    transaction_type=Transaction.TransactionType.INVOICE,
                    amount=fs.amount,
                    category=fs.category,
                    description=f"Automated Billing | {fs.category.name} | {active_year.year}",
                    recorded_by=None # System automation
                )
                student_debt += fs.amount
                invoiced_total += 1
            
            # Update the ledger balance
            # Balance = -Debt (since negative means debt in this model)
            if student_debt > 0:
                student.ledger.balance = -student_debt
                student.ledger.save()
            
            processed += 1
            if processed % 100 == 0:
                print(f"Processed {processed} students...")

        print(f"Successfully rebilled {processed} students.")
        print(f"Created {invoiced_total} new invoice records.")
        print("Financial Reset Complete.")

if __name__ == "__main__":
    reset_and_rebill()