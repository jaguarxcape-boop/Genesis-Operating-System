import os
import sys
import django

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")
django.setup()

from accounts.models import Role
from accounts.api.serializers import RoleSerializer
from django.contrib.auth.models import Permission
from portal.tenant_context import set_current_school_id

r = Role.unfiltered_objects.filter(name__icontains='Accountant').first()
print(f"Testing role: {r.name} (School ID: {r.school_id})")
set_current_school_id(r.school_id)

# The canonical finance capabilities
perms = Permission.objects.filter(
    codename__in=['manage_collections', 'manage_billing', 'manage_student_accounts', 'manage_accounting_reports', 'manage_payroll'],
    content_type__app_label='finance'
)
perm_ids = list(perms.values_list('id', flat=True))
print(f"Sending {len(perm_ids)} canonical capabilities to RoleSerializer...")

req = type('Req', (), {'user': type('U', (), {'school_id': r.school_id, 'role': 'ADMIN', 'is_superuser': True})()})()
serializer = RoleSerializer(instance=r, data={'permissions': perm_ids}, partial=True, context={'request': req})

if not serializer.is_valid():
    print("VALIDATION FAILED:", serializer.errors)
    sys.exit(1)
else:
    saved = serializer.save()
    print("VALIDATION PASSED!")
    print(f"Role now holds {saved.permissions.count()} total permissions (expanded bundles)!")
    print("Sample linked permissions:", list(saved.permissions.values_list('codename', flat=True)))

