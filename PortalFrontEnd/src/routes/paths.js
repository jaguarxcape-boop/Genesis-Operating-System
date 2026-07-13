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

  // Teacher Paths (e.g. user.role === 'TEACHER')
  TEACHER: {
    DASHBOARD: '/teacher/dashboard',
    VP_DASHBOARD: '/teacher/vp-dashboard',
    VP_ADMISSIONS: '/teacher/vp-admissions',
    VP_GRADING: '/teacher/vp-grading',
    VP_ASSIGNMENT_DEFICITS: '/teacher/vp-assignment-deficits',
    ASSIGNMENTS: '/teacher/assignments',
    GRADES: (assignmentId = ':assignmentId') => `/teacher/grades/${assignmentId}`,
    GRADES_FORM: (formId = ':formId') => `/teacher/grades/form/${formId}`,
    ATTENDANCE: (formId = ':formId') => `/teacher/attendance/${formId}`,
    REMARKS: (formId = ':formId?') => `/teacher/remarks/${formId ? formId : ''}`,
    CLASS_OVERVIEW: (faId = ':faId') => `/teacher/class-overview/${faId}`,
    ANALYTICS: (assignmentId = ':assignmentId') => `/teacher/analytics/${assignmentId}`,
    PROFILE: '/teacher/profile',
    AUDIT_LOG: '/teacher/audit-log',
    MOCK_EXAMS: '/teacher/mock-exams',
  },

  // Admin Paths (e.g. user.role === 'ADMIN')
  ADMIN: {
    DASHBOARD: '/admin/dashboard',
    SETUP_WIZARD: '/admin/setup',
    GRADING_SETTINGS: '/admin/grading-settings',
    FINANCE: '/admin/finance/*',
    FINANCE_BASE: '/admin/finance',
    FINANCE_ROLLOVER: '/admin/finance/rollover',
    END_CYCLE: '/admin/end-cycle',
    ASSIGNMENTS: '/admin/assignments',
    ENROLLMENTS: '/admin/enrollments',
    PEOPLE: '/admin/people/*',
    PEOPLE_BASE: '/admin/people',
    ROLES: '/admin/roles',
    PERMISSIONS: '/admin/permissions',
    ACADEMICS: '/admin/academics/*',
    ACADEMICS_BASE: '/admin/academics',
    PROFILE: '/admin/profile',
    DISPUTES: '/admin/disputes',
    RESULTS_CLEARANCE: '/admin/clearance',
    DISCIPLINARY: '/admin/disciplinary',
    MOCK_EXAMS: '/admin/mock-exams',
    ACADEMIC_CRUD: '/admin/academic-records',
    ARCHIVES_BASE: '/admin/archives',
    ARCHIVES_YEAR: (yearId = ':yearId') => `/admin/archives/${yearId}`,
  }
};
