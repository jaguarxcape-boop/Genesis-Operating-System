import os
import django
import sys
import traceback

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.contrib.auth import get_user_model
User = get_user_model()

try:
    User.objects.create_superuser(username='genesis_root', username_handle='genesis_root', email='root@genesisos.com', password='admin')
    print('SUCCESS')
except Exception as e:
    traceback.print_exc()
