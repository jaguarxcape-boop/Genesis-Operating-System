import os
import sys
import django
from datetime import date

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm
from portal.tenant_context import set_current_school_id, set_genesis_context
from accounts.models import School

def seed_future_years():
    print("--- SEEDING ACADEMIC CALENDAR (10 YEARS) ---")
    
    school = School.objects.first()
    if not school:
        print("No school found. Please run wipe_and_reset.py first.")
        return
        
    set_current_school_id(school.id)
    set_genesis_context(True)
    
    start_year_int = 2025
    
    for i in range(10):
        current_s_year = start_year_int + i
        next_s_year = start_year_int + i + 1
        year_label = f"{current_s_year}/{next_s_year}"
        is_active = (i == 0) # Only the first year is active
        
        # Default Ghana Academic Calendar: Sept 1 to Aug 31
        start_date = date(current_s_year, 9, 1)
        end_date = date(next_s_year, 8, 31)
        
        ay, created = AcademicYear.objects.get_or_create(
            school=school,
            year=year_label,
            defaults={
                'is_active': is_active,
                'starts_at': start_date,
                'ended_at': end_date,
                'year_status': 'ACTIVE' if is_active else 'INACTIVE'
            }
        )
        
        if created:
            print(f"Created Year: {year_label} ({start_date} to {end_date})")
            
            # Seed standard terms for each year
            # In Ghana: 1st Term (Sept-Dec), 2nd Term (Jan-Apr), 3rd Term (May-Aug)
            terms = [
                ('FIRST_TERM', 'First Term', date(current_s_year, 9, 1), date(current_s_year, 12, 15)),
                ('SECOND_TERM', 'Second Term', date(next_s_year, 1, 5), date(next_s_year, 4, 10)),
                ('THIRD_TERM', 'Third Term', date(next_s_year, 5, 1), date(next_s_year, 7, 30))
            ]
            
            for term_code, term_name, t_start, t_end in terms:
                AcademicTerm.objects.create(
                    school=school,
                    year=ay,
                    term=term_code,
                    is_active=(is_active and term_code == 'FIRST_TERM'), # Activate 1st term of active year
                    starts_on=t_start,
                    ends_on=t_end
                )
            print(f"  -> Seeded 3 Terms for {year_label}")
        else:
            print(f"Year {year_label} already exists.")

    print("--- SEEDING COMPLETE ---")

if __name__ == "__main__":
    seed_future_years()
