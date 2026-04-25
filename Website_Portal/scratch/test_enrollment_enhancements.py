import os
import django
import sys

# Setup Django
sys.path.append(os.path.join(os.getcwd(), 'Website_Portal'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from students.serializers import StudentProfileAdminSerializer
from accounts.models import User, School
from academics.models import SchoolForm, Department
from django.core.files.uploadedfile import SimpleUploadedFile

def test_auto_generation():
    print("Testing auto-generation of credentials...")
    school = School.objects.first()
    if not school:
        print("No school found, skipping.")
        return

    # Data without username and password
    data = {
        'user_first_name': 'Test',
        'user_last_name': 'Student',
        'other_names': 'Automated',
        'gender': 'MALE',
        'nationality': 'GHANAIAN',
        'religion': 'CHRISTIAN',
        'school': school.id
    }

    serializer = StudentProfileAdminSerializer(data=data)
    if serializer.is_valid():
        profile = serializer.save(school=school)
        rep = serializer.to_representation(profile)
        
        print(f"Generated Username: {rep.get('user_username')}")
        print(f"Generated Password: {rep.get('user_password')}")
        
        user = profile.user
        print(f"User other_names: {user.other_names}")
        print(f"Profile other_names: {profile.other_names}")
        
        assert rep.get('user_username') == 'test.student'
        assert rep.get('user_password') is not None
        assert user.other_names == 'Automated'
        
        print("Auto-generation test passed!")
        
        # Cleanup
        user.delete()
    else:
        print(f"Serializer error: {serializer.errors}")

def test_file_size_validation():
    print("\nTesting file size validation...")
    school = School.objects.first()
    
    # Large file > 2MB
    large_content = b"0" * (2 * 1024 * 1024 + 100)
    large_file = SimpleUploadedFile("big.pdf", large_content, content_type="application/pdf")
    
    data = {
        'user_first_name': 'File',
        'user_last_name': 'Test',
        'birth_certificate': large_file,
        'school': school.id
    }
    
    serializer = StudentProfileAdminSerializer(data=data)
    if not serializer.is_valid():
        print(f"Caught expected error: {serializer.errors.get('birth_certificate')}")
        assert 'File size should not exceed 2MB.' in str(serializer.errors.get('birth_certificate'))
        print("File size validation test passed!")
    else:
        print("Error: Serializer accepted a large file!")

if __name__ == "__main__":
    test_auto_generation()
    test_file_size_validation()
