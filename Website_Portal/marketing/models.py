from django.db import models
from django.conf import settings
from django.core.validators import URLValidator
import uuid

class InstitutionalLead(models.Model):
    class InstitutionLevelChoices(models.TextChoices):
        EARLY_CHILDHOOD = 'early_childhood', 'Early Childhood (Nursery-KG)'
        PRIMARY = 'primary', 'Primary Only (Basic 1-6)'
        JHS = 'jhs', 'Junior High Only (JHS 1-3)'
        BASIC = 'basic', 'Basic School Composite (Nursery-JHS)'

    class StatusChoices(models.TextChoices):
        PENDING = 'PENDING', 'Pending Review'
        CONTACTED = 'CONTACTED', 'Contacted'
        READY_FOR_APPROVAL = 'READY_FOR_APPROVAL', 'Ready for Approval'
        APPROVED = 'APPROVED', 'Approved (Tenant Created)'
        REJECTED = 'REJECTED', 'Rejected'

    class PriorityChoices(models.TextChoices):
        HIGH = 'HIGH', 'High'
        MEDIUM = 'MEDIUM', 'Medium'
        LOW = 'LOW', 'Low'

    class LeadSourceChoices(models.TextChoices):
        WEBSITE = 'WEBSITE', 'Website / Inbound'
        REFERRAL = 'REFERRAL', 'Referral'
        COLD_CALL = 'COLD_CALL', 'Cold Call / Outbound'
        EVENT = 'EVENT', 'Event / Conference'

    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    school_name = models.CharField(max_length=255)
    institution_level = models.CharField(max_length=50, choices=InstitutionLevelChoices.choices)
    admin_email = models.EmailField()
    phone_number = models.CharField(max_length=20)
    location = models.CharField(max_length=255)
    subdomain = models.CharField(max_length=100, blank=True, help_text="Short institutional handle (e.g. 'stfrancis')")
    
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    notes = models.TextField(blank=True, null=True, help_text="Internal notes regarding this lead. Legacy field.")
    
    # Qualification Information
    approximate_population = models.IntegerField(blank=True, null=True, help_text="Estimated student population")
    current_system = models.CharField(max_length=255, blank=True, null=True, help_text="Current management system in use")
    pain_points = models.TextField(blank=True, null=True, help_text="Main problem with their current system")
    modules_interested = models.CharField(max_length=255, blank=True, null=True, help_text="Modules they are interested in")
    
    assigned_to = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='assigned_leads')
    referred_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='referred_leads', help_text="Ambassador who referred this lead")
    lead_source = models.CharField(max_length=50, choices=LeadSourceChoices.choices, default=LeadSourceChoices.WEBSITE)
    priority = models.CharField(max_length=20, choices=PriorityChoices.choices, default=PriorityChoices.MEDIUM)
    next_follow_up_date = models.DateTimeField(blank=True, null=True)
    last_contacted_date = models.DateTimeField(blank=True, null=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Institutional Lead"
        verbose_name_plural = "Institutional Leads"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', '-created_at'], name='lead_status_created_idx'),
            models.Index(fields=['assigned_to', 'status'], name='lead_assignee_status_idx'),
            models.Index(fields=['next_follow_up_date'], name='lead_followup_idx'),
        ]

    def __str__(self):
        return f"{self.school_name} ({self.status})"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.__original_status = self.status

    @property
    def original_status(self):
        return self.__original_status


class LeadActivity(models.Model):
    class ActivityTypeChoices(models.TextChoices):
        CALL = 'CALL', 'Call'
        WHATSAPP = 'WHATSAPP', 'WhatsApp'
        EMAIL = 'EMAIL', 'Email'
        MEETING = 'MEETING', 'Meeting'
        DEMO = 'DEMO', 'Demo / Walkthrough'
        NOTE = 'NOTE', 'Note'

    lead = models.ForeignKey(InstitutionalLead, on_delete=models.CASCADE, related_name='activities')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='lead_activities')
    activity_type = models.CharField(max_length=20, choices=ActivityTypeChoices.choices, default=ActivityTypeChoices.NOTE)
    description = models.TextField()
    
    created_at = models.DateTimeField(auto_now_add=True)
    next_follow_up_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        verbose_name = "Lead Activity"
        verbose_name_plural = "Lead Activities"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.get_activity_type_display()} on {self.lead.school_name}"


class MarketingCampaign(models.Model):
    """
    A targeted SMS marketing campaign built from dynamically resolved segments of
    ``InstitutionalLead`` records.

    This model intentionally NEVER alters the ``InstitutionalLead`` schema: audience
    selection is resolved at runtime (including demo activity, via an ``Exists``
    subquery against ``LeadActivity``) so the CRM model remains untouched.
    """

    class StatusChoices(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        QUEUED = 'QUEUED', 'Queued for Dispatch'
        PROCESSING = 'PROCESSING', 'Processing'
        COMPLETED = 'COMPLETED', 'Completed'
        PAUSED_FAILED = 'PAUSED_FAILED', 'Paused on Failure'

    title = models.CharField(max_length=255)
    sender_id = models.CharField(
        max_length=11,
        default="GenesisOs",
        help_text="Approved Vynfy Sender ID (max 11 characters).",
    )

    # --- Audience Segmentation (no schema changes on InstitutionalLead) ---
    target_statuses = models.JSONField(
        default=list,
        blank=True,
        help_text="List of status choices e.g. ['PENDING', 'APPROVED']",
    )
    target_lead_sources = models.JSONField(
        default=list,
        blank=True,
        help_text="List of lead sources e.g. ['WEBSITE', 'REFERRAL']",
    )
    target_institution_levels = models.JSONField(
        default=list,
        blank=True,
        help_text="List of institution level keys e.g. ['basic', 'jhs']",
    )
    target_lead_ids = models.JSONField(
        default=list,
        blank=True,
        help_text=(
            "Explicit InstitutionalLead IDs captured from the "
            "'Create Targeted SMS Campaign from Selected' admin action. "
            "When populated, these leads are targeted directly and the other "
            "segment filters are ignored."
        ),
    )
    only_with_demo_activity = models.BooleanField(
        default=False,
        help_text="Only include leads with a logged demo/meeting activity",
    )

    message_template = models.TextField(
        help_text="SMS text with merge tags: {school_name}, {subdomain}, {location}, {contact_email}",
    )

    status = models.CharField(
        max_length=20,
        choices=StatusChoices.choices,
        default=StatusChoices.DRAFT,
    )

    total_matched = models.PositiveIntegerField(default=0)
    total_sent = models.PositiveIntegerField(default=0)
    total_failed = models.PositiveIntegerField(default=0)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name='marketing_campaigns',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Marketing Campaign"
        verbose_name_plural = "Marketing Campaigns"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.title} ({self.status})"

    @property
    def progress_percent(self):
        """Returns an integer percentage of processed recipients (0-100)."""
        if not self.total_matched:
            return 0
        processed = min(self.total_sent + self.total_failed, self.total_matched)
        return int(round((processed / self.total_matched) * 100))

    @property
    def target_summary(self):
        """Human readable summary of the configured audience segment."""
        parts = []

        if self.target_lead_ids:
            parts.append(f"{len(self.target_lead_ids)} hand-picked lead(s)")

        if self.target_statuses:
            labels = dict(InstitutionalLead.StatusChoices.choices)
            parts.append("Status: " + ", ".join(labels.get(s, s) for s in self.target_statuses))

        if self.target_lead_sources:
            labels = dict(InstitutionalLead.LeadSourceChoices.choices)
            parts.append("Source: " + ", ".join(labels.get(s, s) for s in self.target_lead_sources))

        if self.target_institution_levels:
            labels = dict(InstitutionalLead.InstitutionLevelChoices.choices)
            parts.append("Level: " + ", ".join(labels.get(s, s) for s in self.target_institution_levels))

        if self.only_with_demo_activity:
            parts.append("Demo activity only")

        return " • ".join(parts) if parts else "All leads"


class CampaignRecipientLog(models.Model):
    """
    Per-recipient audit trail for a :class:`MarketingCampaign` dispatch.

    Records the exact rendered message, provider task id and delivery outcome so
    telco spend can be reconciled and the CRM timeline can be reconstructed.
    """

    class StatusChoices(models.TextChoices):
        QUEUED = 'QUEUED', 'Queued'
        SENT = 'SENT', 'Sent'
        FAILED = 'FAILED', 'Failed'

    campaign = models.ForeignKey(
        MarketingCampaign,
        on_delete=models.CASCADE,
        related_name='recipients',
    )
    lead = models.ForeignKey(
        InstitutionalLead,
        on_delete=models.CASCADE,
        related_name='campaign_dispatches',
    )
    phone_number = models.CharField(max_length=20)
    rendered_message = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=StatusChoices.choices,
        default=StatusChoices.QUEUED,
    )
    task_id = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        help_text="Vynfy task ID",
    )
    error_message = models.TextField(blank=True, null=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Campaign Recipient"
        verbose_name_plural = "Campaign Recipients"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.lead.school_name} → {self.phone_number} [{self.status}]"


class FeaturedBadge(models.Model):
    class SiteChoices(models.TextChoices):
        PLATFORM = "platform", "GenesisOS Platform"
        AI_COACH = "ai_coach", "GenesisOs AI Coach"

    class PlacementChoices(models.TextChoices):
        HOMEPAGE = "homepage", "Homepage"

    provider_name = models.CharField(max_length=100)
    image_url = models.URLField(
        max_length=500,
        validators=[URLValidator(schemes=["https"])],
        help_text="HTTPS URL for the provider-hosted badge image.",
    )
    destination_url = models.URLField(
        max_length=500,
        validators=[URLValidator(schemes=["https"])],
        help_text="HTTPS link opened when a visitor selects the badge.",
    )
    alt_text = models.CharField(max_length=255)
    site = models.CharField(
        max_length=32,
        choices=SiteChoices.choices,
        default=SiteChoices.AI_COACH,
    )
    placement = models.CharField(
        max_length=32,
        choices=PlacementChoices.choices,
        default=PlacementChoices.HOMEPAGE,
    )
    is_published = models.BooleanField(
        default=False,
        help_text="Only published badges are returned to the public site.",
    )
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "provider_name", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["site", "placement", "provider_name"],
                name="uniq_featured_badge_site_slot",
            ),
        ]
        indexes = [
            models.Index(
                fields=["site", "placement", "is_published", "sort_order"],
                name="featured_badge_pub_order_idx",
            ),
        ]

    def __str__(self):
        return f"{self.provider_name} ({self.get_site_display()})"
