import os
import sys
import django
from datetime import timedelta

# Setup Django Environment
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm
from attendance.models import SchoolCalendarDay
from accounts.models import School

def run():
    print("--- Regenerating Calendar Days ---")
    
    # 1. Get the primary school
    school = School.objects.first()
    if not school:
        print("Error: No school found in the database.")
        return

    # 2. Get the active academic year
    active_year = AcademicYear.unfiltered_objects.filter(school=school, is_active=True).first()
    if not active_year:
        print("Error: No active academic year found. (Using unfiltered_objects)")
        return

    print(f"Active Academic Year: {active_year.year} ({active_year.starts_at} to {active_year.ended_at})")

    # 3. Process all active terms in this year (usually just one)
    active_terms = AcademicTerm.unfiltered_objects.filter(year=active_year, is_active=True)
    if not active_terms.exists():
        print("Warning: No active term found in the current academic year.")
        print("Processing all terms with start/end dates for the year instead...")
        active_terms = AcademicTerm.unfiltered_objects.filter(year=active_year).exclude(starts_on__isnull=True).exclude(ends_on__isnull=True)

    for term in active_terms:
        print(f"\nProcessing Term: {term.term} ({term.starts_on} to {term.ends_on})")
        
        if not term.starts_on or not term.ends_on:
            print(f"  -> Skipping {term.term} because start/end dates are not defined.")
            continue
            
        current_date = term.starts_on
        created_count = 0
        skipped_count = 0
        deleted_count = 0

        # Optional: Delete existing days that fall OUTSIDE the new term boundaries
        out_of_bounds = SchoolCalendarDay.unfiltered_objects.filter(
            term=term
        ).exclude(
            date__range=[term.starts_on, term.ends_on]
        )
        if out_of_bounds.exists():
            deleted_count = out_of_bounds.count()
            out_of_bounds.delete()
            print(f"  -> Deleted {deleted_count} calendar days that fell outside the new term dates.")

        while current_date <= term.ends_on:
            # Skip weekends (Saturday=5, Sunday=6)
            if current_date.weekday() < 5:
                # Check if day already exists
                day_exists = SchoolCalendarDay.unfiltered_objects.filter(
                    school=school,
                    term=term,
                    date=current_date
                ).exists()
                
                if not day_exists:
                    SchoolCalendarDay.objects.create(
                        school=school,
                        term=term,
                        date=current_date,
                        day_status=SchoolCalendarDay.DayStatus.OPEN
                    )
                    created_count += 1
                else:
                    skipped_count += 1
            current_date += timedelta(days=1)
            
        print(f"  -> Created {created_count} new calendar days.")
        print(f"  -> Skipped {skipped_count} existing calendar days.")

if __name__ == '__main__':
    run()
