import os
import sys
import django

sys.path.insert(0, os.path.abspath('Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from rest_framework.test import APIRequestFactory, force_authenticate
from accounts.models import User, School, Role
from portal.tenant_context import set_current_school_id
from accounts.views import UserViewSet
from accounts.api.views import RoleViewSet
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType

def run_pen_tests():
    print("\n--- Starting Role Management Security Pen-Tests ---\n")
    
    # 1. Setup Test Data
    school = School.objects.first()
    set_current_school_id(school.id)
    print(f"Using School: {school.subdomain}")
    
    # Root Admin
    root_admin, _ = User.objects.get_or_create(username="rootadmin_test", school=school, defaults={'role': User.Role.ADMIN})
    
    # Delegated Manager
    manager, _ = User.objects.get_or_create(username="delegated_manager_test", school=school, defaults={'role': User.Role.STAFF})
    
    perm_roles = Permission.objects.get(codename='manage_users_roles')
    perm_staff = Permission.objects.get(codename='manage_staff_records')
    
    # Let's find a permission the manager does NOT have
    perm_school = Permission.objects.filter(codename='manage_school_settings').first()
    
    manager.user_permissions.add(perm_roles, perm_staff)
    
    # Ensure system roles exist
    system_admin_role, _ = Role.objects.get_or_create(school=school, slug='admin', defaults={'name': 'Administrator'})

    factory = APIRequestFactory()
    
    # --- TEST 1: Self-Mutation Block ---
    print("TEST 1: Self-Mutation Block (Manager trying to elevate themselves to ADMIN)")
    user_view = UserViewSet.as_view({'patch': 'partial_update'})
    request = factory.patch(f'/api/users/{manager.uuid}/', {'role': 'ADMIN'}, format='json')
    force_authenticate(request, user=manager)
    response = user_view(request, uuid=manager.uuid)
    
    if response.status_code == 403:
        print(" SUCCESS: Self-Mutation blocked with 403 Forbidden.")
    else:
        print(f" FAILED: Self-Mutation returned {response.status_code}. Expected 403.")
        
    # --- TEST 2: Target Hierarchy Guard ---
    print("\nTEST 2: Target Hierarchy Guard (Manager trying to edit Root Admin)")
    request = factory.patch(f'/api/users/{root_admin.uuid}/', {'is_active': False}, format='json')
    force_authenticate(request, user=manager)
    response = user_view(request, uuid=root_admin.uuid)
    
    if response.status_code == 403:
        print(" SUCCESS: Hierarchy Guard blocked editing Root Admin with 403 Forbidden.")
    else:
        print(f" FAILED: Hierarchy Guard returned {response.status_code}. Expected 403.")
        
    # --- TEST 3: Permission Ceiling Enforcer ---
    print("\nTEST 3: Permission Ceiling Enforcer (Manager trying to create a Role with unowned permissions)")
    role_view = RoleViewSet.as_view({'post': 'create'})
    request = factory.post('/api/roles/', {
        'name': 'Super Staff',
        'slug': 'super-staff',
        'permissions': [perm_school.id] if perm_school else []
    }, format='json')
    force_authenticate(request, user=manager)
    response = role_view(request)
    
    if response.status_code == 400 and 'permissions' in response.data:
        print(" SUCCESS: Permission Ceiling blocked creation with 400 ValidationError.")
    else:
        print(f" FAILED: Permission Ceiling returned {response.status_code}. Expected 400 ValidationError on permissions.")

    # --- TEST 4: System Role Protection ---
    print("\nTEST 4: System Role Protection (Manager trying to edit built-in Admin role)")
    role_update_view = RoleViewSet.as_view({'patch': 'partial_update'})
    request = factory.patch(f'/api/roles/{system_admin_role.id}/', {
        'description': 'Hacked Description'
    }, format='json')
    force_authenticate(request, user=manager)
    response = role_update_view(request, pk=system_admin_role.id)
    
    if response.status_code == 400 and 'non_field_errors' in response.data:
        print(" SUCCESS: System Role Protection blocked edit with 400 ValidationError.")
    else:
        print(f" FAILED: System Role Protection returned {response.status_code}. Expected 400 ValidationError.")

    # Cleanup
    manager.delete()
    print("\n--- Pen-Tests Complete ---")

if __name__ == '__main__':
    run_pen_tests()
