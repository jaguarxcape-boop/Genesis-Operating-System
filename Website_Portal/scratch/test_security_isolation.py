import os
import sys
import django

sys.path.insert(0, os.path.abspath('Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from rest_framework.test import APIRequestFactory, force_authenticate
from accounts.models import User, School
from accounts.views import UserViewSet
from portal.tenant_context import set_current_school_id

school = School.objects.first()
set_current_school_id(school.id)

factory = APIRequestFactory()

# Test Richard Osei's Pending Approvals view
richard = User.unfiltered_objects.filter(username_handle__icontains='richard.osei').first()
print("Testing with user:", richard)
print("Richard Osei perms:", richard.get_all_permissions())

req = factory.get('/api/accounts/users/pending/')
force_authenticate(req, user=richard)
req.school_id = school.id
view = UserViewSet.as_view({'get': 'pending'})
res = view(req)

data = res.data.get('results', res.data) if isinstance(res.data, dict) else res.data
print(f"Pending approvals returned for Richard Osei: {len(data)}")
for u in data:
    role = u.get('role') if isinstance(u, dict) else getattr(u, 'role', '')
    name = u.get('first_name', '') + ' ' + u.get('last_name', '') if isinstance(u, dict) else u.get_full_name()
    print(f" - {name} (Role: {role})")
    assert role == 'STUDENT', f"SECURITY FAULT: Staff record '{name}' leaked to student-only manager!"

print("\nSUCCESS: Richard Osei's pending approvals queue is 100% isolated to STUDENT records!")
