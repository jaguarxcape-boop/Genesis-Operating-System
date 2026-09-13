"""Phase 1 tests for the portal-facing Sales API.

Covers: queryset scoping, workflow transition guardrails, assignment
permissions, filtering/ordering, analytics aggregation, the public lead-capture
regression and self-service profile validation.
"""

from datetime import timedelta

from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import School, User

from .models import InstitutionalLead, LeadActivity

# Fast hashing keeps the suite quick; it does not affect password *validation*.
FAST_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

LEADS_URL = "/api/marketing/internal/sales-leads/"
ANALYTICS_URL = "/api/marketing/internal/analytics/"
PROFILE_URL = "/api/marketing/internal/profile/"
ACTIVITY_URL = "/api/marketing/internal/lead-activities/"
PUBLIC_LEAD_URL = "/api/marketing/leads/"


def make_lead(**overrides):
    data = {
        "school_name": "St Francis Basic School",
        "institution_level": InstitutionalLead.InstitutionLevelChoices.BASIC,
        "admin_email": "head@stfrancis.edu.gh",
        "phone_number": "0500709994",
        "location": "Accra",
        "status": InstitutionalLead.StatusChoices.PENDING,
        "lead_source": InstitutionalLead.LeadSourceChoices.WEBSITE,
    }
    data.update(overrides)
    return InstitutionalLead.objects.create(**data)


class SalesApiTestBase(TestCase):
    @classmethod
    def setUpClass(cls):
        cls._fast_hash_override = override_settings(PASSWORD_HASHERS=FAST_HASHERS)
        cls._fast_hash_override.enable()
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        cls._fast_hash_override.disable()

    def setUp(self):
        self.client = APIClient()
        self.school = School.objects.create(
            name="St Francis Complex School", subdomain="st-francis"
        )
        self.sales = User.objects.create_user(
            username="rep",
            password="testpass123",
            school=self.school,
            role=User.Role.SALES,
            first_name="Rita",
            last_name="Rep",
            is_approved=True,
        )
        self.other_sales = User.objects.create_user(
            username="rep2",
            password="testpass123",
            school=self.school,
            role=User.Role.SALES,
            first_name="Sam",
            last_name="Second",
            is_approved=True,
        )
        self.admin = User.objects.create_user(
            username="boss",
            password="testpass123",
            school=self.school,
            role=User.Role.ADMIN,
            first_name="Ada",
            last_name="Boss",
            is_approved=True,
        )

    def auth(self, user):
        self.client.force_authenticate(user=user)


class ScopingTests(SalesApiTestBase):
    def test_sales_user_sees_unassigned_and_own_leads_only(self):
        mine = make_lead(school_name="Mine", assigned_to=self.sales)
        unassigned = make_lead(school_name="Unassigned")
        theirs = make_lead(school_name="Theirs", assigned_to=self.other_sales)

        self.auth(self.sales)
        response = self.client.get(LEADS_URL)

        self.assertEqual(response.status_code, 200)
        names = {row["school_name"] for row in response.data["results"]}
        self.assertEqual(names, {"Mine", "Unassigned"})
        self.assertNotIn(theirs.school_name, names)

    def test_admin_sees_all_leads(self):
        make_lead(assigned_to=self.sales)
        make_lead(assigned_to=self.other_sales)
        make_lead()

        self.auth(self.admin)
        response = self.client.get(LEADS_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 3)

    def test_activity_feed_is_scoped(self):
        mine = make_lead(assigned_to=self.sales)
        theirs = make_lead(assigned_to=self.other_sales)
        LeadActivity.objects.create(lead=mine, description="Mine")
        LeadActivity.objects.create(lead=theirs, description="Theirs")

        self.auth(self.sales)
        response = self.client.get(ACTIVITY_URL)

        self.assertEqual(response.status_code, 200)
        descriptions = {row["description"] for row in response.data["results"]}
        self.assertEqual(descriptions, {"Mine"})

    def test_cannot_retrieve_out_of_scope_lead(self):
        theirs = make_lead(assigned_to=self.other_sales)
        self.auth(self.sales)

        response = self.client.get(f"{LEADS_URL}{theirs.uuid}/")

        self.assertEqual(response.status_code, 404)

    def test_anonymous_is_rejected(self):
        response = self.client.get(LEADS_URL)
        self.assertIn(response.status_code, (401, 403))


class WorkflowTransitionTests(SalesApiTestBase):
    def patch_status(self, lead, value):
        return self.client.patch(
            f"{LEADS_URL}{lead.uuid}/", {"status": value}, format="json"
        )

    def test_illegal_transition_is_rejected(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.PENDING)
        self.auth(self.sales)

        response = self.patch_status(
            lead, InstitutionalLead.StatusChoices.READY_FOR_APPROVAL
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("status", response.data)

    def test_legal_transition_is_accepted(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.CONTACTED)
        self.auth(self.sales)

        response = self.patch_status(
            lead, InstitutionalLead.StatusChoices.READY_FOR_APPROVAL
        )

        self.assertEqual(response.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.status, InstitutionalLead.StatusChoices.READY_FOR_APPROVAL)

    def test_sales_cannot_approve_a_lead(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL)
        self.auth(self.sales)

        response = self.patch_status(lead, InstitutionalLead.StatusChoices.APPROVED)

        self.assertEqual(response.status_code, 400)
        lead.refresh_from_db()
        self.assertNotEqual(lead.status, InstitutionalLead.StatusChoices.APPROVED)

    def test_admin_can_approve_a_lead(self):
        lead = make_lead(status=InstitutionalLead.StatusChoices.READY_FOR_APPROVAL)
        self.auth(self.admin)

        response = self.patch_status(lead, InstitutionalLead.StatusChoices.APPROVED)

        self.assertEqual(response.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.status, InstitutionalLead.StatusChoices.APPROVED)


class AssignmentTests(SalesApiTestBase):
    def test_admin_can_assign_a_lead(self):
        lead = make_lead()
        self.auth(self.admin)

        response = self.client.post(
            f"{LEADS_URL}{lead.uuid}/assign/",
            {"assigned_to": self.sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.assigned_to_id, self.sales.id)

    def test_sales_cannot_assign_another_rep(self):
        lead = make_lead()
        self.auth(self.sales)

        response = self.client.post(
            f"{LEADS_URL}{lead.uuid}/assign/",
            {"assigned_to": self.other_sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_sales_cannot_reassign_via_patch(self):
        lead = make_lead(assigned_to=self.sales)
        self.auth(self.sales)

        response = self.client.patch(
            f"{LEADS_URL}{lead.uuid}/",
            {"assigned_to": self.other_sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        lead.refresh_from_db()
        self.assertEqual(lead.assigned_to_id, self.sales.id)

    def test_sales_can_self_claim_an_unassigned_lead(self):
        lead = make_lead()
        self.auth(self.sales)

        response = self.client.patch(
            f"{LEADS_URL}{lead.uuid}/",
            {"assigned_to": self.sales.id},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        lead.refresh_from_db()
        self.assertEqual(lead.assigned_to_id, self.sales.id)

    def test_assignees_directory_lists_only_sales(self):
        self.auth(self.sales)
        response = self.client.get(f"{LEADS_URL}assignees/")

        self.assertEqual(response.status_code, 200)
        usernames = {row["username"] for row in response.data}
        self.assertEqual(usernames, {"rep", "rep2"})
        self.assertNotIn("boss", usernames)


class FilterAndOrderingTests(SalesApiTestBase):
    def setUp(self):
        super().setUp()
        self.alpha = make_lead(
            school_name="Alpha School", assigned_to=self.sales,
            priority="HIGH", status="PENDING",
        )
        self.beta = make_lead(
            school_name="Beta School", assigned_to=self.sales,
            priority="LOW", status="CONTACTED",
        )
        self.gamma = make_lead(
            school_name="Gamma Academy", assigned_to=self.sales,
            priority="MEDIUM", status="CONTACTED",
        )
        self.auth(self.sales)

    def test_search_matches_school_name(self):
        response = self.client.get(LEADS_URL, {"search": "Beta"})
        self.assertEqual(
            [row["school_name"] for row in response.data["results"]], ["Beta School"]
        )

    def test_multiple_status_filter(self):
        response = self.client.get(
            LEADS_URL, {"status": ["CONTACTED", "PENDING"]}
        )
        self.assertEqual(response.data["count"], 3)

    def test_ordering_by_school_name(self):
        response = self.client.get(LEADS_URL, {"ordering": "school_name"})
        names = [row["school_name"] for row in response.data["results"]]
        self.assertEqual(names, ["Alpha School", "Beta School", "Gamma Academy"])

    def test_needs_follow_up_filter(self):
        self.alpha.next_follow_up_date = timezone.now() - timedelta(days=2)
        self.alpha.save(update_fields=["next_follow_up_date"])

        response = self.client.get(LEADS_URL, {"needs_follow_up": "true"})

        self.assertEqual(
            [row["school_name"] for row in response.data["results"]], ["Alpha School"]
        )

    def test_page_size_is_honoured(self):
        response = self.client.get(LEADS_URL, {"page_size": 1})
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["count"], 3)


class AnalyticsTests(SalesApiTestBase):
    def test_analytics_counts_and_conversion(self):
        for status in ("PENDING", "CONTACTED", "READY_FOR_APPROVAL", "APPROVED", "REJECTED"):
            make_lead(status=status, assigned_to=self.sales)

        self.auth(self.sales)
        response = self.client.get(ANALYTICS_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["totals"]["all"], 5)
        self.assertEqual(response.data["totals"]["won"], 1)
        self.assertEqual(response.data["totals"]["lost"], 1)
        self.assertEqual(response.data["totals"]["open"], 3)
        self.assertEqual(response.data["conversion_rate"], 20.0)
        funnel = {row["status"]: row["count"] for row in response.data["funnel"]}
        self.assertEqual(funnel["PENDING"], 1)
        self.assertEqual(funnel["APPROVED"], 1)

    def test_analytics_is_scoped_for_sales(self):
        make_lead(assigned_to=self.sales)
        make_lead(assigned_to=self.other_sales)

        self.auth(self.sales)
        response = self.client.get(ANALYTICS_URL)

        self.assertEqual(response.data["totals"]["all"], 1)

    def test_needs_attention_counts(self):
        make_lead(
            assigned_to=self.sales,
            next_follow_up_date=timezone.now() - timedelta(days=3),
        )
        make_lead()  # unassigned

        self.auth(self.sales)
        response = self.client.get(ANALYTICS_URL)

        self.assertEqual(response.data["needs_attention"]["overdue_followups"], 1)
        self.assertEqual(response.data["needs_attention"]["unassigned"], 1)


class ProfileUpdateTests(SalesApiTestBase):
    def test_name_update_succeeds_and_keeps_handle(self):
        self.auth(self.sales)

        response = self.client.patch(
            PROFILE_URL, {"first_name": "Renamed"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.sales.refresh_from_db()
        self.assertEqual(self.sales.first_name, "Renamed")
        self.assertEqual(self.sales.username_handle, "rep@st-francis")

    def test_duplicate_email_is_rejected(self):
        User.objects.create_user(
            username="dupe",
            password="testpass123",
            school=self.school,
            role=User.Role.SALES,
            email="taken@sales.test",
            is_approved=True,
        )
        self.auth(self.sales)

        response = self.client.patch(
            PROFILE_URL, {"email": "taken@sales.test"}, format="json"
        )

        self.assertEqual(response.status_code, 400)

    def test_weak_password_is_rejected(self):
        self.auth(self.sales)

        response = self.client.patch(PROFILE_URL, {"password": "123"}, format="json")

        self.assertEqual(response.status_code, 400)

    def test_password_change_succeeds(self):
        self.auth(self.sales)

        response = self.client.patch(
            PROFILE_URL, {"password": "Str0ngPassw0rd!x"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.sales.refresh_from_db()
        self.assertTrue(self.sales.check_password("Str0ngPassw0rd!x"))


@override_settings(PASSWORD_HASHERS=FAST_HASHERS)
class PublicLeadCaptureTests(TestCase):
    def test_public_lead_capture_still_works(self):
        response = self.client.post(
            PUBLIC_LEAD_URL,
            {
                "school_name": "New School",
                "institution_level": "basic",
                "admin_email": "new@school.test",
                "phone_number": "0200000000",
                "location": "Kumasi",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertTrue(
            InstitutionalLead.objects.filter(school_name="New School").exists()
        )
