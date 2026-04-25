import os
import django
import sys

# Setup Django environment
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BASE_DIR)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'portal.settings')
django.setup()

from staff.serializers import TeacherProfileAdminSerializer
from accounts.models import User
from academics.models import Department
from staff.models import TeacherProfile
import uuid

def test_faculty_enrollment_with_trigger():
    print("--- Starting Faculty Enrollment Standard Test ---")
    
    # 1. Get a test department
    dept = Department.objects.first()
    if not dept:
        print("No departments found. Please create one.")
        return

    # 2. Mock payload with global standard fields
    unique_id = str(uuid.uuid4())[:8]
    payload = {
        'user_first_name': 'Grace',
        'user_last_name': 'Hopper',
        'user_username': f'grace_{unique_id}',
        'user_email': f'grace_{unique_id}@example.com',
        'user_password': 'SecurePassword123!',
        
        'hire_date': '2026-04-21',
        'department': dept.id,
        'qualification': 'PHD',
        'specialization': 'COMPUTING',
        
        'date_of_birth': '1906-12-09',
        'nationality': 'AMERICAN',
        'national_id': 'US-NAVY-001',
        'marital_status': 'SINGLE',
        'designation': 'HOD',
        'employment_type': 'FULL_TIME',
        'emergency_contact_name': 'Rear Admiral Smith',
        'emergency_contact_phone': '555-0199',
        
        'send_credentials_email': True
    }

    # 3. Create Serializer
    serializer = TeacherProfileAdminSerializer(data=payload)
    
    if serializer.is_valid():
        print("Serializer Validated Successfully.")
        # We wrap in transaction or just clean up later
        try:
            profile = serializer.save()
            print(f"Faculty Member Created: {profile}")
            print(f"Employee ID: {profile.employee_id}")
            print(f"National ID: {profile.national_id}")
            print(f"Designation: {profile.get_designation_display()}")
            print(f"Emergency Contact: {profile.emergency_contact_name}")
            
            # Check User association
            user = profile.user
            print(f"Associated User: {user.username} ({user.email})")
            
            print("--- Verification Successful ---")
            
            # Clean up
            # profile.delete()
            # user.delete()
        except Exception as e:
            print(f"Creation Failed: {str(e)}")
    else:
        print(f"Validation Errors: {serializer.errors}")

if __name__ == "__main__":
    test_faculty_enrollment_with_trigger()
