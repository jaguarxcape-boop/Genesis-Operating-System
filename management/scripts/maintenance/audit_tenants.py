import os
import sys
import django

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import Department, SchoolForm, AcademicYear
from accounts.models import User, School
from portal.tenant_context import get_current_school_id

print("--- AUDIT START ---")
schools = School.objects.all()
print(f"Total Schools: {schools.count()}")
for s in schools:
    print(f"  - School: {s.name} (ID: {s.id}, Subdomain: {s.subdomain})")

users = User.objects.filter(role='ADMIN')
print(f"\nTotal Admins: {users.count()}")
for u in users:
    print(f"  - Admin: {u.username}, Linked School: {u.school.name if u.school else 'NONE'}, School ID: {u.school_id}")

depts = Department.unfiltered_objects.all()
print(f"\nTotal Departments (unfiltered): {depts.count()}")
for d in depts:
    print(f"  - Dept: {d.name}, School: {d.school.name if d.school else 'NONE'}, School ID: {d.school_id}")

forms = SchoolForm.unfiltered_objects.all()
print(f"\nTotal Forms (unfiltered): {forms.count()}")
for f in forms:
    print(f"  - Form: {f.name}, School: {f.school.name if f.school else 'NONE'}, School ID: {f.school_id}")

print("\n--- CURRENT CONTEXT ---")
print(f"get_current_school_id(): {get_current_school_id()}")
print("--- AUDIT END ---")
