import os
import sys
import django

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))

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

    print("--- SYSTEM RESET COMPLETE ---")

if __name__ == "__main__":
    reset()
