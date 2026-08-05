import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { PATHS } from './paths';

// Core Layout Wrappers (Not Lazy Loaded to prevent layout shifting)
import ProtectedRoute from '../components/Layout/ProtectedRoute';
import Layout from '../components/Layout/Layout';
import SetupGuard from '../components/Layout/SetupGuard';

// Global Fallback Loader
const FallbackLoader = () => (
    <div className="u-flex u-h-screen u-items-center u-justify-center u-bg-slate-900">
        <div className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2 u-border-cyan-500"></div>
    </div>
);

// -------------------------------------------------------------
// LAZY-LOADED ROUTE NODES (Split Bundles!)
// -------------------------------------------------------------
const Login = lazy(() => import('../pages/Auth/Login'));
const Dashboard = lazy(() => import('../pages/Common/Dashboard'));
const FAQPage = lazy(() => import('../pages/Common/FAQPage'));
const NotFound = lazy(() => import('../pages/Common/NotFound')); // Ensure this exists
const PrivacyPolicy = lazy(() => import('../pages/Marketing/PrivacyPolicy'));

// Student Pages
const StudentDashboard = lazy(() => import('../pages/Student/StudentDashboard'));
const StudentSubjects = lazy(() => import('../pages/Student/StudentSubjects'));
const StudentGrades = lazy(() => import('../pages/Student/StudentGrades'));
const StudentResults = lazy(() => import('../pages/Student/StudentResults'));
const StudentAttendance = lazy(() => import('../pages/Student/StudentAttendance'));
const StudentRemarks = lazy(() => import('../pages/Student/StudentRemarks'));
const StudentProfile = lazy(() => import('../pages/Student/StudentProfile'));
const StudentReportCard = lazy(() => import('../pages/Student/StudentReportCard'));

// Staff Pages
const StaffDashboard = lazy(() => import('../pages/Staff/StaffDashboard'));
const StaffAssignments = lazy(() => import('../pages/Staff/StaffAssignments'));
const StaffGradeEntry = lazy(() => import('../pages/Staff/StaffGradeEntry'));

const AttendanceRegister = lazy(() => import('../pages/Staff/AttendanceRegister'));
const StaffRemarks = lazy(() => import('../pages/Staff/StaffRemarks'));
const StaffProfile = lazy(() => import('../pages/Staff/StaffProfile'));
const StaffAuditLog = lazy(() => import('../pages/Staff/StaffAuditLog'));
const StaffClassOverview = lazy(() => import('../pages/Staff/StaffClassOverview'));
const StaffAssignmentAnalytics = lazy(() => import('../pages/Staff/StaffAssignmentAnalytics'));

const StaffMockExamManager = lazy(() => import('../pages/Staff/StaffMockExamManager'));
const AcademicOversightDashboard = lazy(() => import('../pages/Staff/AcademicOversightDashboard'));
const AdmissionsManagement = lazy(() => import('../pages/Staff/AdmissionsManagement'));
const AcademicGradingOverview = lazy(() => import('../pages/Staff/AcademicGradingOverview'));
const AssignmentDeficitMonitor = lazy(() => import('../pages/Staff/AssignmentDeficitMonitor'));

// Admin Pages
const AdminDashboard = lazy(() => import('../pages/Admin/AdminDashboard'));
const SetupWizardPage = lazy(() => import('../pages/Admin/SetupWizardPage'));
const AdminGradingSettings = lazy(() => import('../pages/Admin/AdminGradingSettings'));
const EndCycleDashboard = lazy(() => import('../pages/Admin/EndCycleDashboard'));
const PeopleManager = lazy(() => import('../pages/Admin/PeopleManager'));
const AdminRoles = lazy(() => import('../pages/Admin/AdminRoles'));
const AdminPermissions = lazy(() => import('../pages/Admin/AdminPermissions'));
const DepartmentManager = lazy(() => import('../pages/Admin/DepartmentManager'));
const AcademicsManager = lazy(() => import('../pages/Admin/AcademicsManager'));
const AssignmentManager = lazy(() => import('../pages/Admin/AssignmentManager'));
const AdminEnrollments = lazy(() => import('../pages/Admin/AdminEnrollments'));
const AdminProfile = lazy(() => import('../pages/Admin/AdminProfile'));
const DisputeSettlement = lazy(() => import('../pages/Admin/DisputeSettlement'));
const ResultsClearance = lazy(() => import('../pages/Admin/ResultsClearance'));
const DisciplinaryManager = lazy(() => import('../pages/Admin/DisciplinaryManager'));
const MockExamManager = lazy(() => import('../pages/Admin/MockExamManager'));
const AdminArchives = lazy(() => import('../pages/Admin/AdminArchives'));
const AcademicCrudHub = lazy(() => import('../pages/Admin/AcademicCrudHub'));
const ReportCardTemplateGallery = lazy(() => import('../pages/Admin/ReportCardTemplateGallery'));
const CashierOperations = lazy(() => import('../pages/Finance/Cashier/CashierOperations'));
const SessionHistory = lazy(() => import('../pages/Finance/Cashier/SessionHistory'));
const AdjustmentList = lazy(() => import('../pages/Admin/Finance/Adjustments/AdjustmentList'));
const CreateAdjustment = lazy(() => import('../pages/Admin/Finance/Adjustments/CreateAdjustment'));
const ApprovalQueue = lazy(() => import('../pages/Admin/Finance/Adjustments/ApprovalQueue'));

// Finance Pages
const FinanceDashboard = lazy(() => import('../pages/Admin/Finance/FinanceDashboard'));
const StudentFinanceList = lazy(() => import('../pages/Admin/Finance/StudentFinanceList'));
const StudentLedger = lazy(() => import('../pages/Admin/Finance/StudentLedger'));
const FeeCategoryManager = lazy(() => import('../pages/Admin/Finance/FeeCategoryManager'));
const FeeStructureManager = lazy(() => import('../pages/Admin/Finance/FeeStructureManager'));
const StudentCharges = lazy(() => import('../pages/Admin/Finance/StudentCharges'));
const PaymentPortal = lazy(() => import('../pages/Admin/Finance/PaymentPortal'));
const ReceiptViewer = lazy(() => import('../pages/Admin/Finance/ReceiptViewer'));
const FinanceReports = lazy(() => import('../pages/Admin/Finance/FinanceReports'));

// Accounting Core (Phase 7)
const ChartOfAccounts = lazy(() => import('../pages/Admin/Finance/Accounting/ChartOfAccounts'));
const JournalManager = lazy(() => import('../pages/Admin/Finance/Accounting/JournalManager'));
const AccountingPeriods = lazy(() => import('../pages/Admin/Finance/Accounting/AccountingPeriods'));
const GeneralLedger = lazy(() => import('../pages/Admin/Finance/Accounting/GeneralLedger'));

// Posting Rules Engine (Phase 8)
const PostingRuleList = lazy(() => import('../pages/Admin/Finance/Accounting/PostingRuleList'));
const FinancialEventsList = lazy(() => import('../pages/Admin/Finance/Accounting/FinancialEventsList'));

// Fiscal Controls (Phase 9)
const FiscalCalendarList = lazy(() => import('../pages/Admin/Finance/Accounting/FiscalCalendarList'));

// Cash Management (Phase 11)
const BankAccounts = lazy(() => import('../pages/Admin/Finance/Cash/BankAccounts'));
const BankStatements = lazy(() => import('../pages/Admin/Finance/Cash/BankStatements'));
const ReconciliationDashboard = lazy(() => import('../pages/Admin/Finance/Cash/ReconciliationDashboard'));
const CashPosition = lazy(() => import('../pages/Admin/Finance/Cash/CashPosition'));

// Online Payments (Phase 12)
const GatewayConfiguration = lazy(() => import('../pages/Admin/Finance/Payments/GatewayConfiguration'));
const OnlineTransactions = lazy(() => import('../pages/Admin/Finance/Payments/OnlineTransactions'));
const WebhookLogs = lazy(() => import('../pages/Admin/Finance/Payments/WebhookLogs'));
const SettlementReports = lazy(() => import('../pages/Admin/Finance/Payments/SettlementReports'));
const WardFinanceDashboard = lazy(() => import('../pages/Student/Finance/WardFinanceDashboard'));

// Financial Reports (Phase 10)
const TrialBalance = lazy(() => import('../pages/Admin/Finance/Reports/TrialBalance'));
const IncomeStatement = lazy(() => import('../pages/Admin/Finance/Reports/IncomeStatement'));
const BalanceSheet = lazy(() => import('../pages/Admin/Finance/Reports/BalanceSheet'));
const CashFlowStatement = lazy(() => import('../pages/Admin/Finance/Reports/CashFlowStatement'));
const GeneralLedgerReport = lazy(() => import('../pages/Admin/Finance/Reports/GeneralLedgerReport'));
const AccountSchedules = lazy(() => import('../pages/Admin/Finance/Reports/AccountSchedules'));

// Phase 13 - Payroll
const PayrollDashboard = lazy(() => import('../pages/Admin/Finance/Payroll/PayrollDashboard'));
const SalaryStructures = lazy(() => import('../pages/Admin/Finance/Payroll/SalaryStructures'));
const PayrollRuns = lazy(() => import('../pages/Admin/Finance/Payroll/PayrollRuns'));
const PayrollApprovals = lazy(() => import('../pages/Admin/Finance/Payroll/PayrollApprovals'));
const MyPayslips = lazy(() => import('../pages/Staff/MyEmployment/MyPayslips'));

// Phase 14 - Procurement, AP, Inventory
const ProcurementDashboard = lazy(() => import('../pages/Admin/Finance/Procurement/ProcurementDashboard'));
const PurchaseOrders = lazy(() => import('../pages/Admin/Finance/Procurement/PurchaseOrders'));
const SupplierInvoices = lazy(() => import('../pages/Admin/Finance/AccountsPayable/SupplierInvoices'));
const StockDashboard = lazy(() => import('../pages/Admin/Inventory/StockDashboard'));

// Phase 15 - Enterprise Budgeting, Assets, Grants & Executive
const ExecutiveDashboard = lazy(() => import('../pages/Admin/Finance/Executive/ExecutiveDashboard'));
const BudgetList = lazy(() => import('../pages/Admin/Finance/Budgeting/BudgetList'));
const BudgetMonitor = lazy(() => import('../pages/Admin/Finance/Budgeting/BudgetMonitor'));
const AssetRegister = lazy(() => import('../pages/Admin/Finance/Assets/AssetRegister'));
const AssetMaintenance = lazy(() => import('../pages/Admin/Finance/Assets/AssetMaintenance'));
const GrantList = lazy(() => import('../pages/Admin/Finance/Grants/GrantList'));
const FinanceSettings = lazy(() => import('../pages/Admin/Finance/FinanceSettings'));

// Helper Wrapper for Suspense Injection
const SuspenseWrapper = ({ children }) => (
    <Suspense fallback={<FallbackLoader />}>
        {children}
    </Suspense>
);

// -------------------------------------------------------------
// CENTRAL ROUTER DOM
// -------------------------------------------------------------
// Detect if we are running on the Vite Dev Server (usually port 5173)
// In that case, we need to strip the '/static' prefix from the URL for React Router
const isViteDev = window.location.port === '5173';
const routerBasename = isViteDev ? '/static' : '/';

export const router = createBrowserRouter([
    // Public / Fallback
    { path: "/", element: <Navigate to={PATHS.COMMON.DASHBOARD} replace /> },
    { path: PATHS.AUTH.LOGIN, element: <SuspenseWrapper><Login /></SuspenseWrapper> },
    { path: "/privacy", element: <SuspenseWrapper><PrivacyPolicy /></SuspenseWrapper> },
    
    // Admin Setup Wizard (Secured but bypasses layout/guard)
    {
        path: PATHS.ADMIN.SETUP_WIZARD,
        element: (
            <ProtectedRoute requiredRole="ADMIN">
                <SuspenseWrapper>
                    <SetupWizardPage />
                </SuspenseWrapper>
            </ProtectedRoute>
        )
    },



    // Protected Hub (All standard pages inside Layout)
    {
        element: (
            <ProtectedRoute>
                <Layout />
            </ProtectedRoute>
        ),
        children: [
            // Common
            { path: PATHS.COMMON.DASHBOARD, element: <SuspenseWrapper><Dashboard /></SuspenseWrapper> },
            { path: PATHS.COMMON.FAQ, element: <SuspenseWrapper><FAQPage /></SuspenseWrapper> },

            // Student Routing Domain
            {
                element: <ProtectedRoute requiredRole="STUDENT"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.STUDENT.DASHBOARD, element: <SuspenseWrapper><StudentDashboard /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.SUBJECTS, element: <SuspenseWrapper><StudentSubjects /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.GRADES, element: <SuspenseWrapper><StudentGrades /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.RESULTS, element: <SuspenseWrapper><StudentResults /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.ATTENDANCE, element: <SuspenseWrapper><StudentAttendance /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REMARKS, element: <SuspenseWrapper><StudentRemarks /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.PROFILE, element: <SuspenseWrapper><StudentProfile /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REPORT_CARD_ACTIVE, element: <SuspenseWrapper><StudentReportCard /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REPORT_CARD(), element: <SuspenseWrapper><StudentReportCard /></SuspenseWrapper> }, // Dynamic Param
                    { path: PATHS.STUDENT.FINANCE, element: <SuspenseWrapper><WardFinanceDashboard /></SuspenseWrapper> },
                ]
            },

            // Staff Routing Domain
            {
                element: <ProtectedRoute requiredRole="STAFF"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.STAFF.DASHBOARD, element: <SuspenseWrapper><StaffDashboard /></SuspenseWrapper> },
                    { path: PATHS.STAFF.ASSIGNMENTS, element: <SuspenseWrapper><StaffAssignments /></SuspenseWrapper> },
                    { path: PATHS.STAFF.GRADES(), element: <SuspenseWrapper><StaffGradeEntry /></SuspenseWrapper> },
                    { path: PATHS.STAFF.GRADES_FORM(), element: <SuspenseWrapper><StaffGradeEntry /></SuspenseWrapper> },
                    { path: PATHS.STAFF.ATTENDANCE(), element: <SuspenseWrapper><AttendanceRegister /></SuspenseWrapper> },
                    { path: PATHS.STAFF.REMARKS(), element: <SuspenseWrapper><StaffRemarks /></SuspenseWrapper> },
                    { path: PATHS.STAFF.CLASS_OVERVIEW(), element: <SuspenseWrapper><StaffClassOverview /></SuspenseWrapper> },
                    { path: PATHS.STAFF.ANALYTICS(), element: <SuspenseWrapper><StaffAssignmentAnalytics /></SuspenseWrapper> },
                    { path: PATHS.STAFF.PROFILE, element: <SuspenseWrapper><StaffProfile /></SuspenseWrapper> },
                    { path: PATHS.STAFF.AUDIT_LOG, element: <SuspenseWrapper><StaffAuditLog /></SuspenseWrapper> },
                    { path: PATHS.STAFF.VP_DASHBOARD, element: <SuspenseWrapper><AcademicOversightDashboard /></SuspenseWrapper> },
                    { path: PATHS.STAFF.VP_ADMISSIONS, element: <SuspenseWrapper><AdmissionsManagement /></SuspenseWrapper> },
                    { path: PATHS.STAFF.VP_GRADING, element: <SuspenseWrapper><AcademicGradingOverview /></SuspenseWrapper> },
                    { path: PATHS.STAFF.VP_ASSIGNMENT_DEFICITS, element: <SuspenseWrapper><AssignmentDeficitMonitor /></SuspenseWrapper> },
                    { path: PATHS.STAFF.MOCK_EXAMS, element: <SuspenseWrapper><StaffMockExamManager /></SuspenseWrapper> },
                    { path: '/staff/my-employment', element: <Navigate to={PATHS.STAFF.PAYSLIPS} replace /> },
                    { path: PATHS.STAFF.PAYSLIPS, element: <SuspenseWrapper><MyPayslips /></SuspenseWrapper> },
                ]
            },

            // Admin-Only Routing Domain
            {
                element: (
                    <ProtectedRoute requiredRole="ADMIN" allowStaffWithPerms={true}>
                        <SetupGuard />
                    </ProtectedRoute>
                ), // Intercepts Admin pages natively inside Layout
                children: [
                    { path: PATHS.ADMIN.DASHBOARD, element: <SuspenseWrapper><AdminDashboard /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.GRADING_SETTINGS, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><AdminGradingSettings /></SuspenseWrapper></ProtectedRoute> },
                    
                    // Finance Routing Domain
                    { path: PATHS.ADMIN.FINANCE_BASE, element: <Navigate to={PATHS.ADMIN.FINANCE_DASHBOARD} replace /> },
                    { path: PATHS.ADMIN.FINANCE_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.view_dashboard"><SuspenseWrapper><FinanceDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_SETTINGS, element: <ProtectedRoute requiredPermission="manage_school_settings"><SuspenseWrapper><FinanceSettings /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_STUDENT, element: <ProtectedRoute requiredPermission="finance.view_student_finance"><SuspenseWrapper><StudentFinanceList /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_STUDENT_LEDGER(), element: <ProtectedRoute requiredPermission="finance.view_student_finance"><SuspenseWrapper><StudentLedger /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES, element: <ProtectedRoute requiredPermission="finance.view_fee_categories"><SuspenseWrapper><FeeCategoryManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES, element: <ProtectedRoute requiredPermission="finance.view_fee_structures"><SuspenseWrapper><FeeStructureManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CHARGES, element: <ProtectedRoute requiredPermission="finance.view_student_charges"><SuspenseWrapper><StudentCharges /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PAYMENTS, element: <ProtectedRoute requiredPermission={['finance.record_payment', 'finance.view_payments']}><SuspenseWrapper><PaymentPortal /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_RECEIPTS, element: <ProtectedRoute requiredPermission="finance.view_receipts"><SuspenseWrapper><ReceiptViewer /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CASHIER, element: <ProtectedRoute requiredPermission="finance.open_cash_session"><SuspenseWrapper><CashierOperations /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS, element: <ProtectedRoute requiredPermission="finance.create_adjustment"><SuspenseWrapper><AdjustmentList /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORTS, element: <ProtectedRoute requiredPermission="finance.view_reports"><SuspenseWrapper><FinanceReports /></SuspenseWrapper></ProtectedRoute> },
                    
                    // Legacy/Existing Finance paths (redirected/updated)
                    { path: PATHS.ADMIN.FINANCE_CASHIER_HISTORY, element: <ProtectedRoute requiredPermission="finance.view_reports"><SuspenseWrapper><SessionHistory /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS_CREATE, element: <ProtectedRoute requiredPermission="finance.create_adjustment"><SuspenseWrapper><CreateAdjustment /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS_QUEUE, element: <ProtectedRoute requiredPermission="finance.approve_adjustment"><SuspenseWrapper><ApprovalQueue /></SuspenseWrapper></ProtectedRoute> },

                    // Accounting Core (Phase 7)
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_COA, element: <ProtectedRoute requiredPermission="finance.view_chart_of_accounts"><SuspenseWrapper><ChartOfAccounts /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS, element: <ProtectedRoute requiredPermission="finance.view_journals"><SuspenseWrapper><JournalManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS, element: <ProtectedRoute requiredPermission="finance.view_accounting_periods"><SuspenseWrapper><AccountingPeriods /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_GL, element: <ProtectedRoute requiredPermission="finance.view_general_ledger"><SuspenseWrapper><GeneralLedger /></SuspenseWrapper></ProtectedRoute> },

                    // Posting Rules Engine (Phase 8)
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES, element: <ProtectedRoute requiredPermission="finance.view_posting_rules"><SuspenseWrapper><PostingRuleList /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS, element: <ProtectedRoute requiredPermission="finance.view_financial_events"><SuspenseWrapper><FinancialEventsList /></SuspenseWrapper></ProtectedRoute> },

                    // Fiscal Controls (Phase 9)
                    { path: PATHS.ADMIN.FINANCE_FISCAL_CALENDAR, element: <ProtectedRoute requiredPermission="finance.view_fiscal_calendar"><SuspenseWrapper><FiscalCalendarList /></SuspenseWrapper></ProtectedRoute> },

                    // Financial Reports (Phase 10)
                    { path: PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE, element: <ProtectedRoute requiredPermission="finance.view_trial_balance"><SuspenseWrapper><TrialBalance /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT, element: <ProtectedRoute requiredPermission="finance.view_income_statement"><SuspenseWrapper><IncomeStatement /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET, element: <ProtectedRoute requiredPermission="finance.view_balance_sheet"><SuspenseWrapper><BalanceSheet /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW, element: <ProtectedRoute requiredPermission="finance.view_cash_flow"><SuspenseWrapper><CashFlowStatement /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_GL, element: <ProtectedRoute requiredPermission="finance.view_general_ledger_reports"><SuspenseWrapper><GeneralLedgerReport /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_ACCOUNT_SCHEDULE, element: <ProtectedRoute requiredPermission="finance.view_general_ledger_reports"><SuspenseWrapper><AccountSchedules /></SuspenseWrapper></ProtectedRoute> },

                    // Cash Management (Phase 11)
                    { path: '/admin/finance/cash', element: <Navigate to={PATHS.ADMIN.FINANCE_CASH_ACCOUNTS} replace /> },
                    { path: PATHS.ADMIN.FINANCE_CASH_ACCOUNTS, element: <ProtectedRoute requiredPermission="finance.view_bank_accounts"><SuspenseWrapper><BankAccounts /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CASH_STATEMENTS, element: <ProtectedRoute requiredPermission="finance.import_bank_statements"><SuspenseWrapper><BankStatements /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CASH_RECONCILIATION, element: <ProtectedRoute requiredPermission="finance.view_bank_reconciliation"><SuspenseWrapper><ReconciliationDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CASH_POSITION, element: <ProtectedRoute requiredPermission="finance.view_cash_position"><SuspenseWrapper><CashPosition /></SuspenseWrapper></ProtectedRoute> },

                    // Online Payments (Phase 12)
                    { path: '/admin/finance/online', element: <Navigate to={PATHS.ADMIN.FINANCE_GATEWAYS} replace /> },
                    { path: PATHS.ADMIN.FINANCE_GATEWAYS, element: <ProtectedRoute requiredPermission="finance.manage_payment_gateways"><SuspenseWrapper><GatewayConfiguration /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ONLINE_TRANSACTIONS, element: <ProtectedRoute requiredPermission="finance.view_payment_transactions"><SuspenseWrapper><OnlineTransactions /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_WEBHOOK_LOGS, element: <ProtectedRoute requiredPermission="finance.view_webhook_logs"><SuspenseWrapper><WebhookLogs /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_SETTLEMENTS, element: <ProtectedRoute requiredPermission="finance.view_settlement_reports"><SuspenseWrapper><SettlementReports /></SuspenseWrapper></ProtectedRoute> },

                    // Payroll (Phase 13)
                    { path: '/admin/finance/payroll', element: <Navigate to={PATHS.ADMIN.FINANCE_PAYROLL_DASHBOARD} replace /> },
                    { path: PATHS.ADMIN.FINANCE_PAYROLL_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.view_payroll"><SuspenseWrapper><PayrollDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PAYROLL_RUNS, element: <ProtectedRoute requiredPermission="finance.manage_payroll"><SuspenseWrapper><PayrollRuns /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PAYROLL_STRUCTURES, element: <ProtectedRoute requiredPermission="finance.manage_salary_structures"><SuspenseWrapper><SalaryStructures /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PAYROLL_APPROVALS, element: <ProtectedRoute requiredPermission="finance.approve_payroll"><SuspenseWrapper><PayrollApprovals /></SuspenseWrapper></ProtectedRoute> },

                    // Phase 14 - Procurement, AP & Inventory
                    { path: '/admin/finance/procurement', element: <Navigate to={PATHS.ADMIN.FINANCE_PROCUREMENT_DASHBOARD} replace /> },
                    { path: '/admin/finance/accounts-payable', element: <Navigate to={PATHS.ADMIN.FINANCE_AP_INVOICES} replace /> },
                    { path: '/admin/inventory', element: <Navigate to={PATHS.ADMIN.INVENTORY_DASHBOARD} replace /> },
                    { path: PATHS.ADMIN.FINANCE_PROCUREMENT_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.view_procurement"><SuspenseWrapper><ProcurementDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PROCUREMENT_POS, element: <ProtectedRoute requiredPermission="finance.manage_purchase_orders"><SuspenseWrapper><PurchaseOrders /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_AP_INVOICES, element: <ProtectedRoute requiredPermission="finance.manage_supplier_invoices"><SuspenseWrapper><SupplierInvoices /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.INVENTORY_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.manage_stock"><SuspenseWrapper><StockDashboard /></SuspenseWrapper></ProtectedRoute> },

                    // Phase 15 - Enterprise Budgeting, Assets, Grants & Executive Dashboard
                    { path: '/admin/finance/budgeting', element: <Navigate to={PATHS.ADMIN.FINANCE_BUDGET_LIST} replace /> },
                    { path: '/admin/finance/assets', element: <Navigate to={PATHS.ADMIN.FINANCE_ASSET_REGISTER} replace /> },
                    { path: '/admin/finance/grants', element: <Navigate to={PATHS.ADMIN.FINANCE_GRANT_LIST} replace /> },
                    { path: PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.view_executive_dashboard"><SuspenseWrapper><ExecutiveDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_BUDGET_LIST, element: <ProtectedRoute requiredPermission="finance.manage_budgets"><SuspenseWrapper><BudgetList /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_BUDGET_MONITOR, element: <ProtectedRoute requiredPermission="finance.view_budgets"><SuspenseWrapper><BudgetMonitor /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ASSET_REGISTER, element: <ProtectedRoute requiredPermission="finance.manage_assets"><SuspenseWrapper><AssetRegister /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ASSET_MAINTENANCE, element: <ProtectedRoute requiredPermission="finance.manage_asset_maintenance"><SuspenseWrapper><AssetMaintenance /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_GRANT_LIST, element: <ProtectedRoute requiredPermission="finance.manage_grants"><SuspenseWrapper><GrantList /></SuspenseWrapper></ProtectedRoute> },

                    { path: PATHS.ADMIN.END_CYCLE, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><EndCycleDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PEOPLE, element: <ProtectedRoute requiredPermission={['staff.manage_staff_records', 'students.manage_student_records']}><SuspenseWrapper><PeopleManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ROLES, element: <ProtectedRoute requiredPermission="accounts.manage_users_roles"><SuspenseWrapper><AdminRoles /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PERMISSIONS, element: <ProtectedRoute requiredPermission="accounts.manage_users_roles"><SuspenseWrapper><AdminPermissions /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.DEPARTMENTS, element: <ProtectedRoute requiredPermission={['academics.manage_curriculum', 'academics.manage_academics']}><SuspenseWrapper><DepartmentManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ACADEMICS, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><AcademicsManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ASSIGNMENTS, element: <ProtectedRoute requiredPermission="academics.manage_timetables"><SuspenseWrapper><AssignmentManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ENROLLMENTS, element: <ProtectedRoute requiredPermission="students.manage_student_records"><SuspenseWrapper><AdminEnrollments /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PROFILE, element: <SuspenseWrapper><AdminProfile /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.DISPUTES, element: <SuspenseWrapper><DisputeSettlement /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.RESULTS_CLEARANCE, element: <SuspenseWrapper><ResultsClearance /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.DISCIPLINARY, element: <ProtectedRoute requiredPermission="students.manage_student_discipline"><SuspenseWrapper><DisciplinaryManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.MOCK_EXAMS, element: <SuspenseWrapper><MockExamManager /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ACADEMIC_CRUD, element: <SuspenseWrapper><AcademicCrudHub /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.REPORT_CARD_TEMPLATES, element: <SuspenseWrapper><ReportCardTemplateGallery /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ARCHIVES_BASE, element: <SuspenseWrapper><AdminArchives /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.ARCHIVES_YEAR(), element: <SuspenseWrapper><AdminArchives /></SuspenseWrapper> },
                    { path: "/admin", element: <Navigate to={PATHS.ADMIN.DASHBOARD} replace /> }
                ]
            }
        ]
    },

    // 404 Catch-All
    {
        path: "*",
        element: (
            <SuspenseWrapper>
                <NotFound />
            </SuspenseWrapper>
        )
    }
], {
    basename: routerBasename
});
