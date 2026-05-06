import os
import sys
import django

# Set up Django environment
sys.path.append(r'C:\Users\user\Documents\GitHub\St_Francis_Website_And_Portal\Website_Portal')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from staff.serializers import FormAssignmentToTeacherSerializer
from rest_framework import serializers

# Mock data without is_active
# We use IDs that don't necessarily exist since we just want to see if the 'required' check passes
data = {
    'school': 1,
    'teacher': 1,
    'form': 1,
    'term': 1,
}

serializer = FormAssignmentToTeacherSerializer(data=data)

# Check if is_active is required or has a default
is_active_field = serializer.fields['is_active']
print(f"is_active field: required={is_active_field.required}, default={is_active_field.default}")

# Trigger validation
# Note: it might fail on 'does not exist' for the IDs, but it should NOT fail on 'is_active: required'
serializer.is_valid()
print(f"Errors: {serializer.errors}")

if 'is_active' not in serializer.errors:
    print("SUCCESS: is_active is no longer required by the validator!")
else:
    print("FAILURE: is_active is still required.")
