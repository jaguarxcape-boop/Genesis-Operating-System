import os
import sys
import django

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User, School
from accounts.api.serializers import UserSerializer
from django.test import RequestFactory
import json

def run_diag():
    school = School.objects.first()
    if not school:
        print("Error: No school found in DB.")
        return

    admin = User.objects.filter(is_superuser=True).first()
    if not admin:
        print("Error: No admin found in DB.")
        return

    data = {
        'username': 'diag_student_1',
        'first_name': 'Diag',
        'last_name': 'Student',
        'role': 'STUDENT',
        'school': school.id,
        'profile_data': {
            'gender': 'MALE',
            'department': 1,
            'form': 1,
            'guardian_name': 'Diag Guardian',
            'guardian_title': 'Mr.',
            'guardian_relationship': 'FATHER'
        }
    }

    rf = RequestFactory()
    request = rf.post('/api/admin/accounts/users/', data=json.dumps(data), content_type='application/json')
    request.user = admin

    serializer = UserSerializer(data=data, context={'request': request})
    print(f"Is Valid: {serializer.is_valid()}")
    if not serializer.is_valid():
        print(f"Errors: {serializer.errors}")
    else:
        try:
            user = serializer.save()
            print(f"Success: Created user {user.username} for school {user.school.name}")
        except Exception as e:
            print(f"Exception during save: {str(e)}")
            import traceback
            traceback.print_exc()

if __name__ == "__main__":
    run_diag()
