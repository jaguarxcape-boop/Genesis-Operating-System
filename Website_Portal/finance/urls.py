from django.urls import path, include
from rest_framework.routers import DefaultRouter

from finance.views import finance_status, finance_settings_view
from finance.settings_views import FinanceSettingsView
from finance.student_views import StudentFinancialSummaryAPI, StudentFinancialProfileViewSet, LedgerSummaryAPIView, StudentLedgerStatementAPIView, MyLedgerStatementAPIView
from finance.billing_views import FeeCategoryViewSet, FeeStructureViewSet, StudentChargeViewSet, GenerateChargesAPIView
from finance.payment_views import (
    StudentPaymentViewSet,
    PaymentRecordingAPIView,
    PaymentReversalViewSet
)
from finance.dashboard_views import FinanceDashboardWidgetsAPIView, FinanceSetupStatusView
from finance.cashier_views import CashierSessionViewSet, CashierSessionSummaryAPIView
from finance.views_adjustments import FinancialAdjustmentViewSet, AdjustmentApplicationViewSet

from finance.accounting_views import (
    AccountViewSet,
    AccountingPeriodViewSet,
    JournalEntryViewSet,
    JournalLineViewSet,
    JournalPostingAPIView,
    GeneralLedgerAPIView,
    FiscalYearViewSet
)
from finance.posting_views import PostingRuleViewSet, FinancialEventViewSet
from finance.reporting_views import (
    TrialBalanceView,
    IncomeStatementView,
    BalanceSheetView,
    CashFlowView,
    AccountScheduleView
)
from finance.bank_views import (
    BankAccountViewSet,
    BankStatementViewSet,
    BankTransactionViewSet,
    ReconciliationSessionViewSet,
    CashPositionAPIView
)
from finance.gateway_views import (
    PaymentGatewayViewSet,
    PaymentTransactionViewSet,
    SettlementViewSet,
    WebhookLogViewSet,
    OnlinePaymentInitializationAPIView,
    OnlinePaymentVerificationAPIView,
    WebhookAPIView
)
from finance.payroll_views import (
    SalaryComponentViewSet,
    SalaryStructureViewSet,
    StaffSalaryAssignmentViewSet,
    PayrollPeriodViewSet,
    PayrollItemViewSet,
    PayGradeViewSet,
    SalaryScaleViewSet,
    PayrollPolicyViewSet
)

# Phase 14 Procurement, Inventory & AP
from finance.procurement_views import (
    VendorViewSet,
    PurchaseRequisitionViewSet,
    PurchaseOrderViewSet,
    GoodsReceiptViewSet,
    SupplierInvoiceViewSet,
    SupplierPaymentViewSet,
    StockItemViewSet
)

# Phase 15 Budgeting, Assets, Grants & Executive
from finance.budget_views import (
    BudgetViewSet, BudgetLineViewSet, BudgetRevisionViewSet, BudgetTransferViewSet
)
from finance.asset_views import (
    AssetCategoryViewSet, FixedAssetViewSet, AssetDepreciationViewSet,
    AssetTransferViewSet, AssetMaintenanceViewSet
)
from finance.grant_views import (
    GrantViewSet, GrantAllocationViewSet, FundTransactionViewSet
)
from finance.executive_views import ExecutiveDashboardAPIView

app_name = "finance"

# Create a router and register our viewsets
router = DefaultRouter()
router.register(r'student-profiles', StudentFinancialProfileViewSet, basename='studentfinancialprofile')
router.register(r'fee-categories', FeeCategoryViewSet, basename='feecategory')
router.register(r'fee-structures', FeeStructureViewSet, basename='feestructure')
router.register(r'student-charges', StudentChargeViewSet, basename='studentcharge')
router.register(r'payments', StudentPaymentViewSet, basename='studentpayment')
router.register(r'payment-reversals', PaymentReversalViewSet, basename='paymentreversal')
router.register(r'cashier-sessions', CashierSessionViewSet, basename='cashiersession')
router.register(r'adjustments', FinancialAdjustmentViewSet, basename='financialadjustment')
router.register(r'adjustment-applications', AdjustmentApplicationViewSet, basename='adjustmentapplication')

# Phase 11 Bank Management
router.register(r'bank-accounts', BankAccountViewSet, basename='bankaccount')
router.register(r'bank-statements', BankStatementViewSet, basename='bankstatement')
router.register(r'bank-transactions', BankTransactionViewSet, basename='banktransaction')
router.register(r'reconciliation-sessions', ReconciliationSessionViewSet, basename='reconciliationsession')

# Phase 12 Online Payments & Gateways
router.register(r'payment-gateways', PaymentGatewayViewSet, basename='paymentgateway')
router.register(r'payment-transactions', PaymentTransactionViewSet, basename='payment-transactions')
router.register(r'settlements', SettlementViewSet, basename='settlements')
router.register(r'webhook-logs', WebhookLogViewSet, basename='webhook-logs')

# Payroll & HR
router.register(r'salary-components', SalaryComponentViewSet, basename='salary-components')
router.register(r'salary-structures', SalaryStructureViewSet, basename='salary-structures')
router.register(r'salary-assignments', StaffSalaryAssignmentViewSet, basename='salary-assignments')
router.register(r'payroll-periods', PayrollPeriodViewSet, basename='payroll-periods')
router.register(r'payroll-items', PayrollItemViewSet, basename='payroll-items')
router.register(r'pay-grades', PayGradeViewSet, basename='pay-grades')
router.register(r'salary-scales', SalaryScaleViewSet, basename='salary-scales')
router.register(r'payroll-policies', PayrollPolicyViewSet, basename='payroll-policies')

# Phase 14 Procurement, Inventory & AP
router.register(r'vendors', VendorViewSet, basename='vendors')
router.register(r'purchase-requisitions', PurchaseRequisitionViewSet, basename='purchase-requisitions')
router.register(r'purchase-orders', PurchaseOrderViewSet, basename='purchase-orders')
router.register(r'goods-receipts', GoodsReceiptViewSet, basename='goods-receipts')
router.register(r'supplier-invoices', SupplierInvoiceViewSet, basename='supplier-invoices')
router.register(r'supplier-payments', SupplierPaymentViewSet, basename='supplier-payments')
router.register(r'stock-items', StockItemViewSet, basename='stock-items')

router.register(r'accounts', AccountViewSet, basename='account')
router.register(r'accounting-periods', AccountingPeriodViewSet, basename='accountingperiod')
router.register(r'journals', JournalEntryViewSet, basename='journalentry')
router.register(r'journal-lines', JournalLineViewSet, basename='journalline')
router.register(r'posting-rules', PostingRuleViewSet, basename='postingrule')
router.register(r'financial-events', FinancialEventViewSet, basename='financialevent')
router.register(r'fiscal-years', FiscalYearViewSet, basename='fiscalyear')

# Phase 15 Budgeting, Assets, Grants
router.register(r'budgets', BudgetViewSet, basename='budgets')
router.register(r'budget-lines', BudgetLineViewSet, basename='budget-lines')
router.register(r'budget-revisions', BudgetRevisionViewSet, basename='budget-revisions')
router.register(r'budget-transfers', BudgetTransferViewSet, basename='budget-transfers')
router.register(r'asset-categories', AssetCategoryViewSet, basename='asset-categories')
router.register(r'fixed-assets', FixedAssetViewSet, basename='fixed-assets')
router.register(r'asset-depreciation', AssetDepreciationViewSet, basename='asset-depreciation')
router.register(r'asset-transfers', AssetTransferViewSet, basename='asset-transfers')
router.register(r'asset-maintenance', AssetMaintenanceViewSet, basename='asset-maintenance')
router.register(r'grants', GrantViewSet, basename='grants')
router.register(r'grant-allocations', GrantAllocationViewSet, basename='grant-allocations')
router.register(r'fund-transactions', FundTransactionViewSet, basename='fund-transactions')

urlpatterns = [
    # Phase 0 Endpoints
    path("status/", finance_status, name="finance_status"),
    path("settings/", finance_settings_view, name="finance_settings"),
    path("settings/advanced-mode/", FinanceSettingsView.as_view(), name="finance_settings_advanced"),
    path("setup-status/", FinanceSetupStatusView.as_view(), name="finance_setup_status"),
    
    # Phase 1 Endpoints
    path("students/<uuid:uuid>/summary/", StudentFinancialSummaryAPI.as_view(), name="student_financial_summary"),
    path("my-ledger/", MyLedgerStatementAPIView.as_view(), name="my_ledger_statement"),
    path("ledgers/", LedgerSummaryAPIView.as_view(), name="student_ledgers"),
    path("ledgers/<path:admission_number>/statement/", StudentLedgerStatementAPIView.as_view(), name="student_ledger_statement"),
    
    # Phase 2 Endpoints
    path('', include(router.urls)),
    path("fee-structures/<int:pk>/generate-charges/", GenerateChargesAPIView.as_view(), name="generate_charges"),
    
    # Phase 3 Endpoints
    path("record-payment/", PaymentRecordingAPIView.as_view(), name="record_payment"),
    path("dashboard-widgets/", FinanceDashboardWidgetsAPIView.as_view(), name="dashboard_widgets"),
    path('cashier-sessions/<uuid:session_id>/summary/', CashierSessionSummaryAPIView.as_view(), name='cashier_session_summary'),
    
    # Phase 6 Endpoints (Reports)
    
    # Phase 7 Endpoints (Accounting Core)
    path("journals/<int:pk>/post/", JournalPostingAPIView.as_view(), name="journal_post"),
    path("reports/general-ledger/", GeneralLedgerAPIView.as_view(), name="reports_general_ledger"),

    # Phase 11 Endpoints (Cash Position)
    path("cash-position/", CashPositionAPIView.as_view(), name="cash_position"),

    # Phase 12 Endpoints (Online Payments)
    path("online-payments/init/", OnlinePaymentInitializationAPIView.as_view(), name="online_payment_init"),
    path("online-payments/verify/", OnlinePaymentVerificationAPIView.as_view(), name="online_payment_verify"),
    path("webhooks/<str:provider_code>/<str:subdomain>/", WebhookAPIView.as_view(), name="webhook_listener"),

    # Phase 10 Endpoints (Financial Statements)
    path("reports/trial-balance/", TrialBalanceView.as_view(), name="report_trial_balance"),
    path("reports/income-statement/", IncomeStatementView.as_view(), name="report_income_statement"),
    path("reports/balance-sheet/", BalanceSheetView.as_view(), name="report_balance_sheet"),
    path("reports/cash-flow/", CashFlowView.as_view(), name="report_cash_flow"),
    path("reports/account-schedule/", AccountScheduleView.as_view(), name="report_account_schedule"),

    # Phase 15 Executive Dashboard
    path("executive-dashboard/", ExecutiveDashboardAPIView.as_view(), name="executive_dashboard"),
]
