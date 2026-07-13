import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiGet, apiPost } from '../../api/auth/client';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CreditCard,
  Wallet,
  Search,
  Plus,
  Filter,
  FileText,
  AlertTriangle,
  Settings,
  ChevronRight,
  TrendingDown,
  Activity,
  Zap,
  Target,
  BarChart3,
  RefreshCw,
  Check,
  CheckCircle,
  Layers,
  Send,
  ArrowRight,
  Trash2,
  Edit,
  LayoutDashboard,
  Users,
  History,
  Building,
  User,
  PieChart as PieIcon,
  LineChart as LineIcon
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, BarChart, Bar, Legend
} from 'recharts';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import {
  getLedgers,
  getLedgerDetails,
  getFeeStructures,
  getTransactions,
  getFeeCategories,
  createFeeStructure,
  updateFeeStructure,
  createFeeCategory,
  updateFeeCategory,
  deleteFeeCategory,
  createTransaction,
  getFinanceStats,
  getFinanceReports,
  getTermProgression,
  getYearComparison,
  closeYear,
  invoiceTerm,
  getLatestBillingOperation
} from '../../api/admin/finance';
import { getYears, getForms, getTerms, getDepartments } from '../../api/admin/academics';
import { getOnboardingStatus, updateInstitutionalIdentity } from '../../api/admin/onboarding';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import './AdminFinance.css';

const DebouncedInput = ({ value: initialValue, onChange, debounce = 300, ...props }) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      onChange(value);
    }, debounce);

    return () => clearTimeout(timeout);
  }, [value]);

  return (
    <input {...props} value={value} onChange={e => setValue(e.target.value)} />
  );
};

const AdminFinance = () => {
  const { notify, confirm } = usePremiumNotification();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'dashboard';

  const [ledgers, setLedgers] = useState([]);
  const [structures, setStructures] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [years, setYears] = useState([]);
  const [forms, setForms] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [terms, setTerms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [stats, setStats] = useState(null);
  const [reportData, setReportData] = useState(null);
  const [termProgressionData, setTermProgressionData] = useState(null);
  const [yearComparisonData, setYearComparisonData] = useState(null);
  const [schoolDetails, setSchoolDetails] = useState(null);

  // UI State
  const [showModal, setShowModal] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedDept, setSelectedDept] = useState(null);
  const [selectedForm, setSelectedForm] = useState(null);
  const [selectedLedger, setSelectedLedger] = useState(null);
  const [ledgerDetails, setLedgerDetails] = useState(null);

  useEffect(() => {
    if (selectedLedger) {
      setLedgerDetails(null);
      getLedgerDetails(selectedLedger.id).then(res => {
        setLedgerDetails(res);
      }).catch(err => console.error(err));
    }
  }, [selectedLedger]);
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState('');
  const [ledgerFormFilter, setLedgerFormFilter] = useState('ALL');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState('ALL');
  const [txSearchTerm, setTxSearchTerm] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('ALL');
  const [ledgerPage, setLedgerPage] = useState(1);
  const itemsPerPage = 25;
  const [submitting, setSubmitting] = useState(false);
  const [billingStatus, setBillingStatus] = useState(null);
  const [formError, setFormError] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [financeNavSections, setFinanceNavSections] = useState({
    setup: false,
    dashboard: true,
    reports: true,
    details: false
  });
  const activeYear = years.find(y => y.is_active);
  const activeTerm = terms.find(t => t.is_active);

  const fetchData = async () => {
    setLoading(true);
    setFetchError(null);

    // Helper: attempt a fetch, return fallback on failure
    const safeFetch = async (fn, fallback = []) => {
      try {
        const res = await fn();
        return res?.results || (Array.isArray(res) ? res : (res || fallback));
      } catch (err) {
        console.warn('Finance fetch partial failure:', err);
        return fallback;
      }
    };

    try {
      // Core data (departments, years, terms, forms) — these must succeed
      const [lData, sData, tData, catData, yData, fData, termData, deptData, onboardData] = await Promise.all([
        safeFetch(getLedgers),
        safeFetch(getFeeStructures),
        safeFetch(getTransactions),
        safeFetch(getFeeCategories),
        safeFetch(() => getYears({ include_all: 'true' })),
        safeFetch(getForms),
        safeFetch(() => getTerms({ include_all: 'true' })),
        safeFetch(getDepartments),
        safeFetch(getOnboardingStatus, null)
      ]);
      setLedgers(lData);
      setStructures(sData);
      setTransactions(tData);
      setCategories(catData);
      setYears(yData);
      setForms(fData);
      setTerms(termData);
      setDepartments(deptData);
      if (onboardData) setSchoolDetails(onboardData.school_details);

      // Analytics data — these can fail without breaking the page
      const [statsData, reportRes, termProgRes, yearCompRes] = await Promise.all([
        safeFetch(getFinanceStats, null),
        safeFetch(getFinanceReports, null),
        safeFetch(getTermProgression, null),
        safeFetch(getYearComparison, null),
      ]);
      setStats(statsData);
      setReportData(reportRes);
      setTermProgressionData(termProgRes);
      setYearComparisonData(yearCompRes);
    } catch (err) {
      console.error('Failed to fetch finance data:', err);
      setFetchError('System synchronization failure. Please verify connection to the institutional ledger.');
    } finally {
      setLoading(false);
    }
  };

  // Memoized Filtered Data
  const filteredLedgers = useMemo(() => {
    return ledgers.filter(l => {
      const matchesSearch = l.student_name.toLowerCase().includes(ledgerSearchTerm.toLowerCase()) ||
                            l.admission_number.toLowerCase().includes(ledgerSearchTerm.toLowerCase());
      const matchesForm = ledgerFormFilter === 'ALL' || String(l.student_form) === String(ledgerFormFilter);
      let matchesStatus = true;
      const balance = parseFloat(l.balance);
      if (ledgerStatusFilter === 'OWING') matchesStatus = balance < 0;
      if (ledgerStatusFilter === 'CLEARED') matchesStatus = balance >= 0;

      return matchesSearch && matchesForm && matchesStatus;
    });
  }, [ledgers, ledgerSearchTerm, ledgerFormFilter, ledgerStatusFilter]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter(tx => {
      const matchesSearch = (tx.student_name?.toLowerCase() || '').includes(txSearchTerm.toLowerCase()) ||
        (tx.reference_number?.toLowerCase() || '').includes(txSearchTerm.toLowerCase()) ||
        (tx.description?.toLowerCase() || '').includes(txSearchTerm.toLowerCase());
      const matchesType = txTypeFilter === 'ALL' || tx.transaction_type === txTypeFilter;
      return matchesSearch && matchesType;
    });
  }, [transactions, txSearchTerm, txTypeFilter]);

  useEffect(() => {
    setLedgerPage(1);
  }, [ledgerSearchTerm, ledgerFormFilter, ledgerStatusFilter]);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    const search = searchParams.get('search');
    if (search) {
      if (activeTab === 'ledger') setLedgerSearchTerm(search);
      if (activeTab === 'transactions') setTxSearchTerm(search);
    }
  }, [searchParams, activeTab]);

  const changeTab = (tab) => {
    setSearchParams({ tab });
    setSidebarOpen(false);
  };

  // --- Polling Billing Status ---
  useEffect(() => {
    let interval;
    const checkStatus = async () => {
      try {
        const op = await getLatestBillingOperation();
        setBillingStatus(op);
        
        if (op && op.status === 'COMPLETED' && billingStatus?.status === 'PROCESSING') {
          // Just finished!
          notify("Institutional billing deployment successful.", 'success');
          fetchData();
        }
      } catch (err) {
        // Ignored, might not exist yet
      }
    };
    
    // Check immediately on mount
    checkStatus();

    // Poll if it's currently running
    if (billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING') {
      interval = setInterval(checkStatus, 3000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [billingStatus?.status]);

  // --- Actions ---
  const handleDeployBilling = async () => {
    if (!activeTerm) {
      notify("No active academic term found. Billing requires a temporal anchor.", 'error');
      return;
    }
    const isConfirmed = await confirm(
      "Deploy Global Billing",
      `Deploy global billing for ${activeTerm.name || activeTerm.term_display || 'the active term'}? This will generate invoices for all active students.`,
      { variant: 'primary', confirmText: 'Deploy Now' }
    );
    if (!isConfirmed) return;

    setSubmitting(true);
    try {
      await invoiceTerm(activeTerm.id);
      notify("Billing deployment started in background.", 'success');
      // Trigger a status check which will start the polling loop
      const op = await getLatestBillingOperation();
      setBillingStatus(op);
    } catch (err) {
      notify(err.message || "Billing deployment failed.", 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveFee = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    try {
      if (editingItem?.id) {
        await updateFeeStructure(editingItem.id, payload);
      } else {
        await createFeeStructure(payload);
      }
      setShowModal(null);
      fetchData();
    } catch (err) {
      setFormError(err.message || "Operation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    try {
      await createTransaction(payload);
      setShowModal(null);
      setEditingItem(null);
      fetchData();
      notify("Transaction processed successfully.", 'success');
    } catch (err) {
      setFormError(err.message || "Failed to process transaction.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = {
      name: formData.get('name'),
      description: formData.get('description'),
      is_compulsory: formData.get('is_compulsory') === 'on'
    };

    try {
      if (editingItem?.id && editingItem.type === 'category') {
        await updateFeeCategory(editingItem.id, payload);
      } else {
        await createFeeCategory(payload);
      }
      setShowModal(null);
      setEditingItem(null);
      fetchData();
    } catch (err) {
      setFormError(err.message || "Failed to save category.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id) => {
    const isConfirmed = await confirm(
      "Confirm Deletion",
      "Delete this category? This may affect billing deployment if it is currently in use.",
      { variant: 'danger', confirmText: 'Delete Category' }
    );
    if (!isConfirmed) return;
    try {
      await deleteFeeCategory(id);
      notify("Category deleted successfully.", 'success');
      fetchData();
    } catch (err) {
      notify("Cannot delete category as it is currently linked to active fee structures.", 'error');
    }
  };



  // --- Sub-components ---
  const toggleFinanceSection = (section) => {
    setFinanceNavSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const FinanceSectionHeader = ({ id, icon: Icon, label }) => (
    <button
      onClick={() => toggleFinanceSection(id)}
      className="finance-section-header"
    >
      <div className="section-header-left">
        <Icon size={16} />
        <span>{label}</span>
      </div>
      <ChevronRight
        size={14}
        className={`section-chevron ${financeNavSections[id] ? 'open' : ''}`}
      />
    </button>
  );

  const FinanceSectionContent = ({ id, children }) => (
    <div className={`finance-section-content ${financeNavSections[id] ? 'open' : ''}`}>
      {children}
    </div>
  );

  const Sidebar = () => (
    <aside className={`finance-sidebar-v2 ${sidebarOpen ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <Wallet className="brand-icon" />
        <div>
          <h3>Finance Hub</h3>
          <span>Genesis OS v2.4</span>
        </div>
      </div>

      <div className="sidebar-nav">
        {/* Setup & Configuration */}
        <FinanceSectionHeader id="setup" icon={Settings} label="Setup & Configuration" />
        <FinanceSectionContent id="setup">
          <button
            className={`nav-item ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => changeTab('settings')}
          >
            <Settings size={18} />
            <span>Revenue Settings</span>
            {activeTab === 'settings' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
          <button
            className={`nav-item ${activeTab === 'departments' ? 'active' : ''}`}
            onClick={() => changeTab('departments')}
          >
            <Building size={18} />
            <span>Departments</span>
            {activeTab === 'departments' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
        </FinanceSectionContent>

        {/* Dashboard & Overview */}
        <FinanceSectionHeader id="dashboard" icon={LayoutDashboard} label="Dashboard & Overview" />
        <FinanceSectionContent id="dashboard">
          <button
            className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => changeTab('dashboard')}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
            {activeTab === 'dashboard' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
          <button
            className={`nav-item ${activeTab === 'insights' ? 'active' : ''}`}
            onClick={() => changeTab('insights')}
          >
            <PieIcon size={18} />
            <span>Financial Insights</span>
            {activeTab === 'insights' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
        </FinanceSectionContent>

        {/* Reports & Analysis */}
        <FinanceSectionHeader id="reports" icon={LineIcon} label="Reports & Analysis" />
        <FinanceSectionContent id="reports">
          <button
            className={`nav-item ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => changeTab('reports')}
          >
            <LineIcon size={18} />
            <span>Historical Reports</span>
            {activeTab === 'reports' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
        </FinanceSectionContent>

        {/* Detailed Records */}
        <FinanceSectionHeader id="details" icon={FileText} label="Detailed Records" />
        <FinanceSectionContent id="details">
          <button
            className={`nav-item ${activeTab === 'ledger' ? 'active' : ''}`}
            onClick={() => changeTab('ledger')}
          >
            <Users size={18} />
            <span>Student Ledger</span>
            {activeTab === 'ledger' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
          <button
            className={`nav-item ${activeTab === 'transactions' ? 'active' : ''}`}
            onClick={() => changeTab('transactions')}
          >
            <History size={18} />
            <span>Transaction History</span>
            {activeTab === 'transactions' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
          <button
            className={`nav-item ${activeTab === 'surcharges' ? 'active' : ''}`}
            onClick={() => changeTab('surcharges')}
          >
            <AlertTriangle size={18} />
            <span>Surcharges</span>
            {activeTab === 'surcharges' && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
        </FinanceSectionContent>
      </div>

      <div className="sidebar-footer">
        <PremiumButton 
          variant="primary" 
          size="sm" 
          className="full-width" 
          onClick={handleDeployBilling} 
          loading={submitting || billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING'}
          disabled={submitting || billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING'}
        >
          <Zap size={14} className="u-mr-2" />
          Deploy Billing
        </PremiumButton>
      </div>
    </aside>
  );

  const Sidebar_OLD = () => (
    <aside className={`finance-sidebar-v2 ${sidebarOpen ? 'open' : ''}`}>
      <div className="sidebar-brand">
        <Wallet className="brand-icon" />
        <div>
          <h3>Finance Hub</h3>
          <span>Genesis OS v2.4</span>
        </div>
      </div>

      <div className="sidebar-nav">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
          { id: 'insights', label: 'Financial Insights', icon: <PieIcon size={18} /> },
          { id: 'reports', label: 'Historical Reports', icon: <LineIcon size={18} /> },
          { id: 'departments', label: 'Departments', icon: <Building size={18} /> },
          { id: 'ledger', label: 'Student Ledger', icon: <Users size={18} /> },
          { id: 'transactions', label: 'Transaction History', icon: <History size={18} /> },
          { id: 'settings', label: 'Revenue Settings', icon: <Settings size={18} /> },
        ].map(item => (
          <button
            key={item.id}
            className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
            onClick={() => changeTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {activeTab === item.id && <motion.div layoutId="activeTab" className="active-indicator" />}
          </button>
        ))}
      </div>

      <div className="sidebar-footer">
        <PremiumButton 
          variant="primary" 
          size="sm" 
          className="full-width" 
          onClick={handleDeployBilling} 
          loading={submitting || billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING'}
          disabled={submitting || billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING'}
        >
          <Zap size={14} className="u-mr-2" />
          Deploy Billing
        </PremiumButton>
      </div>
    </aside>
  );

  const InsightsTab = () => {
    const COLORS = ['#10b981', '#38bdf8', '#f59e0b', '#f43f5e', '#8b5cf6'];

    return (
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="tab-content-v2">
        <div className="insights-grid">
          {/* Collection Trend */}
          <GlassCard className="chart-card-large">
            <div className="card-header-v2">
              <h4>Collection Pulse (Last 30 Days)</h4>
              <span className="u-text-tiny u-text-muted">Daily cash-flow performance</span>
            </div>
            <div className="chart-container-v2">
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={reportData?.collection_trend || []}>
                  <defs>
                    <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} tickFormatter={(v) => `₵${v}`} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                    itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                  />
                  <Area type="monotone" dataKey="amount" stroke="#10b981" fillOpacity={1} fill="url(#colorAmount)" strokeWidth={3} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>

          <div className="insights-secondary-grid">
            {/* Revenue Mix */}
            <GlassCard className="chart-card">
              <div className="card-header-v2">
                <h4>Revenue Mix</h4>
                <span className="u-text-tiny u-text-muted">Contribution per category</span>
              </div>
              <div className="chart-container-v2">
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={reportData?.revenue_mix || []}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {reportData?.revenue_mix?.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend verticalAlign="bottom" height={36} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>

            {/* Debt Aging */}
            <GlassCard className="chart-card">
              <div className="card-header-v2">
                <h4>Debt Aging Analysis</h4>
                <span className="u-text-tiny u-text-muted">Arrears by duration</span>
              </div>
              <div className="chart-container-v2">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={reportData?.debt_aging || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {reportData?.debt_aging?.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === 'Current' ? '#38bdf8' : '#f43f5e'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </div>
        </div>
      </motion.div>
    );
  };

  const DashboardTab = () => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="tab-content-v2">
      <div className="stats-grid-v2">
        <GlassCard className="stats-card-v2 primary">
          <div className="stats-icon"><BarChart3 /></div>
          <div className="stats-info">
            <span className="label">Total Invoiced</span>
            <h2 className="value">GH₵ {stats?.total_invoiced?.toLocaleString() || '0'}</h2>
            <span className="sub">{activeTerm?.name || activeTerm?.term_display || 'Current Term'}</span>
          </div>
        </GlassCard>

        <GlassCard className="stats-card-v2 success">
          <div className="stats-icon"><CheckCircle /></div>
          <div className="stats-info">
            <span className="label">Collection Rate</span>
            <h2 className="value">{stats?.collection_rate || '0'}%</h2>
            <div className="progress-mini">
              <div className="fill" style={{ width: `${stats?.collection_rate || 0}%` }}></div>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="stats-card-v2 danger">
          <div className="stats-icon"><AlertTriangle /></div>
          <div className="stats-info">
            <span className="label">Outstanding Debt</span>
            <h2 className="value">GH₵ {stats?.total_debt?.toLocaleString() || '0'}</h2>
            <span className="sub">Awaiting Reconciliation</span>
          </div>
        </GlassCard>
      </div>

      <div className="dashboard-actions-v2 u-mb-6">
        <GlassCard className="action-banner-v2">
          <div className="action-content">
            <div className="action-icon"><Zap size={24} /></div>
            <div className="action-text">
              <h4>Ready to generate invoices?</h4>
              <p>Deploy billing to apply allocated fees to all {ledgers.length} active students for {activeTerm?.name || activeTerm?.term_display || 'this term'}.</p>
            </div>
          </div>
          <PremiumButton 
            variant="primary" 
            onClick={handleDeployBilling} 
            loading={submitting}
            disabled={submitting || billingStatus?.status === 'PENDING' || billingStatus?.status === 'PROCESSING'}
          >
            <Zap size={16} className="u-mr-2" />
            {billingStatus?.status === 'PENDING' ? 'Initializing...' : 
             billingStatus?.status === 'PROCESSING' ? `Processing ${billingStatus.processed || 0} / ${billingStatus.total || '...'} Students` : 
             'Deploy Billing Now'}
          </PremiumButton>
        </GlassCard>
      </div>

      <div className="dashboard-grid-v2">
        <GlassCard className="main-chart-card">
          <div className="card-header-v2">
            <h3>Revenue Breakdown</h3>
            <div className="actions u-flex u-gap-2">
              <PremiumButton variant="glass" size="xs">Weekly</PremiumButton>
              <PremiumButton variant="glass" size="xs">Monthly</PremiumButton>
            </div>
          </div>
          <div className="chart-placeholder">
            <div className="simple-bars">
              {stats?.category_breakdown?.map((cat, i) => (
                <div key={i} className="bar-row">
                  <span className="bar-label">{cat.name}</span>
                  <div className="bar-track">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(cat.amount / (stats.total_invoiced || 1)) * 100}%` }}
                      className="bar-fill"
                    />
                  </div>
                  <span className="bar-value">GH₵ {cat.amount.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>

        <GlassCard className="recent-activity-card">
          <div className="card-header-v2">
            <h3>Recent Collections</h3>
            <button className="text-link" onClick={() => changeTab('transactions')}>View All</button>
          </div>
          <div className="activity-list">
            {transactions.slice(0, 5).map(tx => (
              <div key={tx.id} className="activity-item">
                <div className={`icon ${tx.transaction_type.toLowerCase()}`}><CreditCard size={14} /></div>
                <div className="details">
                  <span className="title">{tx.description}</span>
                  <span className="time">{new Date(tx.timestamp).toLocaleTimeString()}</span>
                </div>
                <span className={`amount ${tx.transaction_type === 'PAYMENT' ? 'plus' : 'minus'}`}>
                  {tx.transaction_type === 'PAYMENT' ? '+' : '-'} GH₵ {tx.amount}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {termProgressionData && <TermProgressionWidget />}
    </motion.div>
  );

  const TermProgressionWidget = () => (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="term-progression-widget"
    >
      <div className="widget-header">
        <h3>Term Performance Progression</h3>
        <span className="subtitle">{activeYear?.year} Academic Year</span>
      </div>

      <div className="term-pills-container">
        {termProgressionData?.terms?.map((term, idx) => (
          <motion.div
            key={term.id}
            className={`term-pill ${term.status.toLowerCase()}`}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.1 }}
          >
            <div className="pill-header">
              <div className="term-info">
                <h4>{term.name}</h4>
                <span className={`status-badge ${term.status.toLowerCase()}`}>
                  {term.status === 'ACTIVE' ? '● Active' : term.status === 'CLOSED' ? '✓ Closed' : '○ Not Started'}
                </span>
              </div>
              <div className="collection-indicator">
                <div className="circle-progress" style={{
                  background: `conic-gradient(#4f46e5 ${term.collection_rate}%, #e5e7eb ${term.collection_rate}%)`
                }}>
                  <span>{Math.round(term.collection_rate)}%</span>
                </div>
              </div>
            </div>

            <div className="pill-stats">
              <div className="stat">
                <span className="label">Invoiced</span>
                <span className="value">GH₵ {term.total_invoiced.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="stat">
                <span className="label">Collected</span>
                <span className="value">GH₵ {term.total_collected.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </div>
              <div className="stat">
                <span className="label">Outstanding</span>
                <span className="value">GH₵ {term.outstanding.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );

  const HistoricalReportsTab = () => {
    const [expandedYears, setExpandedYears] = useState(new Set());
    const [searchTerm, setSearchTerm] = useState('');

    const toggleYear = (yearId) => {
      const newExpanded = new Set(expandedYears);
      if (newExpanded.has(yearId)) newExpanded.delete(yearId);
      else newExpanded.add(yearId);
      setExpandedYears(newExpanded);
    };

    // Prepare chart data
    const chartData = years.map(year => {
      const yearTermIds = new Set(terms.filter(term => term.year === year.id).map(term => term.id));
      const yearTransactions = transactions.filter(tx => yearTermIds.has(tx.term));
      const invoiced = yearTransactions
        .filter(tx => tx.transaction_type === 'INVOICE')
        .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
      const collected = yearTransactions
        .filter(tx => tx.transaction_type === 'PAYMENT')
        .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
      return {
        name: year.year,
        invoiced,
        collected
      };
    }).reverse().slice(-5); // Last 5 years

    // Filter transactions for read-only table
    const filteredArchiveTx = transactions.filter(tx =>
      !searchTerm ||
      (tx.student_name?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
      (tx.reference_number?.toLowerCase() || '').includes(searchTerm.toLowerCase())
    );

    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="tab-content-v2">
        <div className="section-header-v2 u-mb-6">
          <div className="u-flex-col">
            <h2 className="u-text-2xl u-font-black">Historical Financial Reports</h2>
            <p className="u-text-muted u-text-sm">School administrators have read-only access to archived financial records and year-over-year analysis.</p>
          </div>
        </div>

        {/* Recharts Visualization */}
        {chartData.length > 0 && (
          <GlassCard className="u-mb-6">
            <div className="card-header-v2">
              <h3>Revenue History (Last 5 Years)</h3>
            </div>
            <div className="historical-chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" vertical={false} />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(val) => `GH₵${val >= 1000 ? (val / 1000).toFixed(1) + 'k' : val}`} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} content={({ active, payload, label }) => {
                    if (active && payload && payload.length) {
                      return (
                        <div className="custom-chart-tooltip">
                          <p className="label">{label}</p>
                          <p className="tooltip-item"><span style={{ color: payload[0].color }}>Invoiced:</span> GH₵ {payload[0].value.toLocaleString()}</p>
                          <p className="tooltip-item"><span style={{ color: payload[1].color }}>Collected:</span> GH₵ {payload[1].value.toLocaleString()}</p>
                        </div>
                      );
                    }
                    return null;
                  }} />
                  <Legend iconType="circle" wrapperStyle={{ paddingTop: '10px' }} />
                  <Bar dataKey="invoiced" name="Total Invoiced" fill="#38bdf8" radius={[4, 4, 0, 0]} barSize={40} />
                  <Bar dataKey="collected" name="Total Collected" fill="#10b981" radius={[4, 4, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        )}

        {/* Year-over-Year Comparison */}
        {yearComparisonData && (
          <GlassCard className="u-mb-6">
            <div className="card-header-v2">
              <h3>Year-over-Year Comparison</h3>
            </div>

            <div className="yoy-comparison-grid">
              <div className="yoy-column">
                <h4>{yearComparisonData.current_year?.year} (Current)</h4>
                <div className="yoy-stats">
                  <div className="yoy-stat">
                    <span className="label">Total Invoiced</span>
                    <span className="value">GH₵ {yearComparisonData.current_year?.total_invoiced?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                  </div>
                  <div className="yoy-stat">
                    <span className="label">Total Collected</span>
                    <span className="value">GH₵ {yearComparisonData.current_year?.total_collected?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                  </div>
                  <div className="yoy-stat">
                    <span className="label">Collection Rate</span>
                    <span className="value">{yearComparisonData.current_year?.collection_rate}%</span>
                  </div>
                  <div className="yoy-stat">
                    <span className="label">Outstanding</span>
                    <span className="value">GH₵ {yearComparisonData.current_year?.outstanding?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                  </div>
                </div>
              </div>

              {yearComparisonData.previous_year && (
                <>
                  <div className="yoy-divider"></div>
                  <div className="yoy-column">
                    <h4>{yearComparisonData.previous_year?.year} (Previous)</h4>
                    <div className="yoy-stats">
                      <div className="yoy-stat">
                        <span className="label">Total Invoiced</span>
                        <span className="value">GH₵ {yearComparisonData.previous_year?.total_invoiced?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                      </div>
                      <div className="yoy-stat">
                        <span className="label">Total Collected</span>
                        <span className="value">GH₵ {yearComparisonData.previous_year?.total_collected?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                      </div>
                      <div className="yoy-stat">
                        <span className="label">Collection Rate</span>
                        <span className="value">{yearComparisonData.previous_year?.collection_rate}%</span>
                      </div>
                      <div className="yoy-stat">
                        <span className="label">Outstanding</span>
                        <span className="value">GH₵ {yearComparisonData.previous_year?.outstanding?.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {yearComparisonData.deltas && (
              <div className="yoy-deltas">
                <h4>Change vs Previous Year</h4>
                <div className="delta-grid">
                  <div className={`delta-item ${yearComparisonData.deltas.invoiced_delta >= 0 ? 'positive' : 'negative'}`}>
                    <span className="label">Invoiced Change</span>
                    <span className="delta">
                      {yearComparisonData.deltas.invoiced_delta >= 0 ? '↑' : '↓'} GH₵ {Math.abs(yearComparisonData.deltas.invoiced_delta).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className={`delta-item ${yearComparisonData.deltas.collected_delta >= 0 ? 'positive' : 'negative'}`}>
                    <span className="label">Collected Change</span>
                    <span className="delta">
                      {yearComparisonData.deltas.collected_delta >= 0 ? '↑' : '↓'} GH₵ {Math.abs(yearComparisonData.deltas.collected_delta).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <div className={`delta-item ${yearComparisonData.deltas.collection_rate_delta >= 0 ? 'positive' : 'negative'}`}>
                    <span className="label">Collection Rate Change</span>
                    <span className="delta">
                      {yearComparisonData.deltas.collection_rate_delta >= 0 ? '↑' : '↓'} {Math.abs(yearComparisonData.deltas.collection_rate_delta).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </GlassCard>
        )}

        <GlassCard>
          <div className="card-header-v2">
            <h3>Report Archive</h3>
            <span className="subtitle">Interactive school financial history</span>
          </div>
          <div className="archive-summary-grid">
            {years.map(year => {
              const yearTerms = terms.filter(term => term.year === year.id);
              const yearTermIds = new Set(yearTerms.map(term => term.id));
              const yearTransactions = transactions.filter(tx => yearTermIds.has(tx.term));

              const invoiced = yearTransactions
                .filter(tx => tx.transaction_type === 'INVOICE')
                .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
              const collected = yearTransactions
                .filter(tx => tx.transaction_type === 'PAYMENT')
                .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
              const rate = invoiced > 0 ? (collected / invoiced) * 100 : 0;

              let fillClass = 'fill-danger';
              if (rate >= 90) fillClass = 'fill-success';
              else if (rate >= 75) fillClass = 'fill-warning';

              const isExpanded = expandedYears.has(year.id);

              return (
                <div key={year.id}>
                  <div
                    className="archive-summary-row glass-panel u-mb-2"
                    style={{ borderRadius: isExpanded ? '12px 12px 0 0' : '12px', borderBottom: isExpanded ? 'none' : '' }}
                    onClick={() => toggleYear(year.id)}
                  >
                    <div className="archive-summary-top">
                      <div>
                        <h4 className="u-flex u-items-center u-gap-2">
                          {year.year}
                          {isExpanded ? <ChevronRight size={16} style={{ transform: 'rotate(90deg)', transition: 'transform 0.2s' }} /> : <ChevronRight size={16} style={{ transition: 'transform 0.2s' }} />}
                        </h4>
                        <span>{yearTermIds.size} term(s) / {yearTransactions.length} transaction(s)</span>
                      </div>
                      <span className={`status-badge ${year.is_active ? 'active' : 'historical'}`} style={{ background: year.is_active ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255, 255, 255, 0.1)', color: year.is_active ? '#10b981' : '#94a3b8' }}>
                        {year.is_active ? '● LIVE' : 'ARCHIVED'}
                      </span>
                    </div>
                    <div className="archive-summary-stats">
                      <div>
                        <span>Invoiced</span>
                        <strong>GHS {invoiced.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
                      </div>
                      <div>
                        <span>Collected</span>
                        <strong>GHS {collected.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
                      </div>
                      <div>
                        <span>Outstanding</span>
                        <strong>GHS {(invoiced - collected).toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
                      </div>
                      <div>
                        <span>Collection Rate</span>
                        <strong>{rate.toFixed(1)}%</strong>
                        <div className="collection-progress-wrapper">
                          <div className="collection-progress-bar">
                            <div className={`collection-progress-fill ${fillClass}`} style={{ width: `${Math.min(rate, 100)}%` }}></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Accordion Drill-Down */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="u-overflow-hidden"
                      >
                        <div className="term-breakdown-container u-mb-4">
                          <div className="term-breakdown-header">Term-by-Term Breakdown</div>
                          {yearTerms.length > 0 ? (
                            <div className="term-breakdown-grid">
                              {yearTerms.map(term => {
                                const termTxs = transactions.filter(tx => tx.term === term.id);
                                const termInvoiced = termTxs.filter(tx => tx.transaction_type === 'INVOICE').reduce((s, tx) => s + Number(tx.amount || 0), 0);
                                const termCollected = termTxs.filter(tx => tx.transaction_type === 'PAYMENT').reduce((s, tx) => s + Number(tx.amount || 0), 0);

                                return (
                                  <div key={term.id} className="term-stat-card">
                                    <h5>{term.term_display || term.term}</h5>
                                    <div className="term-metrics">
                                      <div><span className="label">Invoiced</span><span className="value">GH₵ {termInvoiced.toLocaleString()}</span></div>
                                      <div><span className="label">Collected</span><span className="value u-text-emerald-400">GH₵ {termCollected.toLocaleString()}</span></div>
                                      <div className="u-mt-1"><span className="label">Debt Added</span><span className="value debt">GH₵ {(termInvoiced - termCollected).toLocaleString()}</span></div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="u-text-sm u-text-muted">No terms defined for this year.</div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
            {years.length === 0 && (
              <div className="archive-empty-state">
                <FileText size={22} />
                <span>No academic years are available for financial reporting yet.</span>
              </div>
            )}
          </div>
        </GlassCard>

        <GlassCard className="u-mt-6">
          <div className="card-header-v2 u-mb-4">
            <div>
              <h3>Read-Only Transaction Records</h3>
              <span className="subtitle">Latest {filteredArchiveTx.length > 75 ? 75 : filteredArchiveTx.length} matching records across available academic years</span>
            </div>
            <div className="u-flex u-items-center u-gap-2">
              <Search size={16} className="u-text-muted-v2 u-absolute u-ml-3" />
              <input
                type="text"
                className="search-filter-v2 u-pl-9"
                placeholder="Search by student or ref no..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <div className="table-responsive u-mt-4">
            <table className="v2-table elite archive-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Student</th>
                  <th>Year / Term</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Ref No.</th>
                  <th className="u-text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {[...filteredArchiveTx]
                  .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
                  .slice(0, 75)
                  .map(tx => {
                    const term = terms.find(t => t.id === tx.term);
                    return (
                      <tr key={tx.id}>
                        <td>{tx.timestamp ? new Date(tx.timestamp).toLocaleDateString() : 'N/A'}</td>
                        <td className="u-font-bold u-text-primary">{tx.student_name || 'N/A'}</td>
                        <td>{term?.year_detail?.year || 'Unassigned'} / {tx.term_name || term?.term_display || 'N/A'}</td>
                        <td><span className={`tx-badge ${tx.transaction_type?.toLowerCase() || 'unknown'}`}>{tx.transaction_type_display || tx.transaction_type || 'Unknown'}</span></td>
                        <td>{tx.description || 'N/A'}</td>
                        <td>{tx.reference_number || '-'}</td>
                        <td className={`u-text-right u-font-bold ${tx.transaction_type === 'PAYMENT' ? 'u-text-emerald-400' : ''}`}>
                          GHS {Number(tx.amount || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    );
                  })}
                {filteredArchiveTx.length === 0 && (
                  <tr>
                    <td colSpan="7" className="u-text-center u-text-muted u-py-8">
                      No matching financial transactions found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </motion.div>
    );
  };

  const TransactionsTab = () => {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="tab-content-v2">
        <div className="section-header-v2 u-mb-6">
          <div className="u-flex-col">
            <h2 className="u-text-2xl u-font-black">Global Transaction History</h2>
            <p className="u-text-muted u-text-sm">Complete audit trail of all institutional financial movements.</p>
          </div>
          <div className="u-flex u-gap-4 u-items-center">
            <PremiumButton
              variant="primary"
              size="sm"
              onClick={() => {
                changeTab('ledger');
                notify('Please select a student from the ledger to record a transaction.', 'info');
              }}
            >
              <Plus size={16} className="u-mr-2" /> Record Transaction
            </PremiumButton>
            <div className="u-h-8 u-w-1px u-bg-white-10"></div>
            <select
              className="v2-select filter-select"
              value={txTypeFilter}
              onChange={(e) => setTxTypeFilter(e.target.value)}
            >
              <option value="ALL">All Types</option>
              <option value="PAYMENT">Payments Only</option>
              <option value="INVOICE">Invoices Only</option>
              <option value="ADJUSTMENT">Adjustments Only</option>
              <option value="REFUND">Refunds Only</option>
            </select>
            <div className="search-box-v2 premium">
              <Search size={18} className="search-icon" />
              <DebouncedInput
                type="text"
                placeholder="Search by student, ref, or description..."
                value={txSearchTerm}
                onChange={(val) => setTxSearchTerm(val)}
              />
            </div>
          </div>
        </div>

        <GlassCard className="ledger-card-v2 elite-border">
          <div className="table-responsive">
            <table className="v2-table elite">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Date & Time</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Method</th>
                  <th>Ref No.</th>
                  <th>Auth By</th>
                  <th className="u-text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.map(tx => (
                  <tr key={tx.id}>
                    <td className="u-font-bold u-text-primary">{tx.student_name}</td>
                    <td className="u-text-tiny u-text-muted">
                      {new Date(tx.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td>
                      <span className={`badge ${tx.transaction_type.toLowerCase()}`}>
                        {tx.transaction_type}
                      </span>
                    </td>
                    <td className="u-text-tiny">{tx.description}</td>
                    <td className="u-text-tiny u-text-muted">{tx.payment_method_display || '—'}</td>
                    <td className="u-text-tiny u-font-mono">{tx.reference_number || '—'}</td>
                    <td className="u-text-tiny">
                      <span className="u-flex u-items-center u-gap-1">
                        <User size={10} /> {tx.recorded_by_name || 'System'}
                      </span>
                    </td>
                    <td className={`u-text-right u-font-bold ${tx.transaction_type === 'PAYMENT' || tx.transaction_type === 'ADJUSTMENT' ? 'u-text-emerald' : 'u-text-rose'}`}>
                      {tx.transaction_type === 'PAYMENT' || tx.transaction_type === 'ADJUSTMENT' ? '+' : '-'} GH₵ {tx.amount}
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan="8" className="u-text-center u-text-muted u-py-12">
                      No transactions found matching your criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </motion.div>
    );
  };

  const DepartmentsTab = () => (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="tab-content-v2">
      <div className="section-header-v2">
        <h2>Departmental Billing Manager</h2>
        <p>Set standard fees at the department level to apply them to all classes within that department.</p>
      </div>

      <div className="dept-grid-v2">
        {departments.length > 0 ? (
          departments.map(dept => {
            const deptFees = structures.filter(s => s.department === dept.id && s.academic_year === activeYear?.id);
            const totalDeptFee = deptFees.reduce((sum, f) => sum + parseFloat(f.amount), 0);

            return (
              <GlassCard key={dept.id} className="dept-card-v2" onClick={() => setSelectedDept(dept)}>
                <div className="dept-icon"><Building /></div>
                <div className="dept-info">
                  <h3>{dept.name}</h3>
                  <span className="count">{forms.filter(f => f.department === dept.id).length} Classes</span>
                </div>
                <div className="dept-price">
                  <span className="label">Total Fees</span>
                  <span className="value">GH₵ {totalDeptFee.toLocaleString()}</span>
                </div>
                <ChevronRight className="arrow" />
              </GlassCard>
            );
          })
        ) : (
          <GlassCard className="empty-state-card-v2">
            <div className="empty-content">
              <Building size={48} className="u-mb-4 u-text-muted" />
              <h3>No Departments Found</h3>
              <p>You haven't defined any departments in the Academics Hub yet. Fees are managed at the departmental level.</p>
              <PremiumButton variant="primary" onClick={() => window.location.href = '/static/admin/academics?tab=departments'}>
                Go to Academics Setup
              </PremiumButton>
            </div>
          </GlassCard>
        )}
      </div>

      {selectedDept && (
        <PremiumModal
          isOpen={!!selectedDept}
          onClose={() => setSelectedDept(null)}
          title={`Billing: ${selectedDept.name}`}
          size="lg"
        >
          <div className="dept-settings-modal">
            <div className="modal-actions-v2">
              <PremiumButton variant="primary" size="sm" onClick={() => {
                setEditingItem({ department: selectedDept.id, academic_year: activeYear?.id });
                setShowModal('edit-fee');
              }}>
                <Plus size={14} className="u-mr-2" /> Add Department Fee
              </PremiumButton>
            </div>

            <div className="fee-list-v2">
              <table className="v2-table">
                <thead>
                  <tr>
                    <th>Fee Category</th>
                    <th>Applicability</th>
                    <th>Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {structures.filter(s => s.department === selectedDept.id && s.academic_year === activeYear?.id).map(fee => (
                    <tr key={fee.id}>
                      <td className="u-font-bold">{fee.category_name}</td>
                      <td>{fee.applicability}</td>
                      <td className="u-text-accent">GH₵ {fee.amount}</td>
                      <td>
                        <div className="u-flex u-gap-2">
                          <button className="icon-btn" onClick={() => {
                            setEditingItem(fee);
                            setShowModal('edit-fee');
                          }}><Edit size={14} /></button>
                          <button className="icon-btn delete" onClick={async () => {
                            const isConfirmed = await confirm(
                              "Delete Fee",
                              "Delete this department fee?",
                              { variant: 'danger' }
                            );
                            if (isConfirmed) {
                              await deleteFeeStructure(fee.id);
                              fetchData();
                            }
                          }}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overrides-section">
              <h4>Class Overrides</h4>
              <p className="u-text-tiny u-text-text-muted u-mb-4">Fees specific to individual classes in this department (e.g. Graduation fees for final year).</p>
              <div className="override-grid">
                {forms.filter(f => f.department === selectedDept.id).map(form => {
                  const formFees = structures.filter(s => s.form === form.id && s.academic_year === activeYear?.id);
                  return (
                    <div key={form.id} className="override-card">
                      <span className="form-name">{form.name}</span>
                      <span className="override-count">{formFees.length} Custom Fees</span>
                      <button className="text-btn" onClick={() => setSelectedForm(form)}>Manage</button>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </PremiumModal>
      )}

      {selectedForm && (
        <PremiumModal
          isOpen={!!selectedForm}
          onClose={() => setSelectedForm(null)}
          title={`Class Fees: ${selectedForm.name}`}
        >
          <div className="dept-settings-modal">
            <div className="modal-actions-v2">
              <PremiumButton variant="primary" size="sm" onClick={() => {
                setEditingItem({ form: selectedForm.id, academic_year: activeYear?.id });
                setShowModal('edit-fee');
              }}>
                <Plus size={14} className="u-mr-2" /> Add Class Fee
              </PremiumButton>
            </div>

            <div className="fee-list-v2">
              <table className="v2-table">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {structures.filter(s => s.form === selectedForm.id && s.academic_year === activeYear?.id).map(fee => (
                    <tr key={fee.id}>
                      <td className="u-font-bold">{fee.category_name}</td>
                      <td className="u-text-accent">GH₵ {fee.amount}</td>
                      <td>
                        <div className="u-flex u-gap-2">
                          <button className="icon-btn" onClick={() => {
                            setEditingItem(fee);
                            setShowModal('edit-fee');
                          }}><Edit size={14} /></button>
                          <button className="icon-btn delete" onClick={async () => {
                            const isConfirmed = await confirm(
                              "Delete Fee",
                              "Delete this class fee?",
                              { variant: 'danger' }
                            );
                            if (isConfirmed) {
                              await deleteFeeStructure(fee.id);
                              fetchData();
                            }
                          }}><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {structures.filter(s => s.form === selectedForm.id && s.academic_year === activeYear?.id).length === 0 && (
                    <tr>
                      <td colSpan="3" className="u-text-center u-text-muted u-py-4">No custom fees for this class.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </PremiumModal>
      )}

      {showModal === 'edit-fee' && (
        <PremiumModal
          isOpen={true}
          onClose={() => setShowModal(null)}
          title={editingItem?.id ? "Update Fee Structure" : "Add New Fee Structure"}
        >
          <form onSubmit={handleSaveFee} className="finance-form-v2">
            <input type="hidden" name="academic_year" value={editingItem.academic_year} />
            {editingItem.department && <input type="hidden" name="department" value={editingItem.department} />}
            {editingItem.form && <input type="hidden" name="form" value={editingItem.form} />}

            <div className="form-group-v2">
              <div className="u-flex-center-between u-mb-2">
                <label>Fee Category</label>
                <button
                  type="button"
                  className="text-btn u-text-tiny"
                  onClick={() => setShowModal('category')}
                >
                  <Plus size={10} className="u-mr-1" /> New Category
                </button>
              </div>
              <select name="category" defaultValue={editingItem.category} required className="v2-select">
                <option value="">Select Category...</option>
                {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
              </select>
            </div>

            <div className="form-group-v2">
              <label>Applicability</label>
              <select name="applicability" defaultValue={editingItem.applicability || 'ALL'} className="v2-select">
                <option value="ALL">All Students</option>
                <option value="DAY_ONLY">Day Students Only</option>
                <option value="BOARDING_ONLY">Boarding Only</option>
              </select>
            </div>

            <div className="form-group-v2">
              <label>Amount (GH₵)</label>
              <input
                type="number"
                name="amount"
                step="0.01"
                defaultValue={editingItem.amount}
                required
                className="v2-input"
                placeholder="0.00"
              />
            </div>

            <div className="modal-footer-v2">
              <PremiumButton variant="glass" onClick={() => setShowModal(null)}>Cancel</PremiumButton>
              <PremiumButton variant="primary" type="submit" loading={submitting}>Save Fee</PremiumButton>
            </div>
          </form>
        </PremiumModal>
      )}
    </motion.div>
  );

  const handleSaveThreshold = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData(e.target);
      await updateInstitutionalIdentity(formData);
      notify('Institutional financial policy updated successfully.', 'success');
      fetchData();
    } catch (err) {
      notify(err.message || 'Failed to update policy.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const SettingsTab = () => (
    <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="tab-content-v2">
      <div className="section-header-v2 u-mb-8">
        <div className="u-flex-col">
          <h2 className="u-text-2xl u-font-black">Global Finance Governance</h2>
          <p className="u-text-muted u-text-sm">Configure institutional-wide financial policies and revenue streams.</p>
        </div>
      </div>

      <div className="u-grid u-grid-cols-1 md:u-grid-cols-2 u-gap-8 u-mb-12">
        <GlassCard className="elite-border u-p-6">
          <div className="u-flex u-items-center u-gap-3 u-mb-6">
            <div className="icon-shield blue"><Settings size={20} /></div>
            <div>
              <h3 className="u-text-lg u-font-bold">Clearance Threshold</h3>
              <p className="u-text-tiny u-text-muted">Students with debt above this amount are blocked from viewing results.</p>
            </div>
          </div>

          <form onSubmit={handleSaveThreshold} className="u-flex u-flex-col u-gap-4">
            <div className="form-group-v2">
              <label>Debt Tolerance (GH₵)</label>
              <input
                type="number"
                name="results_withholding_threshold"
                defaultValue={schoolDetails?.results_withholding_threshold || 0}
                step="0.01"
                className="v2-input"
                placeholder="0.00"
              />
              <span className="u-text-tiny u-text-muted u-mt-1">
                E.g., if set to 10.00, students owing GH₵10.01 or more will be blocked.
              </span>
            </div>
            <PremiumButton variant="primary" type="submit" loading={submitting}>
              Update Financial Policy
            </PremiumButton>
          </form>
        </GlassCard>

        <GlassCard className="elite-border u-p-6">
          <div className="u-flex u-items-center u-gap-3 u-mb-6">
            <div className="icon-shield emerald"><Target size={20} /></div>
            <div>
              <h3 className="u-text-lg u-font-bold">System Integrity</h3>
              <p className="u-text-tiny u-text-muted">Ensure financial synchronization across academic terms.</p>
            </div>
          </div>
          <div className="system-integrity-panel">
            <div className="integrity-item">
              <div className="item-label">
                <span className="label-text">Current Target</span>
                <span className="label-badge">ACTIVE</span>
              </div>
              <p className="item-value">{activeTerm?.name || 'No Active Term'}</p>
              <p className="item-description">All automated billing operations and debt calculations are scoped to the active term above.</p>
            </div>
          </div>
        </GlassCard>
      </div>

      <div className="section-header-v2 u-mb-6">
        <div className="u-flex-col">
          <h3>Revenue Categories</h3>
          <p className="u-text-muted u-text-sm">Standard financial streams for the institution.</p>
        </div>
        <PremiumButton variant="primary" size="sm" onClick={() => {
          setEditingItem(null);
          setShowModal('category');
        }}>
          <Plus size={16} className="u-mr-2" /> New Category
        </PremiumButton>
      </div>

      <div className="category-grid-v2">
        {categories.map(cat => (
          <GlassCard key={cat.id} className="category-card-v2">
            <div className="card-top">
              <div className={`icon-box ${cat.is_compulsory ? 'compulsory' : 'optional'}`}>
                <Layers size={20} />
              </div>
              <div className="actions">
                <button className="icon-btn" onClick={() => {
                  setEditingItem({ ...cat, type: 'category' });
                  setShowModal('category');
                }}><Edit size={14} /></button>
                <button className="icon-btn delete" onClick={() => handleDeleteCategory(cat.id)}><Trash2 size={14} /></button>
              </div>
            </div>
            <div className="card-body">
              <h3>{cat.name}</h3>
              <p>{cat.description || 'No description provided.'}</p>
            </div>
            <div className="card-footer">
              <span className={`badge ${cat.is_compulsory ? 'compulsory' : 'optional'}`}>
                {cat.is_compulsory ? 'Compulsory' : 'Optional'}
              </span>
              <span className="usage-stat">{structures.filter(s => s.category === cat.id).length} Active Fees</span>
            </div>
          </GlassCard>
        ))}
      </div>


    </motion.div>
  );

  const SurchargesTab = () => {
    const [pendingSurcharges, setPendingSurcharges] = useState([]);
    const [loadingSurcharges, setLoadingSurcharges] = useState(true);
    const [billingIncident, setBillingIncident] = useState(null);
    const [selectedCategory, setSelectedCategory] = useState('');

    const fetchSurcharges = async () => {
      try {
        setLoadingSurcharges(true);
        const res = await apiGet('/students/disciplinary/?billing_status=PENDING_INVOICE');
        setPendingSurcharges(res.results || res);
      } catch (err) {
        notify("Failed to retrieve pending surcharges.", "error");
      } finally {
        setLoadingSurcharges(false);
      }
    };

    useEffect(() => {
      fetchSurcharges();
    }, []);

    const handleBillSurcharge = async (e) => {
      e.preventDefault();
      if (!selectedCategory) {
        notify("Please select a valid fee category.", "error");
        return;
      }
      setSubmitting(true);
      try {
        await apiPost('/students/disciplinary/surcharge-billing/', {
          incident_id: billingIncident.id,
          fee_category_id: selectedCategory
        });
        notify("Surcharge successfully billed to student ledger.", "success");
        setBillingIncident(null);
        fetchSurcharges();
        fetchData();
      } catch (err) {
        notify(err.message || "Failed to invoice surcharge.", "error");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="tab-content-v2">
        <div className="section-header-v2 u-mb-8">
          <div className="u-flex-col">
            <h2 className="u-text-2xl u-font-black u-tracking-tight">Pending Disciplinary Surcharges</h2>
            <p className="u-text-muted u-text-sm">Invoice damage fines and other behavioral surcharges directly to student ledger accounts.</p>
          </div>
        </div>

        {loadingSurcharges ? (
          <div className="u-py-12 u-text-center">
            <RefreshCw size={24} className="fa-spin u-text-muted" />
            <p className="u-text-muted u-mt-4">Loading pending surcharges...</p>
          </div>
        ) : pendingSurcharges.length === 0 ? (
          <GlassCard className="u-py-16 u-text-center">
            <CheckCircle size={48} className="u-text-emerald u-mb-4" />
            <h3>No Pending Surcharges</h3>
            <p className="u-text-muted">All disciplinary fines have been successfully cleared and invoiced.</p>
          </GlassCard>
        ) : (
          <GlassCard className="elite-border">
            <div className="table-responsive">
              <table className="v2-table elite">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Incident Details</th>
                    <th>Date</th>
                    <th>Surcharge Amount</th>
                    <th className="u-text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingSurcharges.map(inc => (
                    <tr key={inc.id}>
                      <td>
                        <div className="student-profile-mini">
                          <div className="avatar">{inc.student_name?.charAt(0)}</div>
                          <div className="info">
                            <span className="name">{inc.student_name}</span>
                            <span className="class">{inc.admission_number}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="u-flex-col">
                          <strong>{inc.title}</strong>
                          <span className="u-text-xs u-text-muted">{inc.description}</span>
                        </div>
                      </td>
                      <td>{inc.incident_date}</td>
                      <td>
                        <span className="balance-chip debt">
                          GH₵ {parseFloat(inc.surcharge_amount).toLocaleString()}
                        </span>
                      </td>
                      <td className="u-text-right">
                        <PremiumButton
                          variant="primary"
                          size="xs"
                          onClick={() => {
                            setBillingIncident(inc);
                            setSelectedCategory(categories[0]?.id || '');
                          }}
                        >
                          Generate Invoice
                        </PremiumButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        )}

        {billingIncident && (
          <PremiumModal
            isOpen={true}
            onClose={() => setBillingIncident(null)}
            title={`Invoice Surcharge: ${billingIncident.student_name}`}
          >
            <form onSubmit={handleBillSurcharge} className="finance-form-v2">
              <div className="form-group-v2">
                <label>Billing Category</label>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="v2-select"
                  required
                >
                  <option value="">-- Select Category --</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
                <small className="help-text">Choose the revenue code where this surcharge will be logged.</small>
              </div>

              <div className="form-group-v2">
                <label>Surcharge Amount</label>
                <div className="v2-input-display" style={{ background: 'hsla(0,0%,0%,0.2)', padding: '0.8rem', borderRadius: '8px', border: '1px solid hsla(0,0%,100%,0.08)' }}>
                  <strong>GH₵ {parseFloat(billingIncident.surcharge_amount).toLocaleString()}</strong>
                </div>
              </div>

              <div className="modal-actions-row">
                <PremiumButton type="button" variant="glass" onClick={() => setBillingIncident(null)}>
                  Cancel
                </PremiumButton>
                <PremiumButton type="submit" variant="primary" loading={submitting}>
                  Generate Invoice
                </PremiumButton>
              </div>
            </form>
          </PremiumModal>
        )}
      </motion.div>
    );
  };


  const LedgerTab = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="tab-content-v2">
      <div className="section-header-v2 u-mb-8">
        <div className="u-flex-col">
          <h2 className="u-text-2xl u-font-black u-tracking-tight">Institutional Ledger</h2>
          <p className="u-text-muted u-text-sm">Real-time financial status of all registered students.</p>
        </div>
        <div className="u-flex u-gap-4 u-items-center u-flex-wrap">
          <select 
            className="v2-select filter-select"
            value={ledgerStatusFilter}
            onChange={(e) => setLedgerStatusFilter(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="OWING">Owing (In Debt)</option>
            <option value="CLEARED">Fully Paid</option>
          </select>
          
          <select 
            className="v2-select filter-select"
            value={ledgerFormFilter}
            onChange={(e) => setLedgerFormFilter(e.target.value)}
          >
            <option value="ALL">All Classes</option>
            {forms.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>

          <div className="search-box-v2 premium">
            <Search size={18} className="search-icon" />
            <DebouncedInput
              type="text"
              placeholder="Search name or ID..."
              value={ledgerSearchTerm}
              onChange={(val) => setLedgerSearchTerm(val)}
            />
          </div>
        </div>
      </div>

      <div className="ledger-guidance-elite u-mb-8">
        {[
          { type: 'Payment', color: 'emerald', icon: <Wallet size={20} />, desc: 'Record cash/digital funds received. Reduces debt.' },
          { type: 'Invoice', color: 'rose', icon: <FileText size={20} />, desc: 'Add new charges or fix underbilling. Increases debt.' },
          { type: 'Adjustment', color: 'blue', icon: <Settings size={20} />, desc: 'Fix overbilling or issue waivers. No cash involved.' }
        ].map((item, i) => (
          <GlassCard key={i} className={`guidance-pill-v2 ${item.color}`}>
            <div className={`icon-shield ${item.color}`}>{item.icon}</div>
            <div className="content">
              <span className="tag">{item.type}</span>
              <p className="desc">{item.desc}</p>
            </div>
          </GlassCard>
        ))}
      </div>

      <GlassCard className="ledger-card-v2 elite-border">
        <div className="table-responsive">
          <table className="v2-table elite">
            <thead>
              <tr>
                <th>Student</th>
                <th>Admission No.</th>
                <th>Department</th>
                <th>Current Balance</th>
                <th>Status</th>
                <th className="u-text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const totalPages = Math.ceil(filteredLedgers.length / itemsPerPage);
                const paginated = filteredLedgers.slice((ledgerPage - 1) * itemsPerPage, ledgerPage * itemsPerPage);

                if (paginated.length === 0) {
                  return (
                    <tr>
                      <td colSpan="6" className="u-text-center u-text-muted u-py-12">No students found in the ledger.</td>
                    </tr>
                  );
                }

                return (
                  <>
                    {paginated.map(ledger => (
                      <tr key={ledger.id}>
                        <td>
                          <div className="student-profile-mini">
                            <div className="avatar">{ledger.student_name.charAt(0)}</div>
                            <div className="info">
                              <span className="name">{ledger.student_name}</span>
                              <span className="class">{forms.find(f => f.id === ledger.student_form)?.name || 'N/A'}</span>
                            </div>
                          </div>
                        </td>
                        <td><span className="id-tag">{ledger.admission_number}</span></td>
                        <td>{departments.find(d => d.id === forms.find(f => f.id === ledger.student_form)?.department)?.name || 'N/A'}</td>
                        <td>
                          <span className={`balance-chip ${parseFloat(ledger.balance) < 0 ? 'debt' : 'credit'}`}>
                            GH₵ {Math.abs(parseFloat(ledger.balance)).toLocaleString()}
                            {parseFloat(ledger.balance) < 0 ? ' (Dr)' : ' (Cr)'}
                          </span>
                        </td>
                        <td>
                          <span className={`status-v2 ${parseFloat(ledger.balance) >= 0 ? 'cleared' : 'pending'}`}>
                            {parseFloat(ledger.balance) >= 0 ? 'Fully Paid' : 'Owing'}
                          </span>
                        </td>
                        <td className="u-text-right">
                          <div className="ledger-actions">
                            <PremiumButton
                              variant="primary"
                              size="xs"
                              onClick={() => {
                                setEditingItem({ ledger: ledger.id, student_name: ledger.student_name });
                                setShowModal('transaction');
                              }}
                            >
                              Record Payment / Fee
                            </PremiumButton>
                            <PremiumButton
                              variant="glass"
                              size="xs"
                              onClick={() => setSelectedLedger(ledger)}
                            >
                              View History
                            </PremiumButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {totalPages > 1 && (
                      <tr>
                        <td colSpan="6">
                          <div className="pagination-premium u-flex-center-between u-py-4">
                            <div className="page-info">
                              Showing <strong>{(ledgerPage - 1) * itemsPerPage + 1}</strong> to <strong>{Math.min(ledgerPage * itemsPerPage, filteredLedgers.length)}</strong> of <strong>{filteredLedgers.length}</strong> students
                            </div>
                            <div className="page-controls u-flex u-gap-2">
                              <PremiumButton
                                variant="glass"
                                size="xs"
                                disabled={ledgerPage === 1}
                                onClick={() => setLedgerPage(prev => prev - 1)}
                              >
                                Previous
                              </PremiumButton>
                              <div className="current-page">Page {ledgerPage} of {totalPages}</div>
                              <PremiumButton
                                variant="glass"
                                size="xs"
                                disabled={ledgerPage === totalPages}
                                onClick={() => setLedgerPage(prev => prev + 1)}
                              >
                                Next
                              </PremiumButton>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })()}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </motion.div>
  );

  if (loading) return (
    <div className="finance-loading-container">
      <div className="genesis-loader">
        <div className="circle"></div>
        <Wallet className="loader-icon" />
      </div>
      <span>Initializing Financial Hub...</span>
    </div>
  );

  return (
    <div className="finance-layout-v2">
      <button
        className="mobile-hub-toggle"
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        {sidebarOpen ? <Plus size={24} style={{ transform: 'rotate(45deg)' }} /> : <Layers size={24} />}
      </button>
      <Sidebar />
      <main className="finance-main-v2">
        <header className="finance-top-bar">
          <div className="temporal-context">
            <span className="year">{activeYear?.year || (loading ? 'Syncing...' : 'No Active Year')}</span>
            <span className="dot">•</span>
            <span className="term">{activeTerm?.term_display || activeTerm?.term || (loading ? '...' : 'No Active Term')}</span>
          </div>
          <div className="user-profile-mini">
            <button className="icon-btn-v2" onClick={fetchData} title="Refresh Financial Data">
              <RefreshCw size={18} className={loading ? 'fa-spin' : ''} />
            </button>
            <div className="notification-bell"><Activity size={18} /></div>
            <div className="divider"></div>
            <span>Administrator</span>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && <DashboardTab key="dashboard" />}
          {activeTab === 'insights' && <InsightsTab key="insights" />}
          {activeTab === 'reports' && <HistoricalReportsTab key="reports" />}
          {activeTab === 'departments' && <DepartmentsTab key="departments" />}
          {activeTab === 'ledger' && <LedgerTab key="ledger" />}
          {activeTab === 'transactions' && <TransactionsTab key="transactions" />}
          {activeTab === 'surcharges' && <SurchargesTab key="surcharges" />}
          {activeTab === 'settings' && <SettingsTab key="settings" />}
        </AnimatePresence>

        {showModal === 'transaction' && (
          <PremiumModal
            isOpen={true}
            onClose={() => setShowModal(null)}
            title={`Record Transaction: ${editingItem?.student_name}`}
          >
            <form onSubmit={handleSaveTransaction} className="finance-form-v2">
              <input type="hidden" name="ledger" value={editingItem.ledger} />

              <div className="form-group-v2">
                <label>Transaction Type</label>
                <select name="transaction_type" required className="v2-select">
                  <option value="PAYMENT">Payment (Credit - Funds Received)</option>
                  <option value="INVOICE">Invoice (Debit - New Charges)</option>
                  <option value="ADJUSTMENT">Adjustment / Waiver (Credit - Reduce Debt)</option>
                  <option value="REFUND">Refund (Debit - Return Funds)</option>
                </select>
              </div>

              <div className="form-group-v2">
                <label>Context: Fee Category (Optional)</label>
                <select name="category" className="v2-select">
                  <option value="">N/A (General Balance)</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
              </div>

              <div className="form-group-v2">
                <label>Context: Academic Term (Optional)</label>
                <select name="term" className="v2-select" defaultValue={activeTerm?.id}>
                  <option value="">N/A</option>
                  {terms.map(t => (
                    <option key={t.id} value={t.id}>{t.term_display} ({t.year_detail?.year})</option>
                  ))}
                </select>
              </div>

              <div className="form-group-v2">
                <label>Amount (GH₵)</label>
                <input type="number" name="amount" step="0.01" required className="v2-input" placeholder="0.00" />
              </div>

              <div className="form-group-v2">
                <label>Description / Reason</label>
                <input type="text" name="description" required className="v2-input" placeholder="e.g. Tuition Waiver or Term 1 Fees" />
              </div>

              <div className="form-group-v2">
                <label>Payment Method (If Payment)</label>
                <select name="payment_method" className="v2-select">
                  <option value="CASH">Cash</option>
                  <option value="MOBILE_MONEY">Mobile Money / Digital</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="SCHOLARSHIP">Scholarship / Grant</option>
                  <option value="OTHER">Other Adjustment</option>
                </select>
              </div>

              <div className="modal-footer-v2">
                <PremiumButton variant="glass" onClick={() => setShowModal(null)}>Cancel</PremiumButton>
                <PremiumButton variant="primary" type="submit" loading={submitting}>Process Transaction</PremiumButton>
              </div>
            </form>
          </PremiumModal>
        )}

        {selectedLedger && (
          <PremiumModal
            isOpen={!!selectedLedger}
            onClose={() => {
              setSelectedLedger(null);
              setLedgerDetails(null);
            }}
            title={`Transaction History: ${selectedLedger.student_name}`}
          >
            <div className="ledger-history-modal">
              <div className="history-summary u-mb-6">
                <div className="summary-item">
                  <span className="label">Current Balance</span>
                  <span className={`value ${selectedLedger.balance >= 0 ? 'u-text-emerald' : 'u-text-rose'}`}>
                    GH₵ {Math.abs(selectedLedger.balance)} {selectedLedger.balance >= 0 ? '(Cr)' : '(Dr)'}
                  </span>
                </div>
              </div>

              {ledgerDetails?.fee_breakdown && (
                <div className="fee-breakdown-section u-mb-6">
                  <h4 className="u-mb-2">Fee Breakdown (Current Term)</h4>
                  <div className="table-responsive">
                    <table className="v2-table elite">
                      <thead>
                        <tr>
                          <th>Component</th>
                          <th className="u-text-right">Amount (GH₵)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerDetails.fee_breakdown.breakdown.map((item, idx) => (
                          <tr key={idx}>
                            <td>{item.category}</td>
                            <td className="u-text-right">{item.amount.toFixed(2)}</td>
                          </tr>
                        ))}
                        {ledgerDetails.fee_breakdown.breakdown.length === 0 && (
                          <tr>
                            <td>Term Billing</td>
                            <td className="u-text-right">{ledgerDetails.fee_breakdown.term_total.toFixed(2)}</td>
                          </tr>
                        )}
                        {ledgerDetails.fee_breakdown.arrears > 0 && (
                          <tr>
                            <td className="u-text-rose u-font-bold">Arrears (Past Debt)</td>
                            <td className="u-text-right u-text-rose u-font-bold">{ledgerDetails.fee_breakdown.arrears.toFixed(2)}</td>
                          </tr>
                        )}
                        {ledgerDetails.fee_breakdown.credit_balance > 0 && (
                          <tr>
                            <td className="u-text-emerald u-font-bold">Credit Balance</td>
                            <td className="u-text-right u-text-emerald u-font-bold">({ledgerDetails.fee_breakdown.credit_balance.toFixed(2)})</td>
                          </tr>
                        )}
                        <tr className="u-bg-white-5">
                          <td className="u-font-bold">Total Payable</td>
                          <td className="u-text-right u-font-bold">{ledgerDetails.fee_breakdown.total_payable.toFixed(2)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="table-responsive u-overflow-x-auto">
                <table className="v2-table elite" style={{ minWidth: '800px' }}>
                  <thead>
                    <tr>
                      <th>Date & Time</th>
                      <th>Type</th>
                      <th>Description</th>
                      <th>Method</th>
                      <th>Ref. No.</th>
                      <th>Auth. By</th>
                      <th className="u-text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.filter(tx => tx.ledger === selectedLedger.id).map(tx => (
                      <tr key={tx.id}>
                        <td className="u-text-tiny u-text-muted">
                          {new Date(tx.timestamp).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </td>
                        <td>
                          <span className={`badge ${tx.transaction_type.toLowerCase()}`}>
                            {tx.transaction_type}
                          </span>
                        </td>
                        <td className="u-text-tiny">{tx.description}</td>
                        <td className="u-text-tiny u-text-muted">{tx.payment_method_display || '—'}</td>
                        <td className="u-text-tiny u-font-mono">{tx.reference_number || '—'}</td>
                        <td className="u-text-tiny">
                          {tx.recorded_by_name ? (
                            <span className="u-flex u-items-center u-gap-1">
                              <User size={10} /> {tx.recorded_by_name}
                            </span>
                          ) : (
                            <span className="u-text-muted">System/Portal</span>
                          )}
                        </td>
                        <td className={`u-text-right u-font-bold ${tx.transaction_type === 'PAYMENT' || tx.transaction_type === 'ADJUSTMENT' ? 'u-text-emerald' : 'u-text-rose'}`}>
                          {tx.transaction_type === 'PAYMENT' || tx.transaction_type === 'ADJUSTMENT' ? '+' : '-'} GH₵ {tx.amount}
                        </td>
                      </tr>
                    ))}
                    {transactions.filter(tx => tx.ledger === selectedLedger.id).length === 0 && (
                      <tr>
                        <td colSpan="4" className="u-text-center u-text-muted u-py-8">No transactions recorded for this student.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </PremiumModal>
        )}

        {showModal === 'category' && (
          <PremiumModal
            isOpen={true}
            onClose={() => setShowModal(null)}
            title={editingItem?.type === 'category' ? "Update Revenue Category" : "New Revenue Category"}
          >
            <form onSubmit={handleSaveCategory} className="finance-form-v2">
              <div className="form-group-v2">
                <label>Category Name</label>
                <input
                  type="text"
                  name="name"
                  defaultValue={editingItem?.type === 'category' ? editingItem.name : ''}
                  required
                  className="v2-input"
                  placeholder="e.g. Tuition Fees"
                />
              </div>

              <div className="form-group-v2">
                <label>Description</label>
                <textarea
                  name="description"
                  defaultValue={editingItem?.type === 'category' ? editingItem.description : ''}
                  className="v2-input"
                  rows="3"
                  placeholder="Internal description of this revenue stream..."
                />
              </div>

              <div className="form-group-v2 u-flex-row u-items-center u-gap-3">
                <input
                  type="checkbox"
                  name="is_compulsory"
                  id="is_compulsory"
                  defaultChecked={editingItem?.type === 'category' ? editingItem.is_compulsory : true}
                />
                <label htmlFor="is_compulsory" className="u-mb-0">Compulsory for all applicable students</label>
              </div>

              <div className="modal-footer-v2">
                <PremiumButton variant="glass" onClick={() => setShowModal(null)}>Cancel</PremiumButton>
                <PremiumButton variant="primary" type="submit" loading={submitting}>Save Category</PremiumButton>
              </div>
            </form>
          </PremiumModal>
        )}
      </main>
    </div>
  );
};

export default AdminFinance;
