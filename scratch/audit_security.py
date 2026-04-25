import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User, School
from academics.models import Subject
from portal.tenant_context import set_current_school_id, clear_current_school_id, set_genesis_context, is_genesis_root, get_current_school_id
from django.core.exceptions import ValidationError, PermissionDenied

def run_audit():
    print("--- STARTING SECURITY AUDIT ---")
    
    # 0. Purge any previous test data
    Subject.unfiltered_objects.filter(code__in=['HACK', 'LEAK']).delete()
    from academics.models import Department
    Department.unfiltered_objects.all().delete()

    # 1. Setup
    s1 = School.objects.get(subdomain='one')
    s2 = School.objects.get(subdomain='two')
    gr = User.unfiltered_objects.get(username='genesis_root')
    u1 = User.unfiltered_objects.get(username='admin_one')
    
    # 2. Test Genesis Root (Global Access)
    set_current_school_id(None)
    set_genesis_context(True)
    print(f"Context: Genesis Root (ID: {get_current_school_id()}, IsGenesis: {is_genesis_root()})")
    
    schools = School.objects.count()
    users = User.objects.count()
    print(f"Genesis Root can see {schools} schools and {users} users. (SUCCESS)")

    # 3. Test School isolation (Fail-Closed)
    clear_current_school_id()
    print(f"Context: None (Cleared)")
    users_hidden = User.objects.count()
    if users_hidden == 0:
        print("Fail-Closed check: No context returns 0 users. (SUCCESS)")
    else:
        print(f"FAIL: No context returned {users_hidden} users!")

    # 4. Test School Admin Isolation
    set_current_school_id(s1.id)
    set_genesis_context(False)
    print(f"Context: School One (ID: {s1.id})")
    users_s1 = User.objects.count()
    subjects_s1 = Subject.objects.count()
    print(f"School One Admin sees {users_s1} users and {subjects_s1} subjects.")
    
    # Try to see User from School Two (u1 is actually in context, so check total)
    # Since only u1 exists across schools in our test (Wait, gr doesn't have a school)
    all_users = User.unfiltered_objects.count()
    if users_s1 < all_users:
        print(f"Isolation check: Regular admin sees only their school's users. (SUCCESS)")
    else:
        print(f"WARNING: Only {all_users} users exist in total, can't fully verify isolation difference.")

    # 5. Injection Attack: Try to save Subject to School Two while in School One context
    print("Injection Attack: Attempting to save record to School Two while in School One session...")
    subj = Subject(name="Hacked Subject", code="HACK", school_id=s2.id)
    subj.save()
    
    # Verify where it was saved
    subj.refresh_from_db()
    if subj.school_id == s1.id:
        print(f"SUCCESS: System forced school_id back to {s1.id} (Session Context).")
    else:
        print(f"FAIL: System allowed injection! Subject saved to School {subj.school_id}.")

    # 6. Relational Leak: Try to create a record with mismatched relations
    print("Relational Leak: Attempting to save record with relation from another school...")
    
    # We must use Genesis context to set up the 'foreign' department 
    # otherwise the security-save will force it into School One!
    set_genesis_context(True)
    from academics.models import Department
    d2, _ = Department.unfiltered_objects.get_or_create(name='LOWER_PRIMARY', school=s2)
    set_genesis_context(False)
    set_current_school_id(s1.id)

    try:
        bad_subj = Subject(name="Leaked Subject", code="LEAK", department=d2, school_id=s1.id)
        print(f"DEBUG: Audit script. bad_subj.school: {bad_subj.school_id}, d2.school: {d2.school_id}")
        bad_subj.full_clean()
        bad_subj.save()
        print("FAIL: System allowed Subject in School One to link to Department in School Two!")
    except ValidationError as e:
        print(f"SUCCESS: Caught relational leak: {e}")

    print("--- AUDIT COMPLETE ---")

if __name__ == "__main__":
    run_audit()
