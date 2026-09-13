"""Phase 4 tests for admin-only tenant provisioning from a lead."""

from unittest.mock import patch

from accounts.models import School

from .models import InstitutionalLead
from .test_sales_api import SalesApiTestBase, make_lead


class ProvisioningTests(SalesApiTestBase):
    def provision(self, lead, **payload):
        return self.client.post(
            f"/api/marketing/internal/sales-leads/{lead.uuid}/provision/",
            payload,
            format="json",
        )

    def test_sales_cannot_provision(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL)
        self.auth(self.sales)

        response = self.provision(lead)

        self.assertEqual(response.status_code, 403)
        lead.refresh_from_db()
        self.assertNotEqual(lead.status, InstitutionalLead.StatusChoices.APPROVED)

    def test_admin_provisions_a_ready_lead(self):
        lead = make_lead(
            status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL,
            subdomain="new-academy",
        )
        self.auth(self.admin)

        with patch(
            "marketing.services.BrevoMessagingService.send_institutional_welcome"
        ):
            response = self.provision(lead)

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_new_school"])
        self.assertEqual(response.data["subdomain"], "new-academy")
        self.assertTrue(response.data["temp_password_issued"])
        self.assertNotIn("temp_password", response.data)

        lead.refresh_from_db()
        self.assertEqual(lead.status, InstitutionalLead.StatusChoices.APPROVED)
        self.assertTrue(School.objects.filter(subdomain="new-academy").exists())

    def test_provisioning_is_idempotent(self):
        lead = make_lead(
            status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL,
            subdomain="repeat-academy",
        )
        self.auth(self.admin)

        with patch(
            "marketing.services.BrevoMessagingService.send_institutional_welcome"
        ):
            first = self.provision(lead)
            second = self.provision(lead)

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 200)
        self.assertFalse(second.data["is_new_school"])
        # No password is re-issued on an idempotent re-run.
        self.assertFalse(second.data["temp_password_issued"])
        self.assertEqual(School.objects.filter(subdomain="repeat-academy").count(), 1)

    def test_cannot_provision_a_pending_lead(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.PENDING)
        self.auth(self.admin)

        response = self.provision(lead)

        self.assertEqual(response.status_code, 400)
        self.assertFalse(School.objects.filter(subdomain=lead.subdomain or "none").exists())
