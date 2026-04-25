import os
import django

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from academics.models import AcademicYear, AcademicTerm, GradeResult, Subject, SchoolForm
from accounts.models import School
from students.models import StudentProfile, StudentEnrollment
from staff.models import SubjectAssignmentToTeacher
from portal.tenant_context import set_current_school_id

def run_student_enrollment():
    try:
        school = School.objects.get(id=1)
        # Set context so standard managers work
        set_current_school_id(school.id)
        
        term = AcademicTerm.unfiltered_objects.get(id=34)
        print(f"Running student subject enrollment for {school.name} - {term.get_term_display()} ({term.year})\n")
        sys.stdout.flush()

        # 1. Get all active enrollments for the school
        active_enrollments = StudentEnrollment.unfiltered_objects.filter(
            school=school,
            is_current=True
        ).select_related('student', 'form')
        
        total_enrollments = active_enrollments.count()
        print(f"Total students to process: {total_enrollments}")
        sys.stdout.flush()
        
        # 2. Get all subject assignments for this term once, grouped by form
        assignments = SubjectAssignmentToTeacher.unfiltered_objects.filter(
            school=school,
            term=term
        ).select_related('subject', 'form')
        
        form_subject_map = {}
        for a in assignments:
            if a.form_id not in form_subject_map:
                form_subject_map[a.form_id] = []
            form_subject_map[a.form_id].append(a)
        
        print(f"Loaded subject mappings for {len(form_subject_map)} classes.")
        sys.stdout.flush()

        # 3. Process students
        created_count = 0
        updated_count = 0
        skipped_count = 0
        
        for i, enrollment in enumerate(active_enrollments):
            form_id = enrollment.form_id
            if form_id not in form_subject_map:
                skipped_count += 1
                continue
                
            student = enrollment.student
            for assignment in form_subject_map[form_id]:
                obj, created = GradeResult.unfiltered_objects.update_or_create(
                    school=school,
                    student=student,
                    subject=assignment.subject,
                    term=term,
                    defaults={
                        'assignment': assignment,
                        'enrollment': enrollment
                    }
                )
                if created:
                    created_count += 1
                else:
                    updated_count += 1
            
            if (i + 1) % 50 == 0:
                print(f"  Processed {i + 1}/{total_enrollments} students... (Created: {created_count}, Updated: {updated_count})")
                sys.stdout.flush()

        print(f"\nEnrollment complete!")
        print(f"Summary:")
        print(f" - Students with subjects: {total_enrollments - skipped_count}")
        print(f" - Students skipped (no subjects for class): {skipped_count}")
        print(f" - Total GradeRecords Created: {created_count}")
        print(f" - Total GradeRecords Updated: {updated_count}")
        sys.stdout.flush()

    except Exception as e:
        import traceback
        print(f"CRITICAL ERROR: {str(e)}")
        traceback.print_exc()
        sys.stdout.flush()

if __name__ == "__main__":
    # Fix: StudentEnrollment and SubjectAssignmentToTeacher may not have 'objects_unfiltered' if I made a typo
    # They should have 'unfiltered_objects' based on TenantAwareModel
    # Let me check TenantAwareModel in mixins.py
    run_student_enrollment()
