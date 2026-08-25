import logging
from django.conf import settings
import requests

logger = logging.getLogger('django')

class BaseOTPDispatcher:
    def send(self, phone_number, code, user=None):
        raise NotImplementedError("Subclasses must implement the send method.")

class HubtelSMSDispatcher(BaseOTPDispatcher):
    def send(self, phone_number, code, user=None):
        """
        Sends the OTP via Hubtel Quick Send API.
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
            'from': getattr(settings, 'HUBTEL_SENDER_ID', 'GenesisOS'),
            'to': phone_number,
            'content': f"[Genesis OS] Your verification code is: {code}. It is valid for 5 minutes. Do not share this with anyone."
        }
        
        try:
            # --- TESTING MODE: DO NOT SEND ACTUAL SMS ---
            logger.info(f"--- MOCK SMS DISPATCH (Hubtel) ---")
            logger.info(f"To: {phone_number}")
            logger.info(f"Code: {code}")
            logger.info(f"----------------------------------")
            return
            # response = requests.get(url, params=params, timeout=5)
            # data = response.json()
            # if str(data.get('status')) == '100' or str(data.get('status')) == '4080':
            #     from django.core.mail import send_mail
            #     try:
            #         send_mail(
            #             subject="[CRITICAL] Genesis OS - Hubtel SMS Balance Depleted",
            #             message="The Hubtel SMS API returned an Insufficient Balance error (status 100).\n\nAdmin logins that require SMS OTPs will fail until the account is topped up.",
            #             from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
            #             recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
            #             fail_silently=True,
            #         )
            #     except Exception as email_err:
            #         logger.error(f"Failed to send balance alert email: {str(email_err)}")
            #     
            #     logger.critical("[HUBTEL] Insufficient prepaid balance for SMS Quick Send.")
            #     raise Exception("The SMS verification service is currently unavailable. Please try an alternative method or contact support.")
            # 
            # if response.status_code != 201 and response.status_code != 200:
            #     raw_error = response.text
            #     logger.error(f"[HUBTEL] SMS send failed: {raw_error}")
            #     from django.core.mail import send_mail
            #     try:
            #         send_mail(
            #             subject="[CRITICAL] Genesis OS - Hubtel SMS API Error",
            #             message=f"The Hubtel SMS API returned an error.\n\nRaw Error Details:\n{raw_error}",
            #             from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org'),
            #             recipient_list=[getattr(settings, 'DEFAULT_FROM_EMAIL', 'support@genesisengine.org')],
            #             fail_silently=True,
            #         )
            #     except Exception:
            #         pass
            #     raise Exception("We are currently experiencing issues delivering your verification code via SMS. Please try again later.")
        except Exception as e:
            # If the exception is already one of our custom user-facing ones, re-raise it
            if "verification service" in str(e) or "delivering your verification code" in str(e):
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
            raise Exception("We are currently experiencing issues delivering your verification code via SMS. Please try again later.")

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
            # --- TESTING MODE: DO NOT SEND ACTUAL WHATSAPP ---
            logger.info(f"--- MOCK WHATSAPP DISPATCH (Twilio) ---")
            logger.info(f"To: {phone_number}")
            logger.info(f"Code: {code}")
            logger.info(f"---------------------------------------")
            return
            # from twilio.rest import Client
            # client = Client(account_sid, auth_token)
            # message = client.messages.create(
            #     body=f"*[Genesis OS]*\nYour verification code is: *{code}*\nIt is valid for 5 minutes. Do not share this with anyone.",
            #     from_=f'whatsapp:{from_whatsapp}',
            #     to=f'whatsapp:{phone_number}'
            # )
            # logger.info(f"Twilio WhatsApp sent. SID: {message.sid}")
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
