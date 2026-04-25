import os
import sys
import django
import random
import json

# Add project root to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../Website_Portal')))

# Setup Django environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'Website_Portal.settings')
django.setup()

from portal.models import User, StudentProfile, TeacherProfile, SchoolForm, Department, AcademicTerm

# Name Data
first_names_male = ["Kofi", "Kwame", "Samuel", "Emmanuel", "David", "John", "Isaac", "Felix", "Gabriel", "Michael"]
first_names_female = ["Ama", "Abena", "Akua", "Yaa", "Afua", "Mary", "Grace", "Sarah", "Elizabeth", "Rose"]
last_names = ["Addo", "Mensah", "Owusu", "Appiah", "Osei", "Boateng", "Asare", "Gyamfi", "Tuffour", "Donkor"]

def get_or_create_user(role, fn, ln, gender, dept_obj=None, form_obj=None, username=None, email=None, password='1234'):
    if not username:
        un = f"{fn.lower()}.{ln.lower()}.{random.randint(1000, 9999)}".replace(" ", "_")
    else:
        un = username
        
    if not email:
        em = f"{un}@stfrancis.edu"
    else:
        em = email
    
    user, created = User.objects.get_or_create(
        username=un,
        defaults={
            'email': em,
            'first_name': fn,
            'last_name': ln,
            'role': role,
            'is_approved': True
        }
    )
    
    # Only set password on newly created users
    # Using raw password (no hashing) to speed up bulk creation
    if created:
        user.password = password  # Store raw password - user should reset on first login
        user.save()
        
    # Profile update
    if role == User.Role.STUDENT:
        profile = user.student_profile
        profile.gender = gender
        if dept_obj:
            profile.department = dept_obj
        if form_obj:
            profile.form = form_obj
        profile.save()
    elif role == User.Role.TEACHER:
        profile = user.teacher_profile
        if dept_obj:
            profile.department = dept_obj
        profile.save()
    
    return user

print("--- Quick Test Data Generation ---")
print("Cleaning existing @stfrancis.edu test data...")
# Delete related objects in reverse dependency order
from portal.models import StudentEnrollment, GradeResult
GradeResult.objects.filter(student__user__email__endswith='@stfrancis.edu').delete()
StudentEnrollment.objects.filter(student__user__email__endswith='@stfrancis.edu').delete()
# Now delete users
User.objects.filter(email__endswith='@stfrancis.edu').delete()

# Pre-fetch data to avoid redundant queries
all_depts = list(Department.objects.all())
all_forms = list(SchoolForm.objects.all())

if not all_depts or not all_forms:
    print("ERROR: No Departments or SchoolForms found. Please run the Setup Wizard first.")
    exit()

print(f"Detected {len(all_depts)} Departments and {len(all_forms)} Forms.")

# --- 2 ADMINS ---
print("Generating Admins...")
get_or_create_user(User.Role.ADMIN, "Headmaster", "Francis", "MALE", username="headmaster", email="headmaster@stfrancis.edu", password='admin')
get_or_create_user(User.Role.ADMIN, "Assistant", "Head", "FEMALE", username="assistant_head", email="assistant@stfrancis.edu", password='admin')

# --- 60 STUDENTS (6 per form) ---
print("Generating 60 students (6 per form)...")
num_per_form = 6
for form in all_forms[:10]:  # Only populate first 10 forms for speed
    for i in range(num_per_form):
        gender = random.choice(["MALE", "FEMALE"])
        fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
        ln = random.choice(last_names)
        get_or_create_user(User.Role.STUDENT, fn, ln, gender, dept_obj=form.department, form_obj=form)
print(f"  > 60 students created")

# --- 20 TEACHERS (5 per department) ---
print("Generating 20 teachers (5 per department)...")
for dept in all_depts:
    for i in range(5):
        gender = random.choice(["MALE", "FEMALE"])
        fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
        ln = random.choice(last_names)
        get_or_create_user(User.Role.TEACHER, fn, ln, gender, dept_obj=dept, password='teachers')
print(f"  > 20 teachers created")

# Generate JSON for the user's reference
print("Exporting to test_users.json...")
export_data = []
all_users = User.objects.filter(email__endswith='@stfrancis.edu')
for u in all_users:
    role = u.role
    dept = ""
    form = ""
    if role == User.Role.STUDENT:
        p = u.student_profile
        dept = p.department.name if p.department else ""
        form = p.form.name if p.form else ""
    elif role == User.Role.TEACHER:
        p = u.teacher_profile
        dept = p.department.name if p.department else ""
    
    export_data.append({
        "username": u.username,
        "password": "1234 (students)" if role == "STUDENT" else ("teachers" if role == "TEACHER" else "admin"),
        "email": u.email,
        "first_name": u.first_name,
        "last_name": u.last_name,
        "role": role,
        "department": dept,
        "form": form
    })

json_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../tests/data/test_users_small.json'))
with open(json_path, 'w') as f:
    json.dump(export_data, f, indent=4)

print("\n--- Summary ---")
print(f"✅ Total Users: {User.objects.filter(email__endswith='@stfrancis.edu').count()}")
print(f"✅ Students: {StudentProfile.objects.count()}")
print(f"✅ Teachers: {TeacherProfile.objects.count()}")
print("\n📋 Credentials:")
print("  Students: password = 1234")
print("  Teachers: password = teachers")
print("  Admins: password = admin")
print(f"\n✅ Check {json_path} for full list of credentials")
