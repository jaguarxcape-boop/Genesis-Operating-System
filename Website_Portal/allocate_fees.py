import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from finance.models import FeeStructure, FeeCategory
from academics.models import AcademicYear, Department
from portal.tenant_context import set_current_school_id, set_genesis_context
from accounts.models import School

def allocate():
    school = School.objects.first()
    set_current_school_id(school.id)
    set_genesis_context(True)
    
    year = AcademicYear.objects.filter(is_active=True).first()
    if not year:
        print("No active year")
        return
        
    cat = FeeCategory.objects.filter(name__icontains='Tuition').first()
    if not cat:
        print("No tuition category")
        return
        
    depts = Department.objects.all()
    print(f"Found {len(depts)} departments")
    
    for d in depts:
        fs, created = FeeStructure.objects.get_or_create(
            school=school,
            category=cat,
            academic_year=year,
            department=d,
            defaults={'amount': 850.00, 'applicability': 'ALL'}
        )
        if created:
            print(f"Created fee for {d.name}")
        else:
            fs.amount = 850.00
            fs.save()
            print(f"Updated fee for {d.name}")

if __name__ == "__main__":
    allocate()
