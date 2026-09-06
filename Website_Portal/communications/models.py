"""
Announcement & Notification models for GenesisOS.
Dual-channel (email + SMS) broadcasting to guardians
with per-recipient delivery tracking and SMS credit management.
"""
import uuid
from django.db import models
from django.conf import settings
from finance.base_models import FinanceTenantAwareModel, FinanceAuditableModel


class SmsCredit(models.Model):
    """Per-school SMS credit balance. Schools pre-pay GenesisOS for SMS."""
    school = models.OneToOneField(
        "accounts.School", on_delete=models.CASCADE, related_name="sms_credit",
    )
    balance = models.DecimalField(
        max_digits=12, decimal_places=2, default=0.00,
        help_text="Available SMS credit in GHS",
    )
    total_purchased = models.DecimalField(
        max_digits=12, decimal_places=2, default=0.00,
    )
    total_spent = models.DecimalField(
        max_digits=12, decimal_places=2, default=0.00,
    )
    sms_sent_count = models.PositiveIntegerField(default=0)
    sms_failed_count = models.PositiveIntegerField(default=0)
    cost_per_sms = models.DecimalField(
        max_digits=6, decimal_places=4, default=0.0500,
        help_text="Cost per SMS in GHS (Hubtel rate)",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "comm_sms_credit"
        verbose_name = "SMS Credit"

    def __str__(self):
        return f"{self.school.name} — GH₵ {self.balance}"

    @classmethod
    def get_for_school(cls, school):
        obj, _ = cls.objects.get_or_create(school=school)
        return obj

    def can_afford(self, count):
        return self.balance >= self.cost_per_sms * count

    def deduct(self, count):
        cost = self.cost_per_sms * count
        self.balance -= cost
        self.total_spent += cost
        self.sms_sent_count += count
        self.save(update_fields=["balance", "total_spent", "sms_sent_count"])

    def record_failure(self, count=1):
        self.sms_failed_count += count
        self.save(update_fields=["sms_failed_count"])
class Announcement(FinanceAuditableModel):
    """Broadcast message to guardians via email and/or SMS."""
    class AudienceType(models.TextChoices):
        ALL_PARENTS = "ALL_PARENTS", "All Parents / Guardians"
        BY_FORM = "BY_FORM", "Specific Class(es)"
        BY_STUDENTS = "BY_STUDENTS", "Specific Students"
        BY_DEPARTMENT = "BY_DEPARTMENT", "Specific Department"
        FEE_DEBTORS = "FEE_DEBTORS", "Fee Debtors"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        SENDING = "SENDING", "Sending"
        SENT = "SENT", "Sent"
        PARTIALLY_SENT = "PARTIALLY_SENT", "Partially Sent"
        FAILED = "FAILED", "Failed"

    title = models.CharField(max_length=256)
    body = models.TextField(help_text="Plain text body, shared across email and SMS")
    channels = models.JSONField(default=list, help_text="['EMAIL', 'SMS']")
    audience_type = models.CharField(
        max_length=30, choices=AudienceType.choices, default=AudienceType.ALL_PARENTS,
    )
    audience_forms = models.ManyToManyField(
        "academics.SchoolForm", blank=True,
        help_text="Target classes (when BY_FORM)",
    )
    audience_students = models.ManyToManyField(
        "students.StudentProfile", blank=True,
        help_text="Target students (when BY_STUDENTS)",
    )
    audience_departments = models.ManyToManyField(
        "academics.Department", blank=True,
        help_text="Target departments (when BY_DEPARTMENT)",
    )
    debtor_min_balance = models.DecimalField(
        max_digits=12, decimal_places=2, default=0.00, blank=True,
        help_text="Minimum outstanding fee balance owed (when FEE_DEBTORS)",
    )
    debtor_form = models.ForeignKey(
        "academics.SchoolForm", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="debtor_announcements",
        help_text="Optional specific class scope for fee debtors",
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    total_recipients = models.PositiveIntegerField(default=0)
    total_dispatched = models.PositiveIntegerField(default=0)
    total_delivered = models.PositiveIntegerField(default=0)
    total_failed = models.PositiveIntegerField(default=0)
    sms_cost_estimated = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    sms_cost_actual = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "comm_announcement"
        ordering = ["-created_at"]
        verbose_name = "Announcement"
        permissions = [
            ("send_announcement", "Can send announcements to guardians"),
            ("manage_announcements", "Can create and manage announcements"),
            ("manage_sms_credit", "Can top up and view SMS credit"),
        ]

    def __str__(self):
        return f"{self.title} — {self.get_status_display()}"
class AnnouncementDispatch(models.Model):
    """Per-recipient per-channel delivery record."""
    class Channel(models.TextChoices):
        EMAIL = "EMAIL", "Email"
        SMS = "SMS", "SMS"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SENT = "SENT", "Sent"
        DELIVERED = "DELIVERED", "Delivered"
        FAILED = "FAILED", "Failed"
        BOUNCED = "BOUNCED", "Bounced"

    announcement = models.ForeignKey(
        Announcement, on_delete=models.CASCADE, related_name="dispatches",
    )
    recipient_name = models.CharField(max_length=256)
    recipient_email = models.EmailField(null=True, blank=True)
    recipient_phone = models.CharField(max_length=20, null=True, blank=True)
    student_name = models.CharField(max_length=256, blank=True)
    channel = models.CharField(max_length=10, choices=Channel.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    provider_message_id = models.CharField(max_length=256, blank=True)
    error_message = models.TextField(blank=True)
    rendered_body = models.TextField(blank=True, default="", help_text="Personalized rendered message content sent to this recipient.")
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "comm_announcement_dispatch"
        ordering = ["created_at"]
        verbose_name = "Announcement Dispatch"

    def __str__(self):
        return f"{self.recipient_name} — {self.channel} — {self.get_status_display()}"


def sender_id_document_path(instance, filename):
    school_sub = instance.school.subdomain if instance.school else "common"
    ext = filename.split(".")[-1]
    return f"schools/{school_sub}/sender_ids/{uuid.uuid4().hex[:8]}.{ext}"


class SenderIdRequest(models.Model):
    """
    Tracks school applications for custom alphanumeric SMS Sender IDs.
    Genesis OS reviews each request and submits it to Ghanaian telecom aggregators
    (Vynfy / MTN, Telecel, AT Ghana) on the school's behalf.
    """
    class Status(models.TextChoices):
        PENDING = "PENDING", "Received by Genesis OS"
        SUBMITTED_TO_TELCO = "SUBMITTED_TO_TELCO", "Submitted to Telecoms"
        APPROVED = "APPROVED", "Approved & Active"
        REJECTED = "REJECTED", "Requires Attention"

    school = models.ForeignKey(
        "accounts.School",
        on_delete=models.CASCADE,
        related_name="sender_id_requests",
    )
    requested_sender_id = models.CharField(
        max_length=11,
        help_text="Requested alphanumeric Sender ID (max 11 characters, letters/digits/hyphens/dots).",
    )
    organization_name = models.CharField(
        max_length=256,
        blank=True,
        default="",
        help_text="Official legal registered name of the institution.",
    )
    purpose = models.CharField(
        max_length=256,
        blank=True,
        default="",
        help_text="Primary notification use cases (e.g. Student attendance, terminal report cards, fee alerts).",
    )
    supporting_document = models.FileField(
        upload_to=sender_id_document_path,
        blank=True,
        null=True,
        help_text="Official authorization letter on school letterhead or GES registration certificate (PDF/PNG/JPG, max 5MB).",
    )
    status = models.CharField(
        max_length=25,
        choices=Status.choices,
        default=Status.PENDING,
    )
    rejection_reason = models.TextField(
        blank=True,
        default="",
        help_text="Feedback provided to the school if changes or new documents are required.",
    )
    admin_notes = models.TextField(
        blank=True,
        default="",
        help_text="Internal notes for the Genesis OS operations team.",
    )
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="submitted_sender_id_requests",
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_sender_id_requests",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "comm_sender_id_request"
        ordering = ["-created_at"]
        verbose_name = "Sender ID Request"
        verbose_name_plural = "Sender ID Requests"

    def __str__(self):
        return f"{self.school.name} — {self.requested_sender_id} ({self.get_status_display()})"