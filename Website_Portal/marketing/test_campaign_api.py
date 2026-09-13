"""Phase 3 tests for the portal-facing SMS campaign API."""

from unittest.mock import patch

from .campaign_engine import CampaignDispatchWorker
from .models import CampaignRecipientLog, MarketingCampaign
from .test_sales_api import SalesApiTestBase, make_lead

CAMPAIGNS_URL = "/api/marketing/internal/campaigns/"


def make_campaign(**overrides):
    data = {
        "title": "Term 2 outreach",
        "sender_id": "GenesisOS",
        "message_template": "Hello {school_name}, Genesis OS here.",
    }
    data.update(overrides)
    return MarketingCampaign.objects.create(**data)


class CampaignApiTests(SalesApiTestBase):
    def test_preview_reports_audience_and_segments(self):
        make_lead(phone_number="0500000001")
        make_lead(phone_number="0500000002")
        campaign = make_campaign(created_by=self.sales)
        self.auth(self.sales)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/preview/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["audience"]["unique_recipients"], 2)
        self.assertIn("preview", response.data)
        self.assertGreaterEqual(response.data["preview"]["max_segments"], 1)

    def test_preview_deduplicates_numbers(self):
        make_lead(phone_number="0500000009")
        make_lead(phone_number="0500000009")
        campaign = make_campaign(created_by=self.sales)
        self.auth(self.sales)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/preview/")

        self.assertEqual(response.data["audience"]["unique_recipients"], 1)
        self.assertEqual(response.data["audience"]["duplicate_phone"], 1)

    def test_sales_cannot_launch_broad_campaign(self):
        campaign = make_campaign(created_by=self.sales)
        make_lead(phone_number="0500000001")
        self.auth(self.sales)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")

        self.assertEqual(response.status_code, 400)
        self.assertIn("audience filter", response.data["detail"])

    def test_sales_can_launch_owned_targeted_campaign(self):
        campaign = make_campaign(
            created_by=self.sales,
            target_statuses=["PENDING"],
        )
        make_lead(phone_number="0500000001")
        self.auth(self.sales)

        with patch.object(CampaignDispatchWorker, "launch", return_value=campaign):
            response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["recipients"], 1)

    def test_sales_cannot_launch_another_users_campaign(self):
        campaign = make_campaign(
            created_by=self.other_sales,
            target_statuses=["PENDING"],
        )
        make_lead(phone_number="0500000001")
        self.auth(self.sales)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")

        self.assertEqual(response.status_code, 404)

    def test_admin_launch_queues_and_blocks_duplicate(self):
        campaign = make_campaign()
        make_lead(phone_number="0500000001")
        self.auth(self.admin)

        with patch.object(CampaignDispatchWorker, "launch", return_value=campaign):
            first = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")
            second = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data["recipients"], 1)
        # The atomic claim flipped the campaign to QUEUED, so the retry is refused.
        self.assertEqual(second.status_code, 409)

    def test_retry_failed_requeues_only_failed_recipients(self):
        campaign = make_campaign(
            created_by=self.sales,
            target_statuses=["PENDING"],
            status=MarketingCampaign.StatusChoices.COMPLETED,
            total_matched=2,
            total_sent=1,
            total_failed=1,
        )
        sent_lead = make_lead(phone_number="0500000001")
        failed_lead = make_lead(phone_number="0500000002")
        sent_log = CampaignRecipientLog.objects.create(
            campaign=campaign,
            lead=sent_lead,
            phone_number="233500000001",
            rendered_message="Hello",
            status=CampaignRecipientLog.StatusChoices.SENT,
        )
        failed_log = CampaignRecipientLog.objects.create(
            campaign=campaign,
            lead=failed_lead,
            phone_number="233500000002",
            rendered_message="Hello",
            status=CampaignRecipientLog.StatusChoices.FAILED,
            error_message="Temporary provider error",
        )
        self.auth(self.sales)

        with patch.object(CampaignDispatchWorker, "launch", return_value=campaign):
            response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/retry-failed/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["recipients"], 1)
        campaign.refresh_from_db()
        sent_log.refresh_from_db()
        failed_log.refresh_from_db()
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.QUEUED)
        self.assertEqual(campaign.total_sent, 1)
        self.assertEqual(campaign.total_failed, 0)
        self.assertEqual(sent_log.status, CampaignRecipientLog.StatusChoices.SENT)
        self.assertEqual(failed_log.status, CampaignRecipientLog.StatusChoices.QUEUED)
        self.assertIsNone(failed_log.error_message)

    def test_retry_failed_without_failures_is_rejected(self):
        campaign = make_campaign(
            created_by=self.sales,
            target_statuses=["PENDING"],
            status=MarketingCampaign.StatusChoices.COMPLETED,
            total_matched=1,
            total_sent=1,
        )
        lead = make_lead(phone_number="0500000001")
        CampaignRecipientLog.objects.create(
            campaign=campaign,
            lead=lead,
            phone_number="233500000001",
            rendered_message="Hello",
            status=CampaignRecipientLog.StatusChoices.SENT,
        )
        self.auth(self.sales)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/retry-failed/")

        self.assertEqual(response.status_code, 400)
        self.assertIn("no failed recipients", response.data["detail"])

    def test_progress_percent_counts_processed_recipients(self):
        campaign = make_campaign(total_matched=2, total_sent=0, total_failed=2)

        self.assertEqual(campaign.progress_percent, 100)

    def test_launch_without_recipients_is_rejected(self):
        campaign = make_campaign()
        make_lead(phone_number="")  # normalises to nothing dialable
        self.auth(self.admin)

        response = self.client.post(f"{CAMPAIGNS_URL}{campaign.pk}/launch/")

        self.assertEqual(response.status_code, 400)
        campaign.refresh_from_db()
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.DRAFT)

    def test_edit_blocked_after_dispatch(self):
        campaign = make_campaign(
            created_by=self.sales,
            status=MarketingCampaign.StatusChoices.QUEUED,
        )
        self.auth(self.sales)

        response = self.client.patch(
            f"{CAMPAIGNS_URL}{campaign.pk}/", {"title": "renamed"}, format="json"
        )

        self.assertEqual(response.status_code, 409)

    def test_recipients_endpoint_lists_logs(self):
        campaign = make_campaign(created_by=self.sales)
        lead = make_lead()
        CampaignRecipientLog.objects.create(
            campaign=campaign,
            lead=lead,
            phone_number="233500000001",
            rendered_message="Hello",
        )
        self.auth(self.sales)

        response = self.client.get(f"{CAMPAIGNS_URL}{campaign.pk}/recipients/")

        self.assertEqual(response.status_code, 200)
        rows = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["lead_name"], lead.school_name)
