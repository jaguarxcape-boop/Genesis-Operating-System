from django.db import models
from django.conf import settings
from marketing.models import InstitutionalLead

class AmbassadorProfile(models.Model):
    class StatusChoices(models.TextChoices):
        PENDING_VERIFICATION = 'PENDING_VERIFICATION', 'Pending Verification'
        VERIFICATION_SUCCESSFUL = 'VERIFICATION_SUCCESSFUL', 'Verification Successful'
        IN_TRAINING = 'IN_TRAINING', 'In Training'
        ACTIVE = 'ACTIVE', 'Active'
        REJECTED = 'REJECTED', 'Rejected'

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ambassador_profile')
    onboarding_status = models.CharField(max_length=30, choices=StatusChoices.choices, default=StatusChoices.PENDING_VERIFICATION)
    phone_number = models.CharField(max_length=20, blank=True, null=True)
    region = models.CharField(max_length=100, blank=True, null=True)
    location = models.CharField(max_length=200, blank=True, null=True)
    application_notes = models.TextField(blank=True, null=True, help_text="Why they want to be an ambassador, marketing plans, etc.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username_handle} - {self.onboarding_status}"

    class Meta:
        app_label = 'ambassadors'

class ReferralLink(models.Model):
    ambassador = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='referral_link')
    code = models.CharField(max_length=20, unique=True, help_text="Unique tracking code for the ambassador")
    clicks = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.ambassador.username_handle} - {self.code}"

    class Meta:
        app_label = 'ambassadors'

class CommissionRecord(models.Model):
    class StatusChoices(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        CLEARED = 'CLEARED', 'Cleared (Paid Out)'
        VOID = 'VOID', 'Void'

    ambassador = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='commissions')
    lead = models.ForeignKey(InstitutionalLead, on_delete=models.SET_NULL, null=True, related_name='commission_records')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    notes = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(blank=True, null=True)

    def __str__(self):
        return f"{self.ambassador.username_handle} - {self.amount} ({self.status})"

    class Meta:
        app_label = 'ambassadors'
