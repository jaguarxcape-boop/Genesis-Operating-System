"""Method-allowlist regression tests for the internal Sales API.

Both ``SalesLeadViewSet`` (``sales-leads/``) and ``LeadActivityViewSet``
(``lead-activities/``) subclass ``ModelViewSet``, whose default routing exposes
the full verb set. The only thing preventing ``DELETE``/``PUT`` on either route
is the explicit ``http_method_names`` allowlist on each class, and nothing tested
it — so a refactor that dropped either line would silently publish destructive
verbs with nothing failing.

Two distinct reasons the verbs are blocked:

* ``sales-leads/`` is deliberately CRUD-minus-delete: the team archives by
  status, never by destroying the record, so pipeline history survives.
* ``lead-activities/`` is an append-only timeline. ``created_by``/``created_at``
  are stamped server-side, so a ``PATCH`` would let a representative rewrite what
  a note says, or backdate it, with no trace of the edit. Nothing in the portal
  ever updates an activity — ``getLeadActivities`` has no importers and
  ``createLeadActivity`` is POST-only.

Plan references: ``P0.2``/``P0.3`` in
``management/docs/audits/SALES_REMEDIATION_PLAN.md``. The allowlists themselves
are ``api_views.py:155`` (leads) and ``api_views.py:280`` (activities).

Reuses the shared harness in ``test_sales_api.py``.

Run in isolation::

    python manage.py test marketing.test_sales_hardening
"""

from .models import InstitutionalLead, LeadActivity
from .test_sales_api import ACTIVITY_URL, LEADS_URL, SalesApiTestBase, make_lead


class LeadMethodAllowlistTests(SalesApiTestBase):
    """``sales-leads/`` rejects the verbs it never implemented.

    Authenticated as an administrator on purpose: an admin is permitted every
    Sales action, so a ``405`` here proves the *method* is blocked rather than
    the caller merely lacking rights.
    """

    def setUp(self):
        super().setUp()
        self.lead = make_lead(assigned_to=self.sales)
        self.auth(self.admin)

    def test_delete_is_not_allowed(self):
        response = self.client.delete(f"{LEADS_URL}{self.lead.uuid}/")

        self.assertEqual(response.status_code, 405)
        self.assertTrue(
            InstitutionalLead.objects.filter(pk=self.lead.pk).exists(),
            "DELETE must not remove the lead.",
        )

    def test_put_is_not_allowed(self):
        response = self.client.put(
            f"{LEADS_URL}{self.lead.uuid}/",
            {"school_name": "Renamed By PUT"},
            format="json",
        )

        self.assertEqual(response.status_code, 405)

    def test_patch_is_still_allowed(self):
        """The allowlist must not have over-corrected: PATCH is the write path."""
        response = self.client.patch(
            f"{LEADS_URL}{self.lead.uuid}/", {"location": "Takoradi"}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        self.lead.refresh_from_db()
        self.assertEqual(self.lead.location, "Takoradi")


class LeadActivityMethodAllowlistTests(SalesApiTestBase):
    """``lead-activities/`` is an append-only timeline: GET and POST only."""

    def setUp(self):
        super().setUp()
        self.lead = make_lead(assigned_to=self.sales)
        self.auth(self.sales)
        self.activity = LeadActivity.objects.create(
            lead=self.lead,
            created_by=self.sales,
            description="Called the head teacher",
        )

    def detail_url(self):
        # `LeadActivityViewSet` uses the default `pk` lookup — only
        # `SalesLeadViewSet` sets `lookup_field = "uuid"`.
        return f"{ACTIVITY_URL}{self.activity.pk}/"

    def test_patch_is_not_allowed(self):
        response = self.client.patch(
            self.detail_url(), {"description": "Rewritten"}, format="json"
        )

        self.assertEqual(response.status_code, 405)
        self.activity.refresh_from_db()
        self.assertEqual(self.activity.description, "Called the head teacher")

    def test_put_is_not_allowed(self):
        response = self.client.put(
            self.detail_url(), {"description": "Replaced"}, format="json"
        )

        self.assertEqual(response.status_code, 405)

    def test_delete_is_not_allowed(self):
        response = self.client.delete(self.detail_url())

        self.assertEqual(response.status_code, 405)
        self.assertTrue(LeadActivity.objects.filter(pk=self.activity.pk).exists())

    def test_create_is_still_allowed(self):
        """POST stays the only writer, and it stamps the audit fields itself."""
        response = self.client.post(
            ACTIVITY_URL,
            {
                "lead": str(self.lead.uuid),
                "activity_type": "CALL",
                "description": "Booked a demo",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(LeadActivity.objects.filter(lead=self.lead).count(), 2)

    def test_list_is_still_allowed(self):
        response = self.client.get(ACTIVITY_URL)

        self.assertEqual(response.status_code, 200)
