import os
import sys
import django

parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User

for u in User.objects.all():
    print(f"Username: {u.username} | Role: {u.role} | Full Name: {u.get_full_name()}")
