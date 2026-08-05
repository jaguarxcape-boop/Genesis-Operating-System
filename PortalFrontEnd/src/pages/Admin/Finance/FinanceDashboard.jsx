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
  Scale
} from 'lucide-react';
import GlassCard from '../../../components/Common/GlassCard';
import { useAuth } from '../../../hooks/useAuth';
import { hasRoutePermission } from '../../../routes/routeManifest';
import { PATHS } from '../../../routes/paths';
import { useTitle } from '../../../hooks/useTitle';
import FinanceSetupWidget from './components/FinanceSetupWidget';
import FinanceTourGuide from './components/FinanceTourGuide';
import NeedHelpPanel from './components/NeedHelpPanel';
import InfoTooltip from '../../../components/Common/InfoTooltip';
import '../AdminCommon.css';
import '../AdminFinance.css';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard item definitions — tagged by tier
// tier: 'simple' | 'advanced_accounting' | 'enterprise'
// ─────────────────────────────────────────────────────────────────────────────
const ALL_DASHBOARD_ITEMS = [
  // ── SIMPLE TIER ──────────────────────────────────────────────────────────
  {
    title: 'Student Finance',
    description: 'Manage student financial profiles, balances, and ledger history.',
    path: PATHS.ADMIN.FINANCE_STUDENT,
    icon: Users,
    permission: 'finance.view_student_finance',
    color: '#00d2ff',
    tier: 'simple',
  },
  {
    title: 'Fee Categories',
    description: 'Configure and categorize fee types and school payment structures.',
    path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES,
    icon: BookOpen,
    permission: 'finance.view_fee_categories',
    color: '#c084fc',
    tier: 'simple',
  },
  {
    title: 'Fee Structures',
    description: 'Define terminal fee structures and itemized charges.',
    path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES,
    icon: FileText,
    permission: 'finance.view_fee_structures',
    color: '#f472b6',
    tier: 'simple',
  },
  {
    title: 'Student Charges',
    description: 'Apply term fees, generate billings, and record general charges.',
    path: PATHS.ADMIN.FINANCE_CHARGES,
    icon: CreditCard,
    permission: 'finance.view_student_charges',
    color: '#fb7185',
    tier: 'simple',
  },
  {
    title: 'Payment Ledger',
    description: 'Search, filter, and audit all processed student payments.',
    path: PATHS.ADMIN.FINANCE_PAYMENTS,
    icon: DollarSign,
    permission: ['finance.record_payment', 'finance.view_payments'],
    color: '#34d399',
    tier: 'simple',
  },
  {
    title: 'Receipts Archive',
    description: 'Search, view details, and reprint student payment receipts.',
    path: PATHS.ADMIN.FINANCE_RECEIPTS,
    icon: FileText,
    permission: 'finance.view_receipts',
    color: '#60a5fa',
    tier: 'simple',
  },
  {
    title: 'Cashier Sessions',
    description: 'Manage cash registers, drawer audits, and daily cash shifts.',
    path: PATHS.ADMIN.FINANCE_CASHIER,
    icon: Clock,
    permission: 'finance.open_cash_session',
    color: '#fbbf24',
    tier: 'simple',
  },
  {
    title: 'Financial Adjustments',
    description: 'Apply scholarships, waivers, concessions, and relief programs.',
    path: PATHS.ADMIN.FINANCE_ADJUSTMENTS,
    icon: AlertTriangle,
    permission: 'finance.create_adjustment',
    color: '#f87171',
    tier: 'simple',
  },
  {
    title: 'Finance Reports',
    description: 'Access collections, class revenue charts, and performance logs.',
    path: PATHS.ADMIN.FINANCE_REPORTS,
    icon: PieChart,
    permission: 'finance.view_reports',
    color: '#a78bfa',
    tier: 'simple',
  },

  // ── ADVANCED ACCOUNTING TIER ─────────────────────────────────────────────
  {
    title: 'Chart of Accounts',
    description: 'Manage the General Ledger chart of accounts.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_COA,
    icon: Landmark,
    permission: 'finance.view_chart_of_accounts',
    color: '#0ea5e9',
    tier: 'advanced_accounting',
  },
  {
    title: 'Accounting Periods',
    description: 'Open, close, and manage accounting periods.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS,
    icon: Clock,
    permission: 'finance.view_accounting_periods',
    color: '#f59e0b',
    tier: 'advanced_accounting',
  },
  {
    title: 'Journals',
    description: 'Create and post General Ledger Journal Entries.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS,
    icon: FileText,
    permission: 'finance.view_journals',
    color: '#10b981',
    tier: 'advanced_accounting',
  },
  {
    title: 'General Ledger',
    description: 'View the General Ledger and running balances.',
    tooltip: 'The central repository of all accounting data, containing every financial transaction.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_GL,
    icon: BarChart3,
    permission: 'finance.view_general_ledger',
    color: '#8b5cf6',
    tier: 'advanced_accounting',
  },
  {
    title: 'Fiscal Calendar',
    description: 'Manage fiscal years and their opening / closing.',
    path: PATHS.ADMIN.FINANCE_FISCAL_CALENDAR,
    icon: Scale,
    permission: 'finance.view_fiscal_calendar',
    color: '#e879f9',
    tier: 'advanced_accounting',
  },
  {
    title: 'Posting Rules',
    description: 'Map operational events to General Ledger debit/credit accounts.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES,
    icon: Settings,
    permission: 'finance.view_posting_rules',
    color: '#38bdf8',
    tier: 'advanced_accounting',
  },
  {
    title: 'Financial Events',
    description: 'Immutable audit log of all system-generated accounting events.',
    path: PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS,
    icon: Layers,
    permission: 'finance.view_financial_events',
    color: '#94a3b8',
    tier: 'advanced_accounting',
  },

  // ── ENTERPRISE TIER ──────────────────────────────────────────────────────
  {
    title: 'Executive Dashboard',
    description: 'High-level overview of school financial health.',
    path: PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD,
    icon: LineChart,
    permission: 'finance.view_reports',
    color: '#f43f5e',
    tier: 'enterprise',
    tourClass: 'tour-executive-dashboard',
  },
  {
    title: 'Budgeting',
    description: 'Manage departmental and project budgets.',
    path: PATHS.ADMIN.FINANCE_BUDGET_LIST,
    icon: Target,
    permission: 'finance.view_budgets',
    color: '#14b8a6',
    tier: 'enterprise',
  },
  {
    title: 'Fixed Assets',
    description: "Manage the school's fixed asset register and depreciation.",
    path: PATHS.ADMIN.FINANCE_ASSET_REGISTER,
    icon: Box,
    permission: 'finance.manage_assets',
    color: '#8b5cf6',
    tier: 'enterprise',
  },
  {
    title: 'Grants & Funds',
    description: 'Manage external grants, donor funds, and allocations.',
    path: PATHS.ADMIN.FINANCE_GRANT_LIST,
    icon: Gift,
    permission: 'finance.manage_grants',
    color: '#f59e0b',
    tier: 'enterprise',
  },
  {
    title: 'Bank Reconciliation',
    description: 'Match bank statements against system records.',
    path: PATHS.ADMIN.FINANCE_CASH_RECONCILIATION,
    icon: Building2,
    permission: 'finance.manage_bank_reconciliation',
    color: '#22d3ee',
    tier: 'enterprise',
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Module Card
// ─────────────────────────────────────────────────────────────────────────────
function ModuleCard({ item }) {
  const Icon = item.icon;
  return (
    <Link to={item.path} style={{ textDecoration: 'none' }} className={item.tourClass || ''}>
      <GlassCard hover style={{ height: '100%', cursor: 'pointer', transition: 'all 0.2s ease' }}>
        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
          <div>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem',
              background: `${item.color}15`, color: item.color, marginBottom: '1rem',
            }}>
              <Icon size={20} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: '0.5rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#fff', margin: 0 }}>{item.title}</h3>
              {item.tooltip && (
                <div onClick={(e) => e.preventDefault()}>
                  <InfoTooltip text={item.tooltip} />
                </div>
              )}
            </div>
            <p style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.6)', lineHeight: 1.4, margin: 0 }}>
              {item.description}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.8rem', color: item.color, fontWeight: 600, marginTop: '1.5rem' }}>
            <span>Launch Module</span>
            <ArrowRight size={12} />
          </div>
        </div>
      </GlassCard>
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Section Header
// ─────────────────────────────────────────────────────────────────────────────
function SectionHeader({ label, color }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.75rem',
      marginTop: '2.5rem', marginBottom: '1.25rem',
    }}>
      <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
      <span style={{
        fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.12em',
        textTransform: 'uppercase', color: color || 'rgba(255,255,255,0.4)',
        padding: '0.25rem 0.75rem',
        border: `1px solid ${color ? color + '30' : 'rgba(255,255,255,0.1)'}`,
        borderRadius: '99px',
        background: color ? `${color}10` : 'transparent',
      }}>
        {label}
      </span>
      <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.08)' }} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Toggle Button
// ─────────────────────────────────────────────────────────────────────────────
function ModeToggle({ label, description, enabled, loading, onToggle, accentColor }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0.9rem 1.25rem',
      background: enabled ? `${accentColor}12` : 'rgba(255,255,255,0.04)',
      border: `1px solid ${enabled ? accentColor + '40' : 'rgba(255,255,255,0.08)'}`,
      borderRadius: '0.75rem',
      transition: 'all 0.25s ease',
      minWidth: '240px',
    }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: '0.9rem', color: enabled ? accentColor : '#fff' }}>{label}</div>
        <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.45)', marginTop: '0.15rem' }}>{description}</div>
      </div>
      <button
        onClick={onToggle}
        disabled={loading}
        style={{
          background: 'none', border: 'none', cursor: loading ? 'wait' : 'pointer',
          color: enabled ? accentColor : 'rgba(255,255,255,0.3)',
          display: 'flex', alignItems: 'center',
          transition: 'color 0.2s ease',
          marginLeft: '1rem',
          padding: 0,
        }}
      >
        {enabled
          ? <ToggleRight size={34} strokeWidth={1.5} />
          : <ToggleLeft  size={34} strokeWidth={1.5} />
        }
      </button>
    </div>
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

  // Mode states loaded from backend
  const [advancedAccounting, setAdvancedAccounting] = useState(false);
  const [enterpriseModules, setEnterpriseModules] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [togglingField, setTogglingField] = useState(null); // which field is being toggled

  useEffect(() => {
    const hasCompletedTour = localStorage.getItem('genesis_finance_tour_completed');
    if (!hasCompletedTour) {
      const timer = setTimeout(() => setRunTour(true), 500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Load persistent settings from backend
  useEffect(() => {
    const token = sessionStorage.getItem('access_token');
    fetch(`${API_BASE_URL}/api/finance/settings/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (data?.features) {
          setAdvancedAccounting(!!data.features.advanced_accounting);
          setEnterpriseModules(!!data.features.enterprise_modules);
        }
      })
      .catch(() => {}) // fail silently; show simple mode as fallback
      .finally(() => setSettingsLoading(false));
  }, []);

  // Persist a toggle to the backend
  const handleToggle = useCallback(async (field, currentValue) => {
    setTogglingField(field);
    const token = sessionStorage.getItem('access_token');
    try {
      const res = await fetch(`${API_BASE_URL}/api/finance/settings/`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ [field]: !currentValue }),
      });
      if (res.ok) {
        if (field === 'enable_advanced_accounting') setAdvancedAccounting(v => !v);
        if (field === 'enable_enterprise_modules')  setEnterpriseModules(v => !v);
      }
    } catch (_) {
      // fail silently — state stays unchanged
    } finally {
      setTogglingField(null);
    }
  }, []);

  const hasPerm = (perm) => {
    if (isSuperOrAdmin) return true;
    if (Array.isArray(perm)) return perm.some(p => hasRoutePermission(user, p));
    return hasRoutePermission(user, perm);
  };

  const filterItems = (tier) =>
    ALL_DASHBOARD_ITEMS.filter(item => item.tier === tier && hasPerm(item.permission));

  const simpleItems           = filterItems('simple');
  const advancedAccountingItems = filterItems('advanced_accounting');
  const enterpriseItems       = filterItems('enterprise');

  const totalVisible =
    simpleItems.length +
    (advancedAccounting ? advancedAccountingItems.length : 0) +
    (enterpriseModules ? enterpriseItems.length : 0);

  return (
    <div className="container-premium">
      <FinanceTourGuide run={runTour} setRun={setRunTour} />
      <NeedHelpPanel
        purpose="This dashboard is your central hub for all school finance operations. Here is a quick guide to your daily workflow:"
        commonTasks={[
          { label: 'Cashier Sessions: Receive over-the-counter payments and issue digital receipts.', path: PATHS.ADMIN.FINANCE_CASHIER },
          { label: 'Student Ledgers: Verify student balances, resolve disputes, or clear students.', path: PATHS.ADMIN.FINANCE_STUDENT },
          { label: 'Adjustments: Apply approved fee waivers or reverse incorrect charges.', path: PATHS.ADMIN.FINANCE_ADJUSTMENTS },
          { label: 'Reporting: Generate end-of-day transaction summaries for management.', path: PATHS.ADMIN.FINANCE_REPORTS },
        ]}
        helpfulTip="Only the modules you have permission to access will appear here. Administrators can enable advanced accounting and enterprise modules below."
      />

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="admin-header tour-admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 className="admin-title">Finance Dashboard</h1>
          <p className="admin-subtitle">Role-based controls for Genesis OS financial operations.</p>
        </div>
        <button
          onClick={() => setRunTour(true)}
          className="u-flex u-items-center u-gap-2 u-px-4 u-py-2 u-bg-cyan-500 u-text-white u-rounded-lg hover:u-bg-cyan-600 u-transition-colors u-font-medium u-shadow-lg u-shadow-cyan-500/20"
        >
          <PlayCircle size={18} />
          Take a Tour
        </button>
      </div>

      {/* ── Advanced Mode Toggles (Admins only) ───────────────────────────── */}
      {isSuperOrAdmin && !settingsLoading && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: '0.75rem',
          marginBottom: '0.5rem', marginTop: '0.25rem',
        }}>
          <ModeToggle
            label="Advanced Accounting"
            description="Chart of Accounts, Journals, GL, Posting Rules"
            enabled={advancedAccounting}
            loading={togglingField === 'enable_advanced_accounting'}
            onToggle={() => handleToggle('enable_advanced_accounting', advancedAccounting)}
            accentColor="#0ea5e9"
          />
          <ModeToggle
            label="Enterprise Modules"
            description="Budgeting, Assets, Grants, Bank Reconciliation"
            enabled={enterpriseModules}
            loading={togglingField === 'enable_enterprise_modules'}
            onToggle={() => handleToggle('enable_enterprise_modules', enterpriseModules)}
            accentColor="#f59e0b"
          />
        </div>
      )}

      <div className="tour-setup-widget">
        <FinanceSetupWidget />
      </div>

      {/* ── Module Grid ───────────────────────────────────────────────────── */}
      {totalVisible === 0 ? (
        <GlassCard>
          <div style={{ padding: '4rem 2rem', textAlign: 'center', opacity: 0.6 }}>
            <AlertTriangle size={48} style={{ color: '#fbbf24', marginBottom: '1rem' }} />
            <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>Access Restricted</p>
            <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>
              You do not have any permissions assigned for the financial module.
            </p>
          </div>
        </GlassCard>
      ) : (
        <>
          {/* Simple Mode cards */}
          {simpleItems.length > 0 && (
            <>
              <SectionHeader label="Core Operations" color="#00d2ff" />
              <div className="tour-module-grid" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}>
                {simpleItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}

          {/* Advanced Accounting cards */}
          {advancedAccounting && advancedAccountingItems.length > 0 && (
            <>
              <SectionHeader label="Advanced Accounting" color="#0ea5e9" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
              }}>
                {advancedAccountingItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}

          {/* Enterprise cards */}
          {enterpriseModules && enterpriseItems.length > 0 && (
            <>
              <SectionHeader label="Enterprise Modules" color="#f59e0b" />
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                gap: '1.25rem',
                marginBottom: '2rem',
              }}>
                {enterpriseItems.map((item, i) => <ModuleCard key={i} item={item} />)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
