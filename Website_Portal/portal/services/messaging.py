import logging
from email.utils import parseaddr

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


class BrevoMessagingService:
    """
    Service layer for interacting with Brevo's transactional email API.
    """

    API_URL = "https://api.brevo.com/v3/smtp/email"

    @classmethod
    def _dispatch_payload(cls, payload):
        """Send a transactional email payload to Brevo and return a structured result."""
        if not settings.BREVO_API_KEY:
            error = "BREVO_API_KEY is not configured."
            logger.error(f"[Messaging] {error}")
            return {"sent": False, "error": error}

        headers = {
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": settings.BREVO_API_KEY,
        }

        try:
            # One bounded call: on a short-timeout worker a 30s stall here can
            # outlive the worker on its own. 15s matches the Paystack bound.
            response = requests.post(cls.API_URL, json=payload, headers=headers, timeout=15)
            response.raise_for_status()
            logger.info("[Messaging] Email sent successfully via Brevo.")
            return {"sent": True, "error": None}
        except requests.HTTPError as exc:
            status_code = exc.response.status_code if exc.response is not None else "unknown"
            response_text = ""
            if exc.response is not None:
                response_text = (exc.response.text or "").strip()
            error = f"Brevo API rejected the email request ({status_code})."
            if response_text:
                error = f"{error} {response_text[:250]}"
            logger.error(f"[Messaging] {error}")
            return {"sent": False, "error": error}
        except Exception as exc:
            error = f"Failed to send email via Brevo: {str(exc)}"
            logger.error(f"[Messaging] {error}")
            return {"sent": False, "error": error}

    @classmethod
    def _send_request(cls, payload):
        """Backward-compatible boolean wrapper for older callers."""
        return cls._dispatch_payload(payload)["sent"]

    @classmethod
    def send_institutional_welcome(cls, recipient_email, school_name, admin_handle, password, subdomain):
        """
        Sends a high-fidelity welcome email to a new school administrator.
        """
        protocol = settings.PORTAL_PROTOCOL
        parent_host = settings.PARENT_HOST
        local_dev = settings.LOCAL_DEV_URL
        
        domain = f"{subdomain}.{parent_host}" if not settings.DEBUG else f"{subdomain}.{local_dev}"
        portal_url = f"{protocol}://{domain}/login"

        html_content = f"""
        <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
            <div style="background: #0f172a; padding: 40px; text-align: center; border-radius: 12px 12px 0 0;">
                <h1 style="color: #06b6d4; margin: 0; font-size: 28px; letter-spacing: -0.05em;">GENESIS OS</h1>
                <p style="color: #94a3b8; font-size: 14px; margin-top: 10px; text-transform: uppercase; letter-spacing: 0.1em;">Institutional Genesis Initiated</p>
            </div>

            <div style="padding: 40px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
                <h2 style="font-size: 20px; margin-bottom: 20px;">Welcome to the Digital Spine of Education,</h2>
                <p>An institutional tenant for <strong>{school_name}</strong> has been successfully provisioned on the GenesisOs.</p>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 25px; border-radius: 8px; margin: 30px 0;">
                    <h3 style="font-size: 14px; color: #64748b; margin-top: 0; text-transform: uppercase;">Your Access Keys:</h3>
                    <p style="margin: 10px 0;"><strong>Username:</strong> <code style="color: #0891b2;">admin</code></p>
                    <p style="margin: 10px 0;"><strong>Temporary Password:</strong> <code style="color: #0891b2;">{password}</code></p>
                    <p style="margin: 20px 0 0 0; font-size: 12px; color: #94a3b8; font-style: italic;">Note: Your full Identity Handle is <strong>{admin_handle}</strong>. You can use either to sign in.</p>
                </div>
                <p>Your credentials cannot be retrieved because it is encrypted in the system and cannot be decrypted by anyone, including the developers.</p>
                <p>Please keep your credentials safe.</p>
                <div style="text-align: center; margin-top: 40px;">
                    <a href="{portal_url}" style="background: #06b6d4; color: white; padding: 16px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Launch Institutional Portal</a>
                </div>

                <p style="margin-top: 40px; font-size: 13px; color: #64748b;">
                    If you did not request this deployment, please ignore this email or contact support.
                    <br><br>
                    The GenesisOs Team
                </p>
            </div>

            <div style="padding: 20px; text-align: center; font-size: 12px; color: #94a3b8;">
                &copy; 2026 GenesisOs Platform. High-Fidelity School Management.
            </div>
        </div>
        """

        payload = {
            "sender": {"name": "GenesisOs Support", "email": parseaddr(settings.DEFAULT_FROM_EMAIL)[1]},
            "to": [{"email": recipient_email}],
            "subject": f"Institutional Access Granted: {school_name}",
            "htmlContent": html_content,
        }

        return cls._send_request(payload)

    @classmethod
    def send_student_credentials(cls, user, password):
        """
        Sends student/parent credentials via Brevo and returns a structured delivery result.
        """
        school = getattr(user, "school", None)
        protocol = settings.PORTAL_PROTOCOL
        host = settings.LOCAL_DEV_URL if settings.DEBUG else settings.PARENT_HOST
        
        login_url = f"{protocol}://portal.{host}"
        if school and getattr(school, "subdomain", None):
            login_url = f"{protocol}://{school.subdomain}.{host}"

        school_name = getattr(school, "name", "Your Institution")
        username_handle = getattr(user, "username_handle", "") or user.username
        first_name = user.first_name or "Student"

        html_content = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
            <div style="padding: 32px; background: linear-gradient(135deg, #06b6d4 0%, #0891b2 100%); border-radius: 18px 18px 0 0; text-align: center;">
                <h1 style="margin: 0; color: #f8fafc; font-size: 28px;">{school_name}</h1>
                <p style="margin: 10px 0 0; color: #cffafe; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase;">Student Portal Access</p>
            </div>
            <div style="padding: 40px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 18px 18px;">
                <p style="margin-top: 0; font-size: 16px;">Hello <strong>{first_name}</strong>,</p>
                <p>Your student account for the <strong>{school_name}</strong> digital portal is now active.</p>
                
                <div style="margin: 32px 0; padding: 25px; border-radius: 14px; background: #f0f9ff; border: 1px solid #bae6fd;">
                    <h3 style="margin: 0 0 15px; font-size: 14px; color: #0369a1; text-transform: uppercase;">Portal Access Keys:</h3>
                    <p style="margin: 0 0 10px;"><strong>Username:</strong> <code style="font-size: 15px; color: #0284c7; background: #e0f2fe; padding: 2px 6px; border-radius: 4px;">{username_handle}</code></p>
                    <p style="margin: 0 0 10px;"><strong>Temporary Password:</strong> <code style="font-size: 15px; color: #0284c7; background: #e0f2fe; padding: 2px 6px; border-radius: 4px;">{password}</code></p>
                </div>

                <div style="text-align: center; margin: 35px 0;">
                    <a href="{login_url}" style="background: #06b6d4; color: white; padding: 16px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(6, 182, 212, 0.2);">Login to Student Portal</a>
                </div>

                <p style="font-size: 14px; color: #64748b;">
                    Once you log in, you will be able to check your grades, attendance, and academic reports. 
                    Please ensure you change your temporary password after your first login.
                </p>
                
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;">
                <p style="margin-bottom: 0; font-size: 13px; color: #94a3b8;">
                    Regards,<br>
                    <strong>Institutional Administration</strong><br>
                    {school_name}
                </p>
            </div>
            <div style="padding: 20px; text-align: center; font-size: 11px; color: #94a3b8;">
                &copy; 2026 GenesisOs. Automated Institutional Dispatch.
            </div>
        </div>
        """

        payload = {
            "sender": {"name": f"{school_name} Administration", "email": parseaddr(settings.DEFAULT_FROM_EMAIL)[1]},
            "to": [{"email": user.email}],
            "subject": f"Welcome to {school_name}: Your Student Portal Access",
            "htmlContent": html_content,
            "textContent": f"Hello {first_name}, your student account is ready. Username: {username_handle}, Password: {password}. Login at {login_url}",
        }

        return cls._dispatch_payload(payload)

    @classmethod
    def send_staff_credentials(cls, user, password):
        """
        Sends teacher/staff credentials via Brevo and returns a structured delivery result.
        """
        school = getattr(user, "school", None)
        protocol = settings.PORTAL_PROTOCOL
        host = settings.LOCAL_DEV_URL if settings.DEBUG else settings.PARENT_HOST
        
        login_url = f"{protocol}://portal.{host}"
        if school and getattr(school, "subdomain", None):
            login_url = f"{protocol}://{school.subdomain}.{host}"

        school_name = getattr(school, "name", "Your Institution")
        username_handle = getattr(user, "username_handle", "") or user.username
        first_name = user.first_name or "Colleague"

        text_content = (
            f"Hello {first_name},\n\n"
            f"Welcome to {school_name}.\n\n"
            f"Your access credentials:\n"
            f"Username: {username_handle}\n"
            f"Temporary Password: {password}\n"
            f"Login URL: {login_url}\n\n"
            "Please sign in immediately and change your password.\n"
        )

        html_content = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
            <div style="padding: 32px; background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); border-radius: 18px 18px 0 0; text-align: center;">
                <h1 style="margin: 0; color: #f8fafc; font-size: 28px;">{school_name}</h1>
                <p style="margin: 10px 0 0; color: #cbd5e1; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase;">Staff Access Credentials</p>
            </div>
            <div style="padding: 32px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 18px 18px;">
                <p style="margin-top: 0;">Hello <strong>{first_name}</strong>,</p>
                <p>Your teacher account for <strong>{school_name}</strong> is ready.</p>
                <div style="margin: 24px 0; padding: 20px; border-radius: 14px; background: #f8fafc; border: 1px solid #cbd5e1;">
                    <p style="margin: 0 0 10px;"><strong>Username:</strong> <code style="font-size: 14px; color: #1d4ed8;">{username_handle}</code></p>
                    <p style="margin: 0 0 10px;"><strong>Temporary Password:</strong> <code style="font-size: 14px; color: #1d4ed8;">{password}</code></p>
                    <p style="margin: 0;"><strong>Login URL:</strong> <a href="{login_url}" style="color: #0f766e;">{login_url}</a></p>
                </div>
                <p>Please sign in immediately and change your password to a private one only you know.</p>
                <p style="margin-bottom: 0;">Regards,<br><strong>{school_name} Administration</strong></p>
            </div>
        </div>
        """

        payload = {
            "sender": {"name": f"{school_name} Administration", "email": parseaddr(settings.DEFAULT_FROM_EMAIL)[1]},
            "to": [{"email": user.email}],
            "subject": f"{school_name}: Your Staff Portal Credentials",
            "htmlContent": html_content,
            "textContent": text_content,
        }

        return cls._dispatch_payload(payload)

    @classmethod
    def send_payment_receipt(cls, payment, profile):
        """
        Sends a payment receipt to the guardian's email.
        """
        if not profile.guardian_email:
            return {"sent": False, "error": "No guardian email found."}
            
        school = payment.school
        school_name = getattr(school, "name", "Your Institution")
        student_name = profile.user.get_full_name() if profile.user else "Student"
        
        amount_str = f"GHS {payment.amount:,.2f}"
        date_str = payment.payment_date.strftime("%B %d, %Y")
        
        allocations = payment.allocations.select_related('charge__fee_category').all()
        allocations_text = ""
        allocations_html = ""
        
        if allocations:
            allocations_text = "\nFees Paid:\n"
            for alloc in allocations:
                fee_name = alloc.charge.fee_category.name if alloc.charge and alloc.charge.fee_category else "General Payment"
                allocations_text += f"- {fee_name}: GHS {alloc.amount_allocated:,.2f}\n"
                allocations_html += f"""
                <tr>
                    <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">{fee_name}:</td>
                    <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right; color: #0f172a;">GHS {alloc.amount_allocated:,.2f}</td>
                </tr>
                """
        
        text_content = (
            f"Hello,\n\n"
            f"Thank you for your payment to {school_name}.\n\n"
            f"Receipt Number: {payment.receipt_number}\n"
            f"Student: {student_name}\n"
            f"Amount Paid: {amount_str}\n"
            f"Date: {date_str}\n"
            f"{allocations_text}\n"
            f"Regards,\n{school_name} Administration"
        )

        html_content = f"""
        <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 640px; margin: 0 auto; color: #0f172a; line-height: 1.6;">
            <div style="padding: 32px; background: linear-gradient(135deg, #059669 0%, #047857 100%); border-radius: 18px 18px 0 0; text-align: center;">
                <h1 style="margin: 0; color: #f8fafc; font-size: 28px;">{school_name}</h1>
                <p style="margin: 10px 0 0; color: #d1fae5; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase;">Payment Receipt</p>
            </div>
            <div style="padding: 32px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 18px 18px;">
                <p style="margin-top: 0; font-size: 16px;">Hello,</p>
                <p>We have successfully received your payment. Thank you!</p>
                
                <div style="margin: 24px 0; padding: 20px; border-radius: 14px; background: #f8fafc; border: 1px solid #cbd5e1;">
                    <p style="margin: 0 0 10px; font-size: 14px; color: #475569; text-transform: uppercase;">Transaction Details:</p>
                    <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                        <tr>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Receipt Number:</td>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0f172a;">{payment.receipt_number}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Student:</td>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0f172a;">{student_name}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; color: #64748b;">Date:</td>
                            <td style="padding: 8px 0; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0f172a;">{date_str}</td>
                        </tr>
                        {allocations_html}
                        <tr>
                            <td style="padding: 16px 0 8px 0; color: #64748b; font-size: 16px;">Total Amount:</td>
                            <td style="padding: 16px 0 8px 0; text-align: right; font-size: 18px; font-weight: bold; color: #059669;">{amount_str}</td>
                        </tr>
                    </table>
                </div>
                
                <p style="margin-bottom: 0; font-size: 14px; color: #64748b;">
                    Regards,<br>
                    <strong>{school_name} Finance Team</strong>
                </p>
            </div>
        </div>
        """

        payload = {
            "sender": {"name": f"{school_name} Finance", "email": parseaddr(settings.DEFAULT_FROM_EMAIL)[1]},
            "to": [{"email": profile.guardian_email}],
            "subject": f"Payment Receipt - {school_name}",
            "htmlContent": html_content,
            "textContent": text_content,
        }

        return cls._dispatch_payload(payload)

    @classmethod
    def send_ambassador_welcome(cls, user, password):
        """
        Sends a welcome email to an ambassador when they pass verification,
        including their auto-generated access credentials.
        """
        first_name = user.first_name or "Partner"
        protocol = settings.PORTAL_PROTOCOL
        host = settings.LOCAL_DEV_URL if settings.DEBUG else settings.PARENT_HOST
        login_url = f"{protocol}://{host}/login"
        username_handle = user.username_handle or user.email
        
        html_content = f"""
        <div style="font-family: 'Inter', sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
            <div style="background: #0f172a; padding: 40px; text-align: center; border-radius: 12px 12px 0 0;">
                <h1 style="color: #06b6d4; margin: 0; font-size: 28px; letter-spacing: -0.05em;">GENESIS OS</h1>
                <p style="color: #94a3b8; font-size: 14px; margin-top: 10px; text-transform: uppercase; letter-spacing: 0.1em;">Ambassador Program</p>
            </div>

            <div style="padding: 40px; background: #ffffff; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 12px 12px;">
                <h2 style="font-size: 20px; margin-bottom: 20px;">Welcome to the Team, {first_name}!</h2>
                <p>Congratulations! Your ambassador application has been verified and approved.</p>
                <p>Your next step is to log into your dashboard to complete a quick onboarding module and access your unique referral link.</p>
                
                <div style="margin: 32px 0; padding: 25px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0;">
                    <h3 style="margin: 0 0 15px; font-size: 14px; color: #64748b; text-transform: uppercase;">Your Access Keys:</h3>
                    <p style="margin: 0 0 10px;"><strong>Username:</strong> <code style="font-size: 15px; color: #0f172a; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">{username_handle}</code></p>
                    <p style="margin: 0 0 10px;"><strong>Temporary Password:</strong> <code style="font-size: 15px; color: #0f172a; background: #e2e8f0; padding: 2px 6px; border-radius: 4px;">{password}</code></p>
                </div>
                
                <div style="text-align: center; margin-top: 40px;">
                    <a href="{login_url}" style="background: #06b6d4; color: white; padding: 16px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Login to Dashboard</a>
                </div>

                <p style="margin-top: 40px; font-size: 13px; color: #64748b;">
                    We are thrilled to have you on board! Please change your password after your first login.
                    <br><br>
                    The GenesisOs Team
                </p>
            </div>

            <div style="padding: 20px; text-align: center; font-size: 12px; color: #94a3b8;">
                &copy; 2026 GenesisOs Platform.
            </div>
        </div>
        """

        text_content = (
            f"Hello {first_name},\n\n"
            f"Congratulations! Your ambassador application has been verified and approved.\n\n"
            f"Your Access Keys:\n"
            f"Username: {username_handle}\n"
            f"Temporary Password: {password}\n\n"
            f"Please log in at {login_url} to complete your onboarding and access your referral link.\n\n"
            f"The GenesisOs Team"
        )

        payload = {
            "sender": {"name": "GenesisOs Ambassador Program", "email": parseaddr(settings.DEFAULT_FROM_EMAIL)[1]},
            "to": [{"email": user.email}],
            "subject": "You're Approved! Welcome to the Genesis OS Ambassador Program",
            "htmlContent": html_content,
            "textContent": text_content,
        }

        return cls._dispatch_payload(payload)
