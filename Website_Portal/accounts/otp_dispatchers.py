import logging
from django.conf import settings
import requests

logger = logging.getLogger('django')

class BaseOTPDispatcher:
    def send(self, phone_number, code, user=None):
        raise NotImplementedError("Subclasses must implement the send method.")


class VynfySMSDispatcher(BaseOTPDispatcher):
    """
    Primary SMS Dispatcher for Genesis OS backed by Vynfy (https://sms.vynfy.com).
    Supports single SMS, native bulk dispatching, task delivery tracking, and live balance checks.
    """
    BASE_URL = "https://sms.vynfy.com"

    def __init__(self, api_key=None, sender_id=None):
        self.api_key = api_key or getattr(settings, 'VYNFY_API_KEY', '')
        self.sender_id = (sender_id or getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs'))[:11]
        self.is_sandbox = getattr(settings, 'VYNFY_SANDBOX', False)

    def _get_send_url(self):
        if self.is_sandbox:
            return f"{self.BASE_URL}/smssandbox/v1/send"
        return f"{self.BASE_URL}/api/v1/send"

    def _get_headers(self):
        return {
            "X-API-Key": self.api_key,
            "Content-Type": "application/json"
        }

    def _clean_phone_number(self, phone_number):
        if not phone_number:
            return ""
        phone = str(phone_number).strip().replace(" ", "").replace("-", "")
        if phone.startswith("+"):
            phone = phone[1:]
        # Normalize Ghanaian mobile numbers starting with '0' (e.g. 0500709994) to 233500709994
        if phone.startswith("0") and len(phone) == 10:
            phone = "233" + phone[1:]
        return phone

    def send(self, phone_number, code, user=None):
        """
        Sends an authentication 2FA/login OTP via Vynfy.
        """
        # Sender ID preference: System-configured Vynfy sender ID -> GenesisOs
        sender_id = getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs')
        message = f"[Genesis OS] Your verification code is: {code}. Valid for 5 minutes. Do not share this with anyone."
        return self.send_message(phone_number, message, sender_id=sender_id)

    def send_message(self, phone_number, message, sender_id=None, metadata=None):
        """
        Sends a single SMS message via Vynfy.
        Returns the task_id string on success.
        """
        cleaned_phone = self._clean_phone_number(phone_number)
        return self.send_bulk([cleaned_phone], message, sender_id=sender_id, metadata=metadata)

    def send_bulk(self, phone_numbers, message, sender_id=None, metadata=None):
        """
        Sends SMS to multiple recipients in a single HTTP request using Vynfy's recipients list API.
        Returns the task_id string on success.
        """
        if isinstance(phone_numbers, str):
            phone_numbers = [phone_numbers]
            
        recipients = [self._clean_phone_number(p) for p in phone_numbers if self._clean_phone_number(p)]
        if not recipients:
            raise ValueError("No valid recipient phone numbers provided.")

        effective_sender = (sender_id or self.sender_id or "GenesisOs")[:11]

        # 1. Mock Dispatch in local/dev environments
        if getattr(settings, 'MOCK_SMS', False):
            logger.info("--- MOCK SMS DISPATCH (Vynfy) ---")
            logger.info(f"Sender: {effective_sender}")
            logger.info(f"Recipients ({len(recipients)}): {recipients[:5]}{'...' if len(recipients) > 5 else ''}")
            logger.info(f"Message: {message}")
            logger.info("---------------------------------")
            import uuid
            return f"mock-vynfy-{uuid.uuid4().hex[:12]}"

        # 2. Check for missing credentials in production
        if not self.api_key:
            logger.error("Vynfy API key (VYNFY_API_KEY) is not configured.")
            raise Exception("SMS service credentials are not configured. Please contact system administrator.")

        payload = {
            "sender": effective_sender,
            "recipients": recipients,
            "message": message,
        }
        if metadata and isinstance(metadata, dict):
            payload["metadata"] = metadata

        url = self._get_send_url()
        try:
            response = requests.post(url, json=payload, headers=self._get_headers(), timeout=12)
            data = response.json() if response.content else {}

            if response.status_code == 200 and data.get("success"):
                task_id = data.get("data", {}).get("task_id")
                logger.info(f"[VYNFY] SMS dispatched successfully. Task ID: {task_id}, Sender: {effective_sender}, Recipients: {recipients}")
                
                # Check balance notice if available
                remaining_bal = data.get("balance", {}).get("remaining")
                if remaining_bal is not None and remaining_bal <= 20:
                    logger.warning(f"[VYNFY] Low SMS Balance alert: {remaining_bal} units remaining.")
                    
                return task_id or "vynfy-sent-ok"

            # Parse error responses
            raw_error = response.text
            error_msg = data.get("message") or data.get("error") or raw_error
            logger.error(f"[VYNFY] SMS dispatch failed (HTTP {response.status_code}): {raw_error}")

            # Alert administrators if balance depleted
            if response.status_code == 402 or "insufficient" in str(error_msg).lower() or "balance" in str(error_msg).lower():
                from django.core.mail import send_mail
                try:
                    send_mail(
                        subject="[CRITICAL] Genesis OS - Vynfy SMS Balance Depleted",
                        message=f"The Vynfy SMS API returned an Insufficient Balance response:\n{error_msg}\n\nSMS broadcasts and 2FA OTPs will fail until topped up at sms.vynfy.com.",
                        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                        recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                        fail_silently=True,
                    )
                except Exception as mail_err:
                    logger.error(f"Failed to send Vynfy balance alert email: {mail_err}")
                raise Exception("Insufficient prepaid balance on SMS Gateway.")

            raise Exception(f"SMS Gateway Error: {error_msg}")

        except Exception as e:
            if "SMS Gateway Error" in str(e) or "Insufficient prepaid balance" in str(e) or "SMS service credentials" in str(e):
                raise e
            logger.error(f"Vynfy SMS Connection Error: {str(e)}")
            raise Exception(f"Network error while communicating with SMS Gateway: {str(e)}")

    def check_delivery_status(self, task_id):
        """
        Queries Vynfy status endpoint for the delivery status of a sent task.
        Returns mapped status string: 'DELIVERED', 'FAILED', 'SENT', or None.
        """
        if not task_id or task_id.startswith("mock-"):
            return "DELIVERED" if getattr(settings, 'MOCK_SMS', False) else None

        if not self.api_key:
            return None

        url = f"{self.BASE_URL}/api/v1/status/{task_id}"
        try:
            response = requests.get(url, headers=self._get_headers(), timeout=8)
            if response.status_code == 200:
                data = response.json()
                # 1. Check summary counts
                by_status = data.get("summary", {}).get("by_status", {})
                if by_status.get("delivered", 0) > 0:
                    return "DELIVERED"
                if by_status.get("failed", 0) > 0 or by_status.get("undelivered", 0) > 0 or by_status.get("expired", 0) > 0:
                    return "FAILED"

                # 2. Check individual messages list
                messages = data.get("messages", [])
                if messages and isinstance(messages, list):
                    msg_status = (messages[0].get("status") or "").lower()
                    if msg_status in ("delivered", "success"):
                        return "DELIVERED"
                    elif msg_status in ("failed", "expired", "undelivered", "rejected"):
                        return "FAILED"
                    elif msg_status in ("sent", "queued", "pending", "processing"):
                        return "SENT"

                # 3. Fallback to top-level status
                raw_status = data.get("status") or data.get("data", {}).get("status")
                if isinstance(raw_status, str):
                    s = raw_status.strip().lower()
                    if s in ("delivered", "success", "completed"):
                        return "DELIVERED"
                    elif s in ("failed", "expired", "undelivered", "rejected"):
                        return "FAILED"
                    elif s in ("sent", "queued", "pending", "processing"):
                        return "SENT"
        except Exception as e:
            logger.error(f"[VYNFY] Failed to query delivery status for task {task_id}: {e}")
        return None

    def get_balance(self):
        """
        Queries Vynfy for current account balance.
        Returns float balance or None on error.
        """
        if getattr(settings, 'MOCK_SMS', False):
            return 9999.00

        if not self.api_key:
            return None

        url = f"{self.BASE_URL}/api/v1/check/balance"
        try:
            response = requests.get(url, headers=self._get_headers(), timeout=8)
            if response.status_code == 200:
                data = response.json()
                raw_bal = data.get("sms_balance") if "sms_balance" in data else data.get("balance")
                if raw_bal is not None:
                    return float(raw_bal)
        except Exception as e:
            logger.error(f"[VYNFY] Failed to check balance: {e}")
        return None


def get_sms_dispatcher():
    """
    Factory resolving the active SMS dispatcher according to settings.SMS_GATEWAY.
    Defaults to VynfySMSDispatcher.
    """
    gateway = getattr(settings, 'SMS_GATEWAY', 'vynfy').lower()
    if gateway == 'hubtel':
        return HubtelSMSDispatcher()
    return VynfySMSDispatcher()


class HubtelSMSDispatcher(BaseOTPDispatcher):
    def send(self, phone_number, code, user=None):
        """
        Sends the OTP via Hubtel Quick Send API.
        """
        sender_id = getattr(settings, 'HUBTEL_SENDER_ID', 'GenesisOS')
        message = f"[Genesis OS] Your verification code is: {code}. It is valid for 5 minutes. Do not share this with anyone."
        return self.send_message(phone_number, message, sender_id=sender_id)

    def send_message(self, phone_number, message, sender_id=None):
        """
        Sends a generic SMS via Hubtel.
        """
        url = "https://smsc.hubtel.com/v1/messages/send"
        
        # Ensure proper E.164 formatting
        if phone_number.startswith('0'):
            phone_number = '+233' + phone_number[1:]
        elif not phone_number.startswith('+'):
            phone_number = '+' + phone_number

        params = {
            'clientsecret': getattr(settings, 'HUBTEL_CLIENT_SECRET', ''),
            'clientid': getattr(settings, 'HUBTEL_CLIENT_ID', ''),
            'from': sender_id or getattr(settings, 'HUBTEL_SENDER_ID', 'GenesisOS'),
            'to': phone_number,
            'content': message,
            'RegisteredDelivery': 'true'
        }
        
        try:
            if getattr(settings, 'MOCK_SMS', False):
                logger.info(f"--- MOCK SMS DISPATCH (Hubtel) ---")
                logger.info(f"To: {phone_number}")
                logger.info(f"Message: {message}")
                logger.info(f"----------------------------------")
                import uuid
                return str(uuid.uuid4())

            response = requests.get(url, params=params, timeout=5)
            data = response.json()
            if str(data.get('status')) == '100' or str(data.get('status')) == '4080':
                from django.core.mail import send_mail
                try:
                    send_mail(
                        subject="[CRITICAL] Genesis OS - Hubtel SMS Balance Depleted",
                        message="The Hubtel SMS API returned an Insufficient Balance error (status 100).\n\nAdmin logins that require SMS OTPs will fail until the account is topped up.",
                        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                        recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                        fail_silently=True,
                    )
                except Exception as email_err:
                    logger.error(f"Failed to send balance alert email: {str(email_err)}")
                
                logger.critical("[HUBTEL] Insufficient prepaid balance for SMS Quick Send.")
                raise Exception("Insufficient prepaid balance for SMS.")

            if response.status_code != 201 and response.status_code != 200:
                raw_error = response.text
                logger.error(f"[HUBTEL] SMS send failed: {raw_error}")
                # Parse Hubtel's specific error message if available
                error_msg = data.get('Message', data.get('message', "Unknown error from Hubtel"))
                
                from django.core.mail import send_mail
                try:
                    send_mail(
                        subject="[CRITICAL] Genesis OS - Hubtel SMS API Error",
                        message=f"The Hubtel SMS API returned an error.\n\nRaw Error Details:\n{raw_error}",
                        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                        recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                        fail_silently=True,
                    )
                except Exception:
                    pass
                raise Exception(f"SMS Gateway Error: {error_msg}")
            
            return data.get('messageId') or data.get('MessageId') or data.get('id')
        except Exception as e:
            # If the exception is already one of our custom user-facing ones, re-raise it
            if "SMS Gateway Error" in str(e) or "Insufficient prepaid balance" in str(e):
                raise e
            logger.error(f"Hubtel SMS Error: {str(e)}")
            from django.core.mail import send_mail
            try:
                send_mail(
                    subject="[CRITICAL] Genesis OS - Hubtel SMS Dispatcher Exception",
                    message=f"An unexpected exception occurred while trying to send an SMS via Hubtel.\n\nRaw Error Details:\n{str(e)}",
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                    recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                    fail_silently=True,
                )
            except Exception:
                pass
            raise Exception(f"Network error while reaching SMS Gateway: {str(e)}")

    def check_delivery_status(self, message_id):
        """
        Queries Hubtel API for delivery status of a sent message.
        Returns mapped status string ('DELIVERED', 'FAILED', 'SENT') or None.
        """
        if not message_id:
            return None

        client_id = getattr(settings, 'HUBTEL_CLIENT_ID', '')
        client_secret = getattr(settings, 'HUBTEL_CLIENT_SECRET', '')
        if not client_id or not client_secret:
            return None

        url = f"https://smsc.hubtel.com/v1/messages/{message_id}"
        params = {
            'clientid': client_id,
            'clientsecret': client_secret,
        }
        try:
            response = requests.get(url, params=params, auth=(client_id, client_secret), timeout=8)
            if response.status_code == 200:
                data = response.json()
                raw_status = (
                    data.get("status") 
                    or data.get("Status") 
                    or data.get("deliveryStatus") 
                    or data.get("DeliveryStatus")
                )
                if isinstance(raw_status, str):
                    s_lower = raw_status.strip().lower()
                    if s_lower in ("delivered", "success"):
                        return "DELIVERED"
                    elif s_lower in ("failed", "undelivered", "rejected"):
                        return "FAILED"
                    elif s_lower in ("pending", "sent", "enroute"):
                        return "SENT"
                elif raw_status == 0:
                    return "DELIVERED"
        except Exception as e:
            logger.error(f"[HUBTEL] Failed to query delivery status for {message_id}: {e}")
        return None

class TwilioWhatsAppDispatcher(BaseOTPDispatcher):
    def send(self, phone_number, code, user=None):
        """
        Sends the OTP via Twilio WhatsApp API.
        """
        # Ensure proper E.164 formatting
        if phone_number.startswith('0'):
            phone_number = '+233' + phone_number[1:]
        elif not phone_number.startswith('+'):
            phone_number = '+' + phone_number

        account_sid = getattr(settings, 'TWILIO_ACCOUNT_SID', '')
        auth_token = getattr(settings, 'TWILIO_AUTH_TOKEN', '')
        from_whatsapp = getattr(settings, 'TWILIO_WHATSAPP_NUMBER', '')

        if not account_sid or not auth_token or not from_whatsapp:
            logger.error("Twilio credentials not configured.")
            from django.core.mail import send_mail
            try:
                send_mail(
                    subject="[CRITICAL] Genesis OS - Twilio WhatsApp Unconfigured",
                    message="A user attempted to log in via WhatsApp, but the Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_NUMBER) are missing from the environment.",
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                    recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                    fail_silently=True,
                )
            except Exception:
                pass
            raise Exception("The WhatsApp verification service is currently unavailable. Please try an alternative method or contact support.")

        try:
            if getattr(settings, 'MOCK_WHATSAPP', False):
                logger.info(f"--- MOCK WHATSAPP DISPATCH (Twilio) ---")
                logger.info(f"To: {phone_number}")
                logger.info(f"Code: {code}")
                logger.info(f"---------------------------------------")
                return

            from twilio.rest import Client
            client = Client(account_sid, auth_token)
            message = client.messages.create(
                body=f"*[Genesis OS]*\nYour verification code is: *{code}*\nIt is valid for 5 minutes. Do not share this with anyone.",
                from_=f'whatsapp:{from_whatsapp}',
                to=f'whatsapp:{phone_number}'
            )
            logger.info(f"Twilio WhatsApp sent. SID: {message.sid}")
        except Exception as e:
            logger.error(f"Twilio WhatsApp Error: {str(e)}")
            from django.core.mail import send_mail
            try:
                send_mail(
                    subject="[CRITICAL] Genesis OS - Twilio WhatsApp API Error",
                    message=f"An error occurred while attempting to send a WhatsApp verification code via Twilio.\n\nRaw Error Details:\n{str(e)}",
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
                    recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
                    fail_silently=True,
                )
            except Exception:
                pass
            raise Exception("We are currently experiencing issues delivering your verification code via WhatsApp. Please try again later.")
