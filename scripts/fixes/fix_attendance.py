import os
import sys
import django

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from portal.models import ClassAttendanceSession
from portal.tenant_context import set_genesis_context
from accounts.models import School

# Enable genesis context to bypass tenant filtering, or set the current school
set_genesis_context(True)

# Find all sessions that are not submitted
sessions = ClassAttendanceSession.objects.filter(is_submitted=False)
count = sessions.count()

if count > 0:
    print(f"Updating {count} unsubmitted sessions to is_submitted=True...")
    sessions.update(is_submitted=True)
    print("Done!")
else:
    print("No unsubmitted sessions found.")
