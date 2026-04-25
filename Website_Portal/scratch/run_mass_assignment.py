import os
import django
import random

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from academics.models import AcademicYear, AcademicTerm, SchoolForm, Subject, Department
from accounts.models import School
from staff.models import TeacherProfile, FormAssignmentToTeacher, SubjectAssignmentToTeacher

from portal.tenant_context import set_current_school_id

def run_assignments():
    school = School.objects.get(id=1)
    
    # CRITICAL: Set the global school context so managers and M2M filters work correctly
    set_current_school_id(school.id)
    
    term = AcademicTerm.unfiltered_objects.get(id=34)
    
    print(f"Assigning for School: {school.name}, Term: {term.get_term_display()} ({term.year})\n")

    # 1. Assign Form Tutors (1 Teacher : 1 Form)
    all_forms = list(SchoolForm.objects.filter(school=school))
    # Keep track of teachers assigned as tutors in this term
    assigned_tutors = set()
    
    print(f"Processing {len(all_forms)} forms for tutor assignment...")
    for form in all_forms:
        existing_assignment = FormAssignmentToTeacher.objects.filter(
            school=school,
            form=form,
            term=term,
            is_active=True
        ).first()

        teacher = TeacherProfile.objects.filter(
            school=school, 
            department=form.department,
            is_active=True
        ).exclude(user_id__in=assigned_tutors).first()
        
        if teacher:
            if existing_assignment:
                existing_assignment.teacher = teacher
                existing_assignment.save()
                print(f"  [TUTOR UPDATED] {form.name} -> {teacher.user.get_full_name()}")
            else:
                FormAssignmentToTeacher.objects.create(
                    school=school,
                    teacher=teacher,
                    form=form,
                    term=term,
                    is_active=True
                )
                print(f"  [TUTOR NEW] {form.name} -> {teacher.user.get_full_name()}")
            assigned_tutors.add(teacher.user_id)
        else:
            print(f"  [TUTOR] WARNING: No available teacher for {form.name} in department {form.department}")

    # 2. Assign Subject Teachers
    all_subjects = list(Subject.objects.filter(school=school))
    print(f"\nProcessing {len(all_subjects)} subjects for module assignment...")
    
    for subject in all_subjects:
        forms_for_subject = list(subject.forms.all())
        if not forms_for_subject:
            print(f"  [SUBJECT] Skipping {subject.name}: No forms linked.")
            continue
            
        teacher_pool = list(TeacherProfile.objects.filter(
            school=school,
            department=subject.department,
            is_active=True
        ))
        
        is_jhs = subject.department and subject.department.name == 'JHS'
        
        if is_jhs:
            primary_teacher = random.choice(teacher_pool)
            assigned_count = 0
            for form in forms_for_subject:
                # Check departmental compatibility before assignment
                if form.department_id != subject.department_id:
                    print(f"  [SUBJECT SKIP] {subject.name} mismatch with {form.name} ({subject.department} vs {form.department})")
                    continue
                
                SubjectAssignmentToTeacher.objects.update_or_create(
                    school=school,
                    subject=subject,
                    form=form,
                    term=term,
                    defaults={'teacher': primary_teacher}
                )
                assigned_count += 1
            if assigned_count > 0:
                print(f"  [SUBJECT JHS] {subject.name} assigned to {primary_teacher.user.get_full_name()} for {assigned_count} compatible classes")
        else:
            assigned_count = 0
            for i, form in enumerate(forms_for_subject):
                # Check departmental compatibility before assignment
                if form.department_id != subject.department_id:
                    print(f"  [SUBJECT SKIP] {subject.name} mismatch with {form.name} ({subject.department} vs {form.department})")
                    continue

                teacher = teacher_pool[i % len(teacher_pool)]
                SubjectAssignmentToTeacher.objects.update_or_create(
                    school=school,
                    subject=subject,
                    form=form,
                    term=term,
                    defaults={'teacher': teacher}
                )
                assigned_count += 1
            if assigned_count > 0:
                print(f"  [SUBJECT] {subject.name} distributed among {assigned_count} compatible classes")

    print("\nAssignment process complete.")

if __name__ == "__main__":
    run_assignments()
