import os
import django
import sys

# Setup django environment
sys.path.append(os.path.join(os.path.dirname(__file__), '..'))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from accounts.models import User, AdminProfile
from staff.models import TeacherProfile
from students.models import StudentProfile
from django.db import transaction

def sync_schools():
    print("Starting Institutional Sync...")
    
    # 1. Sync AdminProfiles
    admins = AdminProfile.unfiltered_objects.filter(school__isnull=False, user__school__isnull=True)
    print(f"Found {admins.count()} AdminProfiles with missing User school context.")
    for ap in admins:
        with transaction.atomic():
            u = ap.user
            u.school = ap.school
            u.save()
            print(f"  Fixed Admin: {u.username} -> {ap.school.name}")

    # 2. Sync TeacherProfiles
    teachers = TeacherProfile.unfiltered_objects.filter(school__isnull=False, user__school__isnull=True)
    print(f"Found {teachers.count()} TeacherProfiles with missing User school context.")
    for tp in teachers:
        with transaction.atomic():
            u = tp.user
            u.school = tp.school
            u.save()
            print(f"  Fixed Teacher: {u.username} -> {tp.school.name}")

    # 3. Sync StudentProfiles
    students = StudentProfile.unfiltered_objects.filter(school__isnull=False, user__school__isnull=True)
    print(f"Found {students.count()} StudentProfiles with missing User school context.")
    for sp in students:
        with transaction.atomic():
            u = sp.user
            u.school = sp.school
            u.save()
            print(f"  Fixed Student: {u.username} -> {sp.school.name}")

    print("Institutional Sync Complete.")

if __name__ == "__main__":
    sync_schools()
