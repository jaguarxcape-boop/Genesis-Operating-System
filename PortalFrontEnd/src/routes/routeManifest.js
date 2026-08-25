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
  CheckCircle2,
  AlertCircle,
  DollarSign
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
    requiredPermissions: ['accounts.manage_users_roles'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'vp_admissions',
    label: 'Admissions Hub',
    path: PATHS.STAFF.VP_ADMISSIONS,
    icon: Users,
    requiredPermissions: ['students.manage_student_records', 'staff.manage_staff_records'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'roles',
    label: 'Role Definitions',
    path: PATHS.ADMIN.ROLES,
    icon: Shield,
    requiredPermissions: ['accounts.manage_users_roles'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'people',
    label: 'People & Identity',
    path: PATHS.ADMIN.PEOPLE_BASE,
    routePath: PATHS.ADMIN.PEOPLE,
    icon: Users,
    // OR Evaluation: Accessible if user can manage students OR staff
    requiredPermissions: ['students.manage_student_records', 'staff.manage_staff_records'],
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
    requiredPermissions: ['academics.manage_academics', 'academics.manage_curriculum', 'academics.manage_academic_calendar'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'disciplinary',
    label: 'Disciplinary Hub',
    path: PATHS.ADMIN.DISCIPLINARY,
    icon: AlertTriangle,
    requiredPermissions: ['students.manage_student_discipline'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'enrollments',
    label: 'Admissions & Records',
    path: PATHS.ADMIN.ENROLLMENTS,
    icon: FilePlus2,
    requiredPermissions: ['students.manage_student_records'],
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
    requiredPermissions: ['finance.view_dashboard', 'finance.manage_billing', 'finance.manage_collections', 'finance.view_student_accounts', 'finance.manage_student_accounts', 'finance.view_expenses', 'finance.manage_expenses', 'finance.view_cashbook', 'finance.manage_cashbook', 'finance.manage_bank_accounts', 'finance.view_reports', 'finance.manage_finance_settings'],
    showInSidebar: true,
    section: 'delegated',
    sublinks: [
      {
        id: 'finance_dashboard',
        label: 'Finance Hub',
        path: PATHS.ADMIN.FINANCE_DASHBOARD,
        icon: LayoutDashboard,
        requiredPermissions: ['finance.view_dashboard'],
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
        requiredPermissions: ['finance.view_student_accounts', 'finance.manage_student_accounts'],
      }
    ]
  },
  {
    id: 'assignments',
    label: 'Timetables & Assignments',
    path: PATHS.ADMIN.ASSIGNMENTS,
    icon: Clock,
    requiredPermissions: ['academics.manage_timetables', 'staff.manage_staff_assignments'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'report_card_templates',
    label: 'Report Card Templates',
    path: PATHS.ADMIN.REPORT_CARD_TEMPLATES,
    icon: FilePlus2,
    requiredPermissions: ['academics.manage_academics'],
    showInSidebar: true,
    section: 'system',
  },
  {
    id: 'results_clearance',
    label: 'Results Clearance',
    path: PATHS.ADMIN.RESULTS_CLEARANCE,
    icon: ShieldCheck,
    requiredPermissions: ['students.manage_student_records', 'finance.manage_student_accounts'],
    showInSidebar: true,
    section: 'delegated',
  },
  {
    id: 'security_logs',
    label: 'Security Logs',
    path: PATHS.ADMIN.SECURITY_LOGS,
    icon: Shield,
    requiredPermissions: ['accounts.view_security_logs'],
    showInSidebar: true,
    section: 'system',
  },
];
