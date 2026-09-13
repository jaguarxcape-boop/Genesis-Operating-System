from django.db import models
from django.contrib.auth.models import AbstractUser, UserManager
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.contrib.auth.models import Permission
from django.utils.translation import gettext_lazy as _
from portal.mixins import tenant_directory_path, TenantAwareManager, TenantAwareModel

import uuid

def school_logo_path(instance, filename):
    return f'tenants/{instance.id}/logo/{filename}'

class School(models.Model):
    """
    Core Tenant model for SaaS architecture.
    """
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    name = models.CharField(max_length=255)
    abbreviation = models.CharField(max_length=10, blank=True, null=True, help_text="e.g. ADA for Advanced Dominion Academy")
    subdomain = models.CharField(max_length=100, unique=True, help_text="e.g. adacademy for adacademy.genesisengine.net")
    logo = models.ImageField(upload_to=school_logo_path, blank=True, null=True)
    motto = models.CharField(max_length=255, blank=True, null=True)
    tagline = models.CharField(max_length=255, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    phone_number = models.CharField(max_length=20, blank=True, null=True)
    primary_color = models.CharField(max_length=20, default="#06b6d4")
    secondary_color = models.CharField(max_length=20, default="#0f172a")
    contact_email = models.EmailField(blank=True, null=True)
    mission_statement = models.TextField(blank=True, null=True)
    results_withholding_threshold = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=0.00, 
        help_text="Debt amount at which results are automatically withheld."
    )

    REPORT_CARD_TEMPLATE_CHOICES = [
        ('student-modern', 'Student Portal Modern'),
        ('standard-classic', 'Standard Classic'),
    ]
    report_card_template = models.CharField(
        max_length=50,
        choices=REPORT_CARD_TEMPLATE_CHOICES,
        default='student-modern',
        help_text="Report card layout rendered on the student portal.",
    )
    
    is_advanced_finance_enabled = models.BooleanField(
        default=False, 
        help_text="Enable Advanced Enterprise Finance capabilities (Accounting Core, Fiscal Controls, etc.)"
    )

    # --- Communication & SMS Configurations ---
    enable_attendance_sms = models.BooleanField(
        default=False,
        help_text="Enable automatic SMS notifications to parents for daily attendance."
    )
    hubtel_sender_id = models.CharField(
        max_length=11, 
        default="GenesisOs",
        help_text="Legacy Hubtel Sender ID (max 11 characters). Kept for backward compatibility."
    )
    sms_sender_id = models.CharField(
        max_length=11,
        default="GenesisOs",
        help_text="Registered SMS Sender ID (max 11 characters). Approved by Telecoms."
    )

    @property
    def active_sender_id(self):
        return self.sms_sender_id or self.hubtel_sender_id or getattr(settings, 'VYNFY_SENDER_ID', 'GenesisOs')
    sms_template_present = models.CharField(
        max_length=160,
        default="Notice from {school}: {student} is present in school today ({date}).",
        help_text="Available tags: {school}, {student}, {date}"
    )
    sms_template_absent = models.CharField(
        max_length=160,
        default="Notice from {school}: {student} was marked ABSENT today ({date}). Please contact us if unaware.",
        help_text="Available tags: {school}, {student}, {date}"
    )
    sms_template_late = models.CharField(
        max_length=160,
        default="Notice from {school}: {student} arrived LATE today ({date}).",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )
    sms_template_excused = models.CharField(
        max_length=160,
        default="Notice from {school}: {student} has an EXCUSED absence for today ({date}).",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )
    email_template_present = models.TextField(
        default="Notice from {school}: Your ward {student} ({class}) arrived safely and is present in school today ({date}).",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )
    email_template_absent = models.TextField(
        default="Notice from {school}: Your ward {student} ({class}) was marked ABSENT today ({date}). If you are unaware of this absence, please contact school administration immediately.",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )
    email_template_late = models.TextField(
        default="Notice from {school}: Your ward {student} ({class}) arrived LATE today ({date}). Please ensure timely arrival for upcoming class sessions.",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )
    email_template_excused = models.TextField(
        default="Notice from {school}: Your ward {student} ({class}) has been marked with an EXCUSED absence for today ({date}).",
        help_text="Available tags: {school}, {student}, {date}, {class}"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        permissions = [
            ("manage_school_settings", "Can manage school profile and settings"),
            ("manage_users_roles", "Can manage users and roles"),
        ]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        old_subdomain = None
        
        # 1. Synchronize sms_sender_id and legacy hubtel_sender_id
        if not is_new:
            old_inst = School.objects.filter(pk=self.pk).values('sms_sender_id', 'hubtel_sender_id', 'subdomain').first()
            if old_inst:
                old_subdomain = old_inst['subdomain']
                if self.sms_sender_id != old_inst['sms_sender_id']:
                    self.hubtel_sender_id = self.sms_sender_id
                elif self.hubtel_sender_id != old_inst['hubtel_sender_id']:
                    self.sms_sender_id = self.hubtel_sender_id
        else:
            if self.sms_sender_id:
                self.hubtel_sender_id = self.sms_sender_id
            elif self.hubtel_sender_id:
                self.sms_sender_id = self.hubtel_sender_id
            
        # 3. Save the School record
        super().save(*args, **kwargs)
        
        # 3. If the subdomain changed, cascade the update to all Users efficiently
        if not is_new and old_subdomain and old_subdomain != self.subdomain:
            from accounts.models import User
            from django.db.models import Value
            from django.db.models.functions import Concat
            
            # Use a single SQL query to update all users at once for maximum performance.
            User.unfiltered_objects.filter(school_id=self.pk).update(
                username_handle=Concat('username', Value('@'), Value(self.subdomain))
            )


class Role(TenantAwareModel):
    """
    Tenant-scoped Role model with assignable Django permissions.
    Roles are created by administrators and are not hard-coded.
    """
    school = models.ForeignKey(
        'accounts.School',
        on_delete=models.CASCADE,
        related_name='roles',
    )
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=150)
    description = models.TextField(blank=True, null=True)
    permissions = models.ManyToManyField(Permission, blank=True, related_name='custom_roles')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_role'
        constraints = [
            models.UniqueConstraint(fields=['school', 'slug'], name='unique_role_per_school')
        ]

    def __str__(self):
        if self.school_id:
            return f"{self.name} (@{self.school.subdomain})"
        return self.name

class TenantAwareUserManager(UserManager, TenantAwareManager):
    """
    Extends both standard UserManager and TenantAwareManager.
    Ensures that user queries are scoped to the current school and 
    automatically injects the school into new user instances.
    """
    def get_base_queryset(self):
        """
        Returns the raw Django Manager queryset with system-wide filters 
        (like soft-deletes) applied, but without any Tenant Isolation applied.
        """
        # We explicitly use models.Manager to avoid MRO issues
        queryset = models.Manager.get_queryset(self)
        
        # 1. Soft Delete Filtering
        if not getattr(self, '_ignore_soft_delete', False):
            queryset = queryset.filter(is_deleted=False)
            
        return queryset

    def get_queryset(self):
        """
        Overridden to allow global lookups (no school ID) for authentication 
        purposes, while still enforcing school isolation when a context IS present.
        """
        queryset = self.get_base_queryset()
            
        # 2. Tenant Isolation logic
        from portal.tenant_context import get_current_school_id, is_genesis_root
        
        # 1. Genesis Root Exception: Unfiltered access for the platform admin
        if is_genesis_root():
            return queryset

        # 2. Institutional Lockdown: Filter by active school context
        school_id = get_current_school_id()
        if school_id:
            return queryset.filter(school_id=school_id)
            
        # 3. Fail-Closed: If no school context and not genesis_root, return zero records
        return queryset.none()

    def get_by_natural_key(self, username):
        """
        Lookup by the globally unique handle. This allows internal tools 
        and standard backends to identify the user uniquely even without 
        a school context.
        """
        # We use the base queryset here to bypass the tenant filter,
        # otherwise we can't find the user to authenticate them.
        return self.get_base_queryset().get(username_handle=username)

    def _create_user(self, username, email, password, **extra_fields):
        # Ensure we don't accidentally create a user without a school 
        # unless it's a superuser.
        from portal.tenant_context import get_current_school_id
        if not extra_fields.get('is_superuser') and not extra_fields.get('school'):
            school_id = get_current_school_id()
            if school_id:
                extra_fields['school_id'] = school_id
        return super()._create_user(username, email, password, **extra_fields)

from portal.mixins import TenantAwareModel

class User(AbstractUser, TenantAwareModel):
    """
    Core User model for the GenesisOs Platform.
    Handles authentication and Role-Based Access Control (RBAC).
    """
    uuid = models.UUIDField(default=uuid.uuid4, editable=False, unique=True)
    
    # Globally unique identifier used by Django Auth
    # Format: username@subdomain (e.g. admin@adacademy)
    username_handle = models.CharField(
        max_length=255, 
        unique=True,
        null=True,
        blank=True,
        help_text="The formal institutional title (e.g., Advanced Dominion Academy).",
    )

    # Overriding the school field to allow NULL for global platform administrators
    school = models.ForeignKey(
        'accounts.School', 
        on_delete=models.CASCADE,
        related_name="user_records",
        null=True, 
        blank=True
    )
    class Role(models.TextChoices):
        ADMIN = 'ADMIN', 'Admin'
        STAFF = 'STAFF', 'Staff'
        STUDENT = 'STUDENT', 'Student'
        PARENT = 'PARENT', 'Parent'
        SALES = 'SALES', 'Sales'
        AMBASSADOR = 'AMBASSADOR', 'Ambassador'
 

    username_validator = UnicodeUsernameValidator()

    # Redefine username to be unique ONLY per school
    username = models.CharField(
        _('username'),
        max_length=150,
        help_text=_('Required. 150 characters or fewer. Letters, digits and @/./+/-/_ only.'),
        validators=[username_validator],
        unique=False, # We use UniqueConstraint instead
    )

    # Redefine email to confirm it is NOT globally unique, and allows NULL for optional student emails
    email = models.EmailField(_('email address'), blank=True, null=True, unique=False)


    # In West African school systems, 'surname' is the standard for 'last_name'.
    # AbstractUser already provides 'first_name' and 'last_name'.
    other_names = models.CharField(max_length=100, blank=True, null=True)
    
    role = models.CharField(
        max_length=20, 
        choices=Role.choices, 
        default=Role.STUDENT
    )

    # Custom, tenant-scoped roles (non-hardcoded). Kept alongside the legacy
    # `role` CharField for backward compatibility. New development should
    # prefer `roles` for multi-role assignment and permission checks.
    roles = models.ManyToManyField('accounts.Role', blank=True, related_name='users')
    
    # All users require approval by default.
    is_approved = models.BooleanField(default=False)
    
    objects = TenantAwareUserManager()
    unfiltered_objects = models.Manager()

    # Authentication Configuration
    USERNAME_FIELD = 'username_handle'
    REQUIRED_FIELDS = ['username', 'first_name', 'last_name']

    def __str__(self):
        full_name = f"{self.last_name}, {self.first_name}"
        if self.other_names:
            full_name += f" {self.other_names}"
        return f"{full_name} ({self.get_role_display()})"
    
    def save(self, *args, **kwargs):
        # 1. Enforce school context early if missing (mirrors TenantAwareModel logic)
        # This is critical because username_handle calculation depends on self.school.subdomain
        if not self.school_id and not self.is_superuser:
            from portal.tenant_context import get_current_school_id
            context_school_id = get_current_school_id()
            if context_school_id:
                self.school_id = context_school_id

        # 2. Force-sync the unique handle for auth to prevent mismatches
        if self.school_id:
            # We need the subdomain. Fetch directly from the DB to avoid relation cache issues.
            subdomain = School.objects.filter(id=self.school_id).values_list('subdomain', flat=True).first()
            if subdomain:
                self.username_handle = f"{self.username}@{subdomain}"
        else:
            # Global platform admins (superusers) use their username directly
            if not self.username_handle:
                self.username_handle = self.username

        # 3. Superusers are automatically admins and approved
        if self.is_superuser:
            self.role = self.Role.ADMIN
            self.is_approved = True
        elif self.is_staff and self.role == self.Role.ADMIN:
            self.is_approved = True
            
        # 3. Email Normalization (Force-to-Null)
        # Ensures that empty or whitespace strings don't collide in the unique constraint.
        if self.email is not None:
            self.email = self.email.strip()
            if not self.email:
                self.email = None

        super().save(*args, **kwargs)

    class Meta:
        db_table = 'portal_user'
        constraints = [
            models.UniqueConstraint(fields=['school', 'username'], name='unique_username_per_school'),
            models.UniqueConstraint(
                fields=['school', 'email'], 
                name='unique_email_per_school',
                condition=models.Q(email__isnull=False) & ~models.Q(email='')
            ),
        ]

def admin_profile_path(instance, filename):
    return tenant_directory_path(instance, filename, prefix='admin/photos')

class AdminProfile(TenantAwareModel):
    """
    Role-specific profile for Institutional Administrators.
    Stores metadata not present in the core User model.
    """
    school = models.ForeignKey(
        'accounts.School', 
        on_delete=models.CASCADE,
        related_name="admin_profile_records",
        null=True, 
        blank=True
    )
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='admin_profile')
    profile_picture = models.ImageField(upload_to=admin_profile_path, blank=True, null=True)
    phone_number = models.CharField(max_length=20, blank=True, null=True)
    bio = models.TextField(blank=True, null=True)
    
    # Audit metadata
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_adminprofile'

    def save(self, *args, **kwargs):
        # Synchronize institutional context to parent User
        if self.school_id and self.user_id:
            # We use .update() followed by a fresh save on User if handle needs sync,
            # or simply ensure User has the school.
            if self.user.school_id != self.school_id:
                self.user.school_id = self.school_id
                self.user.save(update_fields=['school', 'username_handle'])
                
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Admin Profile: {self.user.get_full_name()}"


class SecurityAuditLog(models.Model):
    class EventType(models.TextChoices):
        LOGIN = 'LOGIN', 'Login'
        TOKEN_REFRESH = 'TOKEN_REFRESH', 'Token Refresh'
        LOGOUT = 'LOGOUT', 'Logout'
        PASSWORD_CHANGE = 'PASSWORD_CHANGE', 'Password Change'
        IDENTITY_CHANGE = 'IDENTITY_CHANGE', 'Identity Change'
        PROFILE_UPDATE = 'PROFILE_UPDATE', 'Profile Update'
        LOCKOUT = 'LOCKOUT', 'Lockout'

    class Outcome(models.TextChoices):
        SUCCESS = 'SUCCESS', 'Success'
        FAILURE = 'FAILURE', 'Failure'
        LOCKED = 'LOCKED', 'Locked'
        INFO = 'INFO', 'Info'

    school = models.ForeignKey(
        'accounts.School',
        on_delete=models.DO_NOTHING,
        related_name='security_audit_logs',
        null=True,
        blank=True,
        db_constraint=False,
    )
    user = models.ForeignKey(
        'accounts.User',
        on_delete=models.DO_NOTHING,
        related_name='security_audit_logs',
        null=True,
        blank=True,
        db_constraint=False,
    )
    identifier = models.CharField(max_length=255, blank=True)
    event_type = models.CharField(max_length=40, choices=EventType.choices)
    outcome = models.CharField(max_length=20, choices=Outcome.choices)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.TextField(blank=True)
    description = models.CharField(max_length=255, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_securityauditlog'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['user', 'created_at']),
            models.Index(fields=['school', 'created_at']),
            models.Index(fields=['identifier', 'created_at']),
            models.Index(fields=['event_type', 'created_at']),
        ]

    def save(self, *args, **kwargs):
        from django.core.exceptions import ValidationError
        if self.pk:
            raise ValidationError("Security audit logs are immutable and cannot be modified.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        from django.core.exceptions import ValidationError
        raise ValidationError("Security audit logs are immutable and cannot be deleted.")

    def __str__(self):
        subject = self.user.username if self.user_id else self.identifier or 'anonymous'
        return f'{self.get_event_type_display()} {self.outcome} for {subject}'

class SubscriptionFeature(models.Model):
    """
    Individual SaaS features that can be assigned to subscription plans.
    """
    name = models.CharField(max_length=100, help_text="e.g. 'Grade Entry (Excel)'")
    code = models.CharField(max_length=100, unique=True, help_text="Internal code for backend checks, e.g. 'grade_entry_excel'")
    capability_code = models.CharField(
        max_length=100, 
        unique=True, 
        null=True, 
        blank=True, 
        help_text="Delegated capability code in CAPABILITY_REGISTRY guarded by this feature, e.g. 'exams.manage_mock_exams'"
    )
    description = models.TextField(blank=True, null=True)

    class Meta:
        db_table = 'portal_subscriptionfeature'

    def __str__(self):
        return f"{self.name} ({self.code})"

class SubscriptionPlan(models.Model):
    """
    Subscription tiers grouping multiple features together.
    """
    name = models.CharField(max_length=100, unique=True, help_text="e.g. 'Core', 'Convenience', 'Super Intelligence'")
    features = models.ManyToManyField(SubscriptionFeature, blank=True, related_name='plans')
    base_price_per_student = models.DecimalField(max_digits=10, decimal_places=2, default=8.00, help_text="Default base price per student for this tier.")
    
    class Meta:
        db_table = 'portal_subscriptionplan'

    def __str__(self):
        return self.name

class SchoolSubscription(models.Model):
    """
    SaaS subscription details for a Genesis OS tenant (School).

    Pricing is derived from the assigned `plan` (see `effective_price_per_student`).
    `price_per_student` is an optional per-school override for negotiated deals.
    """
    class Status(models.TextChoices):
        ACTIVE = 'ACTIVE', 'Active'
        PAST_DUE = 'PAST_DUE', 'Past Due'
        CANCELED = 'CANCELED', 'Canceled'
        TRIALING = 'TRIALING', 'Trialing'
        FREE_LAUNCH = 'FREE_LAUNCH', 'Free Launch'

    class BillingCycle(models.TextChoices):
        TERM = 'TERM', 'Per Term'
        MONTH = 'MONTH', 'Monthly'
        YEAR = 'YEAR', 'Annual'

    school = models.OneToOneField(
        School, 
        on_delete=models.CASCADE, 
        related_name='subscription'
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.FREE_LAUNCH)
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.SET_NULL, null=True, blank=True, related_name='subscriptions')
    price_per_student = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        default=None,
        help_text=(
            "Optional per-school override of the per-student price. Leave empty "
            "to derive the price from the assigned plan's base_price_per_student."
        ),
    )
    billing_cycle = models.CharField(
        max_length=10,
        choices=BillingCycle.choices,
        default=BillingCycle.TERM,
        help_text="Cadence each invoice covers; mirrors the catalog's pricing.billing_cycle.",
    )
    paystack_customer_code = models.CharField(max_length=100, blank=True, null=True)
    paystack_subscription_code = models.CharField(max_length=100, blank=True, null=True)
    current_period_end = models.DateTimeField(blank=True, null=True, help_text="When the current subscription cycle ends.")
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'portal_schoolsubscription'

    @property
    def is_in_good_standing(self):
        return self.status in [
            self.Status.ACTIVE,
            self.Status.TRIALING,
            self.Status.FREE_LAUNCH,
        ]

    @property
    def effective_price_per_student(self):
        """
        The per-student price actually billed each cycle.

        Derived from the assigned plan's `base_price_per_student`. An explicit
        per-school override in `price_per_student` takes precedence when set.
        Returns None when neither is configured, so callers can surface a
        configuration error instead of silently billing a stale default.
        """
        if self.price_per_student is not None:
            return self.price_per_student
        if self.plan_id is not None:
            return self.plan.base_price_per_student
        return None

    @property
    def price_source(self):
        """Where `effective_price_per_student` came from: 'override', 'plan' or None."""
        if self.price_per_student is not None:
            return 'override'
        if self.plan_id is not None:
            return 'plan'
        return None

    @property
    def can_send_sms(self):
        return self.is_in_good_standing and self.plan is not None and self.plan.features.filter(code='comm_sms').exists()

    @property
    def can_send_email(self):
        return self.is_in_good_standing and self.plan is not None and self.plan.features.filter(code='comm_email').exists()

    def __str__(self):
        plan_name = self.plan.name if self.plan else "No Plan"
        return f"{self.school.name} - {self.status} ({plan_name})"


class SubscriptionInvoice(models.Model):
    """
    Append-only ledger of invoices generated for the SaaS subscription.

    Each invoice snapshots the plan, per-student price and billing period it was
    raised under, so historical amounts stay reconcilable even after the plan
    catalogue or a per-school override changes.
    """
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        PAID = 'PAID', 'Paid'
        FAILED = 'FAILED', 'Failed'
        VOID = 'VOID', 'Void'

    subscription = models.ForeignKey(
        SchoolSubscription, 
        on_delete=models.PROTECT, 
        related_name='invoices'
    )
    amount_due = models.DecimalField(max_digits=12, decimal_places=2)
    student_count_at_billing = models.IntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    paystack_reference = models.CharField(max_length=150, unique=True, db_index=True)

    # --- Billing snapshot (immutable once issued) ---
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='invoices',
        help_text="Plan the invoice was priced against, captured at issue time.",
    )
    price_per_student = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Per-student price applied when this invoice was raised.",
    )
    billing_cycle = models.CharField(
        max_length=10,
        choices=SchoolSubscription.BillingCycle.choices,
        default=SchoolSubscription.BillingCycle.TERM,
        help_text="Cadence this invoice covers, captured at issue time.",
    )
    period_start = models.DateTimeField(blank=True, null=True)
    period_end = models.DateTimeField(blank=True, null=True)
    
    issued_at = models.DateTimeField(auto_now_add=True)
    paid_at = models.DateTimeField(blank=True, null=True)
    
    class Meta:
        db_table = 'portal_subscriptioninvoice'
        ordering = ['-issued_at']

    def __str__(self):
        return f"Invoice {self.paystack_reference} - {self.status}"
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver
from django.core.cache import cache

@receiver(post_save, sender=SchoolSubscription)
@receiver(post_delete, sender=SchoolSubscription)
def invalidate_subscription_cache(sender, instance, **kwargs):
    cache_key = f'school_subscription_status_{instance.school_id}'
    cache.delete(cache_key)

class OneTimePassword(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='otps')
    code = models.CharField(max_length=255)  # Hashed OTP code
    delivery_channel = models.CharField(max_length=50, default='SMS')
    attempt_count = models.IntegerField(default=0)
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'portal_onetimepassword'
        ordering = ['-created_at']

    def is_valid(self):
        from django.utils import timezone
        return not self.is_used and timezone.now() <= self.expires_at

    def __str__(self):
        return f"OTP for {self.user.username_handle}"
