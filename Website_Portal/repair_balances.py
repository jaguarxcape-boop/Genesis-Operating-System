import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")
django.setup()

from finance.profile_models import StudentFinancialProfile
from finance.billing_models import StudentCharge

fixed_count = 0
for profile in StudentFinancialProfile.unfiltered_objects.all():
    charges = StudentCharge.unfiltered_objects.filter(student_profile=profile)
    
    # Calculate correct outstanding balance from charges
    total_outstanding = sum(c.outstanding_balance for c in charges)
    
    # Check if there is any unallocated credit (payments that exceeded charges)
    # In this simple case, we just assume outstanding_balance should match the sum of unpaid charges.
    if profile.outstanding_balance != total_outstanding:
        print(f"Fixing {profile.student.user.get_full_name()}... {profile.outstanding_balance} -> {total_outstanding}")
        profile.outstanding_balance = total_outstanding
        profile.save(update_fields=['outstanding_balance'])
        fixed_count += 1
        
print(f"Fixed {fixed_count} desynced profiles.")
