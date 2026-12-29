import React, { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, Outlet } from 'react-router-dom';
import { PATHS } from './paths';

// Core Layout Wrappers (Not Lazy Loaded to prevent layout shifting)
import ProtectedRoute from '../components/Layout/ProtectedRoute';
import Layout from '../components/Layout/Layout';
import SetupGuard from '../components/Layout/SetupGuard';

// Global Fallback Loader
const FallbackLoader = () => (
    <div
        className="u-flex u-h-screen u-items-center u-justify-center"
        style={{ background: 'var(--gn-bg-canvas, var(--color-background, #0f172a))' }}
    >
        <div
            className="u-animate-spin u-rounded-full u-h-12 u-w-12 u-border-b-2"
            style={{ borderColor: 'var(--gn-accent, var(--color-primary, #06b6d4))' }}
        ></div>
    </div>
);

const ADMIN_CAPABILITIES = [
    'academics.manage_academics', 'academics.manage_timetables', 'academics.manage_grading',
    'exams.manage_mock_exams', 'students.manage_admissions_records', 'students.manage_discipline',
    'staff.manage_staff', 'finance.manage_collections', 'finance.manage_billing',
    'finance.manage_student_accounts', 'finance.manage_accounting_reports', 'finance.manage_payroll',
    'attendance.manage_attendance', 'communications.manage_communications',
    'accounts.manage_roles_users', 'accounts.manage_school_settings',
];
const TTS_STREAMING_DIAGNOSTIC_ENABLED = import.meta.env.VITE_ENABLE_TTS_STREAMING_DIAGNOSTIC === 'true';
const LOCAL_TTS_STREAMING_DIAGNOSTIC_ENABLED = import.meta.env.DEV && TTS_STREAMING_DIAGNOSTIC_ENABLED;

// -------------------------------------------------------------
// LAZY-LOADED ROUTE NODES (Split Bundles!)
// -------------------------------------------------------------
const Login = lazy(() => import('../pages/Auth/Login'));
const VerifyGuardianEmail = lazy(() => import('../pages/Auth/VerifyGuardianEmail'));
const Dashboard = lazy(() => import('../pages/Common/Dashboard'));
const FAQPage = lazy(() => import('../pages/Common/FAQPage'));
const SixtyThirtyTenDemo = lazy(() => import('../pages/SixtyThirtyTenDemo'));
const NotFound = lazy(() => import('../pages/Common/NotFound')); // Ensure this exists
const PrivacyPolicy = lazy(() => import('../pages/Marketing/PrivacyPolicy'));
const LegalDocumentPage = lazy(() => import('../pages/Marketing/LegalDocumentPage'));
const PublicLessonPlanner = lazy(() => import('../pages/Public/LessonPlanner/PublicLessonPlanner'));
const LessonPlansLanding = lazy(() => import('../pages/Public/LessonPlans/LessonPlansLanding'));
const CurriculumLessonPlans = lazy(() => import('../pages/Public/LessonPlans/CurriculumLessonPlans'));
const IndicatorLessonPlan = lazy(() => import('../pages/Public/LessonPlans/IndicatorLessonPlan'));
const EditorialPolicy = lazy(() => import('../pages/Public/LessonPlans/EditorialPolicy'));

// Sales Pages
const SalesDashboard = lazy(() => import('../pages/Sales/SalesDashboard'));
const SalesProfile = lazy(() => import('../pages/Sales/SalesProfile'));
const SalesCampaignList = lazy(() => import('../pages/Sales/Campaigns/CampaignList'));
const SalesCampaignDetail = lazy(() => import('../pages/Sales/Campaigns/CampaignDetail'));

// Ambassador Pages
const AmbassadorDashboard = lazy(() => import('../pages/Ambassador/AmbassadorDashboard'));
const AmbassadorWallet = lazy(() => import('../pages/Ambassador/AmbassadorWallet'));
const AmbassadorLeads = lazy(() => import('../pages/Ambassador/AmbassadorLeads'));
const AmbassadorApplication = lazy(() => import('../pages/Ambassador/AmbassadorApplication'));
const AmbassadorProfile = lazy(() => import('../pages/Ambassador/AmbassadorProfile'));

// Student Pages
const StudentDashboard = lazy(() => import('../pages/Student/StudentDashboard'));
const StudentSubjects = lazy(() => import('../pages/Student/StudentSubjects'));
const StudentResults = lazy(() => import('../pages/Student/StudentResults'));
const StudentAttendance = lazy(() => import('../pages/Student/StudentAttendance'));
const StudentRemarks = lazy(() => import('../pages/Student/StudentRemarks'));
const StudentProfile = lazy(() => import('../pages/Student/StudentProfile'));
const StudentReportCard = lazy(() => import('../pages/Student/StudentReportCard'));
const StudentAnalytics = lazy(() => import('../pages/Student/StudentAnalytics'));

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
const LessonPlanner = lazy(() => import('../pages/Staff/LessonPlanner/LessonPlanner'));
const AICoach = lazy(() => import('../pages/AICoach'));

// Admin Pages
const TimetableAdminContainer = lazy(() => import('../pages/Admin/Timetable/TimetableAdminContainer'));
const AdminDashboard = lazy(() => import('../pages/Admin/AdminDashboard'));
const SetupWizardPage = lazy(() => import('../pages/Admin/SetupWizardPage'));
const AdminGradingSettings = lazy(() => import('../pages/Admin/AdminGradingSettings'));
const EndCycleDashboard = lazy(() => import('../pages/Admin/EndCycleDashboard'));
const PeopleManager = lazy(() => import('../pages/Admin/PeopleManager'));
const AdminRoles = lazy(() => import('../pages/Admin/AdminRoles'));
const AdminSecurityLogs = lazy(() => import('../pages/Admin/AdminSecurityLogs'));
const AdminPermissions = lazy(() => import('../pages/Admin/AdminPermissions'));
const DepartmentManager = lazy(() => import('../pages/Admin/DepartmentManager'));
const AcademicsManager = lazy(() => import('../pages/Admin/AcademicsManager'));
const AssignmentManager = lazy(() => import('../pages/Admin/AssignmentManager'));
const AdminEnrollments = lazy(() => import('../pages/Admin/AdminEnrollments'));
const AdminProfile = lazy(() => import('../pages/Admin/AdminProfile'));
const InstitutionalProfile = lazy(() => import('../pages/Admin/InstitutionalProfile'));
const DisputeSettlement = lazy(() => import('../pages/Admin/Finance/DisputeSettlement'));
const ResultsClearance = lazy(() => import('../pages/Admin/ResultsClearance'));
const DisciplinaryManager = lazy(() => import('../pages/Admin/DisciplinaryManager'));
const MockExamManager = lazy(() => import('../pages/Admin/MockExamManager'));
const AdminArchives = lazy(() => import('../pages/Admin/AdminArchives'));
const SubscriptionDashboard = lazy(() => import('../pages/Admin/Billing/SubscriptionDashboard'));
const AcademicCrudHub = lazy(() => import('../pages/Admin/AcademicCrudHub'));
const AdminAttendanceMonitor = lazy(() => import('../pages/Admin/AdminAttendanceMonitor'));
const AdminAttendanceConfig = lazy(() => import('../pages/Admin/AdminAttendanceConfig'));
const ReportCardTemplateGallery = lazy(() => import('../pages/Admin/ReportCardTemplateGallery'));
const CashierOperations = lazy(() => import('../pages/Finance/Cashier/CashierOperations'));
const SessionHistory = lazy(() => import('../pages/Finance/Cashier/SessionHistory'));
const AdjustmentList = lazy(() => import('../pages/Admin/Finance/Adjustments/AdjustmentList'));
const CreateAdjustment = lazy(() => import('../pages/Admin/Finance/Adjustments/CreateAdjustment'));
const ApprovalQueue = lazy(() => import('../pages/Admin/Finance/Adjustments/ApprovalQueue'));
const FinanceReports = lazy(() => import('../pages/Admin/Finance/Reports/FinanceReports'));
const TtsStreamingDiagnostic = lazy(() => import('../pages/Learn/Projection/TtsStreamingDiagnostic'));

// Finance Pages

const FinanceHub = lazy(() => import('../pages/Admin/Finance/FinanceHub'));
const StudentFinanceList = lazy(() => import('../pages/Admin/Finance/StudentFinanceList'));
const StudentLedger = lazy(() => import('../pages/Admin/Finance/StudentLedger'));
const FeeCategoryManager = lazy(() => import('../pages/Admin/Finance/FeeCategoryManager'));
const FeeStructureManager = lazy(() => import('../pages/Admin/Finance/FeeStructureManager'));
const StudentCharges = lazy(() => import('../pages/Admin/Finance/StudentCharges'));
const PaymentPortal = lazy(() => import('../pages/Admin/Finance/PaymentPortal'));
const CommunicationsHub = lazy(() => import('../pages/Admin/Communications/CommunicationsHub'));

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
const AccountSchedules = lazy(() => import('../pages/Admin/Finance/Reports/AccountSchedules'));

// Phase 13 - Payroll
const MyPayslips = lazy(() => import('../pages/Staff/MyEmployment/MyPayslips'));

// Phase 14 - Procurement, AP, Inventory
const StockDashboard = lazy(() => import('../pages/Admin/Inventory/StockDashboard'));

// Phase 15 - Enterprise Budgeting, Assets, Grants & Executive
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
    { path: PATHS.MARKETING.HOME, element: <Navigate to={PATHS.COMMON.DASHBOARD} replace /> },
    { path: PATHS.AUTH.LOGIN, element: <SuspenseWrapper><Login /></SuspenseWrapper> },
    { path: PATHS.AUTH.VERIFY_GUARDIAN_EMAIL, element: <SuspenseWrapper><VerifyGuardianEmail /></SuspenseWrapper> },
    { path: PATHS.AMBASSADOR.APPLY, element: <SuspenseWrapper><AmbassadorApplication /></SuspenseWrapper> },
    { path: PATHS.PUBLIC.PLAN, element: <SuspenseWrapper><PublicLessonPlanner /></SuspenseWrapper> },
    { path: '/lesson-plans', element: <SuspenseWrapper><LessonPlansLanding /></SuspenseWrapper> },
    { path: '/lesson-plans/:level/:subject', element: <SuspenseWrapper><CurriculumLessonPlans /></SuspenseWrapper> },
    { path: '/lesson-plans/:level/:subject/:indicatorCode', element: <SuspenseWrapper><IndicatorLessonPlan /></SuspenseWrapper> },
    { path: '/lesson-plans/editorial-policy', element: <SuspenseWrapper><EditorialPolicy /></SuspenseWrapper> },
    { path: '/lesson-planner', element: <Navigate to={PATHS.PUBLIC.PLAN} replace /> },
    ...(LOCAL_TTS_STREAMING_DIAGNOSTIC_ENABLED ? [{
        path: PATHS.ADMIN.TTS_STREAM_DIAGNOSTIC,
        element: <SuspenseWrapper><TtsStreamingDiagnostic /></SuspenseWrapper>,
    }] : []),
    
    // Marketing Routing Domain
    { path: PATHS.MARKETING.PRIVACY, element: <SuspenseWrapper><PrivacyPolicy /></SuspenseWrapper> },
    { path: PATHS.MARKETING.LEGAL('*'), element: <SuspenseWrapper><LegalDocumentPage /></SuspenseWrapper> },
    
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
            { path: PATHS.COMMON.SIXTY_THIRTY_TEN, element: <SuspenseWrapper><SixtyThirtyTenDemo /></SuspenseWrapper> },

            // Student Routing Domain
            {
                element: <ProtectedRoute requiredRole="STUDENT"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.STUDENT.DASHBOARD, element: <SuspenseWrapper><StudentDashboard /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.SUBJECTS, element: <SuspenseWrapper><StudentSubjects /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.RESULTS, element: <SuspenseWrapper><StudentResults /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.ATTENDANCE, element: <SuspenseWrapper><StudentAttendance /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.REMARKS, element: <SuspenseWrapper><StudentRemarks /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.PROFILE, element: <SuspenseWrapper><StudentProfile /></SuspenseWrapper> },
                    { path: PATHS.STUDENT.ANALYTICS, element: <SuspenseWrapper><StudentAnalytics /></SuspenseWrapper> },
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
                    { path: PATHS.STAFF.LESSON_PLANNER, element: <SuspenseWrapper><LessonPlanner /></SuspenseWrapper> },
                    { path: PATHS.STAFF.AI_COACH, element: <SuspenseWrapper><AICoach /></SuspenseWrapper> },
                    { path: '/staff/my-employment', element: <Navigate to={PATHS.STAFF.PAYSLIPS} replace /> },
                    { path: PATHS.STAFF.PAYSLIPS, element: <SuspenseWrapper><MyPayslips /></SuspenseWrapper> },
                ]
            },

            // Sales Routing Domain
            {
                element: <ProtectedRoute requiredRole={["SALES", "ADMIN"]}><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.SALES.DASHBOARD, element: <SuspenseWrapper><SalesDashboard /></SuspenseWrapper> },
                    { path: PATHS.SALES.PROFILE, element: <SuspenseWrapper><SalesProfile /></SuspenseWrapper> },
                    { path: PATHS.SALES.CAMPAIGNS, element: <SuspenseWrapper><SalesCampaignList /></SuspenseWrapper> },
                    { path: PATHS.SALES.CAMPAIGN(), element: <SuspenseWrapper><SalesCampaignDetail /></SuspenseWrapper> },
                ]
            },

            // Ambassador Routing Domain
            {
                element: <ProtectedRoute requiredRole="AMBASSADOR"><Outlet /></ProtectedRoute>,
                children: [
                    { path: PATHS.AMBASSADOR.DASHBOARD, element: <SuspenseWrapper><AmbassadorDashboard /></SuspenseWrapper> },
                    { path: PATHS.AMBASSADOR.LEADS, element: <SuspenseWrapper><AmbassadorLeads /></SuspenseWrapper> },
                    { path: PATHS.AMBASSADOR.WALLET, element: <SuspenseWrapper><AmbassadorWallet /></SuspenseWrapper> },
                    { path: PATHS.AMBASSADOR.PROFILE, element: <SuspenseWrapper><AmbassadorProfile /></SuspenseWrapper> },
                    { path: PATHS.AMBASSADOR.ROOT, element: <Navigate to={PATHS.AMBASSADOR.DASHBOARD} replace /> },
                ]
            },

            // Admin-Only Routing Domain
            {
                element: (
                    <ProtectedRoute requiredAnyPermission={ADMIN_CAPABILITIES}>
                        <SetupGuard />
                    </ProtectedRoute>
                ), // Intercepts Admin pages natively inside Layout
                children: [
                    ...(TTS_STREAMING_DIAGNOSTIC_ENABLED && !LOCAL_TTS_STREAMING_DIAGNOSTIC_ENABLED ? [{
                        path: PATHS.ADMIN.TTS_STREAM_DIAGNOSTIC,
                        element: (
                            <ProtectedRoute requiredRole="ADMIN">
                                <SuspenseWrapper><TtsStreamingDiagnostic /></SuspenseWrapper>
                            </ProtectedRoute>
                        ),
                    }] : []),
                    { path: PATHS.ADMIN.DASHBOARD, element: <SuspenseWrapper><AdminDashboard /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.SECURITY_LOGS, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><AdminSecurityLogs /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.GRADING_SETTINGS, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><AdminGradingSettings /></SuspenseWrapper></ProtectedRoute> },
                    
                    // Finance Routing Domain
                    { path: PATHS.ADMIN.FINANCE_BASE, element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },
                    { path: PATHS.ADMIN.FINANCE_HUB, element: <ProtectedRoute requiredAnyPermission={['finance.manage_collections', 'finance.manage_billing', 'finance.manage_student_accounts', 'finance.manage_accounting_reports', 'finance.manage_payroll']}><SuspenseWrapper><FinanceHub /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_SETTINGS, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><FinanceSettings /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.COMMUNICATIONS, element: <ProtectedRoute requiredPermission="communications.manage_communications"><SuspenseWrapper><CommunicationsHub /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_STUDENT, element: <ProtectedRoute requiredPermission="finance.manage_student_accounts"><SuspenseWrapper><StudentFinanceList /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_STUDENT_LEDGER(), element: <ProtectedRoute requiredPermission="finance.manage_student_accounts"><SuspenseWrapper><StudentLedger /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES, element: <ProtectedRoute requiredPermission="finance.manage_billing"><SuspenseWrapper><FeeCategoryManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES, element: <ProtectedRoute requiredPermission="finance.manage_billing"><SuspenseWrapper><FeeStructureManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CHARGES, element: <ProtectedRoute requiredPermission="finance.manage_billing"><SuspenseWrapper><StudentCharges /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_PAYMENTS, element: <ProtectedRoute requiredPermission={['finance.manage_collections', 'finance.record_payment', 'finance.view_payments']}><SuspenseWrapper><PaymentPortal /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_CASHIER, element: <ProtectedRoute requiredPermission={['finance.open_cash_session', 'finance.manage_collections']}><SuspenseWrapper><CashierOperations /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS, element: <ProtectedRoute requiredPermission={['finance.manage_student_accounts', 'finance.create_adjustment']}><SuspenseWrapper><AdjustmentList /></SuspenseWrapper></ProtectedRoute> },
                    
                    // Legacy/Existing Finance paths (redirected/updated)
                    { path: PATHS.ADMIN.FINANCE_CASHIER_HISTORY, element: <ProtectedRoute requiredPermission={['finance.view_reports', 'finance.manage_collections']}><SuspenseWrapper><SessionHistory /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS_CREATE, element: <ProtectedRoute requiredPermission={['finance.manage_student_accounts', 'finance.create_adjustment']}><SuspenseWrapper><CreateAdjustment /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_ADJUSTMENTS_QUEUE, element: <ProtectedRoute requiredPermission={['finance.manage_student_accounts', 'finance.approve_adjustment', 'finance.approve_expenses']}><SuspenseWrapper><ApprovalQueue /></SuspenseWrapper></ProtectedRoute> },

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
                    { path: PATHS.ADMIN.FINANCE_REPORTS, element: <ProtectedRoute requiredPermission="finance.view_reports"><SuspenseWrapper><FinanceReports /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE, element: <ProtectedRoute requiredPermission="finance.view_trial_balance"><SuspenseWrapper><TrialBalance /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT, element: <ProtectedRoute requiredPermission="finance.view_income_statement"><SuspenseWrapper><IncomeStatement /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET, element: <ProtectedRoute requiredPermission="finance.view_balance_sheet"><SuspenseWrapper><BalanceSheet /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW, element: <ProtectedRoute requiredPermission="finance.view_cash_flow"><SuspenseWrapper><CashFlowStatement /></SuspenseWrapper></ProtectedRoute> },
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
                    { path: '/admin/finance/payroll', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },

                    // Phase 14 - Procurement, AP & Inventory
                    { path: '/admin/finance/procurement', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },
                    { path: '/admin/finance/accounts-payable', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },
                    { path: '/admin/inventory', element: <Navigate to={PATHS.ADMIN.INVENTORY_DASHBOARD} replace /> },
                    { path: PATHS.ADMIN.INVENTORY_DASHBOARD, element: <ProtectedRoute requiredPermission="finance.manage_stock"><SuspenseWrapper><StockDashboard /></SuspenseWrapper></ProtectedRoute> },

                    // Phase 15 - Enterprise Budgeting, Assets, Grants & Executive Dashboard
                    { path: '/admin/finance/budgeting', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },
                    { path: '/admin/finance/assets', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },
                    { path: '/admin/finance/grants', element: <Navigate to={PATHS.ADMIN.FINANCE_HUB} replace /> },

                    { path: PATHS.ADMIN.END_CYCLE, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><EndCycleDashboard /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PEOPLE, element: <ProtectedRoute requiredPermission={['staff.manage_staff', 'students.manage_admissions_records']}><SuspenseWrapper><PeopleManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ROLES, element: <ProtectedRoute requiredPermission="accounts.manage_roles_users"><SuspenseWrapper><AdminRoles /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PERMISSIONS, element: <ProtectedRoute requiredPermission="accounts.manage_roles_users"><SuspenseWrapper><AdminPermissions /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.DEPARTMENTS, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><DepartmentManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ACADEMICS, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><AcademicsManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ASSIGNMENTS, element: <ProtectedRoute requiredPermission="academics.manage_timetables"><SuspenseWrapper><AssignmentManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.TIMETABLES, element: <ProtectedRoute requiredPermission="academics.manage_timetables"><SuspenseWrapper><TimetableAdminContainer /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ENROLLMENTS, element: <ProtectedRoute requiredPermission="students.manage_admissions_records"><SuspenseWrapper><AdminEnrollments /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.PROFILE, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><AdminProfile /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.SCHOOL_PROFILE, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><InstitutionalProfile /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.DISPUTES, element: <ProtectedRoute requiredPermission="manage_disputes"><SuspenseWrapper><DisputeSettlement /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.RESULTS_CLEARANCE, element: <SuspenseWrapper><ResultsClearance /></SuspenseWrapper> },
                    { path: PATHS.ADMIN.DISCIPLINARY, element: <ProtectedRoute requiredPermission="students.manage_discipline"><SuspenseWrapper><DisciplinaryManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.MOCK_EXAMS, element: <ProtectedRoute requiredPermission="exams.manage_mock_exams"><SuspenseWrapper><MockExamManager /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ACADEMIC_CRUD, element: <ProtectedRoute requiredPermission="academics.manage_academics"><SuspenseWrapper><AcademicCrudHub /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ATTENDANCE_REVIEW, element: <ProtectedRoute requiredPermission="attendance.manage_attendance"><SuspenseWrapper><AdminAttendanceMonitor /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ATTENDANCE_CONFIG, element: <ProtectedRoute requiredPermission="attendance.manage_attendance"><SuspenseWrapper><AdminAttendanceConfig /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.REPORT_CARD_TEMPLATES, element: <ProtectedRoute requiredPermission="academics.manage_grading"><SuspenseWrapper><ReportCardTemplateGallery /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ARCHIVES_BASE, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><AdminArchives /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.ARCHIVES_YEAR(), element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><AdminArchives /></SuspenseWrapper></ProtectedRoute> },
                    { path: PATHS.ADMIN.BILLING, element: <ProtectedRoute requiredPermission="accounts.manage_school_settings"><SuspenseWrapper><SubscriptionDashboard /></SuspenseWrapper></ProtectedRoute> },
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
