import random
from django.core.management.base import BaseCommand
from django.contrib.auth import get_user_model
from django.db import transaction
from students.models import StudentProfile, StudentEnrollment
from academics.models import SchoolForm, AcademicYear, AcademicTerm
from portal.tenant_context import set_current_school_id

User = get_user_model()

FIRST_NAMES = [
    "Kwame", "Abena", "Kofi", "Ama", "Yaw", "Akua", "Kwesi", "Esi", "Kojo", "Afia",
    "Panyin", "Kakra", "Emmanuel", "Samuel", "Grace", "Mary", "John", "Peter", "Martha", "Dorcas",
    "Kingsley", "Bernice", "Derrick", "Priscilla", "Prince", "Sandra", "Bright", "Eunice", "Festus", "Rita"
]

LAST_NAMES = [
    "Mensah", "Owusu", "Appiah", "Agyemang", "Osei", "Annan", "Asare", "Gyamfi", "Addai", "Boateng",
    "Kwakye", "Dankwa", "Adu", "Baah", "Opoku", "Sarpong", "Frimpong", "Tetteh", "Quansah", "Lamptey",
    "Nartey", "Mensah-Bonsu", "Antwi", "Oppong", "Bonsu", "Acheampong", "Amponsah", "Badu", "Duah", "Darko"
]

class Command(BaseCommand):
    help = 'Populates the system with realistic JHS 2 students for testing mocks.'

    def add_arguments(self, parser):
        parser.add_argument('--school_id', type=int, help='The ID of the school to populate.', required=True)

    def handle(self, *args, **options):
        school_id = options['school_id']
        set_current_school_id(school_id)

        self.stdout.write(self.style.SUCCESS(f"Starting seeding for School ID: {school_id}"))

        with transaction.atomic():
            # 1. Get Active Year
            active_year = AcademicYear.objects.filter(is_active=True, school_id=school_id).first()
            if not active_year:
                self.stdout.write(self.style.ERROR("No active academic year found! Create one first."))
                return

            # 2. Get or Create JHS 2 Form
            jhs_form, created = SchoolForm.objects.get_or_create(
                name="JHS 2",
                school_id=school_id,
                defaults={'numeric_level': 8}
            )
            if created:
                self.stdout.write(self.style.SUCCESS("Created 'JHS 2' Form."))

            # 3. Generate 30 Students
            student_list = []
            for i in range(1, 31):
                first_name = random.choice(FIRST_NAMES)
                last_name = random.choice(LAST_NAMES)
                username = f"student.jhs2.{i:03d}"
                email = f"{username}@stfrancis.edu"
                
                # Check if user exists
                user, u_created = User.objects.get_or_create(
                    username=username,
                    school_id=school_id,
                    defaults={
                        'first_name': first_name,
                        'last_name': last_name,
                        'email': email,
                        'role': 'STUDENT',
                        'password': 'temp_password_to_be_hashed'
                    }
                )
                if u_created:
                    user.set_password("student123")
                    user.save()

                # Create Profile
                adm_no = f"STF/JHS2/{i:03d}"
                profile, p_created = StudentProfile.objects.get_or_create(
                    user=user,
                    school_id=school_id,
                    defaults={
                        'admission_number': adm_no,
                        'gender': random.choice(['MALE', 'FEMALE'])
                    }
                )

                # Create Enrollment
                enrollment, e_created = StudentEnrollment.objects.get_or_create(
                    student=profile,
                    academic_year=active_year,
                    school_id=school_id,
                    defaults={'form': jhs_form, 'status': 'ACTIVE'}
                )

                student_list.append(adm_no)

            self.stdout.write(self.style.SUCCESS(f"Successfully seeded 30 students into JHS 2."))
            self.stdout.write("\n--- ADMISSION NUMBERS FOR TESTING ---")
            self.stdout.write(", ".join(student_list))
            self.stdout.write("-------------------------------------\n")
