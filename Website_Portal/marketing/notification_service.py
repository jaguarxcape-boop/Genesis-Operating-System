import logging
import threading
from email.utils import parseaddr
from typing import NamedTuple

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from .models import LeadActivity

logger = logging.getLogger(__name__)


class LeadAlertRecipient(NamedTuple):
    """One person to alert about a newly captured institutional lead."""

    email: str
    label: str
    user_id: int | None
    is_superuser: bool



class LeadNotificationService:
    """
    Centralized notification dispatch service for inbound institutional leads.
    Dispatches notifications to the Global Admin (via Email and optional SMS)
    and sends an acknowledgment to the prospective school applicant.
    """

    @classmethod
    def dispatch_all(cls, lead, actor=None):
        """
        Orchestrates all lead notifications safely. Network or third-party provider
        errors will be caught and logged without propagating exceptions.

        ``actor`` is the authenticated user who created the lead, when it came
        from an authenticated surface (the in-portal Sales form) rather than the
        public landing page. It is used to exclude the creator from the team
        broadcast.
        """
        try:
            cls.notify_new_lead_team(lead, actor=actor)
        except Exception as e:
            logger.error(f"[LeadNotification] Failed to dispatch team alert for {lead.school_name}: {e}")

        try:
            cls.log_lead_activity(lead)
        except Exception as e:
            logger.error(f"[LeadNotification] Failed to log initial lead activity for {lead.school_name}: {e}")

        if getattr(settings, "NOTIFY_ADMIN_ON_NEW_LEAD_EMAIL", True):
            try:
                cls.dispatch_global_admin_email(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch admin email for {lead.school_name}: {e}")

        # All outbound SMS is opt-in. VynfySMSDispatcher issues a real HTTP POST
        # whenever VYNFY_API_KEY is configured, so this must never be reachable
        # by default (tests, CI, or a fresh deploy).
        sms_enabled = getattr(settings, "LEAD_ALERT_SMS_ENABLED", False)

        if sms_enabled and getattr(settings, "NOTIFY_ADMIN_ON_NEW_LEAD_SMS", False):
            try:
                cls.dispatch_global_admin_sms(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch admin SMS for {lead.school_name}: {e}")

        if getattr(settings, "SEND_APPLICANT_LEAD_CONFIRMATION", False):
            try:
                cls.dispatch_applicant_confirmation(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch applicant confirmation for {lead.school_name}: {e}")

        if sms_enabled and getattr(settings, "SEND_APPLICANT_LEAD_SMS", False):
            try:
                cls.dispatch_applicant_sms(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch applicant SMS for {lead.school_name}: {e}")

    @classmethod
    def log_lead_activity(cls, lead):
        """
        Records an automated audit activity under the lead's history.
        """
        ref_source = f"via Ambassador ({lead.referred_by.get_full_name() or lead.referred_by.username})" if lead.referred_by else "via Public Landing Page"
        desc = f"Inbound lead captured {ref_source}. System dispatch initiated."
        LeadActivity.objects.create(
            lead=lead,
            activity_type=LeadActivity.ActivityTypeChoices.NOTE,
            description=desc,
        )

    @classmethod
    def dispatch_global_admin_email(cls, lead):
        """
        Sends a high-fidelity transactional email to the Global Admin / Operations team
        with the school's complete profile and 1-click provisioning links.
        """
        admin_email = getattr(settings, "GLOBAL_ADMIN_EMAIL", getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org"))
        # Parse clean email address
        _, recipient_email = parseaddr(admin_email)
        if not recipient_email:
            recipient_email = "support@genesisengine.org"

        protocol = getattr(settings, "PORTAL_PROTOCOL", "https")
        parent_host = getattr(settings, "PARENT_HOST", "genesisengine.org")
        admin_url = f"{protocol}://{parent_host}/genesis-admin/marketing/institutionallead/{lead.id}/change/"
        sales_url = f"{protocol}://{parent_host}/sales/dashboard"

        level_display = lead.get_institution_level_display()
        population_display = f"{lead.approximate_population:,} students" if lead.approximate_population else "Not specified"
        source_display = lead.get_lead_source_display()
        referred_by_display = f"{lead.referred_by.get_full_name() or lead.referred_by.username} ({lead.referred_by.email})" if lead.referred_by else "None (Direct Inbound)"

        subject = f"[Genesis OS] New Lead Captured: {lead.school_name} ({lead.location})"

        text_body = (
            f"New Institutional Lead Captured on Genesis OS\n\n"
            f"School Name: {lead.school_name}\n"
            f"Level: {level_display}\n"
            f"Location: {lead.location}\n"
            f"Contact Email: {lead.admin_email}\n"
            f"Phone Number: {lead.phone_number}\n"
            f"Estimated Population: {population_display}\n"
            f"Source: {source_display}\n"
            f"Referred By: {referred_by_display}\n\n"
            f"Review & Deploy Tenant: {admin_url}\n"
            f"Sales Pipeline: {sales_url}\n"
        )

        html_body = f"""
        <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 620px; margin: 0 auto; color: #1e293b; line-height: 1.6; background: #f8fafc; padding: 24px 0;">
            <div style="background: #0f172a; padding: 32px 28px; text-align: center; border-radius: 12px 12px 0 0;">
                <div style="display: inline-block; padding: 6px 12px; background: rgba(6, 182, 212, 0.15); border: 1px solid rgba(6, 182, 212, 0.3); border-radius: 20px; margin-bottom: 12px;">
                    <span style="color: #06b6d4; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em;">Inbound Pipeline Alert</span>
                </div>
                <h1 style="color: #f8fafc; margin: 0; font-size: 24px; font-weight: 700;">New School Lead Registered</h1>
                <p style="color: #94a3b8; font-size: 14px; margin: 8px 0 0 0;">{lead.school_name} has requested onboarding on Genesis OS</p>
            </div>

            <div style="padding: 32px 28px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
                <h2 style="font-size: 16px; font-weight: 600; color: #0f172a; margin-top: 0; margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.05em;">Institutional Profile</h2>
                
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 14px;">
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b; width: 38%;">School Name</td>
                        <td style="padding: 10px 0; font-weight: 600; color: #0f172a;">{lead.school_name}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Institution Level</td>
                        <td style="padding: 10px 0; color: #0f172a;">{level_display}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Location</td>
                        <td style="padding: 10px 0; color: #0f172a;">{lead.location}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Contact Person / Email</td>
                        <td style="padding: 10px 0; color: #0284c7; font-weight: 500;"><a href="mailto:{lead.admin_email}" style="color: #0284c7; text-decoration: none;">{lead.admin_email}</a></td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Phone Number</td>
                        <td style="padding: 10px 0; color: #0f172a; font-weight: 500;">{lead.phone_number}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Estimated Population</td>
                        <td style="padding: 10px 0; color: #0f172a;">{population_display}</td>
                    </tr>
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px 0; color: #64748b;">Lead Source</td>
                        <td style="padding: 10px 0; color: #0f172a;">{source_display}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px 0; color: #64748b;">Referral Attribution</td>
                        <td style="padding: 10px 0; color: #0f172a;">{referred_by_display}</td>
                    </tr>
                </table>

                <div style="margin: 28px 0; text-align: center;">
                    <a href="{admin_url}" style="background: #06b6d4; color: #ffffff; padding: 14px 28px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block; margin-right: 12px; box-shadow: 0 4px 6px -1px rgba(6, 182, 212, 0.25);">🚀 Deploy Genesis Instance</a>
                    <a href="{sales_url}" style="background: #0f172a; color: #f8fafc; padding: 14px 24px; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px; display: inline-block; border: 1px solid #334155;">View in Pipeline</a>
                </div>

                <p style="margin: 24px 0 0 0; font-size: 12px; color: #94a3b8; text-align: center;">
                    This is an automated dispatch from the Genesis OS Inbound Lead Engine.
                </p>
            </div>
        </div>
        """

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")

        # `LEAD_ALERT_EMAIL_TRANSPORT="django"` is authoritative for the whole
        # lead-notification pipeline, so honour it here too: otherwise this
        # legacy method would keep issuing external Brevo calls even when the
        # operator (or the test suite) has explicitly asked for Django mail.
        transport = str(getattr(settings, "LEAD_ALERT_EMAIL_TRANSPORT", "brevo")).strip().lower()

        # First check if Brevo direct API can be used
        from portal.services.messaging import BrevoMessagingService
        if getattr(settings, "BREVO_API_KEY", "") and transport != "django":
            payload = {
                "sender": {"name": "Genesis OS Notifications", "email": parseaddr(from_email)[1]},
                "to": [{"email": recipient_email}],
                "subject": subject,
                "htmlContent": html_body,
                "textContent": text_body,
            }
            res = BrevoMessagingService._dispatch_payload(payload)
            if res.get("sent"):
                logger.info(f"[LeadNotification] Admin alert email dispatched via Brevo to {recipient_email}")
                return

        # Fallback to Django send_mail / EmailMultiAlternatives
        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=from_email,
            to=[recipient_email],
        )
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=False)
        logger.info(f"[LeadNotification] Admin alert email dispatched via Django mailer to {recipient_email}")

    # ------------------------------------------------------------------
    # Team broadcast on lead submission (Sales reps + platform superusers)
    # ------------------------------------------------------------------

    @classmethod
    def resolve_lead_alert_recipients(cls, actor=None):
        """Return the de-duplicated roster to alert about a newly captured lead.

        ``User.unfiltered_objects`` is mandatory here: Sales accounts are
        platform-level (``school=None``) and the tenant-aware ``User.objects``
        manager would hide them entirely.

        ``User.save()`` also forces ``role = ADMIN`` for superusers, so the
        roster must OR the role filter with ``is_superuser`` — filtering on
        ``role=SALES`` alone would silently drop every superuser.
        """

        from django.db.models import Q

        from accounts.models import User

        roles = tuple(getattr(settings, "LEAD_ALERT_ROLES", ("SALES",)))

        criteria = Q(role__in=roles)
        if getattr(settings, "LEAD_ALERT_INCLUDE_SUPERUSERS", True):
            criteria |= Q(is_superuser=True)

        queryset = (
            User.unfiltered_objects.filter(is_active=True)
            .filter(criteria)
            .order_by("pk")
        )

        actor_id = getattr(actor, "pk", None)
        actor_email = (getattr(actor, "email", None) or "").strip().lower()

        recipients = []
        seen = set()

        for user in queryset:
            email = (user.email or "").strip().lower()
            if not email or email in seen:
                continue
            if actor_id is not None and user.pk == actor_id:
                continue
            if actor_email and email == actor_email:
                continue
            seen.add(email)
            recipients.append(
                LeadAlertRecipient(
                    email=email,
                    label=f"{user.get_full_name() or user.username} <{email}>",
                    user_id=user.pk,
                    is_superuser=bool(user.is_superuser),
                )
            )

        return recipients

    @classmethod
    def _render_team_alert(cls, lead, recipient, actor_label="System"):
        """Build ``(subject, text_body, html_body)`` for one alert recipient.

        Rendered per recipient because superusers additionally receive a deep
        link into the Django-admin provisioning view.
        """

        protocol = getattr(settings, "PORTAL_PROTOCOL", "https")
        parent_host = getattr(settings, "PARENT_HOST", "genesisengine.org")
        pipeline_url = f"{protocol}://{parent_host}/sales/dashboard"
        admin_url = (
            f"{protocol}://{parent_host}/genesis-admin/marketing/"
            f"institutionallead/{lead.id}/change/"
        )

        level_display = lead.get_institution_level_display()
        source_display = lead.get_lead_source_display()
        if lead.referred_by:
            referred_by_display = (
                f"{lead.referred_by.get_full_name() or lead.referred_by.username}"
                f" ({lead.referred_by.email})"
            )
        else:
            referred_by_display = "None (Direct Inbound)"
        population_display = (
            f"{lead.approximate_population:,} students"
            if lead.approximate_population
            else "Not specified"
        )

        subject = f"[Genesis OS] New Lead: {lead.school_name} ({lead.location})"

        text_body = (
            f"A new institutional lead has been submitted to Genesis OS.\n\n"
            f"School: {lead.school_name}\n"
            f"Level: {level_display}\n"
            f"Location: {lead.location}\n"
            f"Contact: {lead.admin_email} / {lead.phone_number}\n"
            f"Estimated population: {population_display}\n"
            f"Source: {source_display}\n"
            f"Referred by: {referred_by_display}\n"
            f"Captured by: {actor_label}\n\n"
            f"Review the pipeline: {pipeline_url}\n"
        )
        if recipient.is_superuser:
            text_body += f"Provision this tenant: {admin_url}\n"

        admin_button = ""
        if recipient.is_superuser:
            admin_button = (
                f'<a href="{admin_url}" style="background:#0f172a;color:#f8fafc;'
                f"padding:12px 20px;text-decoration:none;border-radius:8px;"
                f"font-weight:600;font-size:13px;display:inline-block;"
                f'border:1px solid #334155;margin-left:8px;">Open in Admin</a>'
            )

        html_body = f"""
        <div style="font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#f8fafc;padding:24px 0;color:#1e293b;line-height:1.6;">
            <div style="background:#0f172a;padding:28px;text-align:center;border-radius:12px 12px 0 0;">
                <span style="color:#06b6d4;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;">Inbound Pipeline Alert</span>
                <h1 style="color:#f8fafc;margin:10px 0 0 0;font-size:22px;font-weight:700;">New School Lead Registered</h1>
                <p style="color:#94a3b8;font-size:13px;margin:8px 0 0 0;">{lead.school_name} has requested onboarding on Genesis OS</p>
            </div>
            <div style="padding:28px;background:#ffffff;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 12px 12px;">
                <table style="width:100%;border-collapse:collapse;font-size:14px;">
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;width:40%;">School</td><td style="padding:9px 0;font-weight:600;color:#0f172a;">{lead.school_name}</td></tr>
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;">Level</td><td style="padding:9px 0;color:#0f172a;">{level_display}</td></tr>
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;">Location</td><td style="padding:9px 0;color:#0f172a;">{lead.location}</td></tr>
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;">Contact</td><td style="padding:9px 0;color:#0f172a;">{lead.admin_email} / {lead.phone_number}</td></tr>
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;">Population</td><td style="padding:9px 0;color:#0f172a;">{population_display}</td></tr>
                    <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:9px 0;color:#64748b;">Source</td><td style="padding:9px 0;color:#0f172a;">{source_display}</td></tr>
                    <tr><td style="padding:9px 0;color:#64748b;">Referred by</td><td style="padding:9px 0;color:#0f172a;">{referred_by_display}</td></tr>
                </table>
                <div style="margin:26px 0 8px 0;text-align:center;">
                    <a href="{pipeline_url}" style="background:#06b6d4;color:#ffffff;padding:12px 22px;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;display:inline-block;">Open Sales Pipeline</a>{admin_button}
                </div>
                <p style="margin:22px 0 0 0;font-size:12px;color:#94a3b8;text-align:center;">Automated dispatch from the Genesis OS Inbound Lead Engine.</p>
            </div>
        </div>
        """

        return subject, text_body, html_body

    @classmethod
    def _send_via_brevo(cls, recipient, subject, text_body, html_body):
        """Send one message through the direct Brevo transactional API."""

        if not getattr(settings, "BREVO_API_KEY", ""):
            return False

        from portal.services.messaging import BrevoMessagingService

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")
        payload = {
            "sender": {
                "name": "Genesis OS Notifications",
                "email": parseaddr(from_email)[1],
            },
            "to": [{"email": recipient.email}],
            "subject": subject,
            "htmlContent": html_body,
            "textContent": text_body,
        }

        try:
            return bool(BrevoMessagingService._dispatch_payload(payload).get("sent"))
        except Exception as exc:  # _dispatch_payload already swallows; be defensive
            logger.error(
                "[LeadNotification] Brevo dispatch raised for %s: %s", recipient.email, exc
            )
            return False

    @classmethod
    def _send_via_django_mail(
        cls, recipient, subject, text_body, html_body, connection=None
    ):
        """Django mailer path — also the Anymail→Brevo transport in production."""

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")
        try:
            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_body,
                from_email=from_email,
                to=[recipient.email],
                connection=connection,
            )
            msg.attach_alternative(html_body, "text/html")
            msg.send(fail_silently=False)
            return True
        except Exception as exc:
            logger.error(
                "[LeadNotification] Django mailer failed for %s: %s", recipient.email, exc
            )
            return False

    @classmethod
    def _dispatch_async(cls, callback):
        """Run ``callback`` on a daemon thread, or inline when disabled.

        ``LEAD_NOTIFICATIONS_ASYNC=False`` makes the send happen on the calling
        thread — that is what the test suite relies on for deterministic
        assertions against ``mail.outbox``.
        """

        if not getattr(settings, "LEAD_NOTIFICATIONS_ASYNC", True):
            callback()
            return

        def _runner():
            try:
                callback()
            except Exception:
                logger.exception("[LeadNotification] Background team alert failed")
            finally:
                try:
                    from django.db import connection as db_connection

                    db_connection.close()
                except Exception:
                    pass

        threading.Thread(
            target=_runner,
            name="genesis-lead-alert",
            daemon=True,
        ).start()

    @classmethod
    def _send_individual_emails(cls, items):
        """Send ``items`` — an iterable of ``(recipient, subject, text, html)``.

        One message per recipient (never a shared ``To``/``Cc``) so recipients
        cannot see each other's addresses. Brevo is preferred; any recipient
        whose Brevo send does not report success falls back to the Django
        mailer, so an alert is never silently dropped. A single Django
        connection is reused for all fallback sends.
        """

        transport = str(
            getattr(settings, "LEAD_ALERT_EMAIL_TRANSPORT", "brevo")
        ).strip().lower()
        prefer_brevo = transport != "django"

        attempted = 0
        fallback_connection = None

        try:
            for recipient, subject, text_body, html_body in items:
                attempted += 1

                if prefer_brevo and cls._send_via_brevo(
                    recipient, subject, text_body, html_body
                ):
                    logger.info(
                        "[LeadNotification] Team alert sent via Brevo to %s",
                        recipient.email,
                    )
                    continue

                if fallback_connection is None:
                    fallback_connection = get_connection()

                if cls._send_via_django_mail(
                    recipient,
                    subject,
                    text_body,
                    html_body,
                    connection=fallback_connection,
                ):
                    logger.info(
                        "[LeadNotification] Team alert sent via Django mailer to %s",
                        recipient.email,
                    )
                else:
                    logger.error(
                        "[LeadNotification] Team alert delivery failed for %s",
                        recipient.email,
                    )
        finally:
            if fallback_connection is not None:
                try:
                    fallback_connection.close()
                except Exception:
                    pass

        return attempted

    @classmethod
    def notify_new_lead_team(cls, lead, actor=None, source_label=None):
        """Email every Sales rep and superuser about a newly captured lead.

        Returns the number of recipients targeted (``0`` when the broadcast is
        disabled or the roster is empty). Never raises — dispatch is best-effort
        so a mail outage can never break lead capture.
        """

        if not getattr(settings, "NOTIFY_TEAM_ON_NEW_LEAD_EMAIL", True):
            return 0

        try:
            recipients = cls.resolve_lead_alert_recipients(actor=actor)
        except Exception as exc:
            logger.error("[LeadNotification] Failed to resolve team roster: %s", exc)
            return 0

        if not recipients:
            logger.warning(
                "[LeadNotification] No Sales/superuser recipient with an email address; "
                "team alert skipped for lead %s",
                lead.pk,
            )
            return 0

        actor_label = source_label or "System"
        if not source_label and actor is not None and getattr(actor, "pk", None):
            actor_label = (
                actor.get_full_name() or getattr(actor, "username", "") or "System"
            )

        try:
            items = [
                (
                    recipient,
                    *cls._render_team_alert(lead, recipient, actor_label=actor_label),
                )
                for recipient in recipients
            ]
            cls._dispatch_async(lambda: cls._send_individual_emails(items))
        except Exception as exc:
            logger.error(
                "[LeadNotification] Failed to queue team alert for lead %s: %s",
                lead.pk,
                exc,
            )
            return 0

        return len(recipients)

    @classmethod
    def notify_lead_assigned(cls, lead, actor=None):
        """
        Emails the newly-assigned Sales representative about a lead.

        Gated by ``NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED``. Best-effort: transport or
        provider failures are logged and swallowed so that an assignment is never
        blocked by a mail outage.
        """
        if not getattr(settings, "NOTIFY_ASSIGNEE_ON_LEAD_ASSIGNED", True):
            return

        owner = getattr(lead, "assigned_to", None)
        if owner is None or not getattr(owner, "email", None):
            return

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")
        assigner = "the platform"
        if actor is not None and getattr(actor, "pk", None):
            assigner = actor.get_full_name() or actor.username

        subject = f"[Genesis OS] Lead assigned: {lead.school_name}"
        text_body = (
            f"You have been assigned a new institutional lead.\n\n"
            f"School: {lead.school_name}\n"
            f"Level: {lead.get_institution_level_display()}\n"
            f"Location: {lead.location}\n"
            f"Contact: {lead.admin_email} / {lead.phone_number}\n"
            f"Status: {lead.get_status_display()}\n"
            f"Priority: {lead.get_priority_display()}\n"
            f"Assigned by: {assigner}\n"
        )

        try:
            msg = EmailMultiAlternatives(
                subject=subject,
                body=text_body,
                from_email=from_email,
                to=[owner.email],
            )
            msg.send(fail_silently=False)
            logger.info(
                "[LeadNotification] Assignment email sent to %s for lead %s",
                owner.email,
                lead.pk,
            )
        except Exception as exc:
            logger.error(
                "[LeadNotification] Failed to send assignment email for lead %s: %s",
                lead.pk,
                exc,
            )

    @classmethod
    def dispatch_global_admin_sms(cls, lead):
        """
        Sends an instant SMS alert to the Global Admin phone number via Vynfy.
        """
        admin_phone = getattr(settings, "GLOBAL_ADMIN_PHONE", "")
        if not admin_phone:
            return

        from accounts.otp_dispatchers import get_sms_dispatcher
        dispatcher = get_sms_dispatcher()
        sender_id = getattr(settings, "VYNFY_SENDER_ID", "GenesisOs")

        message = (
            f"[Genesis OS Alert] New School Lead: {lead.school_name} ({lead.location}). "
            f"Phone: {lead.phone_number}. Level: {lead.get_institution_level_display()}. "
            f"Login to review."
        )

        try:
            dispatcher.send_message(
                phone_number=admin_phone,
                message=message,
                sender_id=sender_id,
                metadata={"type": "admin_lead_alert", "lead_id": lead.id}
            )
            logger.info(f"[LeadNotification] Admin SMS alert sent to {admin_phone} for {lead.school_name}")
        except Exception as e:
            logger.error(f"[LeadNotification] Failed to send admin SMS to {admin_phone}: {e}")

    @classmethod
    def dispatch_applicant_confirmation(cls, lead):
        """
        Sends an immediate acknowledgment email to the school representative
        confirming that their application was successfully received.
        """
        if not lead.admin_email:
            return

        from_email = getattr(settings, "DEFAULT_FROM_EMAIL", "support@genesisengine.org")
        subject = f"Registration Received: {lead.school_name} on Genesis OS"

        text_body = (
            f"Hello,\n\n"
            f"Thank you for registering {lead.school_name} on Genesis OS.\n\n"
            f"We have received your details and our deployment team is reviewing your application. "
            f"We typically provision institutional environments within 24 hours.\n\n"
            f"If you have any urgent questions or require a live demonstration, feel free to reply directly to this email.\n\n"
            f"Best regards,\n"
            f"The Genesis OS Team\n"
            f"https://genesisengine.org"
        )

        html_body = f"""
        <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
            <div style="background: #0f172a; padding: 32px 24px; text-align: center;">
                <h1 style="color: #06b6d4; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em;">GENESIS OS</h1>
                <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0; text-transform: uppercase; letter-spacing: 0.08em;">Institutional Registration Acknowledgment</p>
            </div>
            <div style="padding: 32px 28px;">
                <h2 style="font-size: 18px; color: #0f172a; margin-top: 0;">Hello from the Genesis OS Team,</h2>
                <p>Thank you for submitting <strong>{lead.school_name}</strong> for deployment on the Genesis OS School Management Platform.</p>
                
                <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 18px 20px; margin: 24px 0;">
                    <p style="margin: 0; color: #166534; font-size: 14px; font-weight: 500;">
                        ✅ Your application has been logged into our deployment queue.
                    </p>
                    <p style="margin: 6px 0 0 0; color: #15803d; font-size: 13px;">
                        Our engineering and onboarding specialists are reviewing your institution's configuration. You will receive an official activation email with your secure portal access keys once provisioning is approved.
                    </p>
                </div>

                <p style="font-size: 14px; color: #64748b;">
                    If you have questions about onboarding schedules, GES/NaCCA curriculum configurations, or staff training, simply reply directly to this email.
                </p>

                <p style="margin-top: 32px; font-size: 14px; color: #334155;">
                    Best regards,<br>
                    <strong>The Genesis OS Deployment Team</strong><br>
                    <a href="https://genesisengine.org" style="color: #06b6d4; text-decoration: none;">genesisengine.org</a>
                </p>
            </div>
        </div>
        """

        from portal.services.messaging import BrevoMessagingService
        if getattr(settings, "BREVO_API_KEY", "") and str(
            getattr(settings, "LEAD_ALERT_EMAIL_TRANSPORT", "brevo")
        ).strip().lower() != "django":
            payload = {
                "sender": {"name": "Genesis OS Team", "email": parseaddr(from_email)[1]},
                "to": [{"email": lead.admin_email}],
                "subject": subject,
                "htmlContent": html_body,
                "textContent": text_body,
            }
            res = BrevoMessagingService._dispatch_payload(payload)
            if res.get("sent"):
                logger.info(f"[LeadNotification] Applicant confirmation email sent via Brevo to {lead.admin_email}")
                return

        msg = EmailMultiAlternatives(
            subject=subject,
            body=text_body,
            from_email=from_email,
            to=[lead.admin_email],
        )
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=False)
        logger.info(f"[LeadNotification] Applicant confirmation email sent via Django mailer to {lead.admin_email}")

    @classmethod
    def dispatch_applicant_sms(cls, lead):
        """
        Sends an immediate SMS acknowledgment to the school representative.
        """
        if not lead.phone_number:
            return

        from accounts.otp_dispatchers import get_sms_dispatcher
        dispatcher = get_sms_dispatcher()
        sender_id = getattr(settings, "VYNFY_SENDER_ID", "GenesisOs")

        message = (
            f"Hello from Genesis OS! We have received the registration for {lead.school_name}. "
            f"Our deployment team will review and provision your environment shortly."
        )

        try:
            dispatcher.send_message(
                phone_number=lead.phone_number,
                message=message,
                sender_id=sender_id,
                metadata={"type": "applicant_lead_confirmation_sms", "lead_id": lead.id}
            )
            logger.info(f"[LeadNotification] Applicant SMS confirmation sent to {lead.phone_number} for {lead.school_name}")
        except Exception as e:
            logger.error(f"[LeadNotification] Failed to send applicant SMS to {lead.phone_number}: {e}")

