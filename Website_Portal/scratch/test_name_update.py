from students.models import StudentProfile
from accounts.models import School, User
from students.serializers import StudentProfileAdminSerializer
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory
from portal.tenant_context import set_current_school_id

import os
import django
import uuid

import sys
# Setup Django environment
sys.path.append('c:\\Users\\user\\Documents\\GitHub\\St_Francis_Website_And_Portal\\Website_Portal')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

def test_nested_update():
    print("--- Testing Nested User Update via Profile Serializer ---")
    
    # 1. Setup
    school, _ = School.objects.get_or_create(name="Test University", subdomain="testuni")
    set_current_school_id(school.id)
    
    user = User(
        username=f"testuser_{uuid.uuid4().hex[:6]}",
        first_name="Original",
        last_name="Name",
        role="STUDENT",
        school=school,
        password="testpassword123"
    )
    user._skip_profile_create = True
    user.save()
    
    from academics.models import Department, SchoolForm
    dept, _ = Department.objects.get_or_create(school=school, name="EARLY_GRADE")
    form, _ = SchoolForm.objects.get_or_create(school=school, department=dept, name="Test Form", code="TF1")
    
    profile = StudentProfile.objects.create(
        user=user,
        school=school,
        admission_number=f"ADM{uuid.uuid4().hex[:4]}",
        gender="MALE",
        department=dept,
        form=form,
        guardian_title="Mr.",
        guardian_name="Test Guardian",
        guardian_relationship="FATHER"
    )
    
    print(f"Original User: {user.first_name} {user.last_name} (Role: {user.role})")
    
    # 2. Prepare payload for update
    payload = {
        "user_first_name": "Updated-First",
        "user_last_name": "Updated-Last",
        "user_other_names": "Middle-Name",
        "user_role": "ADMIN",
        "user_is_approved": True,
        "gender": "FEMALE"
    }
    
    # 3. Simulate Request context
    factory = APIRequestFactory()
    request = factory.patch('/')
    request.user = user # Mocked
    
    serializer = StudentProfileAdminSerializer(instance=profile, data=payload, partial=True)
    
    if serializer.is_valid():
        print("Payload is valid. Performing update...")
        updated_profile = serializer.save()
        
        # 4. Refresh from DB
        user.refresh_from_db()
        print(f"Updated User: {user.first_name} {user.last_name} (Role: {user.role}, Approved: {user.is_approved})")
        print(f"Updated Profile Gender: {updated_profile.gender}")
        
        if user.first_name == "Updated-First" and user.role == "ADMIN" and updated_profile.gender == "FEMALE":
            print("\nSUCCESS: Nested user updates verified!")
        else:
            print("\nFAILURE: Fields did not update as expected.")
    else:
        print(f"VALIDATION FAILED: {serializer.errors}")

if __name__ == "__main__":
    try:
        test_nested_update()
    except Exception as e:
        print(f"FATAL ERROR: {e}")
        import traceback
        traceback.print_exc()
