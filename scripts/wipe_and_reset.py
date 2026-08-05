import os
import sys
import django

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.core.management import call_command
from accounts.models import User, School
from portal.tenant_context import set_genesis_context

def reset():
    print("--- STARTING DATABASE WIPE ---")
    
    # 1. Flush the database
    call_command('flush', '--no-input')
    print("Database flushed successfully.")
    
    # 2. Recreate basic institutional context
    set_genesis_context(True)
    
    # Create the School
    school = School.objects.create(
        name="Advanced Dominion Academy",
        abbreviation="ADA",
        subdomain="advanced-dominion-academy",
        primary_color="#06b6d4",
        secondary_color="#0f172a"
    )
    print(f"School created: {school.name} (Subdomain: {school.subdomain})")
    
    # Create the Institutional Admin
    admin = User.objects.create_user(
        username='admin',
        email='admin@genesis.os',
        password='password123',
        first_name='System',
        last_name='Administrator',
        role='ADMIN',
        school=school
    )
    # The save() method of User will handle the username_handle: admin@advanced-dominion-academy
    print("Tenant Admin 'admin' created with password 'password123'")
    print(f"Login handle: {admin.username_handle}")
    
    print("--- SYSTEM RESET COMPLETE ---")

if __name__ == "__main__":
    reset()
