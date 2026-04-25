import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm
from accounts.models import School
from django.core.exceptions import ValidationError

def test_singleton():
    # Use unfiltered_objects to avoid tenant context issues in shell
    school = School.objects.first()
    if not school:
        print("No school found to test with.")
        return

    print(f"Testing for school: {school.name}")

    # Clear existing active states to start fresh
    AcademicYear.unfiltered_objects.filter(school=school).update(is_active=False)
    AcademicTerm.unfiltered_objects.filter(year__school=school).update(is_active=False)

    # 1. Ensure we have at least two years and two terms
    years = list(AcademicYear.unfiltered_objects.filter(school=school)[:2])
    if len(years) < 2:
        print("Not enough years found in database. Please seed manually.")
        return
    
    y1, y2 = years[0], years[1]
    print(f"Using Years: {y1.year}, {y2.year}")

    # 2. Activate first year
    y1.is_active = True
    y1.save()
    print(f"Year {y1.year} activated.")

    # 3. Try to activate second year
    y2.is_active = True
    try:
        y2.save()
        print("FAIL: Activated second year without error.")
    except ValidationError as e:
        print(f"SUCCESS: Caught expected error for second year: {e}")

    # 4. Test Archive Immortality
    # First deactivate y1 if it's active
    AcademicYear.unfiltered_objects.filter(pk=y1.pk).update(is_active=False, year_status='ARCHIVED')
    y1.refresh_from_db()
    print(f"Year {y1.year} archived and deactivated.")
    
    y1.is_active = True
    try:
        y1.save()
        print("FAIL: Reactivated archived year without error.")
    except ValidationError as e:
        print(f"SUCCESS: Caught expected error for archived year: {e}")

    # 5. Terms Singleton
    # Reset states (using unfiltered to be safe)
    AcademicTerm.unfiltered_objects.filter(year__school=school).update(is_active=False)
    
    terms = list(AcademicTerm.unfiltered_objects.filter(year__school=school)[:2])
    if len(terms) < 2:
        print("Not enough terms found in database.")
        return
    
    t1, t2 = terms[0], terms[1]
    print(f"Using Terms: {t1.term}, {t2.term}")

    t1.is_active = True
    t1.save()
    print(f"Term {t1.term} activated.")

    t2.is_active = True
    try:
        t2.save()
        print("FAIL: Activated second term without error.")
    except ValidationError as e:
        print(f"SUCCESS: Caught expected error for second term: {e}")

if __name__ == "__main__":
    test_singleton()
