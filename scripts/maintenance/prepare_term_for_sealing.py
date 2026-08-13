import os
import sys
import django
from datetime import date, timedelta

# Add the Website_Portal directory to sys.path so django apps can be found
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'Website_Portal')))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from django.db import transaction
from accounts.models import School
from academics.models import (
    AcademicYear, AcademicTerm,
    SchoolForm, Subject, Department
)
from attendance.models import SchoolCalendarDay
from portal.tenant_context import set_current_school_id, set_genesis_context

def get_school_subdomain():
    if len(sys.argv) > 1:
        return sys.argv[1]
    
    subdomains = list(School.objects.values_list('subdomain', flat=True))
    print("\nAvailable school subdomains:")
    for sub in subdomains:
        print(f" - {sub}")
    
    while True:
        choice = input("\nEnter school subdomain to prepare: ").strip()
        if choice in subdomains:
            return choice
        print("Invalid subdomain. Please choose one from the list above.")

def get_term_choice():
    terms_map = {
        '1': 'FIRST_TERM',
        '2': 'SECOND_TERM',
        '3': 'THIRD_TERM'
    }
    
    if len(sys.argv) > 2:
        val = sys.argv[2].strip()
        if val in terms_map:
            return terms_map[val]
        if val in terms_map.values():
            return val
    
    while True:
        print("\nChoose term to prepare:")
        print(" [1] First Term")
        print(" [2] Second Term")
        print(" [3] Third Term")
        choice = input("Enter choice (1, 2, or 3): ").strip()
        if choice in terms_map:
            return terms_map[choice]
        print("Invalid choice. Enter 1, 2, or 3.")

@transaction.atomic
def ensure_mock_school_data(school):
    print("Checking if school has departments, classrooms, and subjects...")
    
    # 1. Create All Departments
    depts_data = [
        ('EARLY_GRADE', 'Early Grade'),
        ('LOWER_PRIMARY', 'Lower Primary'),
        ('UPPER_PRIMARY', 'Upper Primary'),
        ('JHS', 'JHS'),
        ('Senior High School', 'Senior High School'),
    ]
    departments = {}
    for code, label in depts_data:
        dept, _ = Department.objects.get_or_create(
            school=school, 
            name=code if code in ['EARLY_GRADE', 'LOWER_PRIMARY', 'UPPER_PRIMARY', 'JHS'] else label
        )
        departments[code] = dept

    eg_dept = departments['EARLY_GRADE']
    lp_dept = departments['LOWER_PRIMARY']
    up_dept = departments['UPPER_PRIMARY']
    jhs_dept = departments['JHS']
    shs_dept = departments['Senior High School']
    
    # 2. Create Forms (Classes) with progression paths across all departments
    # Senior High School
    shs3, _ = SchoolForm.objects.get_or_create(school=school, name="SHS 3", defaults={'code': 'SHS3', 'department': shs_dept})
    shs2, _ = SchoolForm.objects.get_or_create(school=school, name="SHS 2", defaults={'code': 'SHS2', 'department': shs_dept, 'next_form': shs3})
    if shs2.next_form != shs3:
        shs2.next_form = shs3
        shs2.save()
    shs1, _ = SchoolForm.objects.get_or_create(school=school, name="SHS 1", defaults={'code': 'SHS1', 'department': shs_dept, 'next_form': shs2})
    if shs1.next_form != shs2:
        shs1.next_form = shs2
        shs1.save()
    
    # JHS
    jhs3, _ = SchoolForm.objects.get_or_create(school=school, name="JHS 3", defaults={'code': 'JHS3', 'department': jhs_dept, 'next_form': shs1})
    if jhs3.next_form != shs1:
        jhs3.next_form = shs1
        jhs3.save()
    jhs2, _ = SchoolForm.objects.get_or_create(school=school, name="JHS 2", defaults={'code': 'JHS2', 'department': jhs_dept, 'next_form': jhs3})
    if jhs2.next_form != jhs3:
        jhs2.next_form = jhs3
        jhs2.save()
    jhs1, _ = SchoolForm.objects.get_or_create(school=school, name="JHS 1", defaults={'code': 'JHS1', 'department': jhs_dept, 'next_form': jhs2})
    if jhs1.next_form != jhs2:
        jhs1.next_form = jhs2
        jhs1.save()

    # Upper Primary
    b6, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 6", defaults={'code': 'B6', 'department': up_dept, 'next_form': jhs1})
    if b6.next_form != jhs1:
        b6.next_form = jhs1
        b6.save()
    b5, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 5", defaults={'code': 'B5', 'department': up_dept, 'next_form': b6})
    if b5.next_form != b6:
        b5.next_form = b6
        b5.save()
    b4, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 4", defaults={'code': 'B4', 'department': up_dept, 'next_form': b5})
    if b4.next_form != b5:
        b4.next_form = b5
        b4.save()

    # Lower Primary
    b3, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 3", defaults={'code': 'B3', 'department': lp_dept, 'next_form': b4})
    if b3.next_form != b4:
        b3.next_form = b4
        b3.save()
    b2, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 2", defaults={'code': 'B2', 'department': lp_dept, 'next_form': b3})
    if b2.next_form != b3:
        b2.next_form = b3
        b2.save()
    b1, _ = SchoolForm.objects.get_or_create(school=school, name="Basic 1", defaults={'code': 'B1', 'department': lp_dept, 'next_form': b2})
    if b1.next_form != b2:
        b1.next_form = b2
        b1.save()

    # Early Grade
    kg2, _ = SchoolForm.objects.get_or_create(school=school, name="KG 2", defaults={'code': 'KG2', 'department': eg_dept, 'next_form': b1})
    if kg2.next_form != b1:
        kg2.next_form = b1
        kg2.save()
    kg1, _ = SchoolForm.objects.get_or_create(school=school, name="KG 1", defaults={'code': 'KG1', 'department': eg_dept, 'next_form': kg2})
    if kg1.next_form != kg2:
        kg1.next_form = kg2
        kg1.save()
    
    # 3. Create core subjects and link forms across all departments
    subjects_to_seed = [
        {"name": "Mathematics (EG)", "code": "MATH-EG", "dept": eg_dept, "forms": [kg1, kg2]},
        {"name": "Language & Literacy (EG)", "code": "LANG-EG", "dept": eg_dept, "forms": [kg1, kg2]},
        {"name": "Creative Arts (EG)", "code": "ARTS-EG", "dept": eg_dept, "forms": [kg1, kg2]},
        
        {"name": "Mathematics (LP)", "code": "MATH-LP", "dept": lp_dept, "forms": [b1, b2, b3]},
        {"name": "English Language (LP)", "code": "ENG-LP", "dept": lp_dept, "forms": [b1, b2, b3]},
        {"name": "Science (LP)", "code": "SCI-LP", "dept": lp_dept, "forms": [b1, b2, b3]},
        
        {"name": "Mathematics (UP)", "code": "MATH-UP", "dept": up_dept, "forms": [b4, b5, b6]},
        {"name": "English Language (UP)", "code": "ENG-UP", "dept": up_dept, "forms": [b4, b5, b6]},
        {"name": "Integrated Science (UP)", "code": "SCI-UP", "dept": up_dept, "forms": [b4, b5, b6]},
        
        {"name": "Mathematics (JHS)", "code": "MATH-JHS", "dept": jhs_dept, "forms": [jhs1, jhs2, jhs3]},
        {"name": "English Language (JHS)", "code": "ENG-JHS", "dept": jhs_dept, "forms": [jhs1, jhs2, jhs3]},
        {"name": "Integrated Science (JHS)", "code": "SCI-JHS", "dept": jhs_dept, "forms": [jhs1, jhs2, jhs3]},
        
        {"name": "Mathematics (SHS)", "code": "MATH-SHS", "dept": shs_dept, "forms": [shs1, shs2, shs3]},
        {"name": "English Language (SHS)", "code": "ENG-SHS", "dept": shs_dept, "forms": [shs1, shs2, shs3]},
    ]
    for s_info in subjects_to_seed:
        subj, created = Subject.objects.get_or_create(
            school=school,
            code=s_info["code"],
            defaults={
                "name": s_info["name"],
                "department": s_info["dept"],
                "is_core": True
            }
        )
        if not created and subj.department_id != s_info["dept"].id:
            subj.department = s_info["dept"]
            subj.save()
            
        for f in s_info["forms"]:
            subj.forms.add(f)

    print("Departments, forms, and subjects are ready.")

@transaction.atomic
def prepare_term_data(school, active_year, term_choice):
    # Resolve or create the targeted term
    target_term = AcademicTerm.objects.filter(year=active_year, term=term_choice).first()
    if not target_term:
        print(f"Target term {term_choice} not found. Creating it...")
        
        starts_at = active_year.starts_at or date.today()
        ended_at = active_year.ended_at or (starts_at + timedelta(days=330))
        
        if term_choice == 'FIRST_TERM':
            t_start = starts_at
            t_end = starts_at + timedelta(days=100)
        elif term_choice == 'SECOND_TERM':
            t_start = starts_at + timedelta(days=120)
            t_end = starts_at + timedelta(days=220)
        else: # THIRD_TERM
            t_start = starts_at + timedelta(days=240)
            t_end = ended_at
            
        if t_end > ended_at:
            t_end = ended_at
        if t_start >= t_end:
            t_start = t_end - timedelta(days=60)
            
        target_term = AcademicTerm.objects.create(
            school=school,
            year=active_year,
            term=term_choice,
            is_active=False,
            starts_on=t_start,
            ends_on=t_end
        )
    
    # Set the target term as active (deactivate others) and unlock it
    AcademicTerm.objects.filter(year=active_year).update(is_active=False)
    target_term.is_active = True
    target_term.is_locked = False
    target_term.ended_at = None
    target_term.save()
    
    print(f"\nTarget Term '{target_term.get_term_display()}' has been activated.")

    # Create Open Calendar Days for weekdays between term start and end date
    start_date = target_term.starts_on or date.today()
    end_date = target_term.ends_on or (start_date + timedelta(days=60))
    print(f"Ensuring open calendar days between {start_date} and {end_date} (weekdays only)...")
    current_date = start_date
    seeded_count = 0
    while current_date <= end_date:
        # Only weekday (Mon-Fri)
        if current_date.weekday() < 5:
            _, created = SchoolCalendarDay.objects.get_or_create(
                school=school,
                term=target_term,
                date=current_date,
                defaults={'day_status': SchoolCalendarDay.DayStatus.OPEN}
            )
            if created:
                seeded_count += 1
        current_date += timedelta(days=1)
    if seeded_count > 0:
        print(f"Seeded {seeded_count} new open calendar days.")
    open_days = SchoolCalendarDay.objects.filter(term=target_term, day_status=SchoolCalendarDay.DayStatus.OPEN)
    print(f"Total Open Days: {open_days.count()}")

    # Mark results and report cards as released (paused — uncomment when ready)
    # print("\nMarking results and report cards as released for the term...")
    # target_term.results_released = True
    # target_term.report_cards_released = True
    # target_term.save()

    print("Term preparation complete.")

def prepare_term():
    print("=== Genesis OS: Prepare Term for Sealing ===")
    
    # 1. Resolve school by subdomain
    subdomain = get_school_subdomain()
    school = School.objects.filter(subdomain=subdomain).first()
    if not school:
        print(f"Error: School with subdomain '{subdomain}' not found.")
        return
        
    set_current_school_id(school.id)
    set_genesis_context(True)
    print(f"\nBound to school: {school.name} (Subdomain: {school.subdomain})")
    
    # 2. Get active year and targeted term choice
    active_year = AcademicYear.objects.filter(is_active=True).first()
    if not active_year:
        # Check if ANY year exists (just not active)
        any_year = AcademicYear.objects.first()
        if any_year:
            print(f"No active academic year. Activating existing year: {any_year.year}")
            any_year.is_active = True
            any_year.year_status = 'ACTIVE'
            any_year.save(update_fields=['is_active', 'year_status'])
            active_year = any_year
        else:
            # Bootstrap a brand-new academic year
            current_cal_year = date.today().year
            year_label = f"{current_cal_year}/{current_cal_year + 1}"
            print(f"No academic years found at all. Creating default year: {year_label}")
            active_year = AcademicYear(
                school=school,
                year=year_label,
                starts_at=date(current_cal_year, 9, 1),
                ended_at=date(current_cal_year + 1, 7, 31),
                year_status='ACTIVE',
                is_active=True
            )
            active_year.save()
            print(f"Created and activated academic year: {year_label}")
    print(f"Active Academic Year: {active_year.year}")

    # Seed mock departments/classrooms/subjects if database is empty
    ensure_mock_school_data(school)

    term_choice = get_term_choice()
    prepare_term_data(school, active_year, term_choice)

if __name__ == "__main__":
    prepare_term()
