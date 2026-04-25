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
first_names_male = ["Kofi", "Kwame", "Kwadwo", "Kwabena", "Kwaku", "Yaw", "Kojo", "Kobina", "Paa", "Nana", "Ato", "Kweku", "Samuel", "Emmanuel", "David", "John", "Isaac", "Felix", "Gabriel", "Michael", "Stephen", "Peter", "Paul", "Daniel", "Bright", "Justice", "Prosper", "Godwin", "Abel", "Seth"]
first_names_female = ["Ama", "Abena", "Akua", "Yaa", "Afua", "Amma", "Akosua", "Araba", "Mansa", "Adwoa", "Mary", "Comfort", "Grace", "Faustina", "Patience", "Beatrice", "Eunice", "Sarah", "Elizabeth", "Rose", "Martha", "Lydia", "Priscilla", "Doris", "Gladys", "Hagar", "Joy", "Faith", "Hope", "Mercy"]
last_names = ["Addo", "Mensah", "Owusu", "Appiah", "Osei", "Boateng", "Asare", "Gyamfi", "Tuffour", "Donkor", "Sarpong", "Frimpong", "Acheampong", "Dankwa", "Boakye", "Kyei", "Adu", "Antwi", "Agyeman", "Amponsah", "Quansah", "Lamptey", "Ankomah", "Atta", "Dapaah", "Kuma", "Kumi", "Arhin", "Arthur", "Bonsu", "Koranteng"]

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
    if created:
        user.set_password(password)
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

print("--- Data Generation Script ---")
print("Cleaning existing @stfrancis.edu test data...")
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

# --- 400 STUDENTS ---
print("Generating 400 students across available forms...")
for i in range(400):
    gender = random.choice(["MALE", "FEMALE"])
    fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
    ln = random.choice(last_names)
    
    # Pick a random form and use its department
    target_form = random.choice(all_forms)
    target_dept = target_form.department
    
    get_or_create_user(User.Role.STUDENT, fn, ln, gender, dept_obj=target_dept, form_obj=target_form)
    if (i+1) % 50 == 0: print(f"  > {i+1} students created...")

# --- 100 TEACHERS ---
print("Generating 100 teachers across departments...")
for i in range(100):
    gender = random.choice(["MALE", "FEMALE"])
    fn = random.choice(first_names_male if gender == "MALE" else first_names_female)
    ln = random.choice(last_names)
    
    target_dept = random.choice(all_depts)
    get_or_create_user(User.Role.TEACHER, fn, ln, gender, dept_obj=target_dept, password='teachers')
    if (i+1) % 25 == 0: print(f"  > {i+1} teachers created...")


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
        dept = p.department.get_name_display() if p.department else ""
        form = p.form.name if p.form else ""
    elif role == User.Role.TEACHER:
        p = u.teacher_profile
        dept = p.department.get_name_display() if p.department else ""
    
    export_data.append({
        "username": u.username,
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
print(f"Total Users: {User.objects.filter(email__endswith='@stfrancis.edu').count()}")
print(f"Students: {StudentProfile.objects.count()}")
print(f"Teachers: {TeacherProfile.objects.count()}")
print(f"Setup Complete! Check {json_path} for a full list.")
