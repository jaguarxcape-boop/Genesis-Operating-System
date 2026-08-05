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

    # -----------------------------------------------------------------------
    # Meta
    # -----------------------------------------------------------------------
    class Meta:
        db_table = "finance_settings"
        verbose_name = "Finance Settings"
        verbose_name_plural = "Finance Settings"
        permissions = [
            # Phase 0 — Foundation
            ("access", "Can access the Finance Platform module"),
            ("view_dashboard", "Can view the Finance Dashboard workspace"),
            ("manage_settings", "Can view and modify Finance Platform settings for their institution"),
            ("view_configuration", "Can view Finance fee categories and structure configuration"),
            # Phase 2 — Billing Engine (declared here so migrate creates them before Phase 2 code ships)
            ("view_fee_structures", "Can view fee structure configurations"),
            ("manage_fee_structures", "Can create and modify fee structures and categories"),
            ("issue_invoices", "Can generate and issue invoices to students"),
            ("cancel_invoices", "Can cancel outstanding invoices (requires approval)"),
            # Phase 3 — Payment Engine
            ("record_payments", "Can record student fee payments and issue receipts"),
            ("void_receipts", "Can void erroneous payment receipts (creates reversal entry)"),
            ("manage_overpayments", "Can manage student overpayments and carry-forward credits"),
            # Phase 4 — Student Statements
            ("view_student_statements", "Can view individual student financial statements"),
            ("export_statements", "Can export student financial statements to PDF or CSV"),
            # Phase 5 — Cashier Operations
            ("manage_cashier_sessions", "Can open, close, and reconcile cashier drawer sessions"),
            # Phase 6 — Discounts & Scholarships
            ("manage_waivers_discounts", "Can grant fee waivers, discounts, and scholarship credits"),
            # Phase 7 — Approvals
            ("approve_financial_actions", "Can approve escalated financial actions (waivers, refunds, reversals)"),
            # Phase 8 — Audit
            ("view_audit_trail", "Can view the Finance Platform immutable audit trail"),
            ("export_financial_audit", "Can export financial audit logs for compliance"),
            # Phase 6 — Finance Reporting & Operational Intelligence
            ("view_reports", "Can access the Finance Reporting workspace"),
            ("export_reports", "Can export financial reports (CSV/Excel)"),
            ("view_collections", "Can view detailed fee collections reports"),
            ("view_outstanding_balances", "Can view and filter outstanding student balances"),
            ("view_cashier_reports", "Can view cashier performance reports"),
            ("view_adjustment_reports", "Can view financial adjustments reports"),
            # Phase 7 — Accounting Core
            ("view_chart_of_accounts", "Can view the General Ledger Chart of Accounts"),
            ("manage_chart_of_accounts", "Can create and modify the General Ledger Chart of Accounts"),
            ("view_journals", "Can view Journal Entries"),
            ("create_journal", "Can create Draft Journal Entries"),
            ("post_journal", "Can post Journal Entries to the ledger"),
            ("view_general_ledger", "Can view the General Ledger and running balances"),
            ("view_accounting_periods", "Can view Accounting Periods"),
            ("manage_accounting_periods", "Can open, close, and lock Accounting Periods"),
            # Phase 13 — Bank Reconciliation
            ("manage_bank_reconciliation", "Can perform bank statement reconciliation"),
            # Phase 8 — Posting Rules Engine
            ("view_posting_rules", "Can view Posting Rules configuration"),
            ("manage_posting_rules", "Can create and modify Posting Rules"),
            ("view_financial_events", "Can view immutable Financial Events log"),
            ("retry_failed_postings", "Can manually trigger retry for failed financial events"),
            # Phase 9 — Fiscal Controls
            ("view_fiscal_calendar", "Can view Fiscal Years and Accounting Periods"),
            ("manage_fiscal_calendar", "Can create and modify Fiscal Years"),
            ("close_period", "Can close Accounting Periods"),
            ("reopen_period", "Can reopen closed Accounting Periods"),
            ("lock_period", "Can lock Accounting Periods"),
            ("close_fiscal_year", "Can close Fiscal Years"),
            # Phase 10 — Financial Statements
            ("view_trial_balance", "Can view Trial Balance"),
            ("view_income_statement", "Can view Income Statement"),
            ("view_balance_sheet", "Can view Balance Sheet"),
            ("view_cash_flow", "Can view Cash Flow Statement"),
            ("view_general_ledger_reports", "Can view General Ledger Reports"),
            ("export_financial_reports", "Can export Financial Reports"),
            # Phase 11 — Bank Reconciliation & Cash Management
            ("view_bank_accounts", "Can view Bank Accounts"),
            ("manage_bank_accounts", "Can manage Bank Accounts"),
            ("import_bank_statements", "Can import Bank Statements"),
            ("view_bank_reconciliation", "Can view Bank Reconciliations"),
            ("perform_bank_reconciliation", "Can perform Bank Reconciliations"),
            ("view_cash_position", "Can view Cash Position Dashboard"),
            # Phase 12 — Multi-Tenant Payments Platform
            ("manage_payment_gateways", "Can manage Payment Gateways"),
            ("view_payment_transactions", "Can view Payment Transactions"),
            ("verify_payments", "Can verify payments manually"),
            ("manage_online_payments", "Can manage online payments"),
            ("view_settlement_reports", "Can view Settlement Reports"),
            ("view_webhook_logs", "Can view Webhook Logs"),
            ("manage_pricing_policies", "Can manage Pricing Policies"),
            # Phase 13 — Payroll & HR Finance Integration
            ("view_payroll", "Can view Payroll"),
            ("manage_payroll", "Can manage Payroll configurations"),
            ("process_payroll", "Can process Draft Payroll"),
            ("approve_payroll", "Can approve Payroll"),
            ("manage_salary_structures", "Can manage Salary Structures"),
            ("view_payslips", "Can view all Payslips"),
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
            # Auto-provision Ghana Chart of Accounts, PostingRules, FiscalYear
            # and AccountingPeriod so the accounting engine works out of the box.
            try:
                from finance.default_setup import seed_default_accounting_setup
                seed_default_accounting_setup(school, user=None)
            except Exception as seed_err:  # pragma: no cover
                logger.error(
                    "[FinanceSettings] Failed to seed default accounting setup for %s: %s",
                    school.subdomain,
                    seed_err,
                )
        return obj
