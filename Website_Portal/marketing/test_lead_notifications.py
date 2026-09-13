"""Tests for the lead-submission team broadcast (Sales reps + superusers).

Covers the notification that fires whenever an ``InstitutionalLead`` is created —
from the public landing page, an ambassador, the in-portal Sales form, or Django
admin.

The broadcast is deliberately *isolated* from the other lead notifications
(global-admin email, applicant confirmation/SMS) so recipient assertions are
exact, and every SMS path is disabled so no test can make a network call.
``LEAD_ALERT_EMAIL_TRANSPORT="django"`` routes sends through Django's mail layer
so ``mail.outbox`` captures them instead of hitting the live Brevo API.

Run in isolation::

    python manage.py test marketing.test_lead_notifications
"""

from email.utils import parseaddr
from unittest import mock

from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.test import override_settings

from accounts.models import User
from ambassadors.models import ReferralLink

from .models import InstitutionalLead, LeadActivity
from .notification_service import LeadNotificationService
from .test_sales_api import LEADS_URL, PUBLIC_LEAD_URL, SalesApiTestBase, make_lead

BREVO_PATCH = "portal.services.messaging.BrevoMessagingService._dispatch_payload"

PUBLIC_PAYLOAD = {
    "school_name": "Public Academy",
    "institution_level": "basic",
    "admin_email": "head@publicacademy.test",
    "phone_number": "0500000001",
    "location": "Kumasi",
}

# Team broadcast only, inline dispatch, Django mail transport.
ISOLATED = dict(
    LEAD_NOTIFICATIONS_ASYNC=False,
    LEAD_ALERT_EMAIL_TRANSPORT="django",
    NOTIFY_ADMIN_ON_NEW_LEAD_EMAIL=False,
    NOTIFY_ADMIN_ON_NEW_LEAD_SMS=False,
    SEND_APPLICANT_LEAD_CONFIRMATION=False,
    SEND_APPLICANT_LEAD_SMS=False,
)

# Exercise the Brevo path with a (fake) key configured.
BREVO_ISOLATED = dict(
    ISOLATED,
    LEAD_ALERT_EMAIL_TRANSPORT="brevo",
    BREVO_API_KEY="test-brevo-key",
)

# Enable the legacy admin/applicant notifications; SMS still off.
PIPELINE_SETTINGS = dict(
    LEAD_NOTIFICATIONS_ASYNC=False,
    LEAD_ALERT_EMAIL_TRANSPORT="django",
    BREVO_API_KEY="",  # force the legacy paths onto the Django mailer
    NOTIFY_ADMIN_ON_NEW_LEAD_EMAIL=True,
    SEND_APPLICANT_LEAD_CONFIRMATION=True,
    NOTIFY_ADMIN_ON_NEW_LEAD_SMS=False,
    SEND_APPLICANT_LEAD_SMS=False,
)


class LeadAlertTestBase(SalesApiTestBase):
    """Adds e-mail addresses to the seeded users and resets throttle state."""

    def setUp(self):
        super().setUp()

        # The public endpoint is throttled at 5/hour for anonymous callers and
        # the throttle cache is shared, so reset it between tests.
        cache.clear()

        self.sales.email = "rita@genesisos.test"
        self.sales.save(update_fields=["email"])
        self.other_sales.email = "sam@genesisos.test"
        self.other_sales.save(update_fields=["email"])

        self.recipients = {"rita@genesisos.test", "sam@genesisos.test"}

    def make_superuser(self, email="root@genesisos.test", username="root"):
        return User.objects.create_superuser(
            username=username, email=email, password="testpass123"
        )

    def make_ambassador(self, username="amb", email="amb@genesisos.test"):
        return User.objects.create_user(
            username=username,
            password="testpass123",
            school=self.school,
            role=User.Role.AMBASSADOR,
            email=email,
            is_approved=True,
        )

    @staticmethod
    def outbox_recipients():
        """Every address in ``mail.outbox``, flattened across messages."""
        return {addr for message in mail.outbox for addr in message.to}

    @staticmethod
    def subjects_for(address):
        return [m.subject for m in mail.outbox if address in m.to]


@override_settings(**ISOLATED)
class LeadSubmissionNotificationTests(LeadAlertTestBase):
    """Who receives the team broadcast, who does not, and how it is addressed."""

    def test_sales_reps_with_email_receive_the_alert(self):
        make_lead()

        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(self.outbox_recipients(), self.recipients)

    def test_public_submission_returns_201_and_alerts_the_team(self):
        response = self.client.post(PUBLIC_LEAD_URL, PUBLIC_PAYLOAD, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.outbox_recipients(), self.recipients)

    def test_each_recipient_is_addressed_individually(self):
        make_lead()

        for message in mail.outbox:
            self.assertEqual(
                len(message.to), 1, "recipients must never share a To: header"
            )
            self.assertEqual(list(message.cc), [])

    def test_users_without_email_are_skipped(self):
        self.other_sales.email = None
        self.other_sales.save(update_fields=["email"])

        make_lead()

        self.assertEqual(self.outbox_recipients(), {"rita@genesisos.test"})

    def test_inactive_users_are_excluded(self):
        self.other_sales.is_active = False
        self.other_sales.save(update_fields=["is_active"])

        make_lead()

        self.assertEqual(self.outbox_recipients(), {"rita@genesisos.test"})

    def test_tenant_admin_role_is_not_emailed_by_default(self):
        self.admin.email = "ada@genesisos.test"
        self.admin.save(update_fields=["email"])

        make_lead()

        self.assertEqual(self.outbox_recipients(), self.recipients)
        self.assertNotIn("ada@genesisos.test", self.outbox_recipients())

    def test_superuser_is_emailed_despite_forced_admin_role(self):
        superuser = self.make_superuser()
        superuser.refresh_from_db()

        # Documents the trap: User.save() coerces a superuser's role to ADMIN,
        # so a role-only roster filter would silently drop every superuser.
        self.assertEqual(superuser.role, User.Role.ADMIN)
        self.assertTrue(superuser.is_superuser)

        make_lead()

        self.assertEqual(len(mail.outbox), 3)
        self.assertIn("root@genesisos.test", self.outbox_recipients())

    @override_settings(LEAD_ALERT_INCLUDE_SUPERUSERS=False)
    def test_superuser_can_be_excluded_by_setting(self):
        self.make_superuser()

        make_lead()

        self.assertEqual(self.outbox_recipients(), self.recipients)

    def test_actor_is_excluded_from_own_broadcast(self):
        self.auth(self.sales)

        response = self.client.post(LEADS_URL, PUBLIC_PAYLOAD, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.outbox_recipients(), {"sam@genesisos.test"})

    def test_platform_level_sales_rep_is_included(self):
        # school=None — only reachable through User.unfiltered_objects.
        User.objects.create_user(
            username="platformrep",
            password="testpass123",
            role=User.Role.SALES,
            email="platform@genesisos.test",
            is_approved=True,
        )

        make_lead()

        self.assertEqual(len(mail.outbox), 3)
        self.assertIn("platform@genesisos.test", self.outbox_recipients())

    def test_duplicate_email_is_sent_once(self):
        # A superuser has school=None, so its identical address does not collide
        # with the rep's under the per-school (school, email) constraint.
        self.make_superuser(email="rita@genesisos.test", username="root")

        make_lead()

        self.assertEqual(len(mail.outbox), 2)
        self.assertEqual(len(self.subjects_for("rita@genesisos.test")), 1)

    @override_settings(NOTIFY_TEAM_ON_NEW_LEAD_EMAIL=False)
    def test_master_switch_disables_the_broadcast(self):
        make_lead()

        self.assertEqual(mail.outbox, [])

    def test_alert_points_at_the_real_sales_route(self):
        make_lead()

        body = mail.outbox[0].body
        self.assertIn("/sales/dashboard", body)
        self.assertNotIn("/sales/pipeline", body)

    def test_superuser_alert_includes_the_admin_provisioning_link(self):
        self.make_superuser()

        make_lead()

        superuser_body = [m.body for m in mail.outbox if "root@genesisos.test" in m.to][0]
        self.assertIn("/genesis-admin/marketing/institutionallead/", superuser_body)

    def test_lead_creation_still_logs_an_activity(self):
        lead = make_lead()

        self.assertTrue(LeadActivity.objects.filter(lead=lead).exists())

    def test_mail_failure_does_not_break_public_submission(self):
        with mock.patch.object(
            LeadNotificationService,
            "_send_individual_emails",
            side_effect=Exception("transport down"),
        ):
            response = self.client.post(PUBLIC_LEAD_URL, PUBLIC_PAYLOAD, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertTrue(
            InstitutionalLead.objects.filter(
                school_name=PUBLIC_PAYLOAD["school_name"]
            ).exists()
        )

    def test_ambassador_attributed_lead_triggers_alert(self):
        ambassador = self.make_ambassador()

        make_lead(
            referred_by=ambassador,
            lead_source=InstitutionalLead.LeadSourceChoices.REFERRAL,
        )

        self.assertEqual(len(mail.outbox), 2)
        self.assertIn("amb@genesisos.test", mail.outbox[0].body)
        self.assertIn("Referral", mail.outbox[0].body)

    def test_referral_code_is_reflected_in_the_alert(self):
        """Guards the views.py ordering fix (referral resolved before INSERT)."""

        ambassador = self.make_ambassador()
        ReferralLink.objects.create(ambassador=ambassador, code="TRACK01")

        response = self.client.post(
            PUBLIC_LEAD_URL, dict(PUBLIC_PAYLOAD, referral_code="TRACK01"), format="json"
        )

        self.assertEqual(response.status_code, 201)
        lead = InstitutionalLead.objects.get(school_name=PUBLIC_PAYLOAD["school_name"])
        self.assertEqual(lead.referred_by_id, ambassador.id)
        self.assertEqual(lead.lead_source, InstitutionalLead.LeadSourceChoices.REFERRAL)
        self.assertIn("amb@genesisos.test", mail.outbox[0].body)
        self.assertNotIn("Direct Inbound", mail.outbox[0].body)

    def test_invalid_referral_code_is_ignored(self):
        response = self.client.post(
            PUBLIC_LEAD_URL, dict(PUBLIC_PAYLOAD, referral_code="NOPE"), format="json"
        )

        self.assertEqual(response.status_code, 201)
        self.assertIn("Direct Inbound", mail.outbox[0].body)


@override_settings(**BREVO_ISOLATED)
class LeadSubmissionBrevoTransportTests(LeadAlertTestBase):
    """Brevo is preferred by default, with the Django mailer as a fallback."""

    def test_brevo_is_used_and_django_mail_is_skipped(self):
        with mock.patch(BREVO_PATCH, return_value={"sent": True}) as dispatch:
            make_lead()

        self.assertEqual(dispatch.call_count, 2)
        delivered = {call.args[0]["to"][0]["email"] for call in dispatch.call_args_list}
        self.assertEqual(delivered, self.recipients)
        self.assertEqual(mail.outbox, [], "Brevo sends must not touch mail.outbox")

    def test_brevo_payload_is_well_formed(self):
        with mock.patch(BREVO_PATCH, return_value={"sent": True}) as dispatch:
            make_lead()

        payload = dispatch.call_args_list[0].args[0]
        self.assertEqual(
            payload["sender"]["email"], parseaddr(settings.DEFAULT_FROM_EMAIL)[1]
        )
        self.assertIn("St Francis Basic School", payload["subject"])
        self.assertTrue(payload["htmlContent"])
        self.assertTrue(payload["textContent"])
        self.assertEqual(len(payload["to"]), 1)

    def test_brevo_failure_falls_back_to_the_django_mailer(self):
        with mock.patch(BREVO_PATCH, return_value={"sent": False, "error": "nope"}):
            make_lead()

        self.assertEqual(self.outbox_recipients(), self.recipients)

    def test_brevo_exception_falls_back_and_does_not_break_submission(self):
        with mock.patch(BREVO_PATCH, side_effect=Exception("boom")):
            response = self.client.post(PUBLIC_LEAD_URL, PUBLIC_PAYLOAD, format="json")

        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.outbox_recipients(), self.recipients)

    @override_settings(LEAD_ALERT_EMAIL_TRANSPORT="django")
    def test_brevo_is_not_called_when_transport_is_django(self):
        with mock.patch(BREVO_PATCH, return_value={"sent": True}) as dispatch:
            make_lead()

        dispatch.assert_not_called()
        self.assertEqual(self.outbox_recipients(), self.recipients)

    @override_settings(LEAD_ALERT_EMAIL_TRANSPORT="smtp-nonsense")
    def test_unknown_transport_value_defaults_to_brevo(self):
        with mock.patch(BREVO_PATCH, return_value={"sent": True}) as dispatch:
            make_lead()

        self.assertTrue(dispatch.called)

    def test_missing_brevo_key_falls_back_to_the_django_mailer(self):
        with override_settings(BREVO_API_KEY=""):
            make_lead()

        self.assertEqual(self.outbox_recipients(), self.recipients)


@override_settings(**PIPELINE_SETTINGS)
class LeadNotificationPipelineTests(LeadAlertTestBase):
    """The previously-dead dispatch pipeline is now reachable on creation."""

    def test_global_admin_and_applicant_notifications_are_dispatched(self):
        lead = make_lead()

        # 2 team alerts + 1 global-admin email + 1 applicant confirmation
        self.assertEqual(len(mail.outbox), 4)
        recipients = self.outbox_recipients()
        self.assertIn(parseaddr(settings.GLOBAL_ADMIN_EMAIL)[1], recipients)
        self.assertIn(lead.admin_email, recipients)

    def test_updating_a_lead_does_not_re_broadcast(self):
        lead = make_lead()
        mail.outbox.clear()

        lead.status = InstitutionalLead.StatusChoices.CONTACTED
        lead.save(update_fields=["status"])

        self.assertEqual(mail.outbox, [])
