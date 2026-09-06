"""
NotificationService — the core engine of the Communications module.

Dual-channel (email + SMS) broadcasting to guardians with:
  * Audience resolution (whole school / by class / by department / by students)
  * Per-recipient dispatch records for delivery tracking
  * Pre-paid SMS credit (schools top-up GenesisOS via Paystack first)
  * Batch sending with DB-based progress polling
  * Targeted retry of failed dispatches

The SMS pipe reuses HubtelSMSDispatcher (E.164 formatting, MOCK_SMS support).
The email pipe uses Django's configured backend (Brevo/Anymail).
"""
import logging
import math
import uuid
from decimal import Decimal

import requests
from django.conf import settings
from django.db.models import Count, Q
from django.core.mail import send_mail
from django.utils import timezone

from accounts.otp_dispatchers import get_sms_dispatcher, HubtelSMSDispatcher, VynfySMSDispatcher
from students.models import StudentProfile

from .models import Announcement, AnnouncementDispatch, SmsCredit

logger = logging.getLogger("genesis_os_audit")

BATCH_SIZE = 20  # SMS/emails per batch — keeps requests responsive & trackable

SMS_SEGMENT_LIMIT = 160  # Hubtel charges per 160-char segment


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def normalize_phone(phone):
    """Normalize a Ghanaian phone to E.164 (+233...). Returns '' if unusable."""
    if not phone:
        return ""
    phone = str(phone).strip().replace(" ", "").replace("-", "")
    if not phone:
        return ""
    if phone.startswith("0"):
        phone = "+233" + phone[1:]
    elif not phone.startswith("+"):
        phone = "+" + phone
    # Basic sanity: +233 + 9 digits (Ghana mobile number)
    digits = phone.lstrip("+")
    if not digits.isdigit() or len(digits) != 12:
        return ""
    return phone


def sms_segments(body):
    """Number of Hubtel billable segments for a given body."""
    body = body or ""
    return max(1, math.ceil(len(body) / SMS_SEGMENT_LIMIT))


def _guardian_label(student):
    """A readable recipient label for dispatch records."""
    if getattr(student, "guardian_name", None):
        return student.guardian_name
    user = getattr(student, "user", None)
    if user and (user.first_name or user.last_name):
        return f"{user.first_name} {user.last_name}".strip() + "'s Parent"
    return "Guardian"


# ---------------------------------------------------------------------------
# NotificationService
# ---------------------------------------------------------------------------

class NotificationService:
    """Orchestrates announcement creation, dispatch, and retries."""

    # -- Audience resolution -----------------------------------------------

    @staticmethod
    def _students_for_announcement(announcement):
        """Return the StudentProfile queryset matching the announcement audience."""
        qs = StudentProfile.objects.filter(is_active=True, school=announcement.school)
        if announcement.audience_type == Announcement.AudienceType.BY_FORM:
            form_ids = list(announcement.audience_forms.values_list("id", flat=True))
            qs = qs.filter(form_id__in=form_ids)
        elif announcement.audience_type == Announcement.AudienceType.BY_DEPARTMENT:
            dept_ids = list(announcement.audience_departments.values_list("id", flat=True))
            qs = qs.filter(department_id__in=dept_ids)
        elif announcement.audience_type == Announcement.AudienceType.BY_STUDENTS:
            student_ids = list(announcement.audience_students.values_list("id", flat=True))
            qs = qs.filter(id__in=student_ids)
        elif announcement.audience_type == Announcement.AudienceType.FEE_DEBTORS:
            min_bal = announcement.debtor_min_balance or Decimal("0.00")
            qs = qs.filter(financial_profile__outstanding_balance__gt=min_bal)
            if announcement.debtor_form_id:
                qs = qs.filter(form_id=announcement.debtor_form_id)
        return qs.select_related("user", "form", "department", "financial_profile").distinct()

    @classmethod
    def resolve_audience(cls, announcement):
        """
        Build the deduplicated guardian list.

        Dedup key is the normalized phone number (one guardian with two kids
        in the school gets ONE message). When a guardian has no phone, the
        email is used as the fallback key.

        Returns a list of dicts:
            {"name", "phone", "email", "student_names": [...], "balances": [...], "wards": [...]}
        """
        guardians = {}
        students = cls._students_for_announcement(announcement)
        for student in students:
            phone = normalize_phone(student.guardian_phone)
            email = (student.guardian_email or "").strip().lower()
            is_email_verified = bool(getattr(student, "is_guardian_email_verified", False))
            student_label = student.user.get_full_name() if getattr(student, "user", None) else (student.admission_number or str(student.id))
            
            # Extract real-time fee balance from student's financial profile
            fin_prof = getattr(student, "financial_profile", None)
            balance = fin_prof.outstanding_balance if fin_prof else Decimal("0.00")

            key = phone or f"EML:{email}"
            if key in guardians:
                entry = guardians[key]
                if email and not entry["email"]:
                    entry["email"] = email
                if is_email_verified:
                    entry["email_verified"] = True
                if student_label not in entry["student_names"]:
                    entry["student_names"].append(student_label)
                    entry["balances"].append(balance)
                    entry["wards"].append({"name": student_label, "balance": balance})
            else:
                guardians[key] = {
                    "name": _guardian_label(student),
                    "phone": phone,
                    "email": email,
                    "email_verified": is_email_verified,
                    "student_names": [student_label] if student_label else [],
                    "balances": [balance],
                    "wards": [{"name": student_label, "balance": balance}] if student_label else [],
                }
        return list(guardians.values())

    @classmethod
    def preview(cls, announcement):
        """
        Non-mutating audience preview used by the composer UI.

        Returns the resolved guardian list + counts + SMS cost estimate.
        Only counts verified emails for the EMAIL channel.
        """
        recipients = cls.resolve_audience(announcement)
        with_email = [r for r in recipients if r["email"] and r.get("email_verified", False)]
        unverified_email = [r for r in recipients if r["email"] and not r.get("email_verified", False)]
        with_phone = [r for r in recipients if r["phone"]]
        sms_count = 0
        sms_cost = Decimal("0.00")
        if "SMS" in announcement.channels:
            sms_count = len(with_phone) * sms_segments(announcement.body)
            credit = SmsCredit.get_for_school(announcement.school)
            sms_cost = Decimal(str(sms_count)) * credit.cost_per_sms

        sample_rendered = ""
        sample_recipient = None
        if recipients:
            sample_recipient = recipients[0]
            sample_rendered = cls.render_body(announcement.body, sample_recipient, announcement.school)

        return {
            "recipients": recipients[:20],
            "total": len(recipients),
            "emails": len(with_email),
            "unverified_emails": len(unverified_email),
            "sms": len(with_phone),
            "sms_segments": sms_count,
            "sms_cost_estimated": f"{sms_cost:.2f}",
            "sample_rendered": sample_rendered,
            "sample_recipient": sample_recipient,
        }

    # -- Dispatch preparation ----------------------------------------------

    @classmethod
    def render_body(cls, template_text, recipient, school):
        """
        Substitutes dynamic tokens in template_text for this specific recipient.
        Supported tokens (case-insensitive):
          {{student_name}}, {student_name}, {{student}}, {student}, {{ward}}, {ward}
          {{fee_balance}}, {fee_balance}, {{outstanding_balance}}, {outstanding_balance}, {{balance}}, {balance}
          {{ward_breakdown}}, {ward_breakdown}
          {{guardian_name}}, {guardian_name}, {{parent_name}}, {parent_name}
          {{school_name}}, {school_name}
        """
        if not template_text:
            return ""

        student_list = recipient.get("student_names") or []
        if len(student_list) > 1:
            student_names = ", ".join(student_list[:-1]) + " and " + student_list[-1]
        elif len(student_list) == 1:
            student_names = student_list[0]
        else:
            student_names = "your ward"

        balances = recipient.get("balances") or [Decimal("0.00")]
        total_balance = sum(balances)
        balance_str = f"GH₵ {total_balance:,.2f}"
        raw_balance_str = f"{total_balance:,.2f}"

        # Per-ward breakdown: e.g. "Kofi Mensah (GH₵ 450.00), Ama Mensah (GH₵ 200.00)"
        wards = recipient.get("wards") or []
        if wards and len(wards) > 1:
            ward_breakdown = ", ".join(f"{w['name']} (GH₵ {w['balance']:,.2f})" for w in wards)
        elif wards:
            ward_breakdown = f"{wards[0]['name']} (GH₵ {wards[0]['balance']:,.2f})"
        else:
            ward_breakdown = f"{student_names} ({balance_str})"

        guardian_name = recipient.get("name") or "Parent/Guardian"
        school_name = getattr(school, "name", "Our School")

        text = template_text
        replacements = {
            "student_name": student_names,
            "student_names": student_names,
            "student": student_names,
            "ward": student_names,
            "wards": student_names,
            "ward_name": student_names,
            "ward_breakdown": ward_breakdown,
            "fee_balance": balance_str,
            "outstanding_balance": balance_str,
            "balance": balance_str,
            "amount_owed": balance_str,
            "debt_amount": balance_str,
            "raw_balance": raw_balance_str,
            "guardian_name": guardian_name,
            "parent_name": guardian_name,
            "school_name": school_name,
        }

        import re
        for token, val in replacements.items():
            pattern = re.compile(r"\{{1,2}\s*" + re.escape(token) + r"\s*\}{1,2}", re.IGNORECASE)
            text = pattern.sub(str(val), text)

        return text

    @classmethod
    def prepare_dispatches(cls, announcement, recipients):
        """Create an AnnouncementDispatch row per recipient per selected channel with personalized rendered body and frozen ward summary."""
        created = []
        school = announcement.school
        for recipient in recipients:
            rendered = cls.render_body(announcement.body, recipient, school)
            wards = recipient.get("wards") or []
            if wards and len(wards) > 1:
                summary_label = ", ".join(f"{w['name']} (GH₵ {w['balance']:,.2f})" for w in wards)
            elif wards:
                summary_label = f"{wards[0]['name']} (GH₵ {wards[0]['balance']:,.2f})"
            else:
                summary_label = ", ".join(recipient.get("student_names") or [])

            if "EMAIL" in announcement.channels and recipient["email"] and recipient.get("email_verified", False):
                created.append(
                    AnnouncementDispatch(
                        announcement=announcement,
                        recipient_name=recipient["name"],
                        recipient_email=recipient["email"],
                        recipient_phone=recipient["phone"] or "",
                        student_name=summary_label,
                        channel=AnnouncementDispatch.Channel.EMAIL,
                        status=AnnouncementDispatch.Status.PENDING,
                        rendered_body=rendered,
                    )
                )
            if "SMS" in announcement.channels and recipient["phone"]:
                created.append(
                    AnnouncementDispatch(
                        announcement=announcement,
                        recipient_name=recipient["name"],
                        recipient_phone=recipient["phone"],
                        recipient_email=recipient["email"] or "",
                        student_name=summary_label,
                        channel=AnnouncementDispatch.Channel.SMS,
                        status=AnnouncementDispatch.Status.PENDING,
                        rendered_body=rendered,
                    )
                )
        AnnouncementDispatch.objects.bulk_create(created)
        return created

    # -- Individual channel senders ----------------------------------------

    @staticmethod
    def _send_email_dispatch(dispatch):
        """Send one EMAIL dispatch via Django's Brevo backend using personalized rendered body."""
        school = dispatch.announcement.school
        subject = f"{school.name}: {dispatch.announcement.title}"
        plain = dispatch.rendered_body or dispatch.announcement.body
        # Minimal, sender-friendly HTML
        html = (
            f"<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;"
            f"padding:24px;border:1px solid #e5e7eb;border-radius:8px'>"
            f"<h2 style='color:#111827;margin:0 0 16px'>{school.name}</h2>"
            f"<p style='color:#374151;font-size:15px;line-height:1.6;white-space:pre-wrap'>"
            f"{plain}</p>"
            f"<p style='color:#6b7280;font-size:12px;margin-top:24px'>"
            f"Sent via Genesis OS · {school.name}</p></div>"
        )
        send_mail(
            subject=subject,
            message=plain,
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[dispatch.recipient_email],
            html_message=html,
            fail_silently=False,
        )
        dispatch.status = AnnouncementDispatch.Status.SENT
        dispatch.sent_at = timezone.now()
        dispatch.save(update_fields=["status", "sent_at", "error_message"])

    @staticmethod
    def _send_sms_dispatch(dispatch, credit):
        """Send one SMS dispatch via active SMS gateway (Vynfy / Hubtel) using personalized rendered body. Deducts credit ONLY on success."""
        school = dispatch.announcement.school
        sender_id = (
            getattr(school, "sms_sender_id", None)
            or getattr(school, "hubtel_sender_id", None)
            or getattr(settings, "VYNFY_SENDER_ID", None)
            or getattr(settings, "HUBTEL_SENDER_ID", "GenesisOs")
        )
        dispatcher = get_sms_dispatcher()
        title_prefix = f" - {dispatch.announcement.title}" if dispatch.announcement.title else ""
        body_to_send = dispatch.rendered_body or dispatch.announcement.body
        message = f"{school.name}{title_prefix}:\n{body_to_send}"
        metadata = {
            "school_id": str(school.id),
            "announcement_id": str(dispatch.announcement.id),
            "dispatch_id": str(dispatch.id),
        }
        message_id = dispatcher.send_message(
            dispatch.recipient_phone, 
            message, 
            sender_id=sender_id,
            metadata=metadata
        )
        # Success path — deduct pre-paid credit
        segments = sms_segments(body_to_send)
        credit.deduct(segments)
        dispatch.status = AnnouncementDispatch.Status.SENT
        dispatch.sent_at = timezone.now()
        if message_id:
            dispatch.provider_message_id = message_id
        dispatch.save(update_fields=["status", "sent_at", "error_message", "provider_message_id"])
        return Decimal(str(segments)) * credit.cost_per_sms

    # -- Orchestration -----------------------------------------------------

    @classmethod
    def prepare_announcement(cls, announcement, user):
        """
        Prepares the blast.

        1. Resolve audience
        2. Create dispatch records (status PENDING)
        3. Check SMS credit BEFORE setting SENDING status

        Returns (announcement, error_or_none).
        """
        if announcement.status in (
            Announcement.Status.SENDING,
            Announcement.Status.SENT,
        ):
            return announcement, "This announcement has already been sent."

        school = announcement.school
        
        # Check subscription package for delivery channels (Fail-closed)
        sub = getattr(school, 'subscription', None)
        if 'SMS' in announcement.channels and (not sub or not sub.can_send_sms):
            return announcement, "SMS dispatch is locked. Please upgrade to a plan with the 'Communication Hub (SMS)' feature."

        if 'EMAIL' in announcement.channels and (not sub or not sub.can_send_email):
            return announcement, "Bulk Email broadcasting is locked. Please upgrade to a plan with the 'Communication Hub (Email)' feature."
        recipients = cls.resolve_audience(announcement)
        if not recipients:
            announcement.status = Announcement.Status.FAILED
            announcement.save(update_fields=["status"])
            return announcement, "No guardians matched the selected audience."

        announcement.status = Announcement.Status.SENDING
        announcement.total_recipients = len(recipients)
        announcement.save(update_fields=["status", "total_recipients"])

        dispatches = cls.prepare_dispatches(announcement, recipients)
        if not dispatches:
            announcement.status = Announcement.Status.FAILED
            announcement.save(update_fields=["status"])
            return announcement, "No recipients had valid contact details or verified email addresses."

        sms_list = [d for d in dispatches if d.channel == AnnouncementDispatch.Channel.SMS]
        email_list = [d for d in dispatches if d.channel == AnnouncementDispatch.Channel.EMAIL]

        # ---- Credit gate FIRST (prevents a partial SMS blast) ----
        credit = None
        estimated_cost = Decimal("0.00")
        if sms_list:
            credit = SmsCredit.get_for_school(school)
            segments = sms_segments(announcement.body)
            estimated_cost = (Decimal(str(len(sms_list) * segments)) * credit.cost_per_sms).quantize(Decimal("0.01"))
            if not credit.can_afford(len(sms_list) * segments):
                error = (
                    "Insufficient SMS credit. You need GH₵ "
                    f"{estimated_cost:.2f} but your balance is GH₵ {credit.balance:.2f}. "
                    "Please top up."
                )
                announcement.status = Announcement.Status.DRAFT
                announcement.sms_cost_estimated = estimated_cost
                announcement.save(update_fields=["status", "sms_cost_estimated"])
                # Clean up pending dispatches so a retry can re-create cleanly
                AnnouncementDispatch.objects.filter(announcement=announcement).delete()
                return announcement, error

        announcement.sms_cost_estimated = estimated_cost
        announcement.save(update_fields=["sms_cost_estimated"])
        return announcement, None

    @classmethod
    def process_dispatch_batch(cls, announcement, limit=50):
        """
        Processes up to `limit` pending dispatches for the announcement.
        Uses select_for_update() to prevent race conditions on SMS credit deduction.
        Returns (remaining_count, error_or_none).
        """
        from django.db import transaction

        pending = AnnouncementDispatch.objects.filter(
            announcement=announcement,
            status=AnnouncementDispatch.Status.PENDING
        )[:limit]

        if not pending:
            # Recompute one final time
            cls._update_stats(announcement)
            if announcement.total_failed and announcement.total_dispatched:
                announcement.status = Announcement.Status.PARTIALLY_SENT
            elif announcement.total_failed:
                announcement.status = Announcement.Status.FAILED
            else:
                announcement.status = Announcement.Status.SENT
            announcement.sent_at = timezone.now()
            announcement.save(update_fields=[
                "status", "sent_at", "total_recipients", 
                "total_dispatched", "total_delivered", "total_failed"
            ])
            return 0, None

        has_sms = any(d.channel == AnnouncementDispatch.Channel.SMS for d in pending)
        
        with transaction.atomic():
            credit = None
            if has_sms:
                # LOCK THE ROW: Fixes race condition on concurrent deductions
                credit = SmsCredit.objects.select_for_update().get(school=announcement.school)

            actual_cost = announcement.sms_cost_actual or Decimal("0.00")

            for dispatch in pending:
                try:
                    if dispatch.channel == AnnouncementDispatch.Channel.EMAIL:
                        cls._send_email_dispatch(dispatch)
                    else:
                        cost = cls._send_sms_dispatch(dispatch, credit)
                        actual_cost += cost
                except Exception as exc:  # noqa: BLE001 — per-recipient isolation
                    logger.error(
                        "[Announcement %s] dispatch %s failed: %s",
                        announcement.id, dispatch.id, exc,
                    )
                    dispatch.status = AnnouncementDispatch.Status.FAILED
                    dispatch.error_message = str(exc)[:500]
                    dispatch.save(update_fields=["status", "error_message"])

            announcement.sms_cost_actual = actual_cost.quantize(Decimal("0.01"))
            cls._update_stats(announcement)
            announcement.save(update_fields=["sms_cost_actual"])

        remaining = AnnouncementDispatch.objects.filter(
            announcement=announcement,
            status=AnnouncementDispatch.Status.PENDING
        ).count()

        if remaining == 0:
            cls._update_stats(announcement)
            if announcement.total_failed and announcement.total_dispatched:
                announcement.status = Announcement.Status.PARTIALLY_SENT
            elif announcement.total_failed:
                announcement.status = Announcement.Status.FAILED
            else:
                announcement.status = Announcement.Status.SENT
            announcement.sent_at = timezone.now()
            announcement.save(update_fields=[
                "status", "sent_at", "total_recipients", 
                "total_dispatched", "total_delivered", "total_failed"
            ])

        return remaining, None

    @classmethod
    def _update_stats(cls, announcement):
        """Recompute dispatch aggregates on the announcement."""
        agg = AnnouncementDispatch.objects.filter(announcement=announcement).aggregate(
            total=Count("id"),
            sent=Count("id", filter=Q(status=AnnouncementDispatch.Status.SENT)),
            delivered=Count("id", filter=Q(status=AnnouncementDispatch.Status.DELIVERED)),
            failed=Count("id", filter=Q(status=AnnouncementDispatch.Status.FAILED)),
        )
        announcement.total_dispatched = (agg["sent"] or 0) + (agg["delivered"] or 0)
        announcement.total_delivered = agg["delivered"] or 0
        announcement.total_failed = agg["failed"] or 0

    @classmethod
    def sync_delivery_status(cls, announcement):
        """
        On-demand delivery status check: queries SMS gateway for every SMS dispatch that has a
        provider_message_id and is not yet marked DELIVERED or FAILED.
        """
        dispatcher = get_sms_dispatcher()
        legacy_dispatcher = HubtelSMSDispatcher()
        pending_dispatches = AnnouncementDispatch.objects.filter(
            announcement=announcement,
            channel=AnnouncementDispatch.Channel.SMS,
            status__in=[AnnouncementDispatch.Status.SENT, AnnouncementDispatch.Status.PENDING],
        ).exclude(provider_message_id="")

        updated_delivered = 0
        updated_failed = 0

        for d in pending_dispatches:
            new_status = dispatcher.check_delivery_status(d.provider_message_id)
            # If primary dispatcher returned nothing and primary is not Hubtel, try legacy Hubtel
            if not new_status and not isinstance(dispatcher, HubtelSMSDispatcher):
                new_status = legacy_dispatcher.check_delivery_status(d.provider_message_id)

            if new_status == "DELIVERED":
                d.status = AnnouncementDispatch.Status.DELIVERED
                d.save(update_fields=["status"])
                updated_delivered += 1
            elif new_status == "FAILED":
                d.status = AnnouncementDispatch.Status.FAILED
                d.save(update_fields=["status"])
                updated_failed += 1

        cls._update_stats(announcement)
        if announcement.total_failed and announcement.total_dispatched:
            announcement.status = Announcement.Status.PARTIALLY_SENT
        elif announcement.total_failed:
            announcement.status = Announcement.Status.FAILED
        elif announcement.total_dispatched:
            announcement.status = Announcement.Status.SENT
        announcement.save(update_fields=["status", "total_dispatched", "total_delivered", "total_failed"])

        return {
            "checked": pending_dispatches.count(),
            "updated_delivered": updated_delivered,
            "updated_failed": updated_failed,
        }

    # -- Retry failed recipients -------------------------------------------

    @classmethod
    def prepare_retry_failed(cls, announcement, fixes, user):
        """
        Admin corrects contact details. Sets them to PENDING so the frontend can process them.
        """
        if not fixes:
            return announcement, "No corrections were provided."

        failed = {
            d.id: d
            for d in AnnouncementDispatch.objects.filter(
                announcement=announcement,
                status=AnnouncementDispatch.Status.FAILED,
            )
        }
        sms_to_resend = []
        for fix in fixes:
            dispatch = failed.get(fix.get("id"))
            if not dispatch:
                continue
            phone = normalize_phone(fix.get("recipient_phone"))
            email = (fix.get("recipient_email") or "").strip()
            if dispatch.channel == AnnouncementDispatch.Channel.SMS and not phone:
                continue
            if dispatch.channel == AnnouncementDispatch.Channel.EMAIL and not email:
                continue
            dispatch.recipient_phone = phone or dispatch.recipient_phone
            dispatch.recipient_email = email or dispatch.recipient_email
            dispatch.error_message = ""
            dispatch.status = AnnouncementDispatch.Status.PENDING
            dispatch.save(update_fields=[
                "recipient_phone", "recipient_email", "error_message", "status",
            ])
            if dispatch.channel == AnnouncementDispatch.Channel.SMS:
                sms_to_resend.append(dispatch)

        # Credit gate for SMS retries
        credit = None
        if sms_to_resend:
            credit = SmsCredit.get_for_school(announcement.school)
            segments = sms_segments(announcement.body)
            if not credit.can_afford(len(sms_to_resend) * segments):
                return announcement, "Insufficient SMS credit to retry. Please top up first."

        announcement.status = Announcement.Status.SENDING
        announcement.save(update_fields=["status"])
        
        return announcement, None


# ---------------------------------------------------------------------------
# SmsCreditService — pre-paid SMS credits paid to GenesisOS via Paystack
# ---------------------------------------------------------------------------

class SmsCreditService:
    """GenesisOS-managed Paystack top-ups for school SMS credit."""

    PROVIDER = "GENESIS_MANAGED"

    @staticmethod
    def initialize_topup(school, user, amount):
        """
        Create a Paystack transaction against GenesisOS's own Paystack account.

        Returns {"authorization_url", "reference"} or raises ValueError.
        """
        secret_key = getattr(settings, "PAYSTACK_SECRET_KEY", "")
        if not secret_key:
            raise ValueError("GenesisOS Paystack is not configured for top-ups.")

        amount = Decimal(str(amount))
        if amount < Decimal("5.00"):
            raise ValueError("Minimum SMS top-up is GH₵ 5.00.")
        if amount > Decimal("5000.00"):
            raise ValueError("Maximum single top-up is GH₵ 5,000.00.")

        reference = f"SMS-{school.id}-{uuid.uuid4().hex[:12].upper()}"
        url = "https://api.paystack.co/transaction/initialize"
        headers = {"Authorization": f"Bearer {secret_key}", "Content-Type": "application/json"}
        payload = {
            "email": user.email,
            "amount": int(amount * 100),  # pesewas
            "currency": "GHS",
            "reference": reference,
            "metadata": {
                "purpose": "sms_credit_topup",
                "school_id": str(school.id),
                "school_subdomain": school.subdomain,
                "provider": SmsCreditService.PROVIDER,
            },
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=15)
            data = response.json()
        except requests.RequestException as exc:
            logger.error("[SmsTopup] Paystack initialization network error: %s", exc)
            raise ValueError("Could not reach Paystack. Please try again.") from exc

        if not data.get("status") or not data.get("data", {}).get("authorization_url"):
            logger.error("[SmsTopup] Paystack initialize failed for school %s: %s", school.id, data)
            raise ValueError("Paystack could not initialize this top-up. Please retry.")
        
        public_key = getattr(settings, "PAYSTACK_PUBLIC_KEY", "")
        return {
            "inline": True,
            "public_key": public_key,
            "email": user.email,
            "amount": int(amount * 100),
            "reference": reference,
            "authorization_url": data["data"]["authorization_url"],
            "access_code": data["data"].get("access_code"),
        }

    @staticmethod
    def verify_topup(school, reference):
        """
        Verify a completed Paystack transaction and credit the school balance.

        Only transactions whose metadata marks them as sms_credit_topup and
        whose school_id matches are credited — prevents replay/cross-credit.
        """
        secret_key = getattr(settings, "PAYSTACK_SECRET_KEY", "")
        if not secret_key:
            raise ValueError("GenesisOS Paystack is not configured for top-ups.")

        url = f"https://api.paystack.co/transaction/verify/{reference}"
        headers = {"Authorization": f"Bearer {secret_key}"}
        try:
            response = requests.get(url, headers=headers, timeout=15)
            data = response.json()
        except requests.RequestException as exc:
            raise ValueError("Could not verify the payment. Please try again.") from exc

        if not data.get("status") or data.get("data", {}).get("status") != "success":
            raise ValueError("Payment has not been completed successfully.")

        meta = data["data"].get("metadata", {}) or {}
        if meta.get("purpose") != "sms_credit_topup":
            raise ValueError("This payment is not an SMS top-up.")
        if str(meta.get("school_id")) != str(school.id):
            raise ValueError("This payment was not made for your school.")

        amount_ghs = Decimal(str(data["data"]["amount"])) / Decimal("100")
        credit = SmsCredit.get_for_school(school)
        credit.balance += amount_ghs
        credit.total_purchased += amount_ghs
        credit.save(update_fields=["balance", "total_purchased"])
        logger.info(
            "[SmsTopup] School %s credited GH₵ %s (ref %s) — new balance GH₵ %s",
            school.id, amount_ghs, reference, credit.balance,
        )
        return {
            "amount_topup": f"{amount_ghs:.2f}",
            "balance": f"{credit.balance:.2f}",
            "reference": reference,
        }