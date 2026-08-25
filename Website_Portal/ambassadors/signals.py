from django.db.models.signals import post_save
from django.dispatch import receiver
from .models import AmbassadorProfile, ReferralLink
from .utils import generate_referral_code
import logging

logger = logging.getLogger(__name__)

@receiver(post_save, sender=AmbassadorProfile)
def ambassador_profile_saved(sender, instance, created, **kwargs):
    """
    Hook to trigger logic when an ambassador's profile status changes.
    """
    if instance.onboarding_status == AmbassadorProfile.StatusChoices.VERIFICATION_SUCCESSFUL:
        
        # Automatically approve the user account so they can log in
        if not instance.user.is_approved:
            instance.user.is_approved = True
            instance.user.save(update_fields=['is_approved'])
            logger.info(f"[Ambassadors] Auto-approved user account for {instance.user.username_handle}.")

        # Generate referral link if it doesn't exist
        if not hasattr(instance.user, 'referral_link'):
            code = generate_referral_code(instance.user)
            ReferralLink.objects.create(ambassador=instance.user, code=code)
            logger.info(f"[Ambassadors] Created referral link '{code}' for user {instance.user.username_handle}.")
            
            # Generate temporary password for the onboarding login
            from django.utils.crypto import get_random_string
            temp_password = get_random_string(8)
            instance.user.set_password(temp_password)
            instance.user.save(update_fields=['password'])

            # Integrate with BrevoMessagingService to send welcome email
            from portal.services.messaging import BrevoMessagingService
            BrevoMessagingService.send_ambassador_welcome(instance.user, temp_password)
