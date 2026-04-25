import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from academics.models import AcademicTerm, SchoolForm, Subject, Department
from accounts.models import School
from staff.models import TeacherProfile

def check_data():
    school = School.objects.first()
    if not school:
        print("No school found.")
        return

    term = AcademicTerm.objects.filter(is_active=True).first()
    
    from django.apps import apps
    # Use unfiltered_objects to bypass tenant isolation for diagnostics
    for app in apps.get_app_configs():
        if app.name in ['academics', 'accounts', 'students', 'staff', 'attendance', 'finance', 'marketing', 'portal']:
            print(f"App: {app.name}")
            for model in app.get_models():
                manager = getattr(model, 'unfiltered_objects', model.objects)
                count = manager.count()
                if count > 0:
                    print(f"  {model.__name__}: {count}")
    
    print("\nTarget School Audit:")
    for school in School.objects.all():
        active_term = AcademicTerm.unfiltered_objects.filter(school=school, is_active=True).first()
        print(f"School: {school.name} (ID: {school.id}), Active Term: {active_term}")
if __name__ == "__main__":
    check_data()
