import os
import sys
import django

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from portal.models import StudentProfile, SchoolForm

forms = SchoolForm.objects.all().order_by('name')
print('Form Distribution:')
print('-' * 60)
print(f"{'Form Name':<25} {'Students':>10} {'Department':<20}")
print('-' * 60)

total = 0
for f in forms:
    count = StudentProfile.objects.filter(user__email__endswith='@stfrancis.edu', form=f).count()
    total += count
    dept_name = f.department.name if f.department else "N/A"
    print(f"{f.name:<25} {count:>10} {dept_name:<20}")

print('-' * 60)
print(f"{'TOTAL':<25} {total:>10}")
print('-' * 60)
