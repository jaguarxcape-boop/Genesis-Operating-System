import uuid
from decimal import Decimal
from django.db import models
from django.conf import settings
from django.utils import timezone
from django.core.validators import MinValueValidator
from django.core.exceptions import ValidationError

from finance.base_models import FinanceTenantAwareModel


class CashierSession(FinanceTenantAwareModel):
    """
    Represents a shift or session for a specific cashier.
    Tracks all payments collected by the cashier during this session.
    Only one session can be open per cashier at a time.
    """

    class SessionStatus(models.TextChoices):
        OPEN = "OPEN", "Open"
        CLOSED = "CLOSED", "Closed - Pending Review"
        BALANCED = "BALANCED", "Balanced"
        DISCREPANCY = "DISCREPANCY", "Discrepancy Noted"
        REVIEWED = "REVIEWED", "Reviewed & Resolved"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # NOTE: session_number is intentionally NOT globally unique. It is scoped to
    # (school, session_number) via the unique constraint in Meta. The number is
    # generated from the school abbreviation (which is NOT globally unique), so
    # making it globally unique would cause cross-tenant collisions where two
    # schools with the same abbreviation cannot both open sessions.
    session_number = models.CharField(max_length=50, editable=False)
    
    cashier = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="cashier_sessions",
        help_text="The user operating this session."
    )
    
    status = models.CharField(
        max_length=20,
        choices=SessionStatus.choices,
        default=SessionStatus.OPEN,
        db_index=True
    )
    
    opened_at = models.DateTimeField(default=timezone.now, editable=False)
    closed_at = models.DateTimeField(null=True, blank=True)
    
    opening_float = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
        help_text="Initial cash in the drawer at session start."
    )
    
    expected_cash = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        null=True, 
        blank=True,
        help_text="System-calculated expected cash (Float + Cash Payments) upon closure."
    )
    
    actual_cash = models.DecimalField(
        max_digits=12, 
        decimal_places=2, 
        null=True, 
        blank=True,
        validators=[MinValueValidator(Decimal('0.00'))],
        help_text="Physical cash counted by the cashier upon closure."
    )
    
    cash_variance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Actual - Expected. Negative means short, positive means over."
    )

    actual_momo = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.00'))],
        help_text="Physical MoMo wallet balance counted by the cashier upon closure."
    )

    momo_variance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="actual_momo - total_mobile_money. Negative=short, positive=over."
    )

    actual_bank = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.00'))],
        help_text="Bank/cheque deposits counted by the cashier upon closure."
    )

    bank_variance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="actual_bank - total_bank. Negative=short, positive=over."
    )

    total_mobile_money = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal('0.00'),
        help_text="Snapshot of MoMo collections when session closed."
    )
    total_bank = models.DecimalField(
        max_digits=12, decimal_places=2, default=Decimal('0.00'),
        help_text="Snapshot of Bank collections when session closed."
    )
    
    closed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True, blank=True,
        related_name="closed_cashier_sessions",
        help_text="Usually the cashier, but a supervisor could force-close."
    )
    
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True, blank=True,
        related_name="reviewed_cashier_sessions"
    )
    
    notes = models.TextField(blank=True, help_text="Cashier closing notes or variance explanation.")
    review_notes = models.TextField(blank=True, help_text="Supervisor review notes.")

    reconciled_modes = models.JSONField(
        null=True,
        blank=True,
        help_text=(
            "Snapshot of per-mode reconciliation (cash, momo, bank, online) "
            "captured at close time. Includes the tolerance values that were in "
            "effect so that later policy changes do not retroactively alter "
            "historical sessions."
        ),
    )

    class Meta:
        db_table = "finance_cashier_session"
        ordering = ["-opened_at"]
        verbose_name = "Cashier Session"
        verbose_name_plural = "Cashier Sessions"
        # Ensure a cashier can only have ONE open session at a time
        constraints = [
            models.UniqueConstraint(
                fields=['cashier', 'status'],
                condition=models.Q(status="OPEN"),
                name="unique_open_session_per_cashier"
            ),
            # A given session_number is unique within a school (tenant). This keeps
            # numbering clean per tenant without breaking cross-tenant isolation
            # when two schools happen to share the same abbreviation.
            models.UniqueConstraint(
                fields=['school', 'session_number'],
                name="unique_session_number_per_school"
            ),
        ]

    def __str__(self):
        return f"{self.session_number} ({self.cashier.get_full_name()})"
