from portal.models import StudentProfile, GradeResult, AcademicYear, AcademicTerm
from django.db.models import Count

def debug_report_card_data():
    student = StudentProfile.objects.filter(user__first_name__icontains='Princess', user__last_name__icontains='Audra').first()
    if not student:
        print("Student not found")
        return

    school = student.school
    print(f"Student: {student.user.get_full_name()} (School: {school.name})")

    active_year = AcademicYear.objects.filter(school=school, is_active=True).order_by('-updated_at', '-pk').first()
    active_term = AcademicTerm.objects.filter(school=school, is_active=True, year=active_year).order_by('-updated_at', '-pk').first() if active_year else None

    print(f"Active Year: {active_year}")
    print(f"Active Term: {active_term}")

    if not active_term:
        print("No active term found for this school")
        return

    # Check ALL grades for this student in this term
    all_grades = GradeResult.objects.filter(student=student, term=active_term)
    print(f"Total GradeResult records for this term: {all_grades.count()}")
    
    for g in all_grades:
        print(f"- Subject: {g.subject.name}, Status: {g.entry_status}, Total: {g.total_score}")

debug_report_card_data()
