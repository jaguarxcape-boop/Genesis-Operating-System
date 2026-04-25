import os
import sys
import django
from decimal import Decimal

# Setup Django environment
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.append(os.path.join(BASE_DIR, 'Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from students.models import StudentProfile, StudentEnrollment
from accounts.models import User
from academics.models import AcademicYear, AcademicTerm, SchoolForm, Department
from finance.models import StudentLedgerAccount, Transaction, FeeCategory, FeeStructure
from django.utils import timezone

def test_automation():
    print("Starting Financial Automation Test...")
    
    # 1. Setup Context
    school_name = "St. Francis Complex"
    from portal.models import School
    school = School.objects.filter(name__icontains=school_name).first()
    if not school:
        print("School not found. Skipping test.")
        return

    # Ensure we have an active year and term
    active_year = AcademicYear.objects.filter(school=school, is_active=True).first()
    active_term = AcademicTerm.objects.filter(school=school, is_active=True).first()
    
    if not active_year or not active_term:
        print("Active year or term not found. Skipping test.")
        return

    # Ensure we have a form and some fee structures
    form = SchoolForm.objects.filter(school=school).first()
    if not form:
        print("No form found. Skipping test.")
        return

    # Create a dummy fee category and structure if none exist
    category, _ = FeeCategory.objects.get_or_create(school=school, name="Test Automation Fee")
    fee_amount = Decimal('100.00')
    FeeStructure.objects.get_or_create(
        school=school,
        category=category,
        academic_year=active_year,
        form=form,
        defaults={'amount': fee_amount}
    )

    # 2. Test Student Creation -> Ledger Creation
    print("\n--- Testing Student Creation ---")
    unique_suffix = int(timezone.now().timestamp())
    username = f"test_student_{unique_suffix}"
    email = f"{username}@example.com"
    
    user = User.objects.create_user(
        username=username,
        email=email,
        password="password123",
        first_name="Test",
        last_name="Automation",
        role=User.Role.STUDENT,
        school=school
    )
    
    profile = StudentProfile.objects.create(
        user=user,
        school=school,
        form=form # Setting form here doesn't trigger enrollment yet, that's manual or via separate logic
    )
    
    # Check if ledger exists
    ledger = StudentLedgerAccount.objects.filter(student=profile).first()
    if ledger:
        print(f"SUCCESS: Ledger created for student {profile.admission_number}")
    else:
        print(f"FAILURE: No ledger found for student {profile.admission_number}")
        return

    # 3. Test Enrollment -> Auto Invoicing
    print("\n--- Testing Enrollment Invoicing ---")
    enrollment = StudentEnrollment.objects.create(
        school=school,
        student=profile,
        academic_year=active_year,
        form=form,
        is_current=True,
        status='ACTIVE'
    )
    
    # Check for transactions
    transactions = Transaction.objects.filter(ledger=ledger, term=active_term)
    if transactions.exists():
        total_invoiced = sum(t.amount for t in transactions)
        print(f"SUCCESS: {transactions.count()} invoices generated. Total: GHS {total_invoiced}")
        print(f"Ledger Balance: GHS {ledger.balance}")
        
        if ledger.balance == -total_invoiced:
             print("SUCCESS: Ledger balance correctly updated.")
        else:
             print(f"FAILURE: Ledger balance mismatch. Expected {-total_invoiced}, got {ledger.balance}")
    else:
        print("FAILURE: No invoices generated upon enrollment.")

    # Cleanup
    # (Optional: delete the test student if desired, but good to keep for manual inspection if needed)
    # profile.delete()
    # user.delete()

if __name__ == "__main__":
    test_automation()
