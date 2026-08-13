import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")
django.setup()

from accounts.models import User
from staff.models import StaffProfile, SubjectAssignment, FormAssignment
from academics.models import SchoolForm, Subject, AcademicTerm
from portal.tenant_context import set_current_school_id

def create_all_teachers():
    term = AcademicTerm.unfiltered_objects.filter(is_active=True).first()
    if not term:
        print("No active term found.")
        return
        
    school = term.school
    set_current_school_id(school.id)
    print(f"Using School: {school.name}")
    
    forms = SchoolForm.objects.all()
    
    # We will reuse teachers by subject name to avoid creating hundreds of teachers
    # Map: subject_name -> staff_profile
    teacher_cache = {}
    
    for form in forms:
        print(f"\nProcessing Form: {form.name}")
        subjects = Subject.objects.filter(forms=form)
        
        for idx, subject in enumerate(subjects):
            subject_name = subject.name
            
            # Create a teacher for this subject if we haven't already
            if subject_name not in teacher_cache:
                # Generate a username based on the subject name
                first = subject_name.split()[0].replace("&", "and")
                last = "Teacher"
                base_username = f"{first.lower()}.{last.lower()}@{school.subdomain}"
                
                # Make sure username is unique by checking if it exists
                username = base_username
                counter = 1
                while User.objects.filter(username_handle=username).exists():
                    # Wait, if it exists we just fetch it, right?
                    # No, what if we want to create a new one but the name conflicts?
                    # Actually, we can just get_or_create the teacher for the subject.
                    break
                
                try:
                    user = User.objects.get(username_handle=username)
                    print(f"User already exists: {username}")
                except User.DoesNotExist:
                    user = User.objects.create_user(
                        username_handle=username,
                        username=username.split('@')[0],
                        password="password123",
                        first_name=first,
                        last_name=last,
                        role=User.Role.STAFF,
                        school=school
                    )
                    print(f"Created User: {username}")
                
                staff, _ = StaffProfile.objects.get_or_create(
                    user=user,
                    defaults={
                        "status": StaffProfile.EmploymentStatus.ACTIVE,
                        "school": school
                    }
                )
                
                teacher_cache[subject_name] = staff
                
            staff = teacher_cache[subject_name]
            
            # Assign the teacher to the form and subject
            try:
                assignment, created = SubjectAssignment.objects.get_or_create(
                    teacher=staff,
                    subject=subject,
                    form=form,
                    term=term,
                    defaults={"school": school}
                )
                if created:
                    print(f"Assigned {staff.user.get_full_name()} to teach {subject.name} in {form.name}")
            except Exception as e:
                print(f"Failed to assign subject {subject.name} to {staff.user.get_full_name()}: {e}")
                
        # Make the first teacher in the cache for this form the Form Tutor, if subjects exist
        if subjects.exists():
            first_subject = subjects.first()
            if first_subject.name in teacher_cache:
                tutor = teacher_cache[first_subject.name]
                try:
                    FormAssignment.objects.get_or_create(
                        teacher=tutor,
                        form=form,
                        term=term,
                        defaults={"school": school, "is_active": True}
                    )
                    print(f"Made {tutor.user.get_full_name()} the Form Tutor for {form.name}")
                except Exception as e:
                    pass

if __name__ == "__main__":
    create_all_teachers()
