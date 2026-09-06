import logging
from email.utils import parseaddr
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from .models import LeadActivity

logger = logging.getLogger(__name__)


class LeadNotificationService:
    """
    Centralized notification dispatch service for inbound institutional leads.
    Dispatches notifications to the Global Admin (via Email and optional SMS)
    and sends an acknowledgment to the prospective school applicant.
    """

    @classmethod
    def dispatch_all(cls, lead):
        """
        Orchestrates all lead notifications safely. Network or third-party provider
        errors will be caught and logged without propagating exceptions.
        """
        try:
            cls.log_lead_activity(lead)
        except Exception as e:
            logger.error(f"[LeadNotification] Failed to log initial lead activity for {lead.school_name}: {e}")

        if getattr(settings, "NOTIFY_ADMIN_ON_NEW_LEAD_EMAIL", True):
            try:
                cls.dispatch_global_admin_email(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch admin email for {lead.school_name}: {e}")

        if getattr(settings, "NOTIFY_ADMIN_ON_NEW_LEAD_SMS", False):
            try:
                cls.dispatch_global_admin_sms(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch admin SMS for {lead.school_name}: {e}")

        if getattr(settings, "SEND_APPLICANT_LEAD_CONFIRMATION", True):
            try:
                cls.dispatch_applicant_confirmation(lead)
            except Exception as e:
                logger.error(f"[LeadNotification] Failed to dispatch applicant confirmation for {lead.school_name}: {e}")

        if getattr(settings, "SEND_APPLICANT_LEAD_SMS", True):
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
        sales_url = f"{protocol}://{parent_host}/sales/pipeline"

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

        # First check if Brevo direct API can be used
        from portal.services.messaging import BrevoMessagingService
        if getattr(settings, "BREVO_API_KEY", ""):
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
        if getattr(settings, "BREVO_API_KEY", ""):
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

