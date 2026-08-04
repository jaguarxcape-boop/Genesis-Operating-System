import os
import sys
import django

sys.path.insert(0, os.path.abspath('Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import School
from academics.models import Department
from portal.tenant_context import set_genesis_context

def run_migration():
    print("Starting Administrative Department Migration...")
    
    # Enable global context to bypass tenant filtering temporarily
    set_genesis_context(True)
    
    admin_depts = [
        ('ADMINISTRATION', 'Administration'),
        ('MAINTENANCE', 'Maintenance & Grounds'),
        ('SECURITY', 'Security'),
        ('TRANSPORT', 'Transport'),
        ('KITCHEN', 'Kitchen & Cafeteria'),
    ]
    
    schools = School.objects.all()
    print(f"Found {schools.count()} schools.")
    
    for school in schools:
        print(f"\nProcessing school: {school.subdomain}...")
        created_count = 0
        for code, label in admin_depts:
            dept, created = Department.objects.get_or_create(
                school=school,
                name=code,
                defaults={'name': code} # using name=code as per seed_data.py mapping
            )
            if created:
                created_count += 1
                print(f"  + Created {code}")
        print(f"  -> Added {created_count} administrative departments.")
        
    print("\nMigration Complete.")

if __name__ == '__main__':
    run_migration()
