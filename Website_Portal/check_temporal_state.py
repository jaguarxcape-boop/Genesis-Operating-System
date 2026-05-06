import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm

print("--- ACADEMIC YEARS ---")
for y in AcademicYear.unfiltered_objects.all():
    print(f"Year: {y.year} | ID: {y.id} | Active: {y.is_active} | School: {y.school.name}")

print("\n--- ACADEMIC TERMS ---")
for t in AcademicTerm.unfiltered_objects.all():
    print(f"Term: {t.get_term_display()} | Year: {t.year.year} | ID: {t.id} | Active: {t.is_active}")
