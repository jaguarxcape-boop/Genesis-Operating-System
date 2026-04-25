import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from academics.models import AcademicTerm, SchoolForm, Subject, Department
from accounts.models import School
from staff.models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher

def research_assignments():
    for school in School.objects.all():
        print(f"\n--- School: {school.name} (ID: {school.id}) ---")
        term = AcademicTerm.objects.filter(school=school, is_active=True).first()
        if not term:
            print("  No active term found.")
            continue
        
        print(f"  Active Term: {term.name} ({term.academic_year})")
        
        # Depts
        depts = Department.objects.filter(school=school)
        print(f"  Departments: {[d.name for d in depts]}")
        
        # Counts
        forms = SchoolForm.objects.filter(school=school).count()
        teachers = TeacherProfile.objects.filter(school=school).count()
        subjects = Subject.objects.filter(school=school).count()
        print(f"  Forms: {forms}, Teachers: {teachers}, Subjects: {subjects}")
        
        # Existing Assignments for this term
        form_assigns = FormAssignmentToTeacher.objects.filter(term=term).count()
        subj_assigns = SubjectAssignmentToTeacher.objects.filter(term=term).count()
        print(f"  Existing for this term: FormTutors: {form_assigns}, SubjectTeachers: {subj_assigns}")

if __name__ == "__main__":
    research_assignments()
