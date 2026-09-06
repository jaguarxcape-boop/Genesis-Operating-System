"""
Finance Platform — Finance Settings Model
==========================================
Phase 0 Deliverable: Per-tenant Finance Settings.

This model stores every institution-level financial policy configuration.
It is the single source of truth for all finance behavior that varies
by institution.

Design principles:
  - ONE row per school. Enforced by OneToOneField on School.
  - All fields have sensible defaults for a basic Ghanaian primary school.
  - Every field is documented with its purpose, phase dependency, and the
    enum it references.
  - Fields that belong to future phases are present with defaults to avoid
    future migrations that would require data backfills on existing tenants.

Why define future-phase fields now?
  Settings are the configuration layer that future engines read. If we add
  a setting in Phase 5 (Cashier Operations), every existing tenant gets the
  default value automatically via the migration's default=. This is far
  cleaner than running a data migration later to populate settings for all
  existing schools.

Depends on:
  - finance.base_models.FinanceAuditableModel
  - finance.constants (all policy enums)
Used by:
  - Every finance service and engine (reads settings at runtime)
  - Finance Admin UI (settings page)
"""

import logging
from decimal import Decimal

from django.db import models
from django.core.validators import MinValueValidator, MaxValueValidator

from finance.base_models import FinanceAuditableModel
from finance.constants import (
    Currency,
    CarryForwardPolicy,
    RevenueRecognitionPolicy,
    LateFeeType,
    RoundingMode,
)

logger = logging.getLogger("finance")


class FinanceSettings(FinanceAuditableModel):
    """
    Per-tenant Finance Platform configuration.

    Automatically created with defaults when the Finance module is first
    accessed for a school (lazy initialization via get_or_create in service
    layer — NOT via post_save signal to avoid circular import issues at
    app startup).

    Sections:
      1. Currency & Locale
      2. Document Numbering Formats
      3. Billing & Payment Policy
      4. Carry-Forward & Year-End Policy
      5. Clearance Integration
      6. Future Phase Extensions (placeholder fields with defaults)
    """

    # -----------------------------------------------------------------------
    # Relationship: One-per-school
    # -----------------------------------------------------------------------
    school = models.OneToOneField(
        "accounts.School",
        on_delete=models.CASCADE,
        related_name="finance_settings",
        help_text="The school this configuration applies to.",
    )

    # -----------------------------------------------------------------------
    # Section 1: Currency & Locale
    # -----------------------------------------------------------------------
    primary_currency = models.CharField(
        max_length=3,
        choices=Currency.choices,
        default=Currency.GHS,
        help_text=(
            "The currency used for all financial operations at this institution. "
            "Ghana Cedi (GHS) is the default for Ghanaian schools. "
            "All stored amounts are in this currency."
        ),
    )
    rounding_mode = models.CharField(
        max_length=30,
        choices=RoundingMode.choices,
        default=RoundingMode.ROUND_HALF_UP,
        help_text="How monetary calculations are rounded.",
    )

    # -----------------------------------------------------------------------
    # Section 2: Document Numbering Formats
    # Format variables: {ABBREV} school abbreviation, {YEAR} fiscal year,
    # {SEQ} zero-padded sequential integer.
    # -----------------------------------------------------------------------
    invoice_number_format = models.CharField(
        max_length=100,
        default="{ABBREV}/INV/{YEAR}/{SEQ:05d}",
        help_text=(
            "Template for invoice numbers. "
            "Variables: {ABBREV}, {YEAR}, {SEQ}. "
            "Example: ADA/INV/2026/00041"
        ),
    )
    receipt_number_format = models.CharField(
        max_length=100,
        default="{ABBREV}/REC/{YEAR}/{SEQ:06d}",
        help_text=(
            "Template for receipt numbers. "
            "Example: ADA/REC/2026/000941"
        ),
    )
    account_number_format = models.CharField(
        max_length=100,
        default="ACC-{ABBREV}-{YEAR}-{SEQ:06d}",
        help_text="Template for financial account numbers.",
    )

    # -----------------------------------------------------------------------
    # Section 3: Billing & Payment Policy
    # -----------------------------------------------------------------------
    allow_partial_payments = models.BooleanField(
        default=True,
        help_text=(
            "If True, students may pay a portion of their invoice. "
            "If False, only full payment is accepted."
        ),
    )
    minimum_payment_percentage = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0")), MaxValueValidator(Decimal("100"))],
        help_text=(
            "Minimum payment as a percentage of the total invoice amount. "
            "0.00 means any amount is accepted. "
            "50.00 means at least 50% must be paid."
        ),
    )
    grace_period_days = models.PositiveIntegerField(
        default=14,
        help_text=(
            "Number of days after invoice due_date before late fees apply. "
            "0 = late fees apply immediately on the due date."
        ),
    )
    late_fee_type = models.CharField(
        max_length=20,
        choices=LateFeeType.choices,
        default=LateFeeType.NONE,
        help_text="Type of late fee applied when payment deadline is missed.",
    )
    late_fee_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0"))],
        help_text=(
            "Late fee amount. Interpreted as GHS amount for FLAT type, "
            "or as a percentage (0–100) for PERCENTAGE type."
        ),
    )
    revenue_recognition_policy = models.CharField(
        max_length=30,
        choices=RevenueRecognitionPolicy.choices,
        default=RevenueRecognitionPolicy.ON_INVOICE,
        help_text=(
            "When is tuition/fee revenue recognized in the General Ledger? "
            "ON_INVOICE is the simplest and most appropriate for basic schools."
        ),
    )

    # -----------------------------------------------------------------------
    # Section 4: Carry-Forward & Year-End Policy
    # -----------------------------------------------------------------------
    carry_forward_policy = models.CharField(
        max_length=20,
        choices=CarryForwardPolicy.choices,
        default=CarryForwardPolicy.AUTOMATIC,
        help_text=(
            "What happens to student debt balances at academic year-end? "
            "AUTOMATIC: all unpaid balances carry forward to next year's ledger. "
            "MANUAL: Bursar reviews each case individually. "
            "WRITE_OFF: unpaid balances are written off as bad debt. "
            "NONE: every year starts with a zero balance (prior debt archived)."
        ),
    )
    carry_forward_credits = models.BooleanField(
        default=True,
        help_text=(
            "If True, student overpayments (credit balances) also carry forward "
            "to the next academic year as a credit on the new ledger. "
            "If False, overpayments are refunded or forfeited per refund_policy."
        ),
    )

    # -----------------------------------------------------------------------
    # Section 5: Results Clearance Integration
    # -----------------------------------------------------------------------
    # Note: results_withholding_threshold already lives on accounts.School
    # (migration 0002_school_results_withholding_threshold). The finance
    # platform reads that field directly from the School model rather than
    # duplicating it here, to avoid sync issues.
    #
    # Future: clearance_categories (which fee categories must be fully paid
    # for clearance) will be added in Phase 2 (Billing Engine) once
    # FeeCategory exists.
    finance_clearance_enabled = models.BooleanField(
        default=True,
        help_text=(
            "If True, the results clearance system checks student ledger "
            "balances before releasing academic results. "
            "If False, financial clearance is disabled for this school."
        ),
    )

    # -----------------------------------------------------------------------
    # Section 6: Module Feature Flags (Future Phase Extensions)
    # Defined here in Phase 0 so future migrations only ADD values,
    # never create new columns on existing tenant rows.
    # -----------------------------------------------------------------------
    enable_cashier_sessions = models.BooleanField(
        default=False,
        help_text="Phase 5: Enable Cashier Drawer Session management.",
    )
    enable_online_payments = models.BooleanField(
        default=False,
        help_text="Phase 3: Enable parent self-service online payments via Paystack/Hubtel.",
    )
    enable_general_ledger = models.BooleanField(
        default=False,
        help_text="Phase 12: Enable full General Ledger and Trial Balance reporting.",
    )
    enable_bank_reconciliation = models.BooleanField(
        default=False,
        help_text="Phase 13: Enable bank reconciliation module.",
    )
    enable_advanced_accounting = models.BooleanField(
        default=False,
        help_text=(
            "Show advanced accounting modules on the Finance Dashboard: "
            "Chart of Accounts, Journals, General Ledger, Accounting Periods, "
            "Fiscal Calendar, Posting Rules, and Financial Events."
        ),
        )
    enable_enterprise_modules = models.BooleanField(
        default=False,
        help_text=(
            "Show enterprise modules on the Finance Dashboard: "
            "Executive Dashboard, Budgeting, Fixed Assets, Grants & Funds, "
            "Bank Reconciliation, and Procurement."
        ),
    )
    momo_variance_tolerance = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text=(
            "Allowed difference (in minor currency units) between the counted "
            "MoMo wallet balance and the system total before a session is "
            "flagged DISCREPANCY. Default 0.00 = must reconcile exactly. "
            "Phase 6: Cash Drawer Completion."
        ),
    )
    bank_variance_tolerance = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        help_text=(
            "Allowed difference between counted bank/cheque deposits and the "
            "system total before a session is flagged DISCREPANCY. "
            "Default 0.00 = must reconcile exactly. "
            "Phase 6: Cash Drawer Completion."
        ),
    )

    # -----------------------------------------------------------------------
    # Meta
    # -----------------------------------------------------------------------
    class Meta:
        db_table = "finance_settings"
        verbose_name = "Finance Settings"
        verbose_name_plural = "Finance Settings"
        permissions = [
            ("access", "Access Finance Platform"),
            ("view_dashboard", "View Finance Dashboard"),
            ("manage_billing", "Manage Billing (Fee Categories, Structures, Charges)"),
            ("manage_collections", "Manage Collections (Collect Fees, Reversals, Cashier Sessions)"),
            # Cashier Session granular permissions (Phase 5 harden)
            ("open_cash_session", "Open a Cashier Session"),
            ("close_cash_session", "Close a Cashier Session"),
            ("review_cash_session", "Review a Cashier Session Discrepancy"),
            ("view_cashier_sessions", "View Cashier Sessions"),
            ("view_student_accounts", "View Student Financial Records"),
            ("manage_student_accounts", "Manage Student Financial Records"),
            ("view_student_financial_profile", "View Student Financial Profiles"),
            ("view_student_statements", "View Student Statements"),
            ("view_expenses", "View Expenses"),
            ("manage_expenses", "Manage Expenses"),
            ("approve_expenses", "Approve Expenses"),
            ("view_cashbook", "View Cashbook"),
            ("manage_cashbook", "Manage Cashbook"),
            ("manage_bank_accounts", "Manage Bank Accounts"),
            ("view_reports", "View Finance Reports"),
            ("export_reports", "Export Finance Reports"),
            ("manage_finance_settings", "Manage Finance Settings"),
            ("view_audit_logs", "View Finance Audit Logs"),
            ("manage_disputes", "Manage Dispute Settlements"),
        ]


    def __str__(self):
        return f"Finance Settings — {self.school.name}"

    @classmethod
    def get_for_school(cls, school) -> "FinanceSettings":
        """
        Returns the FinanceSettings for the given school, creating with
        defaults if it does not yet exist.

        This is the canonical way to access finance settings throughout
        the platform. Never query FinanceSettings directly without using
        this method, as it handles first-time initialization.

        Usage:
            settings = FinanceSettings.get_for_school(request.school)
            if settings.allow_partial_payments:
                ...
        """
        obj, created = cls.unfiltered_objects.get_or_create(
            school=school,
            defaults={"created_by": None},
        )
        if created:
            logger.info(
                "[FinanceSettings] Initialized default finance settings for school: %s",
                school.subdomain,
            )
            # Basic school setup no longer requires a complex Chart of Accounts.
        return obj
