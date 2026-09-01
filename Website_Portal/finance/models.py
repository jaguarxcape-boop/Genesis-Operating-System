"""
Finance module root. Exposing Phase 0 to Phase 13 essential basic school elements.
"""

# --- Phase 0: Foundation ---
from finance.settings_model import FinanceSettings
from finance.permissions import FinancePermissions

# --- Phase 1: Profiles & Accounts ---
from finance.profile_models import StudentFinancialProfile

# --- Phase 2: Cash & Bank Management ---
from finance.bank_models import BankAccount
from finance.cashbook_models import CashbookEntry, CashbookEntrySource

# --- Phase 5: Cashier & Sessions ---
from finance.cashier_models import CashierSession

# --- Phase 6: Billing & Invoicing ---
from finance.billing_models import (
    FeeCategory, FeeStructure, FeeItem,
    StudentCharge
)

# --- Phase 7: Payments & Receipts ---
from finance.payment_models import StudentPayment, PaymentAllocation

# --- Phase 9: Waivers & Adjustments ---
from finance.adjustment_models import FinancialAdjustment

# --- Phase 11: Payment Gateways & Webhooks ---
from finance.gateway_models import PaymentGateway, PaymentTransaction, WebhookLog

# --- Security Audit ---
from finance.security import FinanceSecurityEvent

# --- Phase 13: Payroll & HR Integration ---
from finance.payroll_models import (
    SalaryComponent, SalaryStructure, StaffSalaryAssignment, StatutoryDeductionRule,
    PayrollPeriod, PayrollRun, EmployeeLoan, PayrollItem, PayrollPolicy, PayrollApproval
)

# --- Expenses ---
from finance.expense_models import Expense

__all__ = [
    # Phase 0
    "FinanceSettings",
    "FinancePermissions",
    # Phase 1
    "StudentFinancialProfile",
    # Phase 2
    "BankAccount",
    "CashbookEntry",
    "CashbookEntrySource",
    # Phase 5
    "CashierSession",
    # Phase 6
    "FeeCategory",
    "FeeStructure",
    "FeeItem",
    "StudentCharge",
    # Phase 7
    "StudentPayment",
    "PaymentAllocation",
    # Phase 9
    "FinancialAdjustment",
    # Phase 11
    "PaymentGateway",
    "PaymentTransaction",
    "WebhookLog",
    # Security
    "FinanceSecurityEvent",
    # Phase 13
    "SalaryComponent",
    "SalaryStructure",
    "StaffSalaryAssignment",
    "StatutoryDeductionRule",
    "PayrollPeriod",
    "PayrollRun",
    "EmployeeLoan",
    "PayrollItem",
    "PayrollPolicy",
    "PayrollApproval"
]
