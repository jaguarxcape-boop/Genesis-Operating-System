"""Baseline tests for lead-activity creation and the ``overdue`` pipeline filter.

These pin down two behaviours the Sales frontend currently gets wrong or cannot
express, so the remediation work has a provable starting point:

* ``next_follow_up_at`` is a ``DateTimeField`` surfaced through DRF, whose default
  ``DATETIME_INPUT_FORMATS`` is ISO-8601 only. A bare ``YYYY-MM-DD`` — exactly what
  an ``<input type="date">`` submits — is rejected, so the whole activity POST
  fails (audit finding **M3**).
* ``overdue`` is a supported querystring filter (``marketing/filters.py``) that the
  portal previously could not switch back off (audit finding **C4**).

The existing suite in ``test_sales_api.py`` already covers scoping, transitions,
assignment, the ``assignees`` payload, search/status/ordering/``needs_follow_up``
filtering, analytics and profile updates, so only the gaps live here.

Run in isolation::

    python manage.py test marketing.test_lead_activities_api
"""

from datetime import timedelta

from django.utils import timezone

from .models import LeadActivity
from .test_sales_api import ACTIVITY_URL, LEADS_URL, SalesApiTestBase, make_lead


class LeadActivityFollowUpDateTests(SalesApiTestBase):
    """A follow-up is a datetime; a date-only string is not a valid payload."""

    def setUp(self):
        super().setUp()
        self.lead = make_lead(assigned_to=self.sales)
        self.auth(self.sales)

    def post_activity(self, **payload):
        return self.client.post(ACTIVITY_URL, payload, format="json")

    def test_activity_without_follow_up_is_accepted(self):
        response = self.post_activity(
            lead=str(self.lead.uuid),
            activity_type="NOTE",
            description="Called the head teacher",
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(LeadActivity.objects.filter(lead=self.lead).count(), 1)

    def test_iso_datetime_follow_up_is_accepted(self):
        follow_up = timezone.now() + timedelta(days=3)

        response = self.post_activity(
            lead=str(self.lead.uuid),
            activity_type="CALL",
            description="Booked a demo",
            next_follow_up_at=follow_up.isoformat(),
        )

        self.assertEqual(response.status_code, 201)
        activity = LeadActivity.objects.get(lead=self.lead)
        self.assertIsNotNone(activity.next_follow_up_at)

    def test_date_only_follow_up_is_rejected(self):
        """Documents M3.

        The portal's ``<input type="date">`` submits ``YYYY-MM-DD``; DRF expects a
        full ISO-8601 datetime, so the activity (not just the date) is lost. The
        UI is fixed on its own side — ``toIsoDateTime`` in ``salesConstants.js``
        normalises the picked day to ``YYYY-MM-DDT00:00:00`` before sending — so
        this rejection is permanent, not a placeholder for a relaxed contract.
        """

        response = self.post_activity(
            lead=str(self.lead.uuid),
            activity_type="CALL",
            description="Booked a demo",
            next_follow_up_at="2026-09-14",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("next_follow_up_at", response.data)
        self.assertEqual(LeadActivity.objects.filter(lead=self.lead).count(), 0)


class OverdueFilterTests(SalesApiTestBase):
    """``?overdue=true`` narrows the pipeline to follow-ups dated before today."""

    def setUp(self):
        super().setUp()
        self.overdue = make_lead(
            school_name="Overdue School",
            assigned_to=self.sales,
            next_follow_up_date=timezone.now() - timedelta(days=2),
        )
        self.upcoming = make_lead(
            school_name="Upcoming School",
            assigned_to=self.sales,
            next_follow_up_date=timezone.now() + timedelta(days=2),
        )
        self.no_date = make_lead(school_name="No Date School", assigned_to=self.sales)
        self.auth(self.sales)

    def test_overdue_true_returns_only_past_follow_ups(self):
        response = self.client.get(LEADS_URL, {"overdue": "true"})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            [row["school_name"] for row in response.data["results"]],
            ["Overdue School"],
        )

    def test_overdue_omitted_returns_every_lead(self):
        response = self.client.get(LEADS_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 3)


class LeadFollowUpDateWriteTests(SalesApiTestBase):
    """The lead's own follow-up date obeys the same datetime contract.

    ``LeadDetailPane.jsx`` writes *both* sides of a follow-up from a single
    ``<input type="date">``: the activity's ``next_follow_up_at`` and the lead's
    ``next_follow_up_date``. Only the first half was covered — audit finding M3
    described the activity write alone — so this pins the lead PATCH, which was
    silently failing alongside it.

    The literal ``2026-09-14T00:00:00`` payload is deliberate: it is exactly what
    ``toIsoDateTime`` emits, with no offset suffix.
    """

    def setUp(self):
        super().setUp()
        self.lead = make_lead(assigned_to=self.sales)
        self.auth(self.sales)

    def detail_url(self):
        return f"{LEADS_URL}{self.lead.uuid}/"

    def test_iso_datetime_follow_up_is_persisted(self):
        # Computed relative to today so the test cannot go stale, then expressed
        # exactly as `toIsoDateTime` emits it: a naive date plus `T00:00:00`.
        target = timezone.localdate() + timedelta(days=30)

        response = self.client.patch(
            self.detail_url(),
            {"next_follow_up_date": f"{target.isoformat()}T00:00:00"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.lead.refresh_from_db()
        self.assertIsNotNone(self.lead.next_follow_up_date)
        # DRF resolves the naive value in the project timezone (Africa/Accra), so
        # the day the rep picked must survive the round trip, at midnight.
        stored = timezone.localtime(self.lead.next_follow_up_date)
        self.assertEqual(stored.date(), target)
        self.assertEqual(stored.hour, 0)

    def test_date_only_follow_up_is_rejected(self):
        response = self.client.patch(
            self.detail_url(), {"next_follow_up_date": "2026-09-14"}, format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("next_follow_up_date", response.data)
        self.lead.refresh_from_db()
        self.assertIsNone(self.lead.next_follow_up_date)
