// src/routes/paths.js
import { PLATFORM_DOMAIN, getRuntimeConfig, isLearnHostname, isStagingNoIndexHostname } from '../api/config';
/**
 * Global Routing Registry
 * This emulates Django's reverse() mapping natively for React Router, preventing 404 string typos
 * and allowing rapid application-wide route refactoring via a central state.
 */

export const PATHS = {
  // Public Paths
  PUBLIC: {
    PLAN: '/plan',
  },
  MARKETING: {
    HOME: '/',
    PRIVACY: '/privacy',
    LEGAL: (documentId = ':documentId') => `/legal/${documentId}`,
  },
  EXTERNAL: {
    WHATSAPP_SUPPORT: 'https://wa.me/233558851197',
    WHATSAPP_DEMO: 'https://wa.me/233558851197?text=Hello%20GenesisOs,%20I%20would%20like%20to%20book%20a%20demo.',
    WHATSAPP_DEMO_SUBMITTED: 'https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20just%20submitted%20a%20demo%20request.',
    WHATSAPP_MESSAGE_US: "https://wa.me/233558851197?text=Hello%20GenesisOs,%20I'm%20a%20school%20owner/admin%20and%20I%20would%20like%20to%20message%20you.",
    SUPPORT_EMAIL: 'mailto:support@genesisengine.org',
  },
  AUTH: {
    LOGIN: '/login',
    VERIFY_GUARDIAN_EMAIL: '/verify-guardian-email',
  },

  // Common Authorized Paths
  COMMON: {
    DASHBOARD: '/dashboard', // Redirects natively downwards based on user.role
    FAQ: '/support/faq',
    SIXTY_THIRTY_TEN: '/sixty-thirty-ten',
  },

  // Sales Paths (e.g. user.role === 'SALES')
  SALES: {
    DASHBOARD: '/sales/dashboard',
    PROFILE: '/sales/profile',
    CAMPAIGNS: '/sales/campaigns',
    CAMPAIGN: (id = ':id') => `/sales/campaigns/${id}`,
  },

  // Ambassador Paths (e.g. user.role === 'AMBASSADOR')
  AMBASSADOR: {
    ROOT: '/ambassador',
    APPLY: '/ambassador/apply',
    DASHBOARD: '/ambassador/dashboard',
    LEADS: '/ambassador/leads',
    WALLET: '/ambassador/wallet',
    PROFILE: '/ambassador/profile',
  },

  // Student Paths (e.g. user.role === 'STUDENT')
  STUDENT: {
    DASHBOARD: '/student/dashboard',
    SUBJECTS: '/student/subjects',
    GRADES: '/student/results',
    RESULTS: '/student/results',
    ATTENDANCE: '/student/attendance',
    REMARKS: '/student/remarks',
    PROFILE: '/student/profile',
    FINANCE: '/student/finance',
    ANALYTICS: '/student/analytics',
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
    AI_COACH: '/staff/ai-coach',
    PAYSLIPS: '/staff/my-employment/payslips',
    LESSON_PLANNER: '/staff/lesson-planner',
  },

  // Admin Paths (e.g. user.role === 'ADMIN')
  ADMIN: {
    DASHBOARD: '/admin/dashboard',
    SETUP_WIZARD: '/admin/setup',
    GRADING_SETTINGS: '/admin/grading-settings',
    SECURITY_LOGS: '/admin/security-logs',
    FINANCE_BASE: '/admin/finance',
    FINANCE_HUB: '/admin/finance/hub',
    FINANCE_STUDENT: '/admin/finance/student-finance',
    FINANCE_STUDENT_LEDGER: (admissionNumber = ':admissionNumber') => `/admin/finance/student-ledger/${admissionNumber}`,
    FINANCE_FEE_CATEGORIES: '/admin/finance/fee-categories',
    FINANCE_FEE_STRUCTURES: '/admin/finance/fee-structures',
    FINANCE_CHARGES: '/admin/finance/charges',
    FINANCE_PAYMENTS: '/admin/finance/payments',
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
    FINANCE_REPORT_ACCOUNT_SCHEDULE: '/admin/finance/reports/account-schedules',
    

    // Infrastructure & System Management (Phase 11)
    FINANCE_CASH_ACCOUNTS: '/admin/finance/cash/accounts',
    FINANCE_CASH_STATEMENTS: '/admin/finance/cash/statements',
    FINANCE_CASH_RECONCILIATION: '/admin/finance/cash/reconciliation',
    FINANCE_CASH_POSITION: '/admin/finance/cash/position',
    INVENTORY_DASHBOARD: '/admin/inventory/stock',
    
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
    COMMUNICATIONS: '/admin/communications',
    END_CYCLE: '/admin/end-cycle',
    ASSIGNMENTS: '/admin/assignments',
    TIMETABLES: '/admin/timetables',
    ENROLLMENTS: '/admin/enrollments',
    PEOPLE: '/admin/people/*',
    PEOPLE_BASE: '/admin/people',
    ROLES: '/admin/roles',
    PERMISSIONS: '/admin/permissions',
    DEPARTMENTS: '/admin/departments',
    ACADEMICS: '/admin/academics/*',
    ACADEMICS_BASE: '/admin/academics',
    PROFILE: '/admin/profile',
    TTS_STREAM_DIAGNOSTIC: '/admin/diagnostics/voice-tts-stream',
    SCHOOL_PROFILE: '/admin/institutional-profile',
    DISPUTES: '/admin/finance/disputes',
    RESULTS_CLEARANCE: '/admin/clearance',
    DISCIPLINARY: '/admin/disciplinary',
    MOCK_EXAMS: '/admin/mock-exams',
    ACADEMIC_CRUD: '/admin/academic-records',
    REPORT_CARD_TEMPLATES: '/admin/report-card-templates',
    ATTENDANCE_REVIEW: '/admin/attendance-review',
    ATTENDANCE_CONFIG: '/admin/attendance-messages',
    ARCHIVES_BASE: '/admin/archives',
    ARCHIVES_YEAR: (yearId = ':yearId') => `/admin/archives/${yearId}`,
    BILLING: '/admin/billing',
  }
};

const STAGING_PLATFORM_DOMAINS = new Set([
  'genesis-operating-system.st.addinysite.com',
  'genesis-operating-system-2.st.addinysite.com',
]);

export function getLearnCoachUrl() {
  const configuredUrl = import.meta.env.VITE_LEARN_APP_URL;
  if (configuredUrl) return configuredUrl;

  if (typeof window !== 'undefined') {
    const { hostname, host, port, protocol } = window.location;
    const normalizedHost = (hostname || '').toLowerCase();
    if (port === '5173') {
      const devHost = isLearnHostname(normalizedHost) ? normalizedHost : 'learn.localhost';
      return `${protocol}//${devHost}:5173/static/`;
    }
    if (isLearnHostname(normalizedHost)) {
      return `${protocol}//${host}/`;
    }

    const runtimeConfig = getRuntimeConfig();
    if (runtimeConfig?.learnAppUrl) {
      return runtimeConfig.learnAppUrl;
    }

    const domain = PLATFORM_DOMAIN;
    if (
      STAGING_PLATFORM_DOMAINS.has(domain) ||
      isStagingNoIndexHostname(normalizedHost) ||
      runtimeConfig?.environment === 'staging'
    ) {
      return 'https://study.genesisengine.org/';
    }
    if (domain && domain !== 'localhost') {
      const portStr = port && port !== '80' && port !== '443' ? `:${port}` : '';
      return `${protocol}//learn.${domain}${portStr}/`;
    }
  }

  return 'https://learn.genesisengine.org/';
}

export function getLearnBlogUrl() {
  return `${getLearnCoachUrl().replace(/\/+$/, '')}/blog/`;
}
