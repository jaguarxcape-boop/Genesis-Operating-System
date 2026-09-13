"""Phase 5 tests: lifecycle audit signals + assignment notifications."""

from django.core import mail
from django.test import override_settings

from .models import InstitutionalLead, LeadActivity
from .test_sales_api import LEADS_URL, SalesApiTestBase, make_lead


class LeadLifecycleAuditTests(SalesApiTestBase):
    def activities_for(self, lead):
        return LeadActivity.objects.filter(lead=lead)

    def test_status_change_creates_one_audit_activity(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.CONTACTED)
        self.auth(self.sales)

        response = self.client.patch(
            f"{LEADS_URL}{lead.uuid}/",
            {"status": InstitutionalLead.StatusChoices.READY_FOR_APPROVAL},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        activities = self.activities_for(lead)
        self.assertEqual(activities.count(), 1)
        entry = activities.first()
        self.assertIn("Status changed", entry.description)
        self.assertIn("Ready for Approval", entry.description)
        # The acting rep is attributed.
        self.assertEqual(entry.created_by_id, self.sales.id)

    def test_non_lifecycle_update_creates_no_activity(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.PENDING)
        self.auth(self.sales)

        response = self.client.patch(
            f"{LEADS_URL}{lead.uuid}/", {"location": "Takoradi"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.activities_for(lead).count(), 0)

    def test_assignment_creates_audit_activity_and_notifies_assignee(self):
        lead = make_lead()
        self.sales.email = "rep@sales.test"
        self.sales.save(update_fields=["email"])
        self.auth(self.admin)
        mail.outbox.clear()

        response = self.client.post(
            f"{LEADS_URL}{lead.uuid}/assign/",
            {"assigned_to": self.sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        activities = self.activities_for(lead)
        self.assertEqual(activities.count(), 1)
        self.assertIn("Assignee set to", activities.first().description)
        self.assertEqual(activities.first().created_by_id, self.admin.id)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(lead.school_name, mail.outbox[0].subject)

    @override_settings(NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED=False)
    def test_assignment_notification_can_be_disabled(self):
        lead = make_lead()
        self.sales.email = "rep@sales.test"
        self.sales.save(update_fields=["email"])
        self.auth(self.admin)
        mail.outbox.clear()

        response = self.client.post(
            f"{LEADS_URL}{lead.uuid}/assign/",
            {"assigned_to": self.sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 0)
        # The audit entry is still recorded regardless of notification settings.
        self.assertEqual(self.activities_for(lead).count(), 1)

    def test_approved_transition_is_audited_for_admins(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL)
        self.auth(self.admin)

        response = self.client.patch(
            f"{LEADS_URL}{lead.uuid}/",
            {"status": InstitutionalLead.StatusChoices.APPROVED},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        activities = self.activities_for(lead)
        self.assertEqual(activities.count(), 1)
        self.assertIn("Approved", activities.first().description)

    def test_provisioning_records_the_status_change(self):
        lead = make_lead(
            status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL,
            subdomain="audit-academy",
        )
        self.auth(self.admin)

        from unittest.mock import patch

        with patch(
            "marketing.services.BrevoMessagingService.send_institutional_welcome"
        ):
            response = self.client.post(
                f"{LEADS_URL}{lead.uuid}/provision/", {}, format="json"
            )

        self.assertEqual(response.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.status, InstitutionalLead.StatusChoices.APPROVED)
        entry = self.activities_for(lead).filter(description__contains="Status changed").first()
        self.assertIsNotNone(entry)
