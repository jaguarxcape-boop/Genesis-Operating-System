from django.core.management.base import BaseCommand
from portal.services.messaging import BrevoMessagingService

class Command(BaseCommand):
    help = 'Tests the Brevo API connectivity by sending a sample welcome email.'

    def add_arguments(self, parser):
        parser.add_argument('email', type=str, help='Recipient email address')

    def handle(self, *args, **options):
        recipient = options['email']
        self.stdout.write(f"Attempting to send Genesis Test Email to {recipient}...")
        
        success = BrevoMessagingService.send_institutional_welcome(
            recipient_email=recipient,
            school_name="Genesis Test Academy",
            admin_handle=f"admin@test",
            password="test-password-123",
            subdomain="test"
        )
        
        if success:
            self.stdout.write(self.style.SUCCESS(f"Successfully sent test email to {recipient} via Brevo!"))
        else:
            self.stdout.write(self.style.ERROR("Failed to send test email. Check your BREVO_API_KEY and console logs."))
