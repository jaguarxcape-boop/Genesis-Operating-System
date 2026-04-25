import os
import sys
import django

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from portal.models import User, StudentProfile, TeacherProfile, SchoolForm, Department
from django.contrib.auth.hashers import make_password
import random
import json

# Pre-hash passwords once (this is the expensive operation done once, not per user)
HASHED_PASSWORD_STUDENT = make_password('1234')
HASHED_PASSWORD_TEACHER = make_password('teachers')
HASHED_PASSWORD_ADMIN = make_password('admin')

# Name Data
first_names_male = ["Kofi", "Kwame", "Samuel", "Emmanuel", "David", "John", "Isaac", "Felix", "Gabriel", "Michael"]
first_names_female = ["Ama", "Abena", "Akua", "Yaa", "Afua", "Mary", "Grace", "Sarah", "Elizabeth", "Rose"]
last_names = ["Addo", "Mensah", "Owusu", "Appiah", "Osei", "Boateng", "Asare", "Gyamfi", "Tuffour", "Donkor"]

print("--- Fast Test Data Generation ---")
print("Cleaning existing @stfrancis.edu test data...")

# Delete in proper dependency order
from portal.models import GradeResult, StudentEnrollment
GradeResult.objects.filter(student__user__email__endswith='@stfrancis.edu').delete()
StudentEnrollment.objects.filter(student__user__email__endswith='@stfrancis.edu').delete()
User.objects.filter(email__endswith='@stfrancis.edu').delete()

# Fetch data
all_depts = list(Department.objects.all())
all_forms = list(SchoolForm.objects.all())

if not all_depts or not all_forms:
    print("ERROR: No Departments or Forms found in database!")
    exit(1)

print(f"Detected {len(all_depts)} Departments and {len(all_forms)} Forms.")

# === CREATE ADMINS ===
print("\nCreating 2 admins...")
admin_users = []
admin_users.append(User(
    username="headmaster",
    email="headmaster@stfrancis.edu",
    first_name="Headmaster",
    last_name="Francis",
    role=User.Role.ADMIN,
    is_approved=True,
    password=HASHED_PASSWORD_ADMIN
))
admin_users.append(User(
    username="assistant_head",
    email="assistant@stfrancis.edu",
    first_name="Assistant",
    last_name="Head",
    role=User.Role.ADMIN,
    is_approved=True,
    password=HASHED_PASSWORD_ADMIN
))
User.objects.bulk_create(admin_users)
print("✓ 2 admins created")

# === CREATE STUDENTS ===
# Distribute 1000 students evenly across all forms
total_students_target = 1000
students_per_form = total_students_target // len(all_forms)
print(f"\nCreating {total_students_target} students ({students_per_form} per form)...")
student_users = []
student_count = 0

for form in all_forms:  # All forms
    for i in range(students_per_form):
        gender = random.choice(["MALE", "FEMALE"])
        fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
        ln = random.choice(last_names)
        un = f"{fn.lower()}.{ln.lower()}.{random.randint(10000, 99999)}".replace(" ", "_")
        
        student_users.append(User(
            username=un,
            email=f"{un}@stfrancis.edu",
            first_name=fn,
            last_name=ln,
            role=User.Role.STUDENT,
            is_approved=True,
            password=HASHED_PASSWORD_STUDENT
        ))
        student_count += 1

# Bulk create all students
User.objects.bulk_create(student_users, batch_size=50)
print(f"✓ {student_count} students created")

# Create profiles for bulk-created students (signals don't fire on bulk_create)
print("Creating student profiles...")
new_student_users = User.objects.filter(
    role=User.Role.STUDENT,
    email__endswith='@stfrancis.edu'
).exclude(student_profile__isnull=False)

for user in new_student_users:
    StudentProfile.objects.create(user=user)
print(f"✓ {new_student_users.count()} student profiles created")

# Now update their profiles (assign forms and departments)
print("Assigning forms and departments...")

# Get all students that need form assignment
students_need_forms = list(User.objects.filter(
    role=User.Role.STUDENT,
    email__endswith='@stfrancis.edu'
).select_related('student_profile'))

profile_updates = []
form_idx = 0

# Assign students_per_form students to each form in sequence
for i, student in enumerate(students_need_forms):
    # Calculate which form this student belongs to
    form_idx = i // students_per_form
    if form_idx >= len(all_forms):
        form_idx = len(all_forms) - 1
    
    form = all_forms[form_idx]
    
    student.student_profile.form = form
    student.student_profile.department = form.department
    student.student_profile.gender = random.choice(["MALE", "FEMALE"])
    profile_updates.append(student.student_profile)

# Bulk update all profiles
if profile_updates:
    StudentProfile.objects.bulk_update(profile_updates, ['form', 'department', 'gender'], batch_size=100)
    print(f"✓ {len(profile_updates)} student profiles updated")

# === CREATE TEACHERS ===
print("\nCreating 20 teachers (5 per department)...")
teacher_users = []
teacher_count = 0

for dept in all_depts:  # 4 departments × 5 teachers = 20
    for i in range(5):
        gender = random.choice(["MALE", "FEMALE"])
        fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
        ln = random.choice(last_names)
        un = f"{fn.lower()}.{ln.lower()}.{random.randint(1000, 9999)}".replace(" ", "_")
        
        teacher_users.append(User(
            username=un,
            email=f"{un}@stfrancis.edu",
            first_name=fn,
            last_name=ln,
            role=User.Role.TEACHER,
            is_approved=True,
            password=HASHED_PASSWORD_TEACHER
        ))
        teacher_count += 1

User.objects.bulk_create(teacher_users, batch_size=50)
print(f"✓ {teacher_count} teachers created")

# Create profiles for bulk-created teachers (signals don't fire on bulk_create)
print("Creating teacher profiles...")
new_teacher_users = User.objects.filter(
    role=User.Role.TEACHER,
    email__endswith='@stfrancis.edu'
).exclude(teacher_profile__isnull=False)

teacher_profiles_to_create = []
counter = 0
for dept in all_depts:
    # Get 5 teachers for this department
    teachers_for_dept = new_teacher_users[counter:counter+5]
    for user in teachers_for_dept:
        teacher_profiles_to_create.append(TeacherProfile(user=user, department=dept))
    counter += 5

TeacherProfile.objects.bulk_create(teacher_profiles_to_create, batch_size=50)
print(f"✓ {len(teacher_profiles_to_create)} teacher profiles created")

# === GENERATE JSON EXPORT ===
print("\nExporting credentials to test_users.json...")
export_data = []
all_users = User.objects.filter(email__endswith='@stfrancis.edu').select_related(
    'student_profile', 'teacher_profile'
)

for u in all_users:
    dept = ""
    form = ""
    
    if u.role == User.Role.STUDENT:
        try:
            profile = u.student_profile
            if profile.department:
                dept = profile.department.name
            if profile.form:
                form = profile.form.name
            pwd = "1234"
        except:
            pwd = "1234"
    elif u.role == User.Role.TEACHER:
        try:
            profile = u.teacher_profile
            if profile.department:
                dept = profile.department.name
        except:
            pass
        pwd = "teachers"
    else:  # ADMIN
        pwd = "admin"
    
    export_data.append({
        "username": u.username,
        "password": pwd,
        "email": u.email,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "role": u.role,
        "department": dept,
        "form": form
    })

json_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../tests/data/test_users_large.json'))
with open(json_path, 'w') as f:
    json.dump(export_data, f, indent=2)

# === SUMMARY ===
print("\n" + "="*50)
print("TEST DATA GENERATION COMPLETE")
print("="*50)

total_count = User.objects.filter(email__endswith='@stfrancis.edu').count()
admin_count = User.objects.filter(role=User.Role.ADMIN, email__endswith='@stfrancis.edu').count()
student_count = User.objects.filter(role=User.Role.STUDENT, email__endswith='@stfrancis.edu').count()
teacher_count = User.objects.filter(role=User.Role.TEACHER, email__endswith='@stfrancis.edu').count()

print(f"\nTotal Users Created: {total_count}")
print(f"  • Admins: {admin_count}")
print(f"  • Students: {student_count}")
print(f"  • Teachers: {teacher_count}")

print(f"\nCredentials:")
print(f"  • Students: password = '1234'")
print(f"  • Teachers: password = 'teachers'")
print(f"  • Admins: password = 'admin'")

print(f"\n📋 Full credentials exported to: {json_path}")
print("="*50)
