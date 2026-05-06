import os
import django
from datetime import date

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm

# 1. Ensure 2025/2026 is the active year
year_2526 = AcademicYear.unfiltered_objects.filter(year="2025/2026").first()
if year_2526:
    AcademicYear.unfiltered_objects.all().update(is_active=False)
    year_2526.is_active = True
    year_2526.save()
    print(f"Set {year_2526.year} as the only active year.")
else:
    print("Warning: 2025/2026 year not found!")

# 2. Ensure First Term of 2025/2026 is the active term
if year_2526:
    AcademicTerm.unfiltered_objects.filter(year=year_2526).update(is_active=False)
    first_term = AcademicTerm.unfiltered_objects.filter(year=year_2526, term='FIRST_TERM').first()
    
    if first_term:
        first_term.is_active = True
        if not first_term.starts_on:
            first_term.starts_on = date(2025, 9, 1)
        if not first_term.ends_on:
            first_term.ends_on = date(2025, 12, 15)
        first_term.save()
        print(f"Set {year_2526.year} First Term as active.")
    else:
        # Create it if missing
        first_term = AcademicTerm.objects.create(
            school=year_2526.school,
            year=year_2526,
            term='FIRST_TERM',
            is_active=True,
            starts_on=date(2025, 9, 1),
            ends_on=date(2025, 12, 15)
        )
        print(f"Created and set {year_2526.year} First Term as active.")

# 3. Check for 2024/2025
year_2425 = AcademicYear.unfiltered_objects.filter(year="2024/2025").first()
if year_2425:
    print(f"Found 2024/2025 year (Active: {year_2425.is_active}). Deactivating it.")
    year_2425.is_active = False
    year_2425.save()
