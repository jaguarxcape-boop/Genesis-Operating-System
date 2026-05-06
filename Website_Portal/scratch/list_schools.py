import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicTerm, GradeResult
from accounts.models import School, User

for school in School.objects.all():
    print(f"ID: {school.id}, Name: {school.name}")
