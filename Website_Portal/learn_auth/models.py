from datetime import timedelta
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class LearnAccount(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        SUSPENDED = "suspended", "Suspended"
        DELETED = "deleted", "Deleted"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone_e164 = models.CharField(max_length=16, unique=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    consent_version = models.CharField(max_length=32, blank=True)
    consent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    last_login_at = models.DateTimeField(null=True, blank=True)
    welcome_sms_sent_at = models.DateTimeField(null=True, blank=True)
    pin_hash = models.CharField(max_length=128, blank=True)
    recovery_email = models.EmailField(blank=True)
    recovery_email_verified_at = models.DateTimeField(null=True, blank=True)
    deletion_requested_at = models.DateTimeField(null=True, blank=True)
    last_active_profile = models.ForeignKey(
        "LearnProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    def __str__(self):
        return f"LearnAccount({self.phone_e164})"


class LearnProfile(models.Model):
    class Kind(models.TextChoices):
        LEARNER = "learner", "Learner"
        TEACHER = "teacher", "Teacher"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(LearnAccount, on_delete=models.CASCADE, related_name="profiles")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    display_name = models.CharField(max_length=80)
    grade_level = models.CharField(max_length=40, blank=True)
    subjects = models.JSONField(default=list, blank=True)
    school_name = models.CharField(max_length=120, blank=True, default="")
    preferred_dialect = models.CharField(max_length=64, blank=True, default="")
    preferences = models.JSONField(default=dict, blank=True)
    is_default = models.BooleanField(default=False)
    is_household_child = models.BooleanField(default=False)
    guest_imported_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)



class OTPChallenge(models.Model):
    class Purpose(models.TextChoices):
        LOGIN = "login", "Login"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    phone_e164 = models.CharField(max_length=16)
    code_hash = models.CharField(max_length=64)
    purpose = models.CharField(max_length=16, choices=Purpose.choices, default=Purpose.LOGIN)
    attempts = models.PositiveSmallIntegerField(default=0)
    expires_at = models.DateTimeField()
    resend_available_at = models.DateTimeField()
    consumed_at = models.DateTimeField(null=True, blank=True)
    invalidated_at = models.DateTimeField(null=True, blank=True)
    ip_prefix = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["phone_e164", "created_at"]),
            models.Index(fields=["expires_at"]),
        ]


class LearnSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    account = models.ForeignKey(LearnAccount, on_delete=models.CASCADE, related_name="sessions")
    active_profile = models.ForeignKey(
        LearnProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    token_hash = models.CharField(max_length=64, unique=True)
    user_agent = models.CharField(max_length=255, blank=True)
    ip_prefix = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    expires_at = models.DateTimeField()
    absolute_expires_at = models.DateTimeField()
    revoked_at = models.DateTimeField(null=True, blank=True)

    def strict_deadline(self):
        max_days = getattr(settings, "LEARN_SESSION_ABSOLUTE_DAYS", 7)
        deadlines = [self.expires_at, self.absolute_expires_at]
        if self.created_at is not None:
            deadlines.append(self.created_at + timedelta(days=max_days))
        return min(deadlines)

    def is_valid(self):
        if self.revoked_at is not None:
            return False
        now = timezone.now()
        return self.strict_deadline() > now


class SMSUsageCounter(models.Model):
    phone_e164 = models.CharField(max_length=16)
    ip_prefix = models.CharField(max_length=64, blank=True)
    bucket = models.CharField(max_length=16)
    count = models.PositiveIntegerField(default=0)
    window_start = models.DateTimeField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["phone_e164", "ip_prefix", "bucket", "window_start"],
                name="unique_learn_sms_usage_window",
            )
        ]


class LearnSecurityAudit(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.CharField(max_length=64)
    account = models.ForeignKey(
        LearnAccount,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_events",
    )
    phone_hash = models.CharField(max_length=64, blank=True)
    ip_prefix = models.CharField(max_length=64, blank=True)
    detail = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [
            models.Index(fields=["event", "created_at"]),
        ]

    def save(self, *args, **kwargs):
        if self.pk and type(self).objects.using("learn").filter(pk=self.pk).exists():
            raise RuntimeError("Learn security audit records are immutable.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise RuntimeError("Learn security audit records cannot be deleted.")


class LearnArtifact(models.Model):
    class Kind(models.TextChoices):
        GOAL = "goal", "Goal"
        LESSON = "lesson", "Lesson"
        PRACTICE = "practice", "Practice"
        QUIZ = "quiz", "Quiz"
        TEACHER_RESOURCE = "teacher_resource", "Teacher resource"
        OBJECTIVE_DRAFT = "objective_draft", "Objective draft"
        PREFERENCE = "preference", "Preference"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    profile = models.ForeignKey(LearnProfile, on_delete=models.CASCADE, related_name="artifacts")
    kind = models.CharField(max_length=32, choices=Kind.choices)
    external_id = models.CharField(max_length=128)
    payload = models.JSONField()
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["profile", "kind", "external_id"],
                name="unique_learn_profile_artifact",
            )
        ]
        indexes = [
            models.Index(fields=["profile", "kind", "updated_at"], name="learn_auth__profile_5d847a_idx"),
        ]


class ShareLink(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    profile = models.ForeignKey(LearnProfile, on_delete=models.CASCADE, related_name="share_links")
    artifact = models.ForeignKey(LearnArtifact, on_delete=models.CASCADE, related_name="share_links")
    token_hash = models.CharField(max_length=64, unique=True)
    title = models.CharField(max_length=160)
    snapshot = models.JSONField()
    expires_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class ShareReport(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    share = models.ForeignKey(ShareLink, on_delete=models.CASCADE, related_name="reports")
    reason = models.CharField(max_length=64)
    details = models.CharField(max_length=500, blank=True)
    ip_prefix = models.CharField(max_length=64, blank=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class LearnModerator(models.Model):
    account = models.OneToOneField(
        LearnAccount,
        on_delete=models.CASCADE,
        related_name="moderator",
    )
    active = models.BooleanField(default=True)
    scopes = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
