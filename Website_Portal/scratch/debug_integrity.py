import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from academics.models import AcademicTerm, GradeResult
from staff.models import SubjectAssignmentToTeacher
from students.models import StudentEnrollment
from accounts.models import School, User

school = School.objects.filter(name__icontains="St. Francis").first()
if not school:
    print("School not found")
    exit()

print(f"School: {school.name} (ID: {school.id})")

active_term = AcademicTerm.objects.filter(year__school=school, is_active=True).first()
if not active_term:
    print("No active term")
    exit()

print(f"Active Term: {active_term} (ID: {active_term.id})")

students = User.objects.filter(school=school, role='STUDENT', is_active=True, is_approved=True)
print(f"Active/Approved Students: {students.count()}")
for s in students:
    print(f" - {s.get_full_name()} (ID: {s.id})")

enrollments = StudentEnrollment.objects.filter(academic_year=active_term.year, status='ACTIVE')
print(f"Enrollments this year: {enrollments.count()}")
active_forms = enrollments.values_list('form_id', flat=True).distinct()
print(f"Active Forms: {list(active_forms)}")

assignments = SubjectAssignmentToTeacher.objects.filter(term=active_term, form_id__in=active_forms)
print(f"Assignments for active forms: {assignments.count()}")

completed_assignments = assignments.filter(
    pk__in=GradeResult.objects.filter(term=active_term, entry_status='COMPLETE').values_list('assignment_id', flat=True)
).distinct().count()

print(f"Completed Assignments: {completed_assignments}")
if assignments.count() > 0:
    print(f"Score: {(completed_assignments / assignments.count()) * 100}%")

print("\nGrade Results for this term:")
results = GradeResult.objects.filter(term=active_term)
for r in results:
    print(f" - Student: {r.student.user.get_full_name()}, Subject: {r.subject.name}, Status: {r.entry_status}, Total: {r.total_score}")
