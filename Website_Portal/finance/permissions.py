"""
Finance Platform — Permission Registry
========================================
Phase 0 Deliverable: Centralized registry of all Finance Platform permissions.

These permissions are:
  1. Declared as Django model Meta.permissions (triggers migration creation)
  2. Listed here in FinancePermissions for programmatic reference
  3. Documented with their consumer phases and UI registration

Django permission codenames follow the pattern: finance.<codename>
Full permission string: finance.<codename>  (e.g. "finance.access")

Where permissions are declared on models:
  - finance.access, finance.view_dashboard, finance.manage_settings
    → FinanceSettings.Meta.permissions  (Phase 0)
  - finance.view_fee_structures, finance.manage_fee_structures
    → FeeCategory.Meta.permissions       (Phase 2)
  - finance.record_payments, finance.issue_invoices
    → Invoice.Meta.permissions / PaymentReceipt.Meta.permissions (Phase 2/3)
  - etc.

Why list them here too?
  The views, frontend permission gates, and AdminPermissions.jsx all need
  to reference permission strings programmatically. Having them in one place
  prevents typos and makes it easy to enumerate all finance permissions for
  the settings/status API endpoint.

Frontend registration:
  AdminPermissions.jsx already maps 'finance' → 'Financial Management' via
  APP_CATEGORY_MAP. No frontend change needed — Django's migrate command
  creates the Permission rows, and the existing listRolePermissions() API
  returns them automatically.
"""


class FinancePermissions:
    """
    Central registry of all Finance Platform Django permission codenames.

    Usage:
        from finance.permissions import FinancePermissions
        user.has_perm(f"finance.{FinancePermissions.ACCESS}")
        # or
        user.has_perm("finance.access")
    permissions = [
        # Phase 0 Permissions
        ("access", "Can access the Finance module"),
        ("view_dashboard", "Can view the main finance dashboard"),
        ("manage_settings", "Can manage finance platform settings"),
        ("view_configuration", "Can view finance configurations"),
        
        # Phase 1 Permissions
        ("view_student_financial_profile", "Can view a student's financial profile"),
        ("create_student_financial_profile", "Can create a student financial profile"),
        ("edit_student_financial_profile", "Can edit a student financial profile"),
        ("view_financial_status", "Can view basic financial status without seeing details"),

        # Phase 2 Permissions
        ("view_fee_categories", "Can view fee categories"),
        ("manage_fee_categories", "Can create, edit, archive fee categories"),
        ("view_fee_structures", "Can view fee structures"),
        ("manage_fee_structures", "Can create and edit fee structures"),
        ("generate_student_charges", "Can generate charges"),
        ("cancel_student_charge", "Can cancel generated charges"),
        ("view_student_charges", "Can view student charges"),
    ]
    """

    # Phase 0 — Foundation Access
    ACCESS = "access"
    VIEW_DASHBOARD = "view_dashboard"
    MANAGE_SETTINGS = "manage_settings"
    VIEW_CONFIGURATION = "view_configuration"

    # Phase 1 — Student Financial Foundation
    VIEW_STUDENT_FINANCIAL_PROFILE = "view_student_financial_profile"
    CREATE_STUDENT_FINANCIAL_PROFILE = "create_student_financial_profile"
    EDIT_STUDENT_FINANCIAL_PROFILE = "edit_student_financial_profile"
    VIEW_FINANCIAL_STATUS = "view_financial_status"

    # Phase 2 — Billing Engine
    VIEW_FEE_CATEGORIES = "view_fee_categories"
    MANAGE_FEE_CATEGORIES = "manage_fee_categories"
    VIEW_FEE_STRUCTURES = "view_fee_structures"
    MANAGE_FEE_STRUCTURES = "manage_fee_structures"
    GENERATE_STUDENT_CHARGES = "generate_student_charges"
    CANCEL_STUDENT_CHARGE = "cancel_student_charge"
    VIEW_STUDENT_CHARGES = "view_student_charges"
    ISSUE_INVOICES = "issue_invoices"
    CANCEL_INVOICES = "cancel_invoices"

    # Phase 3 - Payment Engine
    RECORD_PAYMENT = "record_payment"
    VIEW_PAYMENTS = "view_payments"
    VIEW_RECEIPTS = "view_receipts"
    REPRINT_RECEIPTS = "reprint_receipts"
    REVERSE_PAYMENT = "reverse_payment"
    APPROVE_PAYMENT_REVERSAL = "approve_payment_reversal"
    VIEW_PAYMENT_HISTORY = "view_payment_history"

    # Phase 4 - Cashier Operations
    OPEN_CASH_SESSION = "open_cash_session"
    CLOSE_CASH_SESSION = "close_cash_session"
    VIEW_CASH_SESSIONS = "view_cash_sessions"
    REVIEW_CASH_SESSION = "review_cash_session"
    MANAGE_CASH_VARIANCES = "manage_cash_variances"
    VIEW_DAILY_COLLECTIONS = "view_daily_collections"

    # Phase 5 — Student Statements
    VIEW_STUDENT_STATEMENTS = "view_student_statements"
    EXPORT_STATEMENTS = "export_statements"

    # Phase 5 — Cashier Operations
    MANAGE_CASHIER_SESSIONS = "manage_cashier_sessions"

    # Phase 5 — Financial Adjustments
    VIEW_ADJUSTMENTS = "view_adjustments"
    CREATE_ADJUSTMENT = "create_adjustment"
    EDIT_ADJUSTMENT = "edit_adjustment"
    APPROVE_ADJUSTMENT = "approve_adjustment"
    CANCEL_ADJUSTMENT = "cancel_adjustment"
    VIEW_ADJUSTMENT_HISTORY = "view_adjustment_history"

    # Phase 7 — Approvals
    APPROVE_FINANCIAL_ACTIONS = "approve_financial_actions"

    # Phase 8 — Audit
    VIEW_AUDIT_TRAIL = "view_audit_trail"
    EXPORT_FINANCIAL_AUDIT = "export_financial_audit"

    # Phase 6 — Finance Reporting & Operational Intelligence
    VIEW_REPORTS = "view_reports"
    EXPORT_REPORTS = "export_reports"
    VIEW_COLLECTIONS = "view_collections"
    VIEW_OUTSTANDING_BALANCES = "view_outstanding_balances"
    VIEW_CASHIER_REPORTS = "view_cashier_reports"
    VIEW_ADJUSTMENT_REPORTS = "view_adjustment_reports"

    # Phase 12 — General Ledger
    MANAGE_CHART_OF_ACCOUNTS = "manage_chart_of_accounts"
    VIEW_LEDGER_REPORTS = "view_ledger_reports"

    # Phase 13 — Bank Reconciliation
    MANAGE_BANK_RECONCILIATION = "manage_bank_reconciliation"

    # Convenience: All codenames (for the status API permissions map)
    ALL_CODENAMES = [
        ACCESS, VIEW_DASHBOARD, MANAGE_SETTINGS, VIEW_CONFIGURATION,
        VIEW_STUDENT_FINANCIAL_PROFILE, CREATE_STUDENT_FINANCIAL_PROFILE, 
        EDIT_STUDENT_FINANCIAL_PROFILE, VIEW_FINANCIAL_STATUS,
        VIEW_FEE_STRUCTURES, MANAGE_FEE_STRUCTURES, ISSUE_INVOICES, CANCEL_INVOICES,
        RECORD_PAYMENT, VIEW_PAYMENTS, VIEW_RECEIPTS, REPRINT_RECEIPTS,
        REVERSE_PAYMENT, APPROVE_PAYMENT_REVERSAL, VIEW_PAYMENT_HISTORY,
        OPEN_CASH_SESSION, CLOSE_CASH_SESSION, VIEW_CASH_SESSIONS,
        REVIEW_CASH_SESSION, MANAGE_CASH_VARIANCES, VIEW_DAILY_COLLECTIONS,
        VIEW_STUDENT_STATEMENTS, EXPORT_STATEMENTS,
        MANAGE_CASHIER_SESSIONS,
        VIEW_ADJUSTMENTS, CREATE_ADJUSTMENT, EDIT_ADJUSTMENT, 
        APPROVE_ADJUSTMENT, CANCEL_ADJUSTMENT, VIEW_ADJUSTMENT_HISTORY,
        APPROVE_FINANCIAL_ACTIONS,
        VIEW_AUDIT_TRAIL, EXPORT_FINANCIAL_AUDIT,
        VIEW_REPORTS, EXPORT_REPORTS, VIEW_COLLECTIONS,
        VIEW_OUTSTANDING_BALANCES, VIEW_CASHIER_REPORTS, VIEW_ADJUSTMENT_REPORTS,
        MANAGE_CHART_OF_ACCOUNTS, VIEW_LEDGER_REPORTS,
        MANAGE_BANK_RECONCILIATION,
    ]
