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
        user.has_perm(f"finance.{FinancePermissions.VIEW_DASHBOARD}")
    """

    # Aggregated "Supervisor" Permissions
    ACCESS = "access"
    VIEW_DASHBOARD = "view_dashboard"
    MANAGE_BILLING = "manage_billing"
    MANAGE_COLLECTIONS = "manage_collections"

    # Cashier Session granular permissions (Phase 5 harden)
    # A user holding MANAGE_COLLECTIONS implicitly grants all of these.
    OPEN_CASH_SESSION = "open_cash_session"
    CLOSE_CASH_SESSION = "close_cash_session"
    REVIEW_CASH_SESSION = "review_cash_session"
    VIEW_CASHIER_SESSIONS = "view_cashier_sessions"
    VIEW_STUDENT_ACCOUNTS = "view_student_accounts"
    MANAGE_STUDENT_ACCOUNTS = "manage_student_accounts"
    VIEW_STUDENT_FINANCIAL_PROFILE = "view_student_financial_profile"
    VIEW_STUDENT_STATEMENTS = "view_student_statements"
    VIEW_EXPENSES = "view_expenses"
    MANAGE_EXPENSES = "manage_expenses"
    APPROVE_EXPENSES = "approve_expenses"
    VIEW_CASHBOOK = "view_cashbook"
    MANAGE_CASHBOOK = "manage_cashbook"
    MANAGE_BANK_ACCOUNTS = "manage_bank_accounts"
    VIEW_REPORTS = "view_reports"
    EXPORT_REPORTS = "export_reports"
    MANAGE_FINANCE_SETTINGS = "manage_finance_settings"
    VIEW_AUDIT_LOGS = "view_audit_logs"
    MANAGE_DISPUTES = "manage_disputes"

    # Convenience: All codenames (for the status API permissions map)
    ALL_CODENAMES = [
      ACCESS, VIEW_DASHBOARD, MANAGE_BILLING, MANAGE_COLLECTIONS,
        OPEN_CASH_SESSION, CLOSE_CASH_SESSION, REVIEW_CASH_SESSION, VIEW_CASHIER_SESSIONS,
      VIEW_STUDENT_ACCOUNTS, MANAGE_STUDENT_ACCOUNTS, VIEW_STUDENT_FINANCIAL_PROFILE,
      VIEW_STUDENT_STATEMENTS, VIEW_EXPENSES,
        MANAGE_EXPENSES, APPROVE_EXPENSES, VIEW_CASHBOOK, MANAGE_CASHBOOK,
        MANAGE_BANK_ACCOUNTS, VIEW_REPORTS, EXPORT_REPORTS,
        MANAGE_FINANCE_SETTINGS, VIEW_AUDIT_LOGS, MANAGE_DISPUTES
    ]
