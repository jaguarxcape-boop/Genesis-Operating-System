from portal.models import StudentProfile, GradeResult, AcademicYear, AcademicTerm, StudentEnrollment
from django.db.models import Count

def debug_princess():
    # Use unfiltered to avoid school context issues in shell
    student = StudentProfile.unfiltered_objects.filter(admission_number='SF/D/2026/2176').first()
    if not student:
        # Try finding by name
        student = StudentProfile.unfiltered_objects.filter(user__first_name__icontains='Princess', user__last_name__icontains='Oppong').first()
    
    if not student:
        print("Student PRINCESS OPPONG JUDRA not found.")
        return

    print(f"DEBUGGING STUDENT: {student.user.get_full_name()} (ID: {student.id})")
    print(f"School: {student.school.name} (ID: {student.school_id})")

    # Current Active Context
    active_year = AcademicYear.unfiltered_objects.filter(school=student.school, is_active=True).first()
    active_term = AcademicTerm.unfiltered_objects.filter(school=student.school, is_active=True, year=active_year).first()
    
    print(f"School Active Year: {active_year}")
    print(f"School Active Term: {active_term}")

    # Enrollment
    enrollment = StudentEnrollment.unfiltered_objects.filter(student=student, academic_year=active_year).first()
    print(f"Enrollment for Active Year: {enrollment}")
    if enrollment:
        print(f"  Form: {enrollment.form.name}")

    # All Grades for this student
    all_grades = GradeResult.unfiltered_objects.filter(student=student).select_related('term', 'subject')
    print(f"\nTOTAL GradeResult records found: {all_grades.count()}")
    
    for g in all_grades:
        print(f"- Term: {g.term} ({g.term.id}), Subject: {g.subject.name}, Status: {g.entry_status}, Total: {g.total_score}")

    # Check if there are ANY grades for the school's active term
    if active_term:
        term_grades = GradeResult.unfiltered_objects.filter(student=student, term=active_term)
        print(f"\nGrades for ACTIVE TERM ({active_term}): {term_grades.count()}")

debug_princess()
