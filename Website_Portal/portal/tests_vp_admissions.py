from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import Department, SchoolForm
from portal.tenant_context import clear_current_school_id, set_current_school_id
from staff.models import TeacherProfile
from students.models import StudentProfile


@override_settings(
    ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"],
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
)
class VPAdmissionsAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="Advanced Dominion Academy",
            abbreviation="ADA",
            subdomain="advanced-dominion-academy",
        )
        set_current_school_id(self.school.id)

        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
        )
        self.form = SchoolForm.objects.create(
            school=self.school,
            department=self.department,
            name="Basic 7",
            code="B7",
        )

        self.admin_user = self._create_user("headmaster", User.Role.ADMIN, is_approved=True)
        self.vp_user = self._create_user("vp", User.Role.TEACHER, is_approved=True)
        self.vp_profile = self.vp_user.teacher_profile
        self.vp_profile.department = self.department
        self.vp_profile.designation = TeacherProfile.Designation.VICE_PRINCIPAL
        self.vp_profile.vp_permissions = {}
        self.vp_profile.save()

        self.teacher_user = self._create_user("teacher", User.Role.TEACHER, is_approved=True)
        self.teacher_user.teacher_profile.designation = TeacherProfile.Designation.SUBJECT_TEACHER
        self.teacher_user.teacher_profile.save()

        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def tearDown(self):
        clear_current_school_id()

    def _create_user(self, username, role, is_approved=False):
        return User.objects.create_user(
            username=username,
            email=f"{username}@ada.test",
            password="Testpass123!",
            first_name=username.title(),
            last_name="User",
            role=role,
            is_approved=is_approved,
            school=self.school,
        )

    def _as_vp(self, **permissions):
        self.vp_profile.vp_permissions = permissions
        self.vp_profile.save(update_fields=["vp_permissions", "updated_at"])
        self.client.force_authenticate(user=self.vp_user)

    def test_vp_with_approve_permission_can_list_and_approve_pending_users(self):
        pending_user = self._create_user("pending.student", User.Role.STUDENT, is_approved=False)
        self._as_vp(can_approve_users=True)

        response = self.client.get("/api/teacher/vp-admissions/accounts/users/pending/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(str(response.data[0]["uuid"]), str(pending_user.uuid))

        approve_response = self.client.post(
            f"/api/teacher/vp-admissions/accounts/users/{pending_user.uuid}/approve/"
        )
        self.assertEqual(approve_response.status_code, 200)
        pending_user.refresh_from_db()
        self.assertTrue(pending_user.is_approved)

    def test_vp_without_matching_permission_is_denied(self):
        self._as_vp(can_approve_users=False)

        response = self.client.get("/api/teacher/vp-admissions/accounts/users/pending/")

        self.assertEqual(response.status_code, 403)

    def test_non_vp_teacher_is_denied_vp_admissions_access(self):
        self.client.force_authenticate(user=self.teacher_user)

        response = self.client.get("/api/teacher/vp-admissions/accounts/users/pending/")

        self.assertEqual(response.status_code, 403)

    def test_vp_with_student_permission_can_create_list_and_update_students(self):
        self._as_vp(can_manage_students=True)
        payload = {
            "user_first_name": "Ama",
            "user_last_name": "Mensah",
            "user_username": "ama.mensah",
            "user_password": "TempPass123!",
            "user_email": "ama.mensah@ada.test",
            "department": self.department.id,
            "form": self.form.id,
            "gender": "FEMALE",
            "guardian_title": "Mrs.",
            "guardian_name": "Grace Mensah",
            "guardian_relationship": "MOTHER",
            "guardian_phone": "0240000000",
            "send_credentials_email": False,
        }

        create_response = self.client.post(
            "/api/teacher/vp-admissions/students/profiles/",
            data=payload,
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)
        student_uuid = create_response.data["uuid"]
        self.assertTrue(
            StudentProfile.unfiltered_objects.filter(
                school=self.school,
                user__username="ama.mensah",
            ).exists()
        )

        list_response = self.client.get("/api/teacher/vp-admissions/students/profiles/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(len(list_response.data), 1)

        update_response = self.client.patch(
            f"/api/teacher/vp-admissions/students/profiles/{student_uuid}/",
            data={"previous_school": "North Ridge Primary"},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["previous_school"], "North Ridge Primary")

    def test_vp_with_staff_permission_can_create_list_and_update_staff(self):
        self._as_vp(can_manage_staff=True)
        payload = {
            "user_first_name": "Kwame",
            "user_last_name": "Boateng",
            "user_username": "kwame.boateng",
            "user_password": "TempPass123!",
            "user_email": "kwame.boateng@ada.test",
            "department": self.department.id,
            "hire_date": "2026-05-26",
            "qualification": "DEGREE",
            "specialization": "MATHEMATICS",
            "designation": TeacherProfile.Designation.SUBJECT_TEACHER,
            "employment_type": "FULL_TIME",
            "send_credentials_email": False,
        }

        create_response = self.client.post(
            "/api/teacher/vp-admissions/staff/profiles/",
            data=payload,
            format="json",
        )
        self.assertEqual(create_response.status_code, 201)
        staff_uuid = create_response.data["uuid"]
        self.assertTrue(
            TeacherProfile.unfiltered_objects.filter(
                school=self.school,
                user__username="kwame.boateng",
            ).exists()
        )

        list_response = self.client.get("/api/teacher/vp-admissions/staff/profiles/")
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(len(list_response.data), 3)

        update_response = self.client.patch(
            f"/api/teacher/vp-admissions/staff/profiles/{staff_uuid}/",
            data={"phone_number": "0200000000"},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["phone_number"], "0200000000")

    def test_admin_can_update_vp_permissions_for_vice_principal(self):
        self.client.force_authenticate(user=self.admin_user)

        response = self.client.patch(
            f"/api/admin/staff/{self.vp_profile.uuid}/vp-permissions/",
            data={
                "vp_permissions": {
                    "can_approve_users": True,
                    "can_manage_students": True,
                    "can_manage_staff": False,
                }
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.vp_profile.refresh_from_db()
        self.assertTrue(self.vp_profile.vp_permissions["can_approve_users"])
        self.assertTrue(self.vp_profile.vp_permissions["can_manage_students"])
        self.assertFalse(self.vp_profile.vp_permissions["can_manage_staff"])
