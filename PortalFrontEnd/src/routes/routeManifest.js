import { 
  LayoutDashboard, 
  BookOpen, 
  Users, 
  Shield, 
  ShieldCheck,
  FilePlus2, 
  AlertTriangle, 
  Clock, 
  PieChart,
  DollarSign,
  Receipt,
  Building2,
  Tag,
  Calendar,
  Settings,
  FileSpreadsheet,
  FileText,
  Megaphone
} from 'lucide-react';
import { PATHS } from './paths';

/**
 * Single Source of Truth helper for checking route/feature clearance.
 * Evaluates null (public to role), single permission strings, or Arrays (OR condition matching).
 */
export function hasRoutePermission(user, requiredPermissions) {
  if (!requiredPermissions || (Array.isArray(requiredPermissions) && requiredPermissions.length === 0)) {
    return true;
  }

  if (!user) return false;
  if (user.role === 'ADMIN' || user.is_superuser) return true;

  const userPerms = user.permissions || [];

  if (Array.isArray(requiredPermissions)) {
    return requiredPermissions.some(perm => userPerms.includes(perm));
  }

  return userPerms.includes(requiredPermissions);
}

/**
 * Centralized Route & Security Manifest for Admin & Delegated Management Pages
 */
export const ADMIN_ROUTE_MANIFEST = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: PATHS.ADMIN.DASHBOARD,
    icon: LayoutDashboard,
    requiredPermissions: null,
    showInSidebar: false, // Dashboard is rendered separately in main nav section
  },
  {
    id: 'oversight_dashboard',
    label: 'Oversight Dashboard',
    path: PATHS.STAFF.VP_DASHBOARD,
    icon: ShieldCheck,
    requiredPermissions: ['academics.manage_curriculum', 'academics.manage_academics'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'vp_admissions',
    label: 'Admissions Hub',
    path: PATHS.STAFF.VP_ADMISSIONS,
    icon: Users,
    requiredPermissions: ['students.manage_admissions_records', 'staff.manage_staff'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'roles',
    label: 'Role Definitions',
    path: PATHS.ADMIN.ROLES,
    icon: Shield,
    requiredPermissions: ['accounts.manage_roles_users'],
    showInSidebar: true,
    section: 'delegated',
    sublinks: [
      {
        id: 'role_definitions',
        label: 'Roles Management',
        path: PATHS.ADMIN.ROLES,
        icon: Shield,
        requiredPermissions: ['accounts.manage_roles_users'],
      },
      {
        id: 'role_permissions',
        label: 'Permissions Matrix',
        path: PATHS.ADMIN.PERMISSIONS,
        icon: ShieldCheck,
        requiredPermissions: ['accounts.manage_roles_users'],
      },
    ],
  },
  {
    id: 'people',
    label: 'People & Identity',
    path: PATHS.ADMIN.PEOPLE_BASE,
    routePath: PATHS.ADMIN.PEOPLE,
    icon: Users,
    // OR Evaluation: Accessible if user can manage students OR staff
    requiredPermissions: ['students.manage_admissions_records', 'staff.manage_staff'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'academics',
    label: 'Academic Core',
    path: PATHS.ADMIN.ACADEMICS_BASE,
    routePath: PATHS.ADMIN.ACADEMICS,
    icon: BookOpen,
    // OR Evaluation: Accessible if user has any academic management clearance
    requiredPermissions: ['academics.manage_academics', 'academics.manage_grading'],
    showInSidebar: true,
    section: 'delegated',
    sublinks: [
      {
        id: 'academics_sessions',
        label: 'Sessions & Grading Windows',
        path: PATHS.ADMIN.ACADEMICS_BASE,
        icon: Calendar,
        requiredPermissions: ['academics.manage_academics', 'academics.manage_academic_calendar', 'academics.manage_grading'],
      },
      {
        id: 'academics_records',
        label: 'Academic Records & Scores',
        path: PATHS.ADMIN.ACADEMIC_CRUD,
        icon: FileText,
        requiredPermissions: ['academics.manage_academics', 'academics.manage_grading'],
      },
      {
        id: 'academics_grading_settings',
        label: 'Grading Settings',
        path: PATHS.ADMIN.GRADING_SETTINGS,
        icon: Settings,
        requiredPermissions: ['academics.manage_academics', 'academics.manage_grading'],
      },
      {
        id: 'academics_templates',
        label: 'Report Card Templates',
        path: PATHS.ADMIN.REPORT_CARD_TEMPLATES,
        icon: FileSpreadsheet,
        requiredPermissions: ['academics.manage_grading', 'academics.manage_academics'],
      },
    ],
  },
  {
    id: 'disciplinary',
    label: 'Disciplinary Hub',
    path: PATHS.ADMIN.DISCIPLINARY,
    icon: AlertTriangle,
    requiredPermissions: ['students.manage_discipline'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'enrollments',
    label: 'Admissions & Records',
    path: PATHS.ADMIN.ENROLLMENTS,
    icon: FilePlus2,
    requiredPermissions: ['students.manage_admissions_records'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'mock_exams',
    label: 'Mock Examinations',
    path: PATHS.ADMIN.MOCK_EXAMS,
    icon: PieChart,
    requiredPermissions: ['exams.manage_mock_exams'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'finance',
    label: 'Financial Management',
    path: PATHS.ADMIN.FINANCE_BASE,
    icon: DollarSign,
    requiredPermissions: ['finance.manage_collections', 'finance.manage_billing', 'finance.manage_student_accounts', 'finance.manage_accounting_reports', 'finance.manage_payroll'],
    showInSidebar: true,
    section: 'delegated',
    sublinks: [
      {
        id: 'finance_dashboard',
        label: 'Finance Hub',
        path: PATHS.ADMIN.FINANCE_HUB,
        icon: LayoutDashboard,
        requiredPermissions: ['finance.manage_collections', 'finance.manage_billing', 'finance.manage_student_accounts', 'finance.manage_accounting_reports', 'finance.manage_payroll'],
      },
      {
        id: 'finance_cashier',
        label: 'Cashier Sessions',
        path: PATHS.ADMIN.FINANCE_CASHIER,
        icon: Clock,
        requiredPermissions: ['finance.manage_collections'],
      },
      {
        id: 'finance_student',
        label: 'Student Accounts',
        path: PATHS.ADMIN.FINANCE_STUDENT,
        icon: Users,
        requiredPermissions: ['finance.manage_student_accounts'],
      },
      {
        id: 'finance_adjustments',
        label: 'Fee Adjustments',
        path: PATHS.ADMIN.FINANCE_ADJUSTMENTS,
        icon: Receipt,
        requiredPermissions: ['finance.manage_student_accounts'],
      },
      {
        id: 'finance_fee_structures',
        label: 'Fee Structures',
        path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES,
        icon: Building2,
        requiredPermissions: ['finance.manage_billing'],
      },
      {
        id: 'finance_fee_categories',
        label: 'Fee Categories',
        path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES,
        icon: Tag,
        requiredPermissions: ['finance.manage_billing'],
      }
    ]
  },
  {
    id: 'assignments',
    label: 'Timetables & Assignments',
    path: PATHS.ADMIN.ASSIGNMENTS,
    icon: Clock,
    requiredPermissions: ['academics.manage_timetables'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'timetable_grid',
    label: 'Timetable Grid',
    path: PATHS.ADMIN.TIMETABLES,
    icon: Calendar,
    requiredPermissions: ['academics.manage_timetables'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'report_card_templates',
    label: 'Report Card Templates',
    path: PATHS.ADMIN.REPORT_CARD_TEMPLATES,
    icon: FilePlus2,
    requiredPermissions: ['academics.manage_grading'],
    showInSidebar: false,
    section: 'system',
  },
  {
    id: 'results_clearance',
    label: 'Results Clearance',
    path: PATHS.ADMIN.RESULTS_CLEARANCE,
    icon: ShieldCheck,
    requiredPermissions: ['students.manage_admissions_records', 'finance.manage_student_accounts'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'communications',
    label: 'Communications Hub',
    path: PATHS.ADMIN.COMMUNICATIONS,
    icon: Megaphone,
    requiredPermissions: ['communications.manage_communications'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'school_profile',
    label: 'Institutional Profile',
    path: PATHS.ADMIN.SCHOOL_PROFILE,
    icon: Building2,
    requiredPermissions: ['accounts.manage_school_settings'],
    showInSidebar: true,
    section: 'system',
  },
  {
    id: 'security_logs',
    label: 'Security Logs',
    path: PATHS.ADMIN.SECURITY_LOGS,
    icon: Shield,
    requiredPermissions: ['accounts.manage_roles_users'],
    showInSidebar: true,
    section: 'system',
  },
];
