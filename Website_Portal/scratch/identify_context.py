import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from academics.models import AcademicYear, AcademicTerm, SchoolForm, Subject, Department
from accounts.models import School
from staff.models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher

def identify_active_context():
    schools = School.objects.all()
    print(f"DEBUG: Found {schools.count()} schools.")
    
    for school in schools:
        teacher_count = TeacherProfile.unfiltered_objects.filter(school=school).count()
        form_count = SchoolForm.unfiltered_objects.filter(school=school).count()
        print(f"\n--- Audit for {school.name} (ID: {school.id}) ---")
        print(f"Teachers: {teacher_count}, Forms: {form_count}")
        
        if teacher_count > 0:
            latest_year = AcademicYear.unfiltered_objects.filter(school=school).order_by('-year').first()
            if latest_year:
                print(f"Latest Year: {latest_year.year} (ID: {latest_year.id})")
                latest_term = AcademicTerm.unfiltered_objects.filter(school=school, year=latest_year).order_by('-term').first()
                if latest_term:
                    print(f"Latest Term: {latest_term.term} (ID: {latest_term.id}, Active: {latest_term.is_active})")
                    
                    form_assigns = FormAssignmentToTeacher.unfiltered_objects.filter(term=latest_term).count()
                    subj_assigns = SubjectAssignmentToTeacher.unfiltered_objects.filter(term=latest_term).count()
                    print(f"Current Assignments: FormTutors={form_assigns}, SubjTeachers={subj_assigns}")

if __name__ == "__main__":
    identify_active_context()
