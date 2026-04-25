import os
import django
import sys

# Set up Django environment
sys.path.append('c:\\Users\\user\\Documents\\GitHub\\St_Francis_Website_And_Portal\\Website_Portal')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User, School
from accounts.api.serializers import UserSerializer
from students.models import StudentProfile, StudentEnrollment
from academics.models import Department, SchoolForm, AcademicYear
from rest_framework.request import Request
from rest_framework.test import APIRequestFactory

def verify_fix():
    print("--- Verifying User Registration Fix ---")
    
    # 1. Setup minimal institutional framework
    school, _ = School.objects.get_or_create(
        name="Test Academy", 
        subdomain="testacad", 
        defaults={'subdomain': 'testacad'}
    )
    
    from portal.tenant_context import set_current_school_id
    set_current_school_id(school.id)
    
    dept, _ = Department.objects.get_or_create(school=school, name="LOWER_PRIMARY")
    form, _ = SchoolForm.objects.get_or_create(school=school, name="Form 1", code="F1", department=dept)
    year, _ = AcademicYear.objects.get_or_create(school=school, year="2026/2027", defaults={"starts_at": "2026-09-01", "is_active": True})
    
    # 2. Prepare payload
    username = f"test_student_{uuid.uuid4().hex[:8]}"
    payload = {
        "username": username,
        "email": None,
        "first_name": "Test",
        "last_name": "Student",
        "role": "STUDENT",
        "school": school.id,
        "password": "testpassword123",
        "profile_data": {
            "gender": "MALE",
            "department": dept.id,
            "form": form.id,
            "guardian_title": "Mr.",
            "guardian_name": "Test Guardian",
            "guardian_relationship": "FATHER",
            "residential_address": "Test Address"
        }
    }
    
    # 3. Trigger Serializer
    from django.contrib.auth.models import AnonymousUser
    factory = APIRequestFactory()
    request = factory.post('/api/admin/accounts/users/')
    request.user = AnonymousUser()
    
    serializer = UserSerializer(data=payload, context={'request': request})
    if serializer.is_valid():
        print("Payload validation successful.")
        user = serializer.save()
        print(f"User created: {user.username_handle}")
        
        # 4. Check profile and enrollment
        profile = getattr(user, 'student_profile', None)
        if profile:
            print(f"Student Profile created with admission number: {profile.admission_number}")
            enrollment = profile.current_enrollment
            if enrollment:
                print(f"Enrollment successful for {enrollment.academic_year} in {enrollment.form}")
            else:
                print("FAILED: Enrollment not automated.")
        else:
            print("FAILED: Student Profile not created.")
    else:
        print("FAILED: Serializer errors:")
        print(serializer.errors)

if __name__ == "__main__":
    import uuid
    try:
        verify_fix()
    except Exception as e:
        print(f"FATAL ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
