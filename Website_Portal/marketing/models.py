from django.db import models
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
        APPROVED = 'APPROVED', 'Approved (Tenant Created)'
        REJECTED = 'REJECTED', 'Rejected'

    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    school_name = models.CharField(max_length=255)
    institution_level = models.CharField(max_length=50, choices=InstitutionLevelChoices.choices)
    admin_email = models.EmailField()
    phone_number = models.CharField(max_length=20)
    location = models.CharField(max_length=255)
    subdomain = models.CharField(max_length=100, blank=True, help_text="Short institutional handle (e.g. 'stfrancis')")
    
    status = models.CharField(max_length=20, choices=StatusChoices.choices, default=StatusChoices.PENDING)
    notes = models.TextField(blank=True, null=True, help_text="Internal notes regarding this lead.")
    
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
