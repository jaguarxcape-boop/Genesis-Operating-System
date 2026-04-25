import os
import django
import sys

# Setup Django environment
BASE_DIR = r'c:\Users\user\Documents\GitHub\St_Francis_Website_And_Portal\Website_Portal'
sys.path.insert(0, BASE_DIR)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'portal.settings')
django.setup()

from students.serializers import StudentProfileAdminSerializer
from accounts.models import User, School
import uuid

def test_email_uniqueness_proposals():
    print("--- Starting Email Uniqueness Verification Test ---")
    
    # 1. Setup Test Institutional Context
    unique_ext = str(uuid.uuid4())[:8]
    school_a = School.objects.create(name=f"School A {unique_ext}", subdomain=f"schoola{unique_ext}")
    school_b = School.objects.create(name=f"School B {unique_ext}", subdomain=f"schoolb{unique_ext}")
    
    test_email = f"teacher_{unique_ext}@example.com"
    
    # 2. Create a user in School A with the email
    User.objects.create_user(
        username=f"user_a_{unique_ext}",
        email=test_email,
        password="Pass123!",
        school=school_a
    )
    print(f"Created user in {school_a.name} with email: {test_email}")
    
    # 3. Check uniqueness in School A (Should be TAKEN)
    resp_a = StudentProfileAdminSerializer.propose_credentials(
        school=school_a,
        first_name="Test",
        last_name="User",
        email=test_email
    )
    print(f"Validation in {school_a.name}: is_email_taken = {resp_a.get('is_email_taken')}")
    
    # 4. Check uniqueness in School B (Should be AVAILABLE - institutional scoping)
    resp_b = StudentProfileAdminSerializer.propose_credentials(
        school=school_b,
        first_name="Test",
        last_name="User",
        email=test_email
    )
    print(f"Validation in {school_b.name}: is_email_taken = {resp_b.get('is_email_taken')}")

    # 5. Summary
    if resp_a.get('is_email_taken') == True and resp_b.get('is_email_taken') == False:
        print("✅ SUCCESS: Email uniqueness is correctly scoped to the institution.")
    else:
        print("❌ FAILURE: Email uniqueness check did not behave as expected.")

if __name__ == "__main__":
    test_email_uniqueness_proposals()
