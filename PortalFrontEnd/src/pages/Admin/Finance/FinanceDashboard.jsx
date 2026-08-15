import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { 
  Users, 
  BookOpen, 
  FileText, 
  CreditCard, 
  Clock, 
  AlertTriangle, 
  PieChart, 
  ArrowRight,
  DollarSign,
  LineChart,
  Target,
  Box,
  Gift,
  PlayCircle,
  ChevronDown,
  ChevronUp,
  Settings,
  Layers,
  Building2,
  ToggleLeft,
  ToggleRight,
  Landmark,
  BarChart3,
  Scale,
  History
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { hasRoutePermission } from '../../../routes/routeManifest';
import { PATHS } from '../../../routes/paths';
import { useTitle } from '../../../hooks/useTitle';
import FinanceTourGuide from './components/FinanceTourGuide';
import NeedHelpPanel from './components/NeedHelpPanel';
import InfoTooltip from '../../../components/Common/InfoTooltip';
import '../AdminCommon.css';
import '../AdminFinance.css';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import MobileFinanceDashboard from '../../Mobile/Admin/Finance/MobileFinanceDashboard';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard item definitions — tagged by logical phase
// ─────────────────────────────────────────────────────────────────────────────
const ALL_DASHBOARD_ITEMS = [
  // ── PHASE 1: FOUNDATION & SETUP ──────────────────────────────────────────
  {
    title: 'Finance Settings',
    description: 'Configure global parameters like currency, late fees, and receipt templates.',
    path: PATHS.ADMIN.FINANCE_SETTINGS,
    icon: Settings,
    permission: 'finance.manage_finance_settings',
    color: '#c084fc',
    phase: 'setup',
  },
  {
    title: 'Fee Categories',
    description: 'Configure and categorize generic fee types (e.g. Tuition, PTA).',
    path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES,
    icon: BookOpen,
    permission: 'finance.manage_billing',
    color: '#c084fc',
    phase: 'setup',
  },

  // ── PHASE 2: BILLING & RECEIVABLES ───────────────────────────────────────
  {
    title: 'Fee Structures',
    description: 'Define terminal fee structures and itemized bills for student groups.',
    path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES,
    icon: FileText,
    permission: 'finance.manage_billing',
    color: '#f472b6',
    phase: 'billing',
  },
  {
    title: 'Student Charges',
    description: 'Apply term bills to students, generating expected revenue.',
    path: PATHS.ADMIN.FINANCE_CHARGES,
    icon: CreditCard,
    permission: 'finance.manage_billing',
    color: '#f472b6',
    phase: 'billing',
  },
  {
    title: 'Financial Adjustments',
    description: 'Apply scholarships, waivers, concessions, and fee relief programs.',
    path: PATHS.ADMIN.FINANCE_ADJUSTMENTS,
    icon: AlertTriangle,
    permission: 'finance.manage_student_accounts',
    color: '#f472b6',
    phase: 'billing',
  },

  // ── PHASE 3: DAILY OPERATIONS ────────────────────────────────────────────
  {
    title: 'Cashier Sessions',
    description: 'Open till, manage cash registers, and conduct end-of-day drawer audits.',
    path: PATHS.ADMIN.FINANCE_CASHIER,
    icon: Clock,
    permission: 'finance.manage_collections',
    color: '#34d399',
    phase: 'daily',
  },
  {
    title: 'Payment Ledger',
    description: 'Accept student fee payments, view transaction logs, and search history.',
    path: PATHS.ADMIN.FINANCE_PAYMENTS,
    icon: DollarSign,
    permission: 'finance.manage_collections',
    color: '#34d399',
    phase: 'daily',
  },
  {
    title: 'Receipts Archive',
    description: 'Search, view details, and reprint verifiable student payment receipts.',
    path: PATHS.ADMIN.FINANCE_RECEIPTS,
    icon: FileText,
    permission: 'finance.view_student_accounts',
    color: '#34d399',
    phase: 'daily',
  },

  // ── PHASE 4: MONITORING & REVIEW ─────────────────────────────────────────
  {
    title: 'Student Accounts',
    description: 'Manage individual student financial ledgers and monitor debtors lists.',
    path: PATHS.ADMIN.FINANCE_STUDENT,
    icon: Users,
    permission: 'finance.view_student_accounts',
    color: '#00d2ff',
    phase: 'monitoring',
  },
  {
    title: 'Settle Disputes',
    description: 'Resolve parent claims, bounced cheques, and complex ledger disputes.',
    path: PATHS.ADMIN.DISPUTES,
    icon: History,
    permission: 'finance.manage_disputes',
    color: '#00d2ff',
    phase: 'monitoring',
  },
  {
    title: 'Finance Reports',
    description: 'Access collections summaries, class revenue charts, and performance logs.',
    path: PATHS.ADMIN.FINANCE_REPORTS,
    icon: PieChart,
    permission: 'finance.view_reports',
    color: '#00d2ff',
    phase: 'monitoring',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Module Card
// ─────────────────────────────────────────────────────────────────────────────
function ModuleCard({ item }) {
  const Icon = item.icon;
  return (
    <Link to={item.path} style={{ textDecoration: 'none' }} className={item.tourClass || ''}>
      <div className="finance-minimalist-card" style={{ height: '100%', cursor: 'pointer' }}>
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
          <div>
            <div className="finance-minimalist-icon-box" style={{ color: item.color }}>
              <Icon size={20} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '0.25rem' }}>
              <h3 className="finance-minimalist-title">{item.title}</h3>
              {item.tooltip && (
                <div onClick={(e) => e.preventDefault()}>
                  <InfoTooltip text={item.tooltip} />
                </div>
              )}
            </div>
            <p className="finance-minimalist-desc">
              {item.description}
            </p>
          </div>
          <div className="finance-minimalist-action">
            <span>Launch Module</span>
            <ArrowRight size={12} />
          </div>
        </div>
      </div>
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Section Header
// ─────────────────────────────────────────────────────────────────────────────
function SectionHeader({ label }) {
  return (
    <span className="finance-minimalist-section-header">
      {label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────
export default function FinanceDashboard() {
  useTitle('Finance Dashboard');
  const { user } = useAuth();
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const [runTour, setRunTour] = useState(false);
  const isMobile = useMediaQuery('(max-width: 768px)');

  useEffect(() => {
    const hasCompletedTour = localStorage.getItem('genesis_finance_tour_completed');
    if (!hasCompletedTour) {
      const timer = setTimeout(() => setRunTour(true), 500);
      return () => clearTimeout(timer);
    }
  }, []);

  const hasPerm = (perm) => {
    if (isSuperOrAdmin) return true;
    if (Array.isArray(perm)) return perm.some(p => hasRoutePermission(user, p));
    return hasRoutePermission(user, perm);
  };

  const filterItems = (phase) =>
    ALL_DASHBOARD_ITEMS.filter(item => item.phase === phase && hasPerm(item.permission));

  const setupItems      = filterItems('setup');
  const billingItems    = filterItems('billing');
  const dailyItems      = filterItems('daily');
  const monitoringItems = filterItems('monitoring');

  const totalVisible = setupItems.length + billingItems.length + dailyItems.length + monitoringItems.length;

  if (isMobile) {
    return <MobileFinanceDashboard />;
  }

  return (
    <div className="container-premium">
      <FinanceTourGuide run={runTour} setRun={setRunTour} />
      <NeedHelpPanel
        purpose="This dashboard is your central hub for all school finance operations. Modules are grouped logically by workflow phase:"
        commonTasks={[
          { label: 'Phase 1: Setup the foundation (Settings, Categories)', path: PATHS.ADMIN.FINANCE_SETTINGS },
          { label: 'Phase 2: Build term templates and apply charges to students', path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES },
          { label: 'Phase 3: Open tills and process daily parent payments', path: PATHS.ADMIN.FINANCE_CASHIER },
          { label: 'Phase 4: Monitor debtors and generate performance reports', path: PATHS.ADMIN.FINANCE_REPORTS },
        ]}
        helpfulTip="Only the modules you have permission to access will appear here."
      />

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="admin-header tour-admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="admin-title">Finance Dashboard</h1>
          <p className="admin-subtitle">Role-based controls for GenesisOs financial operations.</p>
        </div>
        <button
          onClick={() => setRunTour(true)}
          className="u-flex u-items-center u-gap-2 u-px-4 u-py-2 u-bg-cyan-500 u-text-white u-rounded-lg hover:u-bg-cyan-600 u-transition-colors u-font-medium u-shadow-lg u-shadow-cyan-500/20"
        >
          <PlayCircle size={18} />
          Take a Tour
        </button>
      </div>

      {/* ── Module Grid ───────────────────────────────────────────────────── */}
      {totalVisible === 0 ? (
        <div className="finance-minimalist-card">
          <div style={{ padding: '4rem 2rem', textAlign: 'center', opacity: 0.6 }}>
            <AlertTriangle size={48} style={{ color: '#888888', marginBottom: '1rem' }} />
            <p className="finance-minimalist-title">Access Restricted</p>
            <p className="finance-minimalist-desc">
              You do not have any permissions assigned for the financial module.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Phase 1 cards */}
          {setupItems.length > 0 && (
            <>
              <SectionHeader label="Phase 1: Foundation & Setup" />
              <div className="tour-module-grid" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}>
                {setupItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}

          {/* Phase 2 cards */}
          {billingItems.length > 0 && (
            <>
              <SectionHeader label="Phase 2: Billing & Receivables" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}>
                {billingItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}

          {/* Phase 3 cards */}
          {dailyItems.length > 0 && (
            <>
              <SectionHeader label="Phase 3: Daily Operations" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}>
                {dailyItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}

          {/* Phase 4 cards */}
          {monitoringItems.length > 0 && (
            <>
              <SectionHeader label="Phase 4: Monitoring & Review" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
                marginBottom: '2rem',
              }}>
                {monitoringItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
