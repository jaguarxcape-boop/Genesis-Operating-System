import os
import sys
import django
from datetime import date, timedelta

# Add current directory to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import School, User
from academics.models import (
    AcademicYear, AcademicTerm, GradeResult, ClassTeacherRemark,
    SubjectAssignmentToTeacher, SchoolForm, Subject
)
from students.models import StudentProfile, StudentEnrollment, PromotionDecision
from staff.models import TeacherProfile, FormAssignmentToTeacher
from attendance.models import SchoolCalendarDay, ClassAttendanceSession, StudentAttendanceRecord
from portal.tenant_context import set_current_school_id, set_genesis_context
from academics.lifecycle import TermRolloverManager

def get_school_subdomain():
    # Check command line arguments first
    if len(sys.argv) > 1:
        return sys.argv[1]
    
    # Otherwise prompt the user interactively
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
    
    while True:
        print("\nChoose term to prepare:")
        print(" [1] First Term")
        print(" [2] Second Term")
        print(" [3] Third Term")
        choice = input("Enter choice (1, 2, or 3): ").strip()
        if choice in terms_map:
            return terms_map[choice]
        print("Invalid choice. Enter 1, 2, or 3.")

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
    
    # 2. Get/Prompt active year and targeted term choice
    active_year = AcademicYear.objects.filter(is_active=True).first()
    if not active_year:
        print("Error: No active academic year found.")
        return
    print(f"Active Academic Year: {active_year.year}")

    term_choice = get_term_choice()
    
    # Resolve or create the targeted term
    target_term = AcademicTerm.objects.filter(year=active_year, term=term_choice).first()
    if not target_term:
        print(f"Target term {term_choice} not found. Creating it...")
        target_term = AcademicTerm.objects.create(
            school=school,
            year=active_year,
            term=term_choice,
            is_active=False,
            starts_on=date.today(),
            ends_on=date.today() + timedelta(days=90)
        )
    
    # Set the target term as active (deactivate others)
    AcademicTerm.objects.filter(year=active_year).update(is_active=False)
    target_term.is_active = True
    target_term.save()
    
    print(f"\nTarget Term '{target_term.get_term_display()}' has been activated.")
    
    # Pre-emptively publish results and report cards to satisfy close_term pre-flight check
    target_term.results_released = True
    target_term.report_cards_released = True
    target_term.save()
    print("Marked results and report cards as released for the term.")

    # 3. Create Sample Open Calendar Days if none exist
    open_days = SchoolCalendarDay.objects.filter(term=target_term, day_status=SchoolCalendarDay.DayStatus.OPEN)
    if open_days.count() == 0:
        print("No open calendar days found. Seeding 5 open days...")
        start_date = target_term.starts_on or date.today()
        seeded_days = []
        current_date = start_date
        while len(seeded_days) < 5:
            # Only weekday (Mon-Fri)
            if current_date.weekday() < 5:
                day, created = SchoolCalendarDay.objects.get_or_create(
                    school=school,
                    term=target_term,
                    date=current_date,
                    defaults={'day_status': SchoolCalendarDay.DayStatus.OPEN}
                )
                seeded_days.append(day)
            current_date += timedelta(days=1)
        open_days = SchoolCalendarDay.objects.filter(term=target_term, day_status=SchoolCalendarDay.DayStatus.OPEN)
    print(f"Total Open Days: {open_days.count()}")

    # 4. Get active student enrollments
    enrollments = StudentEnrollment.objects.filter(
        academic_year=active_year,
        status='ACTIVE',
        is_current=True
    ).select_related('student', 'form')
    
    if not enrollments.exists():
        print("Error: No active student enrollments found for this year.")
        return
    print(f"Active Student Enrollments: {enrollments.count()}")

    # 5. Ensure Form Assignments exist & seed attendance sessions
    teacher = TeacherProfile.objects.first()
    if not teacher:
        # Create a dummy teacher if none
        dummy_user, _ = User.objects.get_or_create(
            username=f"teacher_{school.id}",
            defaults={
                'email': 'teacher@genesisos.com',
                'first_name': 'Sample',
                'last_name': 'Teacher',
                'role': 'TEACHER'
            }
        )
        teacher, _ = TeacherProfile.objects.get_or_create(
            school=school,
            user=dummy_user,
            defaults={'employment_status': 'ACTIVE'}
        )
    
    forms = SchoolForm.objects.all()
    for form in forms:
        form_assignment, _ = FormAssignmentToTeacher.objects.get_or_create(
            school=school,
            form=form,
            term=target_term,
            defaults={'teacher': teacher, 'is_active': True}
        )
        
        # Ensure attendance session for each open calendar day
        for day in open_days:
            session, _ = ClassAttendanceSession.objects.get_or_create(
                school=school,
                form_assignment=form_assignment,
                term=target_term,
                calendar_day=day,
                defaults={'marked_by': teacher, 'is_submitted': True}
            )

    # 6. Populate Student Attendance records
    print("Populating missing attendance records...")
    attendance_records_created = 0
    for enr in enrollments:
        form_assignment = FormAssignmentToTeacher.objects.filter(form=enr.form, term=target_term).first()
        if not form_assignment:
            continue
            
        for day in open_days:
            session = ClassAttendanceSession.objects.filter(
                form_assignment=form_assignment,
                calendar_day=day
            ).first()
            if not session:
                continue
                
            record, created = StudentAttendanceRecord.objects.get_or_create(
                school=school,
                session=session,
                student=enr.student,
                enrollment=enr,
                defaults={
                    'attendance_status': StudentAttendanceRecord.AttendanceStatus.PRESENT,
                    'is_current': True
                }
            )
            if created:
                attendance_records_created += 1
    print(f"Created {attendance_records_created} student attendance records.")

    # 7. Seed Class Teacher Remarks
    print("Populating missing teacher remarks...")
    remarks_created = 0
    for enr in enrollments:
        remark, created = ClassTeacherRemark.objects.get_or_create(
            school=school,
            term=target_term,
            student=enr.student,
            defaults={
                'enrollment': enr,
                'remark_text': 'Excellent performance this term. Keep it up.',
                'status': 'COMPLETE'
            }
        )
        if created:
            remarks_created += 1
    print(f"Created {remarks_created} teacher remarks.")

    # 8. Seed Subject Assignments & Grade Results
    print("Populating subject assignments and grades...")
    subjects = Subject.objects.all()
    if not subjects.exists():
        # Create a sample subject
        subject, _ = Subject.objects.get_or_create(
            name="General Studies",
            code="GEN101",
            school=school
        )
        subjects = [subject]
        
    grade_results_created = 0
    for form in forms:
        for subj in subjects:
            # Create subject assignment if missing
            subj_assignment, _ = SubjectAssignmentToTeacher.objects.get_or_create(
                school=school,
                form=form,
                subject=subj,
                term=target_term,
                defaults={'teacher': teacher, 'is_active': True}
            )
            
            # Create complete grade result for each student in the form
            form_enrollments = enrollments.filter(form=form)
            for enr in form_enrollments:
                grade, created = GradeResult.objects.get_or_create(
                    school=school,
                    term=target_term,
                    student=enr.student,
                    enrollment=enr,
                    subject=subj,
                    defaults={
                        'teacher': teacher,
                        'ca_score': 30,
                        'exam_score': 55,
                        'entry_status': 'COMPLETE'
                    }
                )
                
                # Recalculate totals
                if hasattr(grade, 'recalculate_totals'):
                    grade.recalculate_totals()
                    grade.save()
                    
                if created:
                    grade_results_created += 1
    print(f"Created {grade_results_created} completed grade results.")

    # 9. Third Term Progression Decisions
    if target_term.term == 'THIRD_TERM':
        print("Seeding promotion decisions for Third Term progression...")
        promotions_created = 0
        for enr in enrollments:
            # Simple next form logic: find form with higher level
            current_form = enr.form
            next_form = SchoolForm.objects.filter(
                school=school,
                level__gt=current_form.level
            ).order_by('level').first()
            
            decision_type = 'PROMOTE'
            if not next_form:
                # If no higher form exists, it is likely a graduating class
                decision_type = 'GRADUATE'
                
            decision, created = PromotionDecision.objects.get_or_create(
                school=school,
                from_enrollment=enr,
                to_academic_year=active_year, # Promotion target year
                defaults={
                    'decision': decision_type,
                    'to_form': next_form if decision_type == 'PROMOTE' else None
                }
            )
            if created:
                promotions_created += 1
        print(f"Created {promotions_created} promotion decisions.")

    # 10. Run Sealing Validation and Archive Year
    print("\nRunning term closure and sealing...")
    user = User.objects.filter(role='ADMIN').first() or User.objects.filter(is_superuser=True).first()
    success, message = TermRolloverManager.close_term(target_term, user)
    
    if success:
        print("\nSuccess: The term has been successfully closed and sealed!")
        if target_term.term == 'THIRD_TERM':
            print("Academic Year has also been successfully archived.")
    else:
        print(f"\nValidation failed: {message}")

if __name__ == "__main__":
    prepare_term()
