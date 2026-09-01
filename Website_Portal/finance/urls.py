from finance.views import finance_status, finance_settings_view, verify_finance_action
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

from finance.bank_views import (
    BankAccountViewSet,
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
from finance.executive_views import ExecutiveDashboardAPIView

app_name = "finance"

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

urlpatterns = [
    # Phase 0 Endpoints
    path("status/", finance_status, name="finance_status"),
    path("settings/verify-action/", verify_finance_action, name="verify_finance_action"),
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

    # Phase 11 Endpoints (Cash Position)
    path("cash-position/", CashPositionAPIView.as_view(), name="cash_position"),

    # Phase 12 Endpoints (Online Payments)
    path("online-payments/init/", OnlinePaymentInitializationAPIView.as_view(), name="online_payment_init"),
    path("online-payments/verify/", OnlinePaymentVerificationAPIView.as_view(), name="online_payment_verify"),
    path("webhooks/<str:provider_code>/<str:subdomain>/", WebhookAPIView.as_view(), name="webhook_listener"),

    # Phase 15 Executive Dashboard
    path("executive-dashboard/", ExecutiveDashboardAPIView.as_view(), name="executive_dashboard"),
]
