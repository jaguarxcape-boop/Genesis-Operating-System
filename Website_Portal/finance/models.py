"""
Finance Platform — Models Entry Point
=======================================
Phase 0 Deliverable: Central models.py that aggregates all finance models
so Django's migration framework discovers them from one place.

Pattern:
  Individual model groups live in dedicated modules for maintainability:
    finance/base_models.py     ← Abstract bases (not discovered by Django)
    finance/numbering.py       ← FinanceSequence + FinanceNumberingService
    finance/settings_model.py  ← FinanceSettings

  This models.py imports and re-exports everything so:
    1. Django migrations discover all concrete models.
    2. External code can do: from finance.models import FinanceSettings
    3. There is a single, authoritative list of Phase 0 models.

Phase 0 concrete models (require migrations):
  - FinanceSequence   (sequential numbering counter)
  - FinanceSettings   (per-tenant finance configuration)

All other Phase 0 constructs (base models, constants, services)
are abstract or pure Python — they require no migrations.
"""

# --- Phase 0: Foundation Models ---
from finance.numbering import FinanceSequence, FinanceNumberingService, DocumentType  # noqa: F401
from finance.settings_model import FinanceSettings  # noqa: F401

# --- Phase 1: Student Financial Foundation ---
from finance.profile_models import StudentFinancialProfile, FinancialAuditLog  # noqa: F401

# --- Phase 2: Billing Foundation ---
from finance.billing_models import FeeCategory, FeeStructure, FeeItem, StudentCharge  # noqa: F401

# --- Phase 3: Payment Foundation ---
from finance.payment_models import StudentPayment, PaymentAllocation, PaymentReversalRequest  # noqa: F401

# --- Phase 4: Cashier Management ---
from finance.cashier_models import CashierSession  # noqa: F401

# --- Phase 5: Financial Adjustments ---
from finance.adjustment_models import FinancialAdjustment, AdjustmentApplication  # noqa: F401

# --- Phase 7 & 9: Accounting Core & Fiscal Controls ---
from finance.accounting_models import (
    Account, AccountingPeriod, JournalEntry, JournalLine,
    FiscalYear, PeriodActionLog
)  # noqa: F401

# --- Phase 8: Posting Rules Engine ---
from finance.posting_models import PostingRule, FinancialEvent  # noqa: F401

# --- Phase 11: Bank Reconciliation & Cash Management ---
from finance.bank_models import (
    BankAccount, BankStatement, BankTransaction,
    ReconciliationSession, ReconciliationEntry
)  # noqa: F401

# --- Phase 12: Gateway & Online Payments ---
from finance.gateway_models import (
    PaymentGateway, PricingPolicy, PaymentTransaction,
    Settlement, WebhookLog
)  # noqa: F401

# --- Phase 13: Payroll & HR Integration ---
from finance.payroll_models import (
    SalaryComponent, SalaryStructure, StaffSalaryAssignment, StatutoryDeductionRule,
    PayrollPeriod, PayrollRun, EmployeeLoan, PayrollItem
)  # noqa: F401

# --- Phase 14: Procurement, Inventory & AP ---
from finance.procurement_models import (
    VendorCategory, Vendor, PurchaseRequisition, PurchaseOrder,
    PurchaseOrderItem, GoodsReceipt, GoodsReceiptItem
)  # noqa: F401
from finance.inventory_models import (
    StoreLocation, StockItem, InventoryTransaction
)  # noqa: F401
from finance.ap_models import (
    SupplierInvoice, AccountsPayable, SupplierPayment
)  # noqa: F401

# --- Phase 15: Budgeting, Fixed Assets, Grants & Multi-Campus ---
from finance.budget_models import (
    Budget, BudgetLine, BudgetRevision, BudgetTransfer
)  # noqa: F401
from finance.asset_models import (
    AssetCategory, FixedAsset, AssetDepreciation, AssetTransfer, AssetMaintenance
)  # noqa: F401
from finance.grant_models import (
    Grant, GrantAllocation, FundTransaction
)  # noqa: F401
from finance.campus_models import (
    Campus, CampusLedger
)  # noqa: F401

# --- Abstract bases: imported for convenience but not re-exported to avoid
# polluting the models namespace with abstract classes ---
# Use: from finance.base_models import FinanceTenantAwareModel
# Do NOT: from finance.models import FinanceTenantAwareModel

__all__ = [
    # Phase 0 — Foundation
    "FinanceSequence",
    "FinanceNumberingService",
    "DocumentType",
    "FinanceSettings",
    # Phase 1 — Student Financial Foundation
    "StudentFinancialProfile",
    "FinancialAuditLog",
    # Phase 2 — Billing Foundation
    "FeeCategory",
    "FeeStructure",
    "FeeItem",
    "StudentCharge",
    # Phase 3 — Payment Foundation
    "StudentPayment",
    "PaymentAllocation",
    "PaymentReversalRequest",
    # Phase 4 — Cashier Management
    "CashierSession",
    # Phase 5 — Financial Adjustments
    "FinancialAdjustment",
    "AdjustmentApplication",
    # Phase 7 & 9 — Accounting Core & Fiscal Controls
    "Account",
    "AccountingPeriod",
    "JournalEntry",
    "JournalLine",
    "FiscalYear",
    "PeriodActionLog",
    # Phase 8 — Posting Rules Engine
    "PostingRule",
    "FinancialEvent",
    # Phase 11 — Bank Reconciliation & Cash Management
    "BankAccount",
    "BankStatement",
    "BankTransaction",
    "ReconciliationSession",
    "ReconciliationEntry",
    # Phase 12 — Online Payments
    "PaymentGateway",
    "PricingPolicy",
    "PaymentTransaction",
    "Settlement",
    "WebhookLog",
    # Phase 13 — Payroll
    "SalaryComponent",
    "SalaryStructure",
    "StaffSalaryAssignment",
    "StatutoryDeductionRule",
    "PayrollPeriod",
    "PayrollRun",
    "EmployeeLoan",
    "PayrollItem",
    # Phase 14 — Procurement & Inventory & AP
    "VendorCategory",
    "Vendor",
    "PurchaseRequisition",
    "PurchaseOrder",
    "PurchaseOrderItem",
    "GoodsReceipt",
    "GoodsReceiptItem",
    "StoreLocation",
    "StockItem",
    "InventoryTransaction",
    "SupplierInvoice",
    "AccountsPayable",
    "SupplierPayment",
    # Phase 15 — Budgeting, Fixed Assets, Grants & Multi-Campus
    "Budget",
    "BudgetLine",
    "BudgetRevision",
    "BudgetTransfer",
    "AssetCategory",
    "FixedAsset",
    "AssetDepreciation",
    "AssetTransfer",
    "AssetMaintenance",
    "Grant",
    "GrantAllocation",
    "FundTransaction",
    "Campus",
    "CampusLedger",
]
