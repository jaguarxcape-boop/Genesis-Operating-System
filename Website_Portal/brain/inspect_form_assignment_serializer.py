import os
import sys
import django

# Set up Django environment
sys.path.append(r'C:\Users\user\Documents\GitHub\St_Francis_Website_And_Portal\Website_Portal')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from staff.serializers import FormAssignmentToTeacherSerializer

serializer = FormAssignmentToTeacherSerializer()
print("Serializer Fields and their required status:")
for field_name, field in serializer.fields.items():
    if field_name == 'is_active':
        print(f"  {field_name}: required={field.required}, default={getattr(field, 'default', 'N/A')}")

print("\nSerializer Validators:")
for validator in serializer.validators:
    print(f"  {validator}")
