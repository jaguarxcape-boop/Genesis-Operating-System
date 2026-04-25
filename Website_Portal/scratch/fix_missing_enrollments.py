import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
import sys
sys.path.append('Website_Portal')
django.setup()

from students.models import StudentProfile, StudentEnrollment
from academics.models import AcademicYear, SchoolForm
from accounts.models import School
from portal.tenant_context import set_current_school_id

def fix_enrollments():
    school = School.objects.get(id=1)
    set_current_school_id(school.id)
    
    active_year = AcademicYear.objects.filter(is_active=True).first()
    if not active_year:
        print("ERROR: No active academic year found.")
        return

    print(f"Fixing enrollments for {school.name} - Year {active_year.year}")

    # 1. Find all profiles for this school
    profiles = StudentProfile.unfiltered_objects.filter(school=school)
    
    fixed_count = 0
    activated_count = 0
    skipped_count = 0
    
    for profile in profiles:
        # 1. PROFILE ACTIVATION
        # If the student has a form but is inactive, activate them
        if profile.form and not profile.is_active:
            profile.is_active = True
            profile.save(update_fields=['is_active'])
            print(f"  [ACTIVATED] Reactivated profile for: {profile.user.get_full_name()}")
            sys.stdout.flush()
            activated_count += 1

        # 2. ENROLLMENT SYNC
        if profile.form:
            # We use unfiltered_objects to detect soft-deleted records for this year
            enrollment, created = StudentEnrollment.unfiltered_objects.update_or_create(
                school=school,
                student=profile,
                academic_year=active_year,
                defaults={
                    'form': profile.form,
                    'department': profile.department or profile.form.department,
                    'is_current': True,
                    'is_deleted': False, # Restore if soft-deleted
                    'status': StudentEnrollment.EnrollmentStatus.ACTIVE
                }
            )
            
            if created:
                print(f"  [NEW] Created enrollment for: {profile.user.get_full_name()} -> {profile.form}")
                fixed_count += 1
            else:
                # If it already existed, update_or_create handles the defaults (including is_current=True)
                # But we can log if something meaningful changed
                pass
            
            sys.stdout.flush()
        else:
            skipped_count += 1
    
    print(f"\nFix complete!")
    print(f" - Students successfully reactivated: {activated_count}")
    print(f" - Students successfully enrolled/restored: {fixed_count}")
    print(f" - Students skipped (completely missing class info): {skipped_count}")
    sys.stdout.flush()
    sys.stdout.flush()

if __name__ == "__main__":
    fix_enrollments()
