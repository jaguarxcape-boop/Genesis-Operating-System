import os
import sys
import django

# Add the project root to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicYear, AcademicTerm, SchoolForm
from finance.models import FeeStructure
from students.models import StudentProfile, StudentEnrollment
from portal.tenant_context import set_current_school_id
from accounts.models import School

def diagnostic():
    school = School.objects.first()
    if not school:
        print("No schools found.")
        return
    
    set_current_school_id(school.id)
    print(f"--- Diagnostic for {school.name} ---")
    
    active_year = AcademicYear.objects.filter(is_active=True).first()
    active_term = AcademicTerm.objects.filter(is_active=True).first()
    
    print(f"Active Year: {active_year}")
    print(f"Active Term: {active_term}")
    
    if not active_year or not active_term:
        print("CRITICAL: No active year or term found.")
        return

    student_count = StudentProfile.objects.count()
    print(f"Total Students in Database: {student_count}")
    
    enrollments = StudentEnrollment.objects.filter(academic_year=active_year, status='ACTIVE').count()
    print(f"Students Enrolled for {active_year.year}: {enrollments}")
    
    fees = FeeStructure.objects.filter(academic_year=active_year).count()
    print(f"Fee Structures for this year: {fees}")

if __name__ == "__main__":
    diagnostic()
