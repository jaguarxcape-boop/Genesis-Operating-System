import os
import sys
import django
from django.core.cache import cache

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

cache.clear()
from accounts.models import User

u = User.unfiltered_objects.filter(username__iexact='sales').first()
print('User Exists:', u is not None)
if u:
    print('Username Handle:', getattr(u, 'username_handle', None))
    print('School ID:', getattr(u, 'school_id', None))
    print('Is Approved:', getattr(u, 'is_approved', None))
    print('Is Active:', getattr(u, 'is_active', None))
    print('Check Password:', u.check_password('44/password/'))
