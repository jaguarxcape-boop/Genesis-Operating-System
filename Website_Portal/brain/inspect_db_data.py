import os
import sys
import django

parent_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if parent_dir not in sys.path:
    sys.path.insert(0, parent_dir)

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import SchoolForm, Subject

def get_mgr(model):
    if hasattr(model, 'unfiltered_objects'):
        return model.unfiltered_objects
    return model.objects

# Print subjects mapped to forms
for f in get_mgr(SchoolForm).filter(name__icontains="JHS"):
    subjects = get_mgr(Subject).filter(forms=f).distinct()
    print(f"Form: {f.name} (ID: {f.id}) - Subjects: {[s.name for s in subjects]}")
