"""
Targeted SMS marketing campaign engine.

This module contains three composable components used by the Django Admin
campaign composer:

* ``CampaignAudienceResolver`` - resolves prospective schools/leads into a
  deduplicated list of SMS recipients using dynamic querysets (``Exists`` /
  ``OuterRef`` subqueries) so ``InstitutionalLead`` is never schema-altered.
* ``SMSTokenizerAndCalculator`` - renders merge tags and calculates GSM-7 /
  UCS-2 segment boundaries to avoid multi-part billing surprises.
* ``CampaignDispatchWorker`` - dispatches a campaign in the background via the
  configured Vynfy SMS dispatcher, recording per-recipient logs and CRM
  ``LeadActivity`` timeline entries, and pausing gracefully on provider
  credential/balance failures.
"""

import json
import logging
import math
import re
import threading

from django.conf import settings
from django.db import connection
from django.db.models import Exists, OuterRef
from django.utils import timezone

from .models import (
    CampaignRecipientLog,
    InstitutionalLead,
    LeadActivity,
    MarketingCampaign,
)

logger = logging.getLogger('django')


# ---------------------------------------------------------------------------
# GSM 03.38 character tables (used for accurate segment/cost estimation)
# ---------------------------------------------------------------------------
GSM7_BASIC_CHARS = set(
    "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?"
    "¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
)
# Extended characters consume two 7-bit units each.
GSM7_EXTENDED_CHARS = set("\f^{}\\[~]|€")

MERGE_TAGS = ("school_name", "subdomain", "location", "contact_email")

#: Merge tag -> ``InstitutionalLead`` attribute. The template exposes
#: ``{contact_email}`` while the CRM field is ``admin_email``; aliasing here keeps
#: the model schema untouched (a hard requirement of the campaign engine).
MERGE_TAG_SOURCES = {
    "school_name": "school_name",
    "subdomain": "subdomain",
    "location": "location",
    "contact_email": "admin_email",
}

TOKEN_RE = re.compile(r"\{(\w+)\}")


class SMSTokenizerAndCalculator:
    """Renders merge tags and calculates SMS encoding/segment usage."""

    GSM7_SINGLE_LIMIT = 160
    GSM7_MULTI_LIMIT = 153
    UCS2_SINGLE_LIMIT = 70
    UCS2_MULTI_LIMIT = 67

    # ------------------------------------------------------------------
    # Merge tag rendering
    # ------------------------------------------------------------------
    @staticmethod
    def _attribute(lead, name):
        """Reads ``name`` from a model instance or a plain dict (tolerant)."""
        if lead is None:
            return None
        if isinstance(lead, dict):
            return lead.get(name)
        return getattr(lead, name, None)

    @classmethod
    def render(cls, template, lead=None):
        """
        Substitutes the supported merge tags with lead data, applying safe
        fallbacks so a message can still render when a lead field is blank.
        """
        template = template or ""

        def _substitute(match):
            token = match.group(1).lower()
            source = MERGE_TAG_SOURCES.get(token, token)
            raw_value = cls._attribute(lead, source)
            value = "" if raw_value is None else str(raw_value).strip()

            if token == "school_name":
                return value or "your school"
            if token == "subdomain":
                return value or "your school"
            if token == "location":
                return value or "your location"
            if token == "contact_email":
                return value
            # Unknown tokens are intentionally left untouched for transparency.
            return match.group(0)

        return TOKEN_RE.sub(_substitute, template)

    # ------------------------------------------------------------------
    # Segment / encoding calculation
    # ------------------------------------------------------------------
    @classmethod
    def is_gsm7(cls, text):
        """True when every character exists in the GSM 03.38 tables."""
        for char in text or "":
            if char not in GSM7_BASIC_CHARS and char not in GSM7_EXTENDED_CHARS:
                return False
        return True

    @classmethod
    def analyze(cls, text):
        """
        Returns the encoding, character length, billable units and segment count
        for the supplied message body.
        """
        text = text or ""

        if cls.is_gsm7(text):
            units = sum(2 if char in GSM7_EXTENDED_CHARS else 1 for char in text)
            segments = 1 if units <= cls.GSM7_SINGLE_LIMIT else math.ceil(units / cls.GSM7_MULTI_LIMIT)
            return {
                "encoding": "GSM-7",
                "length": len(text),
                "units": units,
                "is_unicode": False,
                "segments": segments,
            }

        length = len(text)
        segments = 1 if length <= cls.UCS2_SINGLE_LIMIT else math.ceil(length / cls.UCS2_MULTI_LIMIT)
        return {
            "encoding": "UCS-2",
            "length": length,
            "units": length,
            "is_unicode": True,
            "segments": segments,
        }


    @classmethod
    def preview(cls, template, recipients, sample_size=3):
        """
        Evaluates the rendered template across the whole target audience so the
        worst-case segment count (and therefore telco cost) can be surfaced.
        """
        samples = []
        analyses = []

        for index, recipient in enumerate(recipients or []):
            lead = recipient.get("lead") if isinstance(recipient, dict) else recipient
            phone = recipient.get("phone") if isinstance(recipient, dict) else None
            rendered = cls.render(template, lead)
            analysis = cls.analyze(rendered)
            analyses.append(analysis)

            if index < sample_size:
                samples.append({
                    "school_name": (cls._attribute(lead, "school_name") or "Unknown school"),
                    "phone": phone or "",
                    "message": rendered,
                    "encoding": analysis["encoding"],
                    "segments": analysis["segments"],
                    "length": analysis["length"],
                })

        result = {
            "recipient_count": len(analyses),
            "samples": samples,
            "max_length": 0,
            "max_units": 0,
            "max_segments": 0,
            "total_units": 0,
            "is_unicode": False,
            "encoding": "GSM-7",
        }

        if analyses:
            result["max_length"] = max(item["length"] for item in analyses)
            result["max_units"] = max(item["units"] for item in analyses)
            result["max_segments"] = max(item["segments"] for item in analyses)
            result["total_units"] = sum(item["segments"] for item in analyses)
            result["is_unicode"] = any(item["is_unicode"] for item in analyses)
            result["encoding"] = "UCS-2" if result["is_unicode"] else "GSM-7"

        return result


class CampaignAudienceResolver:
    """
    Resolves a marketing campaign audience into deduplicated SMS recipients.

    ``InstitutionalLead`` is treated as read-only: demo/meeting engagement is
    detected with an ``Exists`` subquery against ``LeadActivity`` (never a JOIN
    that would multiply rows) and lifecycle filtering uses only existing fields.
    """

    #: Activity types that mark a lead as having engaged with the sales team.
    DEMO_ACTIVITY_TYPES = (
        LeadActivity.ActivityTypeChoices.MEETING,
        LeadActivity.ActivityTypeChoices.DEMO,
    )

    def __init__(self, criteria=None, base_queryset=None):
        criteria = criteria or {}
        self.base_queryset = base_queryset
        self.statuses = self._clean_list(criteria.get('target_statuses'))
        self.lead_sources = self._clean_list(criteria.get('target_lead_sources'))
        self.institution_levels = self._clean_list(criteria.get('target_institution_levels'))
        self.lead_ids = self._clean_id_list(criteria.get('target_lead_ids'))
        self.only_with_demo_activity = self._coerce_bool(criteria.get('only_with_demo_activity'))

    # ------------------------------------------------------------------
    # Construction helpers
    # ------------------------------------------------------------------
    @classmethod
    def from_campaign(cls, campaign, base_queryset=None):
        """Builds a resolver from a persisted :class:`MarketingCampaign`."""
        return cls({
            'target_statuses': campaign.target_statuses or [],
            'target_lead_sources': campaign.target_lead_sources or [],
            'target_institution_levels': campaign.target_institution_levels or [],
            'target_lead_ids': campaign.target_lead_ids or [],
            'only_with_demo_activity': campaign.only_with_demo_activity,
        }, base_queryset=base_queryset)

    @classmethod
    def from_payload(cls, payload, base_queryset=None):
        """Builds a resolver from a raw admin/JSON payload."""
        return cls(payload or {}, base_queryset=base_queryset)

    @staticmethod
    def _clean_list(value):
        """Normalises a value into a stripped list of non-empty strings."""
        if value is None:
            return []
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            try:
                parsed = json.loads(raw)
            except (TypeError, ValueError):
                parsed = None
            if isinstance(parsed, list):
                return [str(item).strip() for item in parsed if str(item).strip()]
            if isinstance(parsed, str):
                raw = parsed
            return [part.strip() for part in raw.split(',') if part.strip()]
        if isinstance(value, (list, tuple, set)):
            return [str(item).strip() for item in value if str(item).strip()]
        return [str(value).strip()]

    @classmethod
    def _clean_id_list(cls, value):
        """Normalises a value into a list of integer primary keys."""
        ids = []
        for item in cls._clean_list(value):
            try:
                ids.append(int(item))
            except (TypeError, ValueError):
                continue
        return ids

    @staticmethod
    def _coerce_bool(value):
        if isinstance(value, bool):
            return value
        if value is None:
            return False
        return str(value).strip().lower() in ('1', 'true', 'yes', 'on')

    # ------------------------------------------------------------------
    # Query building
    # ------------------------------------------------------------------
    def build_queryset(self):
        """Returns the ``InstitutionalLead`` queryset matching this segment."""
        queryset = self.base_queryset if self.base_queryset is not None else InstitutionalLead.objects.all()

        # Explicit hand-picked leads take precedence and bypass segment filters.
        if self.lead_ids:
            return queryset.filter(pk__in=self.lead_ids)

        if self.statuses:
            queryset = queryset.filter(status__in=self.statuses)
        if self.lead_sources:
            queryset = queryset.filter(lead_source__in=self.lead_sources)
        if self.institution_levels:
            queryset = queryset.filter(institution_level__in=self.institution_levels)
        if self.only_with_demo_activity:
            # Exists() keeps this a correlated subquery: leads are never
            # duplicated even when they have several demo/meeting activities.
            queryset = queryset.filter(
                Exists(
                    LeadActivity.objects.filter(
                        lead=OuterRef('pk'),
                        activity_type__in=self.DEMO_ACTIVITY_TYPES,
                    )
                )
            )

        return queryset

    # ------------------------------------------------------------------
    # Recipient normalisation
    # ------------------------------------------------------------------
    @staticmethod
    def normalize_phone(raw_number):
        """
        Normalises a Ghanaian contact number into E.164 (``233XXXXXXXXX``).

        Returns ``None`` when the value cannot be interpreted as a dialable
        number so the caller can skip it rather than burn telco credit.
        """
        if raw_number is None:
            return None

        digits = re.sub(r'[^0-9]', '', str(raw_number))
        if not digits:
            return None

        # 0XXXXXXXXX (local format) -> 233XXXXXXXXX
        if digits.startswith('00'):
            digits = digits[2:]
        elif digits.startswith('0'):
            digits = '233' + digits[1:]

        if not (9 <= len(digits) <= 15):
            return None
        return digits

    # ------------------------------------------------------------------
    # Resolution
    # ------------------------------------------------------------------
    def resolve(self):
        """
        Materialises the audience with a single pass, de-duplicating numbers so
        no school is texted twice and reporting skipped records for the admin.
        """
        queryset = self.build_queryset()
        matched = queryset.count()

        recipients = []
        seen_numbers = set()
        invalid_phone = 0
        duplicate_phone = 0

        for lead in queryset.order_by('created_at', 'pk').iterator():
            phone = self.normalize_phone(lead.phone_number)
            if not phone:
                invalid_phone += 1
                continue
            if phone in seen_numbers:
                duplicate_phone += 1
                continue
            seen_numbers.add(phone)
            recipients.append({'lead': lead, 'phone': phone})

        return {
            'matched': matched,
            'unique_recipients': len(recipients),
            'invalid_phone': invalid_phone,
            'duplicate_phone': duplicate_phone,
            'recipients': recipients,
        }

    def matched_count(self):
        """Number of ``InstitutionalLead`` rows matching the segment."""
        return self.build_queryset().count()

    def recipients(self):
        """List of ``{'lead': ..., 'phone': ...}`` dispatch targets."""
        return self.resolve()['recipients']


class CampaignDispatchWorker:
    """
    Dispatches a :class:`MarketingCampaign` through the configured SMS provider.

    The worker snapshots the audience into :class:`CampaignRecipientLog` rows so
    the exact message text survives template edits, then dispatches each queued
    recipient, recording CRM ``LeadActivity`` entries on success. Provider-level
    failures (missing credentials / exhausted balance) pause the whole campaign
    instead of burning credit on guaranteed failures.
    """

    #: Substrings indicating the provider will reject *every* message.
    FATAL_ERROR_MARKERS = (
        # Sender-ID problems reject EVERY message in the campaign, so they must
        # pause the run rather than walk the whole audience marking it FAILED.
        'sender id',
        'sender_id',
        'senderid',
        'sender does not exist',
        'invalid sender',
        'sender is not',
        'unregistered sender',
        'credentials are not configured',
        'insufficient prepaid balance',
        'insufficient balance',
        'invalid api key',
        'unauthorized',
    )

    def __init__(self, campaign, actor=None, base_queryset=None):
        self.campaign = campaign
        self.actor = actor
        self.base_queryset = base_queryset

    # ------------------------------------------------------------------
    # Audience snapshot
    # ------------------------------------------------------------------
    def prepare_recipients(self):
        """
        Rebuilds the recipient list from the current segment definition.

        Returns the resolver's audience report (matched/skipped counts) so the
        admin can surface exactly what will be texted before launching.
        """
        audience = CampaignAudienceResolver.from_campaign(
            self.campaign, base_queryset=self.base_queryset
        ).resolve()

        # A re-run always produces a clean, deterministic snapshot.
        CampaignRecipientLog.objects.filter(campaign=self.campaign).delete()

        logs = [
            CampaignRecipientLog(
                campaign=self.campaign,
                lead=recipient['lead'],
                phone_number=recipient['phone'],
                rendered_message=SMSTokenizerAndCalculator.render(
                    self.campaign.message_template, recipient['lead']
                ),
                status=CampaignRecipientLog.StatusChoices.QUEUED,
            )
            for recipient in audience['recipients']
        ]
        if logs:
            CampaignRecipientLog.objects.bulk_create(logs)

        self.campaign.total_matched = len(logs)
        self.campaign.total_sent = 0
        self.campaign.total_failed = 0
        self.campaign.save(update_fields=[
            'total_matched', 'total_sent', 'total_failed', 'updated_at',
        ])
        return audience

    # ------------------------------------------------------------------
    # Provider helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _get_dispatcher():
        from accounts.otp_dispatchers import get_sms_dispatcher
        return get_sms_dispatcher()

    @classmethod
    def is_fatal_provider_error(cls, message):
        """True when the provider error should halt the entire campaign."""
        lowered = (message or '').lower()
        return any(marker in lowered for marker in cls.FATAL_ERROR_MARKERS)

    @staticmethod
    def _provider_balance(dispatcher):
        getter = getattr(dispatcher, 'get_balance', None)
        if not callable(getter):
            return None
        try:
            return getter()
        except Exception as exc:
            logger.warning("[CampaignDispatch] Balance preflight failed: %s", exc)
            return None

    def _record_activity(self, log):
        """Mirrors a successful dispatch onto the lead's CRM timeline."""
        actor = self.actor if getattr(self.actor, 'pk', None) else None
        try:
            LeadActivity.objects.create(
                lead_id=log.lead_id,
                created_by=actor,
                activity_type=LeadActivity.ActivityTypeChoices.NOTE,
                description=(
                    f"[SMS Campaign] '{self.campaign.title}' dispatched to "
                    f"{log.phone_number} via Sender ID '{self.campaign.sender_id}'.\n"
                    f"{log.rendered_message}"
                ),
            )
            InstitutionalLead.objects.filter(pk=log.lead_id).update(
                last_contacted_date=timezone.now()
            )
        except Exception as exc:  # pragma: no cover - audit is best-effort
            logger.error(
                "[CampaignDispatch] Failed to log CRM activity for lead %s: %s",
                log.lead_id, exc,
            )

    def _sync_delivery_totals(self):
        """Persists campaign counters from the recipient audit log."""
        sent = self.campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.SENT
        ).count()
        failed = self.campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.FAILED
        ).count()
        self.campaign.total_sent = sent
        self.campaign.total_failed = failed
        return sent, failed

    # ------------------------------------------------------------------
    # Dispatch loop
    # ------------------------------------------------------------------
    def run(self):
        """Runs the campaign synchronously; returns a dispatch report dict."""
        self.campaign.refresh_from_db()

        if not self.campaign.recipients.exists():
            self.prepare_recipients()

        try:
            dispatcher = self._get_dispatcher()
        except Exception as exc:
            return self._pause(f"Could not initialise the SMS provider: {exc}")

        balance = self._provider_balance(dispatcher)
        if balance is not None and balance < 1:
            return self._pause(
                f"Vynfy SMS prepaid balance is exhausted ({balance} credits remaining)."
            )

        self.campaign.status = MarketingCampaign.StatusChoices.PROCESSING
        self.campaign.save(update_fields=['status', 'updated_at'])

        sender_id = self.campaign.sender_id or getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs')
        pending = self.campaign.recipients.filter(
            status=CampaignRecipientLog.StatusChoices.QUEUED
        ).order_by('id')

        sent, failed = self._sync_delivery_totals()

        for log in pending:
            try:
                task_id = dispatcher.send_message(
                    phone_number=log.phone_number,
                    message=log.rendered_message,
                    sender_id=sender_id,
                    metadata={
                        'type': 'marketing_campaign',
                        'campaign_id': self.campaign.id,
                        'lead_id': log.lead_id,
                    },
                )
            except Exception as exc:
                error_message = str(exc)
                log.status = CampaignRecipientLog.StatusChoices.FAILED
                log.error_message = error_message
                log.save(update_fields=['status', 'error_message'])
                failed += 1

                if self.is_fatal_provider_error(error_message):
                    self.campaign.recipients.filter(
                        status=CampaignRecipientLog.StatusChoices.QUEUED
                    ).update(
                        status=CampaignRecipientLog.StatusChoices.FAILED,
                        error_message=error_message,
                    )
                    self._sync_delivery_totals()
                    self.campaign.save(update_fields=['total_sent', 'total_failed', 'updated_at'])
                    return self._pause(f"Dispatch paused: {error_message}")
                continue

            log.status = CampaignRecipientLog.StatusChoices.SENT
            log.task_id = str(task_id or '')
            log.sent_at = timezone.now()
            log.error_message = None
            log.save(update_fields=['status', 'task_id', 'sent_at', 'error_message'])
            self._record_activity(log)
            sent += 1

        sent, failed = self._sync_delivery_totals()
        self.campaign.status = MarketingCampaign.StatusChoices.COMPLETED
        if failed and not sent:
            # Nothing was delivered, so the campaign is NOT complete. Persist the
            # counts and pause: PAUSED_FAILED remains dispatchable, so the cause
            # (e.g. a bad Sender ID) can be corrected and retried — instead of
            # stranding the campaign as an uneditable, unrelaunchable COMPLETED.
            self.campaign.save(
                update_fields=['total_sent', 'total_failed', 'updated_at']
            )
            return self._pause(
                f"All {failed} recipient(s) failed to send; no messages were delivered."
            )

        self.campaign.save(update_fields=['total_sent', 'total_failed', 'status', 'updated_at'])

        return {
            'campaign_id': self.campaign.id,
            'status': self.campaign.status,
            'sent': sent,
            'failed': failed,
            'paused': False,
        }

    def _pause(self, reason):
        """Marks the campaign as paused on failure and logs the reason."""
        self.campaign.status = MarketingCampaign.StatusChoices.PAUSED_FAILED
        self.campaign.save(update_fields=['status', 'updated_at'])
        logger.error("[CampaignDispatch] Campaign %s paused: %s", self.campaign.id, reason)
        return {
            'campaign_id': self.campaign.id,
            'status': self.campaign.status,
            'sent': self.campaign.total_sent,
            'failed': self.campaign.total_failed,
            'paused': True,
            'reason': reason,
        }

    # ------------------------------------------------------------------
    # Orchestration
    # ------------------------------------------------------------------
    def launch(self, background=True):
        """
        Snapshots the audience, marks the campaign queued and (optionally)
        dispatches it on a background daemon thread.
        """
        if not self.campaign.recipients.exists():
            self.prepare_recipients()

        self.campaign.status = MarketingCampaign.StatusChoices.QUEUED
        self.campaign.save(update_fields=['status', 'updated_at'])

        if not background:
            self.run()
            return self.campaign

        thread = threading.Thread(
            target=self._thread_entrypoint,
            name=f"genesis-sms-campaign-{self.campaign.pk}",
            daemon=True,
        )
        thread.start()
        return self.campaign

    def _thread_entrypoint(self):
        try:
            self.run()
        except Exception:
            logger.exception(
                "[CampaignDispatch] Unhandled error on campaign %s", self.campaign.pk
            )
            MarketingCampaign.objects.filter(pk=self.campaign.pk).update(
                status=MarketingCampaign.StatusChoices.PAUSED_FAILED
            )
        finally:
            connection.close()




