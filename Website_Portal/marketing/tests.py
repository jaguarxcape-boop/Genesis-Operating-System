"""
Tests for the targeted SMS marketing campaign engine and its admin composer.

Coverage map:
* ``SMSTokenizerAndCalculator``  - merge tag rendering, GSM-7 vs UCS-2
  segmentation and whole-audience previews.
* ``CampaignAudienceResolver``   - Ghanaian phone normalisation, audience
  resolution/deduplication and demo-activity filtering via ``Exists``.
* ``CampaignDispatchWorker``     - recipient snapshots, successful dispatch +
  CRM audit trail, fatal provider failures and balance preflight pausing.
* ``marketing.admin``            - preview / launch / test-send endpoints and
  the "Create Targeted SMS Campaign" changelist action.
"""

import json
from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth import get_user_model
from django.contrib.messages.storage.fallback import FallbackStorage
from django.test import RequestFactory, TestCase, override_settings
from django.urls import reverse

from .admin import MarketingCampaignAdminForm

from .campaign_engine import (
    CampaignAudienceResolver,
    CampaignDispatchWorker,
    SMSTokenizerAndCalculator,
)
from .models import (
    CampaignRecipientLog,
    InstitutionalLead,
    LeadActivity,
    MarketingCampaign,
)

User = get_user_model()


# ---------------------------------------------------------------------------
# Fixtures / doubles
# ---------------------------------------------------------------------------
def make_lead(**overrides):
    """Creates an ``InstitutionalLead`` with sane defaults for tests."""
    data = {
        'school_name': 'St Francis Basic School',
        'institution_level': InstitutionalLead.InstitutionLevelChoices.BASIC,
        'admin_email': 'head@stfrancis.edu.gh',
        'phone_number': '0500709994',
        'location': 'Accra',
        'subdomain': 'stfrancis',
        'status': InstitutionalLead.StatusChoices.PENDING,
        'lead_source': InstitutionalLead.LeadSourceChoices.WEBSITE,
    }
    data.update(overrides)
    return InstitutionalLead.objects.create(**data)


def make_campaign(**overrides):
    """Creates a draft ``MarketingCampaign`` with sane defaults for tests."""
    data = {
        'title': 'Term 2 outreach',
        'sender_id': 'GenesisOS',
        'message_template': 'Hello {school_name}, Genesis OS here.',
    }
    data.update(overrides)
    return MarketingCampaign.objects.create(**data)


class FakeSMSDispatcher:
    """Minimal stand-in for ``VynfySMSDispatcher`` (no network calls)."""

    def __init__(self, balance=500.0, error=None):
        self.balance = balance
        self.error = error
        self.messages = []

    def get_balance(self):
        return self.balance

    def send_message(self, phone_number, message, sender_id=None, metadata=None):
        if self.error:
            raise Exception(self.error)
        self.messages.append({
            'phone_number': phone_number,
            'message': message,
            'sender_id': sender_id,
            'metadata': metadata,
        })
        return f"task-{len(self.messages)}"


class MarketingTestBase(TestCase):
    """Shared helpers for tests needing lead/phone recipient pairs."""

    def lead_recipients(self, leads, phones=None):
        phones = phones or []
        recipients = []
        for index, lead in enumerate(leads):
            if index < len(phones):
                phone = phones[index]
            else:
                phone = CampaignAudienceResolver.normalize_phone(lead.phone_number)
            recipients.append({'lead': lead, 'phone': phone})
        return recipients


# ---------------------------------------------------------------------------
# Tokenizer / segment calculator
# ---------------------------------------------------------------------------
class SMSTokenizerAndCalculatorTests(MarketingTestBase):

    def test_render_substitutes_supported_merge_tags(self):
        lead = make_lead()

        rendered = SMSTokenizerAndCalculator.render(
            'Hi {school_name} ({subdomain}) in {location} - {contact_email}',
            lead,
        )

        self.assertEqual(
            rendered,
            'Hi St Francis Basic School (stfrancis) in Accra - head@stfrancis.edu.gh',
        )

    def test_render_applies_safe_fallbacks_for_blank_fields(self):
        lead = make_lead(school_name='', subdomain='', location='', admin_email='')

        rendered = SMSTokenizerAndCalculator.render(
            '{school_name}|{subdomain}|{location}|{contact_email}', lead
        )

        self.assertEqual(rendered, 'your school|your school|your location|')

    def test_render_leaves_unknown_tokens_untouched(self):
        rendered = SMSTokenizerAndCalculator.render('Hello {mystery_tag}', make_lead())

        self.assertEqual(rendered, 'Hello {mystery_tag}')

    def test_analyze_gsm7_segment_boundaries(self):
        single = SMSTokenizerAndCalculator.analyze('A' * 160)
        multi = SMSTokenizerAndCalculator.analyze('A' * 161)

        self.assertEqual(single['encoding'], 'GSM-7')
        self.assertEqual(single['units'], 160)
        self.assertEqual(single['segments'], 1)
        self.assertFalse(single['is_unicode'])

        self.assertEqual(multi['units'], 161)
        self.assertEqual(multi['segments'], 2)

    def test_analyze_counts_extended_gsm_characters_as_two_units(self):
        # ``{`` lives in the GSM-7 extension table and costs two 7-bit units.
        analysis = SMSTokenizerAndCalculator.analyze('{' + 'A' * 158)

        self.assertEqual(analysis['encoding'], 'GSM-7')
        self.assertEqual(analysis['length'], 159)
        self.assertEqual(analysis['units'], 160)
        self.assertEqual(analysis['segments'], 1)

        overflow = SMSTokenizerAndCalculator.analyze('{' + 'A' * 159)
        self.assertEqual(overflow['units'], 161)
        self.assertEqual(overflow['segments'], 2)

    def test_analyze_detects_ucs2_and_uses_70_67_limits(self):
        single = SMSTokenizerAndCalculator.analyze('Akwaaba \u2705')
        multi = SMSTokenizerAndCalculator.analyze('\u2705' * 71)

        self.assertEqual(single['encoding'], 'UCS-2')
        self.assertTrue(single['is_unicode'])
        self.assertEqual(single['units'], 9)
        self.assertEqual(single['segments'], 1)

        self.assertEqual(multi['units'], 71)
        self.assertEqual(multi['segments'], 2)

    def test_preview_reports_worst_case_segments_and_samples(self):
        first = make_lead(school_name='St Francis Basic School')
        second = make_lead(
            school_name='Ada East JHS \u2705',
            phone_number='0540000000',
            subdomain='adaeast',
        )
        recipients = self.lead_recipients([first, second])

        report = SMSTokenizerAndCalculator.preview(
            'Hello {school_name}, Genesis OS here.', recipients, sample_size=2
        )

        self.assertEqual(report['recipient_count'], 2)
        self.assertEqual(len(report['samples']), 2)
        self.assertEqual(report['samples'][0]['school_name'], 'St Francis Basic School')
        self.assertIn('St Francis Basic School', report['samples'][0]['message'])
        self.assertEqual(report['encoding'], 'UCS-2')
        self.assertTrue(report['is_unicode'])
        self.assertEqual(report['max_segments'], 1)
        self.assertEqual(report['total_units'], 2)

    def test_preview_of_empty_audience_returns_zero_defaults(self):
        report = SMSTokenizerAndCalculator.preview('Hello', [])

        self.assertEqual(report['recipient_count'], 0)
        self.assertEqual(report['samples'], [])
        self.assertEqual(report['max_segments'], 0)
        self.assertEqual(report['total_units'], 0)
        self.assertFalse(report['is_unicode'])


# ---------------------------------------------------------------------------
# CampaignAudienceResolver
# ---------------------------------------------------------------------------
class CampaignAudienceResolverTests(MarketingTestBase):
    def test_normalize_phone_handles_ghanaian_formats(self):
        cases = {
            '0500709994': '233500709994',        # local 0XXXXXXXXX
            '+233 50 070 9994': '233500709994',  # pretty printed E.164
            '233500709994': '233500709994',      # already E.164 without '+'
            '00233500709994': '233500709994',    # international 00 prefix
            '050-070-9994': '233500709994',      # punctuated local number
        }

        for raw, expected in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(
                    CampaignAudienceResolver.normalize_phone(raw), expected
                )

    def test_normalize_phone_rejects_undialable_values(self):
        for raw in (None, '', '   ', 'not-a-phone', '12345', '0'):
            with self.subTest(raw=raw):
                self.assertIsNone(CampaignAudienceResolver.normalize_phone(raw))

    def test_build_queryset_filters_by_status_source_and_level(self):
        wanted = make_lead(
            school_name='Matching School',
            phone_number='0500000001',
            status=InstitutionalLead.StatusChoices.APPROVED,
            lead_source=InstitutionalLead.LeadSourceChoices.REFERRAL,
            institution_level=InstitutionalLead.InstitutionLevelChoices.BASIC,
        )
        make_lead(
            school_name='Wrong status',
            phone_number='0500000002',
            status=InstitutionalLead.StatusChoices.PENDING,
            lead_source=InstitutionalLead.LeadSourceChoices.REFERRAL,
            institution_level=InstitutionalLead.InstitutionLevelChoices.BASIC,
        )
        make_lead(
            school_name='Wrong source',
            phone_number='0500000003',
            status=InstitutionalLead.StatusChoices.APPROVED,
            lead_source=InstitutionalLead.LeadSourceChoices.WEBSITE,
            institution_level=InstitutionalLead.InstitutionLevelChoices.BASIC,
        )
        make_lead(
            school_name='Wrong level',
            phone_number='0500000004',
            status=InstitutionalLead.StatusChoices.APPROVED,
            lead_source=InstitutionalLead.LeadSourceChoices.REFERRAL,
            institution_level=InstitutionalLead.InstitutionLevelChoices.SHS,
        )

        resolver = CampaignAudienceResolver({
            'target_statuses': ['APPROVED'],
            'target_lead_sources': ['REFERRAL'],
            'target_institution_levels': [
                InstitutionalLead.InstitutionLevelChoices.BASIC
            ],
        })

        self.assertEqual(list(resolver.build_queryset()), [wanted])
        self.assertEqual(resolver.matched_count(), 1)

    def test_hand_picked_lead_ids_take_precedence_over_filters(self):
        first = make_lead(school_name='Picked A', phone_number='0500000001')
        second = make_lead(school_name='Picked B', phone_number='0500000002')
        make_lead(school_name='Ignored', phone_number='0500000003')

        resolver = CampaignAudienceResolver({
            'target_lead_ids': [first.pk, second.pk],
            # Deliberately impossible: hand-picked IDs must win.
            'target_statuses': ['DOES_NOT_EXIST'],
        })

        self.assertCountEqual(
            resolver.build_queryset().values_list('pk', flat=True),
            [first.pk, second.pk],
        )

    def test_demo_activity_filter_does_not_duplicate_leads(self):
        """``Exists`` must behave as a semi-join, never a row-multiplying JOIN."""
        engaged = make_lead(school_name='Engaged', phone_number='0500000001')
        make_lead(school_name='Never contacted', phone_number='0500000002')

        for _ in range(3):
            LeadActivity.objects.create(
                lead=engaged,
                activity_type=LeadActivity.ActivityTypeChoices.DEMO,
                description='Walkthrough completed.',
            )
        # A non-demo activity must not, on its own, qualify a lead.
        quiet = make_lead(school_name='Note only', phone_number='0500000003')
        LeadActivity.objects.create(
            lead=quiet,
            activity_type=LeadActivity.ActivityTypeChoices.NOTE,
            description='Left a voicemail.',
        )

        resolver = CampaignAudienceResolver({'only_with_demo_activity': True})

        self.assertEqual(resolver.matched_count(), 1)
        self.assertEqual(list(resolver.build_queryset()), [engaged])

    def test_resolve_deduplicates_numbers_and_reports_skipped_records(self):
        first = make_lead(
            school_name='St Francis Basic School', phone_number='0500709994'
        )
        duplicate = make_lead(school_name='Second campus', phone_number='0500709994')
        invalid = make_lead(school_name='No number', phone_number='12345')
        second = make_lead(school_name='Ada East JHS', phone_number='0540000000')

        resolver = CampaignAudienceResolver()
        report = resolver.resolve()

        self.assertEqual(report['matched'], 4)
        self.assertEqual(report['unique_recipients'], 2)
        self.assertEqual(report['invalid_phone'], 1)
        self.assertEqual(report['duplicate_phone'], 1)
        self.assertEqual(
            report['recipients'],
            [
                {'lead': first, 'phone': '233500709994'},
                {'lead': second, 'phone': '233540000000'},
            ],
        )
        dispatched_leads = [item['lead'] for item in resolver.recipients()]
        self.assertNotIn(duplicate, dispatched_leads)
        self.assertNotIn(invalid, dispatched_leads)

    def test_normalize_phone_converts_ghanaian_formats_to_e164(self):
        cases = {
            '0500709994': '233500709994',       # local 0XXXXXXXXX
            '050 070 9994': '233500709994',     # spaced local number
            '+233 50 070 9994': '233500709994',  # pretty printed E.164
            '00233500709994': '233500709994',   # international 00 prefix
            '233500709994': '233500709994',     # bare country code
        }
        for raw, expected in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(
                    CampaignAudienceResolver.normalize_phone(raw), expected
                )

    def test_resolver_payload_parses_checkbox_lists_and_lead_ids(self):
        """Composer checkboxes arrive as JSON strings or comma separated text."""
        self.assertEqual(
            CampaignAudienceResolver.from_payload(
                {'target_statuses': '["PENDING", "APPROVED"]'}
            ).statuses,
            ['PENDING', 'APPROVED'],
        )
        self.assertEqual(
            CampaignAudienceResolver.from_payload(
                {'target_statuses': 'PENDING, APPROVED ,'}
            ).statuses,
            ['PENDING', 'APPROVED'],
        )

        resolver = CampaignAudienceResolver.from_payload({
            'target_lead_ids': '7, 8, not-an-id, 9',
            'only_with_demo_activity': 'on',
        })
        self.assertEqual(resolver.lead_ids, [7, 8, 9])
        self.assertTrue(resolver.only_with_demo_activity)

    def test_from_campaign_reads_the_persisted_segment(self):
        lead = make_lead(phone_number='0500000001')
        campaign = make_campaign(
            target_lead_ids=[lead.pk],
            target_statuses=['PENDING'],
            only_with_demo_activity=True,
        )

        resolver = CampaignAudienceResolver.from_campaign(campaign)

        self.assertEqual(resolver.lead_ids, [lead.pk])
        self.assertEqual(resolver.statuses, ['PENDING'])
        self.assertTrue(resolver.only_with_demo_activity)
        self.assertEqual(
            list(resolver.build_queryset().values_list('pk', flat=True)), [lead.pk]
        )

    def test_demo_activity_filter_uses_exists_without_duplicating_leads(self):
        engaged = make_lead(school_name='Engaged School', phone_number='0500000010')
        LeadActivity.objects.create(
            lead=engaged,
            activity_type=LeadActivity.ActivityTypeChoices.DEMO,
            description='Requested a walkthrough',
        )
        # A second activity must not duplicate the lead in the queryset.
        LeadActivity.objects.create(
            lead=engaged,
            activity_type=LeadActivity.ActivityTypeChoices.MEETING,
            description='Follow-up meeting',
        )
        make_lead(school_name='Cold Outreach', phone_number='0500000011')
        note_only = make_lead(school_name='Note only', phone_number='0500000012')
        LeadActivity.objects.create(
            lead=note_only,
            activity_type=LeadActivity.ActivityTypeChoices.NOTE,
            description='Called, no answer',
        )

        resolver = CampaignAudienceResolver.from_payload(
            {'only_with_demo_activity': 'on'}
        )

        self.assertTrue(resolver.only_with_demo_activity)
        self.assertEqual(resolver.build_queryset().count(), 1)
        report = resolver.resolve()
        self.assertEqual(report['matched'], 1)
        self.assertEqual(report['recipients'][0]['lead'], engaged)

    def test_segment_filters_are_combined(self):
        pending_basic = make_lead(
            school_name='Pending Basic',
            phone_number='0500000020',
            status=InstitutionalLead.StatusChoices.PENDING,
            institution_level=InstitutionalLead.InstitutionLevelChoices.BASIC,
            lead_source=InstitutionalLead.LeadSourceChoices.WEBSITE,
        )
        make_lead(
            school_name='Approved Basic',
            phone_number='0500000021',
            status=InstitutionalLead.StatusChoices.APPROVED,
            institution_level=InstitutionalLead.InstitutionLevelChoices.BASIC,
            lead_source=InstitutionalLead.LeadSourceChoices.WEBSITE,
        )
        make_lead(
            school_name='Pending JHS',
            phone_number='0500000022',
            status=InstitutionalLead.StatusChoices.PENDING,
            institution_level=InstitutionalLead.InstitutionLevelChoices.JHS,
            lead_source=InstitutionalLead.LeadSourceChoices.WEBSITE,
        )

        resolver = CampaignAudienceResolver.from_payload({
            'target_statuses': ['PENDING'],
            'target_institution_levels': ['basic'],
            'target_lead_sources': ['WEBSITE'],
        })

        self.assertEqual(resolver.matched_count(), 1)
        self.assertEqual(resolver.recipients()[0]['lead'], pending_basic)


class CampaignDispatchWorkerTests(MarketingTestBase):
    """Audience snapshots, dispatch outcomes and CRM side-effects."""

    def _queued_recipients(self, campaign, limit=5):
        return list(
            campaign.recipients.filter(
                status=CampaignRecipientLog.StatusChoices.QUEUED
            ).order_by('id')[:limit]
        )

    def test_prepare_recipients_snapshots_audience_and_rendered_text(self):
        first = make_lead(school_name='St Francis', phone_number='0500709994')
        second = make_lead(school_name='Ada East JHS', phone_number='0540000000')
        make_lead(school_name='No number', phone_number='12345')

        campaign = make_campaign(
            target_lead_ids=[first.pk, second.pk],
            message_template='Hello {school_name}, Genesis OS here.',
        )

        audience = CampaignDispatchWorker(campaign).prepare_recipients()

        self.assertEqual(audience['matched'], 2)
        self.assertEqual(audience['unique_recipients'], 2)
        self.assertEqual(campaign.total_matched, 2)

        logs = self._queued_recipients(campaign)
        self.assertEqual(len(logs), 2)
        self.assertEqual(logs[0].lead, first)
        self.assertNotEqual(logs[0].lead, second)
        self.assertEqual(logs[0].phone_number, '233500709994')
        self.assertEqual(logs[0].rendered_message, 'Hello St Francis, Genesis OS here.')
        self.assertEqual(logs[0].status, CampaignRecipientLog.StatusChoices.QUEUED)

    def test_prepare_recipients_replaces_the_previous_snapshot(self):
        lead = make_lead(phone_number='0500709994')
        campaign = make_campaign(target_lead_ids=[lead.pk])
        worker = CampaignDispatchWorker(campaign)

        worker.prepare_recipients()
        worker.prepare_recipients()

        self.assertEqual(campaign.recipients.count(), 1)

    @override_settings(MOCK_SMS=True)
    def test_run_dispatches_every_recipient_and_writes_crm_activity(self):
        first = make_lead(school_name='St Francis', phone_number='0500709994')
        second = make_lead(school_name='Ada East JHS', phone_number='0540000000')
        campaign = make_campaign(
            target_lead_ids=[first.pk, second.pk],
            message_template='Hello {school_name}, Genesis OS here.',
        )
        dispatcher = FakeSMSDispatcher()

        with patch.object(
            CampaignDispatchWorker, '_get_dispatcher', return_value=dispatcher
        ):
            worker = CampaignDispatchWorker(campaign)
            audience = worker.prepare_recipients()
            report = worker.run()

        self.assertEqual(audience['unique_recipients'], 2)
        self.assertEqual(report['sent'], 2)
        self.assertEqual(report['failed'], 0)
        self.assertFalse(report['paused'])
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.COMPLETED)
        self.assertEqual(campaign.total_sent, 2)
        self.assertEqual(campaign.total_failed, 0)
        self.assertEqual(len(dispatcher.messages), 2)
        self.assertEqual(dispatcher.messages[0]['sender_id'], 'GenesisOS')
        self.assertEqual(
            dispatcher.messages[0]['message'], 'Hello St Francis, Genesis OS here.'
        )

        for log in campaign.recipients.all():
            self.assertEqual(log.status, CampaignRecipientLog.StatusChoices.SENT)
            self.assertTrue(log.task_id)
            self.assertIsNotNone(log.sent_at)

        for lead in (first, second):
            lead.refresh_from_db()
            self.assertIsNotNone(lead.last_contacted_date)
            activity = lead.activities.filter(
                activity_type=LeadActivity.ActivityTypeChoices.NOTE
            ).first()
            self.assertIsNotNone(activity)
            self.assertIn(campaign.title, activity.description)
            self.assertIn(lead.school_name, activity.description)



    def test_fatal_provider_error_pauses_campaign_instead_of_burning_credit(self):
        first = make_lead(phone_number='0500709994')
        second = make_lead(phone_number='0540000000')
        campaign = make_campaign(target_lead_ids=[first.pk, second.pk])
        dispatcher = FakeSMSDispatcher(
            error=(
                'Insufficient prepaid balance on SMS Gateway. '
                'Please top up before retrying.'
            )
        )

        with patch.object(
            CampaignDispatchWorker, '_get_dispatcher', return_value=dispatcher
        ):
            worker = CampaignDispatchWorker(campaign)
            worker.prepare_recipients()
            report = worker.run()

        self.assertTrue(report['paused'])
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.PAUSED_FAILED)
        self.assertEqual(len(dispatcher.messages), 0)
        self.assertEqual(len(self._queued_recipients(campaign)), 0)
        self.assertTrue(
            campaign.recipients.filter(
                status=CampaignRecipientLog.StatusChoices.FAILED
            ).exists()
        )

    def test_exhausted_balance_is_detected_before_any_dispatch(self):
        make_lead(phone_number='0500709994')
        campaign = make_campaign(target_lead_ids=[])
        dispatcher = FakeSMSDispatcher(balance=0.0)

        with patch.object(
            CampaignDispatchWorker, '_get_dispatcher', return_value=dispatcher
        ):
            report = CampaignDispatchWorker(campaign).run()

        self.assertTrue(report['paused'])
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.PAUSED_FAILED)
        self.assertEqual(len(dispatcher.messages), 0)

    def test_missing_credentials_pause_the_campaign(self):
        make_lead(phone_number='0500709994')
        campaign = make_campaign(target_lead_ids=[])

        with patch.object(
            CampaignDispatchWorker,
            '_get_dispatcher',
            side_effect=Exception(
                'SMS service credentials are not configured. '
                'Please contact system administrator.'
            ),
        ):
            report = CampaignDispatchWorker(campaign).run()

        self.assertTrue(report['paused'])
        self.assertIn('credentials', report['reason'])
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.PAUSED_FAILED)

    def test_fatal_markers_are_recognised(self):
        self.assertTrue(
            CampaignDispatchWorker.is_fatal_provider_error(
                'SMS service credentials are not configured.'
            )
        )
        self.assertTrue(CampaignDispatchWorker.is_fatal_provider_error('UNAUTHORIZED'))
        # Sender-ID failures reject every message, so they must be fatal: the
        # campaign should pause rather than walk the audience marking it FAILED
        # and then report itself complete.
        self.assertTrue(
            CampaignDispatchWorker.is_fatal_provider_error('Sender ID does not exist')
        )
        self.assertTrue(
            CampaignDispatchWorker.is_fatal_provider_error('invalid sender id')
        )
        self.assertTrue(
            CampaignDispatchWorker.is_fatal_provider_error('sender_id not registered')
        )
        self.assertFalse(CampaignDispatchWorker.is_fatal_provider_error(None))
        self.assertFalse(
            CampaignDispatchWorker.is_fatal_provider_error(
                'Network error while communicating with SMS Gateway: timeout'
            )
        )

    def test_launch_without_background_runs_synchronously(self):
        lead = make_lead(phone_number='0500709994')
        campaign = make_campaign(target_lead_ids=[lead.pk])
        dispatcher = FakeSMSDispatcher()

        with patch.object(
            CampaignDispatchWorker, '_get_dispatcher', return_value=dispatcher
        ):
            result = CampaignDispatchWorker(campaign).launch(background=False)

        self.assertEqual(result.pk, campaign.pk)
        self.assertEqual(campaign.status, MarketingCampaign.StatusChoices.COMPLETED)
        self.assertEqual(campaign.total_sent, 1)
        self.assertEqual(len(dispatcher.messages), 1)
