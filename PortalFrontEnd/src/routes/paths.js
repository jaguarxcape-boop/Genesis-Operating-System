// src/routes/paths.js
/**
 * Global Routing Registry
 * This emulates Django's reverse() mapping natively for React Router, preventing 404 string typos
 * and allowing rapid application-wide route refactoring via a central state.
 */

export const PATHS = {
  // Public Paths
  AUTH: {
    LOGIN: '/login',
  },

  // Common Authorized Paths
  COMMON: {
    DASHBOARD: '/dashboard', // Redirects natively downwards based on user.role
    FAQ: '/support/faq',
  },

  // Student Paths (e.g. user.role === 'STUDENT')
  STUDENT: {
    DASHBOARD: '/student/dashboard',
    SUBJECTS: '/student/subjects',
    GRADES: '/student/grades',
    RESULTS: '/student/results',
    ATTENDANCE: '/student/attendance',
    REMARKS: '/student/remarks',
    PROFILE: '/student/profile',
    FINANCE: '/student/finance',
    REPORT_CARD_ACTIVE: '/student/report-card/active',
    REPORT_CARD: (termId = ':termId') => `/student/report-card/${termId}`,
  },

  // Staff Paths (e.g. user.role === 'STAFF')
  STAFF: {
    DASHBOARD: '/staff/dashboard',
    ACADEMIC_OVERSIGHT: '/staff/oversight-dashboard',
    ADMISSIONS_HUB: '/staff/admissions-hub',
    GRADING_MONITOR: '/staff/grading-monitor',
    ASSIGNMENT_DEFICITS: '/staff/assignment-deficits',
    VP_DASHBOARD: '/staff/oversight-dashboard',
    VP_ADMISSIONS: '/staff/admissions-hub',
    VP_GRADING: '/staff/grading-monitor',
    VP_ASSIGNMENT_DEFICITS: '/staff/assignment-deficits',
    VP_ASSIGNMENT_DEFICITS: '/staff/assignment-deficits',
    ASSIGNMENTS: '/staff/assignments',
    GRADES: (assignmentId = ':assignmentId') => `/staff/grades/${assignmentId}`,
    GRADES_FORM: (formId = ':formId') => `/staff/grades/form/${formId}`,
    ATTENDANCE: (formId = ':formId') => `/staff/attendance/${formId}`,
    REMARKS: (formId = ':formId?') => `/staff/remarks/${formId ? formId : ''}`,
    CLASS_OVERVIEW: (faId = ':faId') => `/staff/class-overview/${faId}`,
    ANALYTICS: (assignmentId = ':assignmentId') => `/staff/analytics/${assignmentId}`,
    PROFILE: '/staff/profile',
    AUDIT_LOG: '/staff/audit-log',
    MOCK_EXAMS: '/staff/mock-exams',
    PAYSLIPS: '/staff/my-employment/payslips',
  },

  // Admin Paths (e.g. user.role === 'ADMIN')
  ADMIN: {
    DASHBOARD: '/admin/dashboard',
    SETUP_WIZARD: '/admin/setup',
    GRADING_SETTINGS: '/admin/grading-settings',
    FINANCE_BASE: '/admin/finance',
    FINANCE_DASHBOARD: '/admin/finance/dashboard',
    FINANCE_STUDENT: '/admin/finance/student-finance',
    FINANCE_STUDENT_LEDGER: (admissionNumber = ':admissionNumber') => `/admin/finance/student-ledger/${admissionNumber}`,
    FINANCE_FEE_CATEGORIES: '/admin/finance/fee-categories',
    FINANCE_FEE_STRUCTURES: '/admin/finance/fee-structures',
    FINANCE_CHARGES: '/admin/finance/charges',
    FINANCE_PAYMENTS: '/admin/finance/payments',
    FINANCE_RECEIPTS: '/admin/finance/receipts',
    FINANCE_CASHIER: '/admin/finance/cashier',
    FINANCE_CASHIER_HISTORY: '/admin/finance/cashier/history',
    FINANCE_ADJUSTMENTS: '/admin/finance/adjustments',
    FINANCE_ADJUSTMENTS_CREATE: '/admin/finance/adjustments/create',
    FINANCE_ADJUSTMENTS_QUEUE: '/admin/finance/adjustments/queue',
    FINANCE_REPORTS: '/admin/finance/reports',
    FINANCE_REPORT_TRIAL_BALANCE: '/admin/finance/reports/trial-balance',
    FINANCE_REPORT_INCOME_STATEMENT: '/admin/finance/reports/income-statement',
    FINANCE_REPORT_BALANCE_SHEET: '/admin/finance/reports/balance-sheet',
    FINANCE_REPORT_CASH_FLOW: '/admin/finance/reports/cash-flow',
    FINANCE_REPORT_GL: '/admin/finance/reports/general-ledger',
    FINANCE_REPORT_ACCOUNT_SCHEDULE: '/admin/finance/reports/account-schedules',
    
    // Phase 13 - Payroll
    FINANCE_PAYROLL_DASHBOARD: '/admin/finance/payroll/dashboard',
    FINANCE_PAYROLL_RUNS: '/admin/finance/payroll/runs',
    FINANCE_PAYROLL_STRUCTURES: '/admin/finance/payroll/structures',
    FINANCE_PAYROLL_APPROVALS: '/admin/finance/payroll/approvals',

    // Phase 14 - Procurement, Inventory & AP
    FINANCE_PROCUREMENT_DASHBOARD: '/admin/finance/procurement/dashboard',
    FINANCE_PROCUREMENT_VENDORS: '/admin/finance/procurement/vendors',
    FINANCE_PROCUREMENT_REQUISITIONS: '/admin/finance/procurement/requisitions',
    FINANCE_PROCUREMENT_POS: '/admin/finance/procurement/purchase-orders',
    FINANCE_PROCUREMENT_GRN: '/admin/finance/procurement/goods-receipts',
    FINANCE_AP_INVOICES: '/admin/finance/accounts-payable/invoices',
    FINANCE_AP_PAYMENTS: '/admin/finance/accounts-payable/payments',
    FINANCE_AP_AGING: '/admin/finance/accounts-payable/aging',
    INVENTORY_DASHBOARD: '/admin/inventory/dashboard',
    INVENTORY_MOVEMENTS: '/admin/inventory/movements',

    // Phase 15 - Enterprise Budgeting, Assets, Grants & Executive Dashboard
    FINANCE_EXECUTIVE_DASHBOARD: '/admin/finance/executive-dashboard',
    FINANCE_BUDGET_LIST: '/admin/finance/budgeting/list',
    FINANCE_BUDGET_MONITOR: '/admin/finance/budgeting/monitor',
    FINANCE_ASSET_REGISTER: '/admin/finance/assets/register',
    FINANCE_ASSET_MAINTENANCE: '/admin/finance/assets/maintenance',
    FINANCE_GRANT_LIST: '/admin/finance/grants/list',

    // Infrastructure & System Management (Phase 11)
    FINANCE_CASH_ACCOUNTS: '/admin/finance/cash/accounts',
    FINANCE_CASH_STATEMENTS: '/admin/finance/cash/statements',
    FINANCE_CASH_RECONCILIATION: '/admin/finance/cash/reconciliation',
    FINANCE_CASH_POSITION: '/admin/finance/cash/position',
    
    // Online Payments (Phase 12)
    FINANCE_GATEWAYS: '/admin/finance/online/gateways',
    FINANCE_ONLINE_TRANSACTIONS: '/admin/finance/online/transactions',
    FINANCE_WEBHOOK_LOGS: '/admin/finance/online/webhooks',
    FINANCE_SETTLEMENTS: '/admin/finance/online/settlements',

    FINANCE_ACCOUNTING_COA: '/admin/finance/chart-of-accounts',
    FINANCE_ACCOUNTING_JOURNALS: '/admin/finance/journals',
    FINANCE_ACCOUNTING_PERIODS: '/admin/finance/accounting-periods',
    FINANCE_ACCOUNTING_GL: '/admin/finance/general-ledger',
    FINANCE_FISCAL_CALENDAR: '/admin/finance/fiscal-calendar',
    FINANCE_ACCOUNTING_POSTING_RULES: '/admin/finance/posting-rules',
    FINANCE_ACCOUNTING_EVENTS: '/admin/finance/financial-events',
    FINANCE_ROLLOVER: '#',
    FINANCE_SETTINGS: '/admin/finance/settings',
    END_CYCLE: '/admin/end-cycle',
    ASSIGNMENTS: '/admin/assignments',
    ENROLLMENTS: '/admin/enrollments',
    PEOPLE: '/admin/people/*',
    PEOPLE_BASE: '/admin/people',
    ROLES: '/admin/roles',
    PERMISSIONS: '/admin/permissions',
    DEPARTMENTS: '/admin/departments',
    ACADEMICS: '/admin/academics/*',
    ACADEMICS_BASE: '/admin/academics',
    PROFILE: '/admin/profile',
    DISPUTES: '/admin/disputes',
    RESULTS_CLEARANCE: '/admin/clearance',
    DISCIPLINARY: '/admin/disciplinary',
    MOCK_EXAMS: '/admin/mock-exams',
    ACADEMIC_CRUD: '/admin/academic-records',
    REPORT_CARD_TEMPLATES: '/admin/report-card-templates',
    ARCHIVES_BASE: '/admin/archives',
    ARCHIVES_YEAR: (yearId = ':yearId') => `/admin/archives/${yearId}`,
  }
};
