import os
import sys
import django

sys.path.insert(0, os.path.abspath('Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User

richard = User.unfiltered_objects.filter(username_handle__icontains='richard.osei').first()
if richard:
    richard.user_permissions.clear()
    richard.roles.clear()
    richard.save()
    print("SUCCESS: Cleared all permissions and custom roles from Richard Osei!")
    print("Current permissions:", richard.get_all_permissions())
    print("Current custom roles:", list(richard.roles.values_list('name', flat=True)))
else:
    print("ERROR: User Richard Osei not found!")
