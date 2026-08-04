import os
import sys
import django

# Add the Website_Portal directory to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../Website_Portal')))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from rest_framework.test import APIRequestFactory
from accounts.views import UserViewSet
from accounts.models import User

user = User.objects.last()
factory = APIRequestFactory()

# Test the PATCH request to update the password
request = factory.patch(f'/api/admin/accounts/users/{user.uuid}/', {'password': 'newpassword123'}, format='json')
request.user = User.objects.get(username='admin_user') if User.objects.filter(username='admin_user').exists() else User.objects.filter(is_superuser=True).first()

if not request.user:
    request.user = user

view = UserViewSet.as_view({'patch': 'partial_update'})
response = view(request, uuid=user.uuid)

print(f"Status Code: {response.status_code}")
print(f"Response Data: {response.data}")
