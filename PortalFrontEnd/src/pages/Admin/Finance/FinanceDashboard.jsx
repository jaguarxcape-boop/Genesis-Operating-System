import React, { useState, useEffect } from 'react';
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
  PlayCircle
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

export default function FinanceDashboard() {
  useTitle('Finance Dashboard');
  const { user } = useAuth();
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const [runTour, setRunTour] = useState(false);

  useEffect(() => {
    const hasCompletedTour = localStorage.getItem('genesis_finance_tour_completed');
    if (!hasCompletedTour) {
      // Small delay to let the page render before starting the tour
      const timer = setTimeout(() => {
        setRunTour(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, []);

  const hasPerm = (perm) => {
    return isSuperOrAdmin || hasRoutePermission(user, perm);
  };

  const dashboardItems = [
    {
      title: 'Student Finance',
      description: 'Manage student financial profiles, balances, and ledger history.',
      path: PATHS.ADMIN.FINANCE_STUDENT,
      icon: Users,
      permission: 'finance.view_student_finance',
      color: '#00d2ff'
    },
    {
      title: 'Fee Categories',
      description: 'Configure and categorize fee types and school payment structures.',
      path: PATHS.ADMIN.FINANCE_FEE_CATEGORIES,
      icon: BookOpen,
      permission: 'finance.view_fee_categories',
      color: '#c084fc'
    },
    {
      title: 'Fee Structures',
      description: 'Define terminal fee structures and itemized charges.',
      path: PATHS.ADMIN.FINANCE_FEE_STRUCTURES,
      icon: FileText,
      permission: 'finance.view_fee_structures',
      color: '#f472b6'
    },
    {
      title: 'Student Charges',
      description: 'Apply term fees, generate billings, and record general charges.',
      path: PATHS.ADMIN.FINANCE_CHARGES,
      icon: CreditCard,
      permission: 'finance.view_student_charges',
      color: '#fb7185'
    },
    {
      title: 'Payment Ledger',
      description: 'Search, filter, and audit all processed student payments across the school.',
      path: PATHS.ADMIN.FINANCE_PAYMENTS,
      icon: DollarSign,
      permission: ['finance.record_payment', 'finance.view_payments'],
      color: '#34d399'
    },
    {
      title: 'Receipts Archive',
      description: 'Search, view details, and reprint student payment receipts.',
      path: PATHS.ADMIN.FINANCE_RECEIPTS,
      icon: FileText,
      permission: 'finance.view_receipts',
      color: '#60a5fa'
    },
    {
      title: 'Cashier Sessions',
      description: 'Manage cash registers, drawer audits, and daily cash shifts.',
      path: PATHS.ADMIN.FINANCE_CASHIER,
      icon: Clock,
      permission: 'finance.open_cash_session',
      color: '#fbbf24'
    },
    {
      title: 'Financial Adjustments',
      description: 'Apply scholarships, waivers, concessions, and relief programs.',
      path: PATHS.ADMIN.FINANCE_ADJUSTMENTS,
      icon: AlertTriangle,
      permission: 'finance.create_adjustment',
      color: '#f87171'
    },
    {
      title: 'Finance Reports',
      description: 'Access collections, class revenue charts, and performance logs.',
      path: PATHS.ADMIN.FINANCE_REPORTS,
      icon: PieChart,
      permission: 'finance.view_reports',
      color: '#a78bfa'
    },
    {
      title: 'Chart of Accounts',
      description: 'Manage the General Ledger chart of accounts.',
      path: PATHS.ADMIN.FINANCE_ACCOUNTING_COA,
      icon: BookOpen,
      permission: 'finance.view_chart_of_accounts',
      color: '#0ea5e9'
    },
    {
      title: 'Accounting Periods',
      description: 'Open, close, and manage accounting periods.',
      path: PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS,
      icon: Clock,
      permission: 'finance.view_accounting_periods',
      color: '#f59e0b'
    },
    {
      title: 'Journals',
      description: 'Create and post General Ledger Journal Entries.',
      path: PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS,
      icon: FileText,
      permission: 'finance.view_journals',
      color: '#10b981'
    },
    {
      title: 'General Ledger',
      description: 'View the General Ledger and running balances.',
      tooltip: 'The central repository of all accounting data, containing every financial transaction.',
      path: PATHS.ADMIN.FINANCE_ACCOUNTING_GL,
      icon: PieChart,
      permission: 'finance.view_general_ledger',
      color: '#8b5cf6'
    },
    {
      title: 'Executive Dashboard',
      description: 'High-level overview of school financial health.',
      path: PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD,
      icon: LineChart,
      permission: 'finance.view_reports', // Using view_reports as a fallback if view_executive_dashboard is not defined
      color: '#f43f5e'
    },
    {
      title: 'Budgeting',
      description: 'Manage departmental and project budgets.',
      path: PATHS.ADMIN.FINANCE_BUDGET_LIST,
      icon: Target,
      permission: 'finance.view_budgets',
      color: '#14b8a6'
    },
    {
      title: 'Fixed Assets',
      description: 'Manage the school\'s fixed asset register and depreciation.',
      path: PATHS.ADMIN.FINANCE_ASSET_REGISTER,
      icon: Box,
      permission: 'finance.manage_assets',
      color: '#8b5cf6'
    },
    {
      title: 'Grants & Funds',
      description: 'Manage external grants, donor funds, and allocations.',
      path: PATHS.ADMIN.FINANCE_GRANT_LIST,
      icon: Gift,
      permission: 'finance.manage_grants',
      color: '#f59e0b'
    }
  ];

  const visibleItems = dashboardItems.filter(item => hasPerm(item.permission));

  return (
    <div className="container-premium">
      <FinanceTourGuide run={runTour} setRun={setRunTour} />
      <NeedHelpPanel 
        purpose="This dashboard is your central hub for all school finance operations. Here is a quick guide to your daily workflow:"
        commonTasks={[
            { label: 'Cashier Sessions: Receive over-the-counter payments and issue digital receipts.', path: PATHS.ADMIN.FINANCE_CASHIER },
            { label: 'Student Ledgers: Verify student balances, resolve disputes, or clear students.', path: PATHS.ADMIN.FINANCE_STUDENT },
            { label: 'Reconciliation: Match daily physical cash collections against system records.', path: PATHS.ADMIN.FINANCE_CASH_RECONCILIATION },
            { label: 'Adjustments: Apply approved fee waivers or reverse incorrect charges.', path: PATHS.ADMIN.FINANCE_ADJUSTMENTS },
            { label: 'Expenses: Record petty cash transactions or process vendor payments.', path: PATHS.ADMIN.FINANCE_AP_PAYMENTS },
            { label: 'Reporting: Generate end-of-day transaction summaries for management.', path: PATHS.ADMIN.FINANCE_REPORTS }
        ]}
        helpfulTip="Only the modules you have permission to access will appear here."
      />
      
      <div className="admin-header tour-admin-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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

      <div className="tour-setup-widget">
        <FinanceSetupWidget />
      </div>

      {visibleItems.length === 0 ? (
        <GlassCard>
          <div style={{ padding: '4rem 2rem', textAlign: 'center', opacity: 0.6 }}>
            <AlertTriangle size={48} style={{ color: '#fbbf24', marginBottom: '1rem' }} />
            <p style={{ fontSize: '1.1rem', fontWeight: 600 }}>Access Restricted</p>
            <p style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>You do not have any permissions assigned for the financial module.</p>
          </div>
        </GlassCard>
      ) : (
        <div className="tour-module-grid" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '1.25rem',
          marginTop: '1rem'
        }}>
          {visibleItems.map((item, index) => {
            const Icon = item.icon;
            // Add a specific class to the Executive Dashboard item for the tour
            const isExecutive = item.title === 'Executive Dashboard';
            return (
              <Link key={index} to={item.path} style={{ textDecoration: 'none' }} className={isExecutive ? 'tour-executive-dashboard' : ''}>
                <GlassCard hover={true} style={{ height: '100%', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                  <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>
                    <div>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        width: '2.5rem', 
                        height: '2.5rem', 
                        borderRadius: '0.5rem', 
                        background: `${item.color}15`, 
                        color: item.color,
                        marginBottom: '1rem'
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
                      <p style={{ fontSize: '0.85rem', color: 'rgba(255, 255, 255, 0.6)', lineHeight: 1.4, margin: 0 }}>{item.description}</p>
                    </div>
                    
                    <div style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '0.25rem', 
                      fontSize: '0.8rem', 
                      color: item.color, 
                      fontWeight: 600,
                      marginTop: '1.5rem'
                    }}>
                      <span>Launch Module</span>
                      <ArrowRight size={12} />
                    </div>
                  </div>
                </GlassCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
