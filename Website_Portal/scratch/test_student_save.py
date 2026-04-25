import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import School, User
from students.models import StudentProfile
from academics.models import SchoolForm
from portal.tenant_context import set_current_school_id

school = School.objects.get(subdomain='st-francis-complex-school')
set_current_school_id(school.id)

user, _ = User.objects.get_or_create(
    username_handle='teststudent@st-francis-complex-school',
    defaults={
        'username': 'teststudent',
        'first_name': 'Test',
        'last_name': 'Student',
        'school': school,
        'role': User.Role.STUDENT
    }
)

form, _ = SchoolForm.objects.get_or_create(school=school, name='Test Form', defaults={'code': 'TEST'})

try:
    prof = StudentProfile(
        user=user,
        school=school,
        form=form,
        gender='MALE',
        guardian_title=StudentProfile.TitleChoices.MR,
        guardian_name='Guardian Name',
        guardian_relationship=StudentProfile.RelationshipChoices.GUARDIAN
    )
    print("Attempting to save...")
    prof.save()
    print("Save successful!")
except Exception as e:
    print(f"Save failed: {e}")
