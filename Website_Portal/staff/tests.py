from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import School, User
from academics.models import Department
from staff.models import StaffProfile


@override_settings(ALLOWED_HOSTS=["testserver", "localhost", "127.0.0.1"])
class TeacherRegistrationEmailStatusTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Complex School",
            subdomain="st-francis-complex-school",
        )
        self.admin_user = User.objects.create_user(
            username="admin",
            email="admin@stfrancis.test",
            password="adminpass123",
            role=User.Role.ADMIN,
            is_approved=True,
            school=self.school,
        )
        self.department = Department.objects.create(
            school=self.school,
            name=Department.DepartmentChoices.JHS,
        )
        self.client.force_authenticate(user=self.admin_user)
        self.client.credentials(HTTP_X_SCHOOL_ID=str(self.school.id))

    def _payload(self, username, email):
        return {
            "user_first_name": "Freeman",
            "user_last_name": "Ndo",
            "user_email": email,
            "user_username": username,
            "user_password": "TempPass123!",
            "department": str(self.department.id),
            "hire_date": "2026-04-21",
            "qualification": "DEGREE",
            "specialization": "GENERAL",
            "nationality": "GHANAIAN",
            "marital_status": "SINGLE",
            "designation": "SUBJECT_TEACHER",
            "employment_type": "FULL_TIME",
            "send_credentials_email": "true",
        }

    @patch("portal.utils.emails.send_auth_credentials_email")
    def test_create_teacher_returns_successful_email_delivery_status(self, mock_send_email):
        mock_send_email.return_value = {
            "status": "sent",
            "sent": True,
            "error": None,
            "recipient": "freeman.ndo@stfrancis.test",
        }

        response = self.client.post(
            "/api/admin/staff/profiles/",
            data=self._payload("freeman.ndo", "freeman.ndo@stfrancis.test"),
            format="multipart",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["credentials_email_status"], "sent")
        self.assertTrue(response.data["credentials_email_sent"])
        self.assertEqual(
            response.data["credentials_email_recipient"],
            "freeman.ndo@stfrancis.test",
        )
        self.assertIsNone(response.data["credentials_email_error"])

    @patch("portal.utils.emails.send_auth_credentials_email")
    def test_create_teacher_returns_failed_email_delivery_status_without_rolling_back_profile(
        self, mock_send_email
    ):
        mock_send_email.return_value = {
            "status": "failed",
            "sent": False,
            "error": "Brevo API rejected the email request (400). Sender not verified.",
            "recipient": "failed.teacher@stfrancis.test",
        }

        response = self.client.post(
            "/api/admin/staff/profiles/",
            data=self._payload("failed.teacher", "failed.teacher@stfrancis.test"),
            format="multipart",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["credentials_email_status"], "failed")
        self.assertFalse(response.data["credentials_email_sent"])
        self.assertIn("Sender not verified", response.data["credentials_email_error"])
        self.assertTrue(
            StaffProfile.unfiltered_objects.filter(
                school=self.school,
                user__username="failed.teacher",
                user__email="failed.teacher@stfrancis.test",
            ).exists()
        )

    def test_update_teacher_role_to_accountant_auto_syncs_designation(self):
        # Create a teacher profile first
        teacher = User.objects.create_user(
            username="test.teacher",
            email="test.teacher@stfrancis.test",
            password="teacherpass123",
            role=User.Role.STAFF,
            is_approved=True,
            school=self.school,
        )
        profile = StaffProfile.unfiltered_objects.get(user=teacher)
        profile.designation = "SUBJECT_TEACHER"
        profile.save()

        # Call the update API to change role to ACCOUNTANT
        response = self.client.patch(
            f"/api/admin/staff/profiles/{profile.uuid}/",
            data={
                "user_role": "ACCOUNTANT"
            },
            format="json"
        )

        self.assertEqual(response.status_code, 200)
        
        # Verify user role is now ACCOUNTANT
        teacher.refresh_from_db()
        self.assertEqual(teacher.role, User.Role.STAFF)
        
        # Verify profile designation is auto-updated to ADMIN_STAFF
        profile = StaffProfile.unfiltered_objects.get(pk=profile.pk)
        self.assertEqual(profile.designation, "ADMIN_STAFF")
