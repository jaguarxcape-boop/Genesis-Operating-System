from django.db import models
from django.conf import settings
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
