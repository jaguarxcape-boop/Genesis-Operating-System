import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from finance.payment_models import StudentPayment
from finance.billing_models import StudentCharge
from finance.profile_models import StudentFinancialProfile
from students.models import StudentProfile

for profile in StudentFinancialProfile.unfiltered_objects.all():
    print(f"Student: {profile.student.user.get_full_name()}")
    print(f"  Financial Profile Outstanding Balance: {profile.outstanding_balance}")
    
    print("  Charges:")
    for charge in StudentCharge.unfiltered_objects.filter(student_profile=profile):
        print(f"    - {charge.id}: {charge.fee_category.name} | Amount: {charge.amount} | Paid: {charge.paid_amount} | Status: {charge.status}")
        
    print("  Payments:")
    for payment in StudentPayment.unfiltered_objects.filter(student_profile=profile):
        print(f"    - {payment.id}: {payment.receipt_number} | Amount: {payment.amount} | Method: {payment.payment_method} | Status: {payment.status}")
    print("-" * 40)
