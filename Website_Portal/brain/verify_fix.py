import os
import sys
import django

# Set up Django environment
sys.path.append(r'C:\Users\user\Documents\GitHub\St_Francis_Website_And_Portal\Website_Portal')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from staff.serializers import TeacherProfileAdminSerializer
from accounts.models import User, School

# Create a mock school
school, _ = School.objects.get_or_create(name="Test School", abbreviation="TST")

# Mock data without employee_id
data = {
    'school': school.id,
    'user_username': 'testteacher',
    'user_email': 'test@example.com',
    'user_first_name': 'Test',
    'user_last_name': 'Teacher',
    'designation': 'SUBJECT_TEACHER',
    'status': 'ACTIVE',
}

serializer = TeacherProfileAdminSerializer(data=data)
print(f"Validators on serializer: {serializer.validators}")
is_valid = serializer.is_valid()
print(f"Is serializer valid? {is_valid}")
if not is_valid:
    print(f"Errors: {serializer.errors}")
else:
    print("Validation successful!")
