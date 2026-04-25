from staff.serializers import TeacherProfileAdminSerializer
from accounts.models import User
from academics.models import Department
from staff.models import TeacherProfile
from accounts.models import School
from portal.tenant_context import set_current_school_id
import uuid

def test_faculty_enrollment_with_trigger():
    print("--- Starting Faculty Enrollment Standard Test ---")
    
    # 0. Setup Tenant Context
    school = School.objects.first()
    set_current_school_id(school.id)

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
        'national_id': f'ID-{unique_id}',
        'marital_status': 'SINGLE',
        'designation': 'HOD',
        'employment_type': 'FULL_TIME',
        'emergency_contact_name': 'Rear Admiral Smith',
        'emergency_contact_phone': '555-0199',
        
        'send_credentials_email': True
    }

    # 3. Create Serializer
    # We pass the school in context so it's available in create()
    serializer = TeacherProfileAdminSerializer(data=payload, context={'school': school})
    
    if serializer.is_valid():
        print("Serializer Validated Successfully.")
        try:
            profile = serializer.save(school=school)
            print(f"Faculty Member Created: {profile}")
            print(f"Employee ID: {profile.employee_id}")
            print(f"National ID: {profile.national_id}")
            print(f"Designation Label: {profile.get_designation_display()}")
            print(f"Emergency Contact: {profile.emergency_contact_name}")
            
            # Check User association
            user = profile.user
            print(f"Associated User: {user.username} ({user.email})")
            
            print("--- Verification Successful ---")
        except Exception as e:
            print(f"Creation Failed: {str(e)}")
            import traceback
            traceback.print_exc()
    else:
        print(f"Validation Errors: {serializer.errors}")

test_faculty_enrollment_with_trigger()
