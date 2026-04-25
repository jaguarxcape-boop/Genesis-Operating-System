import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from accounts.models import User
from staff.models import SubjectAssignmentToTeacher
from portal.tenant_context import set_current_school_id
from academics.models import AcademicTerm

def check_princess():
    # Finding Princess Judra
    u = User.unfiltered_objects.get(id=2808)
    set_current_school_id(u.school_id)
    
    sp = u.student_profile
    print(f"Student: {u.get_full_name()} (ID: {u.id})")
    print(f"School: {u.school.name} (ID: {u.school_id})")
    
    cur_enroll = sp.enrollments.filter(is_current=True).first()
    if not cur_enroll:
        print("ERROR: No current enrollment found!")
        return

    print(f"Current Enrollment Form: {cur_enroll.form} (ID: {cur_enroll.form_id})")
    print(f"Enrollment Year: {cur_enroll.academic_year}")
    
    term = AcademicTerm.unfiltered_objects.get(id=34)
    print(f"Checking for Term: {term} (ID: {term.id})")
    print(f"Term is active: {term.is_active}")
    print(f"Term year: {term.year} (ID: {term.year_id})")
    
    assignments = SubjectAssignmentToTeacher.objects.filter(
        form=cur_enroll.form,
        term=term
    )
    
    print(f"\nSubject Assignments for form {cur_enroll.form}: {assignments.count()}")
    for a in assignments:
        print(f" - {a.subject.name} (Teacher: {a.teacher.user.get_full_name() if a.teacher else 'None'})")
    
    # Check GradeResults
    from academics.models import GradeResult
    grades = GradeResult.objects.filter(student=sp, term=term)
    print(f"\nGradeResult stubs for student in term {term.id}: {grades.count()}")
    for g in grades:
        print(f" - {g.subject.name}")

if __name__ == "__main__":
    check_princess()
