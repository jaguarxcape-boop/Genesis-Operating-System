import logging
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.conf import settings
from django.core.mail import send_mail

from .models import InstitutionalLead

logger = logging.getLogger('portal')

@receiver(post_save, sender=InstitutionalLead)
def notify_sales_of_new_lead(sender, instance, created, **kwargs):
    """
    Sends an email to the sales/marketing team whenever a new Institutional Lead is submitted.
    """
    if created:
        subject = f"[New Lead] {instance.school_name} - Genesis OS"
        message = (
            f"A new institutional lead has been submitted!\n\n"
            f"School Name: {instance.school_name}\n"
            f"Institution Level: {instance.institution_level}\n"
            f"Administrator Email: {instance.admin_email}\n"
            f"Phone Number: {instance.phone_number}\n"
            f"Location: {instance.location}\n\n"
            f"Submitted At: {instance.created_at.strftime('%Y-%m-%d %H:%M:%S')} (UTC)\n\n"
            f"Please log in to the Genesis OS backend to review and provision this school."
        )
        
        sales_email = getattr(settings, 'SALES_LEAD_EMAIL', 'sales@genesisengine.org')
        
        try:
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[sales_email],
                fail_silently=False,
            )
            logger.info(f"Successfully sent lead notification for '{instance.school_name}' to {sales_email}")
        except Exception as e:
            logger.error(f"Failed to send lead notification email for '{instance.school_name}': {str(e)}")
