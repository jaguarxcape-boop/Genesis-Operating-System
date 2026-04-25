import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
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
  RefreshCw
} from 'lucide-react';
import GlassCard from '../../components/Common/GlassCard';
import PremiumButton from '../../components/Common/PremiumButton';
import PremiumModal from '../../components/Common/PremiumModal';
import { 
  getLedgers, 
  getFeeStructures, 
  getTransactions,
  getFeeCategories,
  createFeeStructure,
  updateFeeStructure,
  createFeeCategory,
  createTransaction,
  getFinanceStats,
  invoiceTerm
} from '../../api/admin/finance';
import { getYears, getForms, getTerms, getDepartments } from '../../api/admin/academics';
import './AdminFinance.css';

const FinanceDashboard = () => {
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
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(null); // 'structure', 'category', 'payment', 'details'
  const [editingItem, setEditingItem] = useState(null);
  const [selectedLedger, setSelectedLedger] = useState(null);
  const [selectedForms, setSelectedForms] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [bulkConfigData, setBulkConfigData] = useState([]); // For unified category editing

  // Temporal Automation Context
  const [sessionYear, setSessionYear] = useState(null);
  const [sessionTerm, setSessionTerm] = useState(null);
  const [stats, setStats] = useState(null);
  const [billingSummary, setBillingSummary] = useState(null);
  const [paymentSearchTerm, setPaymentSearchTerm] = useState('');
  const [paymentSelectedLedger, setPaymentSelectedLedger] = useState(null);
  const [paymentReference, setPaymentReference] = useState('');

  const generateReference = () => {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `SFC-PAY-${date}-${random}`;
  };

  const activeYear = years.find(y => y.is_active);
  const activeTerm = terms.find(t => t.is_active);

  useEffect(() => {
    setFormError(null);
    if (showModal !== 'payment') {
      setPaymentSearchTerm('');
      setPaymentSelectedLedger(null);
      setPaymentReference('');
    } else {
      setPaymentReference(generateReference());
    }
  }, [showModal]);

  const fetchData = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const [lData, sData, tData, catData, yData, fData, termData, deptData, statsData] = await Promise.all([
        getLedgers(),
        getFeeStructures(),
        getTransactions(),
        getFeeCategories(),
        getYears(),
        getForms(),
        getTerms(),
        getDepartments(),
        getFinanceStats()
      ]);
      setLedgers(lData?.results || (Array.isArray(lData) ? lData : []));
      setStructures(sData?.results || (Array.isArray(sData) ? sData : []));
      setTransactions(tData?.results || (Array.isArray(tData) ? tData : []));
      setCategories(catData?.results || (Array.isArray(catData) ? catData : []));
      setYears(yData?.results || (Array.isArray(yData) ? yData : []));
      setForms(fData?.results || (Array.isArray(fData) ? fData : []));
      setTerms(termData?.results || (Array.isArray(termData) ? termData : []));
      setDepartments(deptData?.results || (Array.isArray(deptData) ? deptData : []));
      setStats(statsData);
    } catch (err) {
      console.error('Failed to fetch finance data:', err);
      setFetchError('Network failure detected. We couldn\'t synchronize the institutional ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // --- Render Helpers ---
  const FinanceSkeleton = () => (
    <div className="finance-skeleton">
      <div className="genesis-loading-brand">
        <Activity size={20} className="genesis-pulse-icon" />
        <span>Genesis Operating System | Synchronizing Financial Intelligence...</span>
      </div>
      <div className="skeleton-kpi-grid">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="skeleton-card shimmer"></div>
        ))}
      </div>
      <div className="skeleton-breakdown shimmer"></div>
      <div className="skeleton-content-grid">
        <div className="skeleton-side shimmer"></div>
        <div className="skeleton-main">
          <div className="skeleton-table-header shimmer"></div>
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="skeleton-table-row shimmer"></div>
          ))}
        </div>
      </div>
    </div>
  );

  const FinanceErrorView = () => (
    <div className="finance-error-view">
      <GlassCard className="error-card-premium">
        <div className="u-flex-col u-items-center u-text-center u-py-8">
          <AlertTriangle size={48} className="u-text-warning u-mb-4" />
          <h2 className="u-text-xl u-font-bold u-text-white u-mb-2">Synchronization Failed</h2>
          <p className="u-text-sm u-text-text-muted u-mb-6 max-width-320">
            {fetchError}
          </p>
          <PremiumButton variant="primary" onClick={fetchData}>
            Retry Connection
          </PremiumButton>
        </div>
      </GlassCard>
    </div>
  );

  if (loading) return (
    <div className="finance-hub-container">
      <div className="finance-hub-header">
        <h1 className="finance-hub-title">Financial Hub</h1>
        <div className="finance-hub-actions">
           <div className="skeleton-btn shimmer"></div>
           <div className="skeleton-btn shimmer"></div>
        </div>
      </div>
      <FinanceSkeleton />
    </div>
  );

  if (fetchError) return (
    <div className="finance-hub-container">
       <div className="finance-hub-header">
        <h1 className="finance-hub-title">Financial Hub</h1>
      </div>
      <FinanceErrorView />
    </div>
  );

  const filteredLedgers = ledgers.filter(l => {
    const matchesSearch = l.student_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                        l.id?.toString().toLowerCase().includes(searchTerm.toLowerCase()) ||
                        l.admission_number?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesClass = selectedClassId ? l.student_form === parseInt(selectedClassId) : true;
    return matchesSearch && matchesClass;
  }).sort((a, b) => new Date(b.last_updated) - new Date(a.last_updated));

  const paymentFilteredResults = paymentSearchTerm.length > 0 
    ? ledgers.filter(l => 
        l.student_name?.toLowerCase().includes(paymentSearchTerm.toLowerCase()) ||
        l.admission_number?.toLowerCase().includes(paymentSearchTerm.toLowerCase())
      ).slice(0, 8)
    : [];

  const handleEditStructure = (structure) => {
    setEditingItem(structure);
    setSelectedForms([structure.form]);
    setShowModal('structure');
  };

  const handleSubmitStructure = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    
    try {
      if (editingItem) {
        await updateFeeStructure(editingItem.id, payload);
      } else {
        // Bulk distribution logic
        const requests = selectedForms.map(formId => {
          // Check if structure already exists for this (category, year, form)
          const existing = structures.find(s => 
            s.category === parseInt(payload.category) && 
            s.academic_year === parseInt(payload.academic_year) && 
            s.form === parseInt(formId)
          );

          if (existing) {
            return updateFeeStructure(existing.id, { ...payload, form: formId });
          }
          return createFeeStructure({ ...payload, form: formId });
        });
        
        await Promise.all(requests);
      }
      setShowModal(null);
      setEditingItem(null);
      setSelectedForms([]);
      // Refresh
      const sData = await getFeeStructures();
      setStructures(sData?.results || (Array.isArray(sData) ? sData : []));
    } catch (err) {
      console.error('Failed to submit structure:', err);
      setFormError(err.message || 'Institutional deployment failed. Please verify architectural targets.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!paymentSelectedLedger) {
      setFormError("Institutional Alert: Student selection is required to anchor this financial record.");
      return;
    }
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());
    payload.transaction_type = 'PAYMENT';

    try {
      await createTransaction(payload);
      setShowModal(null);
      // Refresh
      const [lData, tData, statsData] = await Promise.all([
        getLedgers(), 
        getTransactions(), 
        getFinanceStats()
      ]);
      setLedgers(lData?.results || (Array.isArray(lData) ? lData : []));
      setTransactions(tData?.results || (Array.isArray(tData) ? tData : []));
      setStats(statsData);
    } catch (err) {
      console.error('Failed to record payment:', err);
      setFormError(err.message || 'Transaction reconciliation failed. Please verify student ledger.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const formData = new FormData(e.target);
    const payload = Object.fromEntries(formData.entries());

    try {
      await createFeeCategory(payload);
      setShowModal(null);
      const catData = await getFeeCategories();
      setCategories(catData?.results || (Array.isArray(catData) ? catData : []));
    } catch (err) {
      console.error('Failed to create category:', err);
      setFormError(err.message || 'Failed to establish revenue category. Ensure the name is unique.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkClassUpdate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);

    const formData = new FormData(e.target);
    const updates = [];

    categories.forEach(cat => {
      const amount = formData.get(`cat_${cat.id}`);
      if (amount === null || amount === undefined || amount === '') return;

      const existing = structures.find(s => 
        s.category === cat.id && 
        s.form === editingItem?.form &&
        s.academic_year === (sessionYear ? parseInt(sessionYear) : activeYear?.id)
      );

      const payload = {
        category: cat.id,
        form: editingItem?.form,
        academic_year: sessionYear ? parseInt(sessionYear) : activeYear?.id,
        amount: parseFloat(amount),
        is_active: true
      };

      if (existing) {
        updates.push(updateFeeStructure(existing.id, payload));
      } else {
        updates.push(createFeeStructure(payload));
      }
    });

    try {
      await Promise.all(updates);
      setShowModal(null);
      setEditingItem(null);
      const sData = await getFeeStructures();
      setStructures(sData?.results || (Array.isArray(sData) ? sData : []));
    } catch (err) {
      console.error('Bulk update failed:', err);
      setFormError('Failed to synchronize class billing matrix. Please verify all amounts.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAudit = () => {
    alert("Audit Logic Initiated: Generating institutional financial summary...");
    // Future: Trigger PDF generation or redirect to audit view
  };

  const handleShowDetails = (ledger) => {
    setSelectedLedger(ledger);
    setShowModal('details');
  };

  const handleInitializeBilling = async () => {
    if (!activeTerm) {
      setFormError("Platform Alert: Active Academic Term is required as a temporal anchor for global billing.");
      return;
    }

    if (!window.confirm(`Initialize Global Billing Cycle for ${activeTerm.name}? This will generate invoices for all enrolled students based on their class billing matrix.`)) {
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const result = await invoiceTerm(activeTerm.id);
      setBillingSummary(result);
      setShowModal('billing-success');
      
      // Refresh all financial data
      const [lData, tData, statsData] = await Promise.all([
        getLedgers(),
        getTransactions(),
        getFinanceStats()
      ]);
      setLedgers(lData?.results || (Array.isArray(lData) ? lData : []));
      setTransactions(tData?.results || (Array.isArray(tData) ? tData : []));
      setStats(statsData);
    } catch (err) {
      console.error('Global billing failed:', err);
      setFormError(err.message || 'Institutional billing failed. Please verify that all classes have defined fee structures.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderAlert = () => {
    if (!formError) return null;
    return (
      <div className="finance-error-alert">
        <AlertTriangle className="icon-sm" />
        <span>{formError}</span>
      </div>
    );
  };

  return (
    <div className="container-premium finance-hub-container">
      {/* Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title u-text-white">Financial Hub</h1>
          <p className="admin-subtitle">Manage student accounts, fee structures, and school revenue.</p>
        </div>
        <div className="admin-btn-group">
          <PremiumButton variant="glass" size="md" onClick={() => setShowModal('category')}>
            <Settings className="icon-sm u-mr-2" />
            Categories
          </PremiumButton>
          <PremiumButton 
            variant="glass-emerald" 
            size="md" 
            onClick={handleInitializeBilling}
            loading={submitting}
          >
            <Zap className="icon-sm u-mr-2" />
            Run Term Billing
          </PremiumButton>
          <PremiumButton variant="primary" size="md" onClick={() => setShowModal('payment')}>
            <Plus className="icon-sm u-mr-2" />
            Record Payment
          </PremiumButton>
        </div>
      </div>

      {/* Performance Pulse Dashboard */}
      <section className="performance-pulse-header">
        <div className="kpi-card revenue">
           <div className="kpi-label">Revenue Potential</div>
           <div className="kpi-value-row">
              <span className="kpi-value">GH₵ {stats?.total_invoiced?.toLocaleString() || '0'}</span>
              <span className="kpi-currency">TOTAL BILLABLE</span>
           </div>
           <div className="kpi-footer">
              <BarChart3 size={12} className="u-opacity-60" />
              <span className="trend-none">Active Term Cycle</span>
           </div>
           <Activity className="kpi-bg-icon" />
        </div>

        <div className="kpi-card collection">
           <div className="kpi-label">Collection Rate</div>
           <div className="kpi-value-row">
              <span className="kpi-value">{stats?.collection_rate || '0'}%</span>
              <span className="kpi-currency">RECONCILED</span>
           </div>
           <div className="kpi-footer">
              <div className="collection-rate-indicator">
                 <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${stats?.collection_rate || 0}%` }}
                    className="collection-bar" 
                 />
              </div>
              <span className="trend-up">Collection Pulse</span>
           </div>
           <Target className="kpi-bg-icon" />
        </div>

        <div className="kpi-card debt">
           <div className="kpi-label">Student Debt</div>
           <div className="kpi-value-row">
              <span className="kpi-value">GH₵ {stats?.total_debt?.toLocaleString() || '0'}</span>
              <span className="kpi-currency">OUTSTANDING</span>
           </div>
           <div className="kpi-footer">
              <TrendingDown size={12} className="u-text-warning" />
              <span className="u-text-warning u-font-bold">Arrears Impact</span>
           </div>
           <AlertTriangle className="kpi-bg-icon" />
        </div>

        <div className="kpi-card gap">
           <div className="kpi-label">Revenue Gap</div>
           <div className="kpi-value-row">
              <span className="kpi-value">GH₵ {stats?.revenue_gap?.toLocaleString() || '0'}</span>
              <span className="kpi-currency">RECONCILED GAP</span>
           </div>
           <div className="kpi-footer">
              <span className="trend-none">Outstanding Deficit</span>
           </div>
           <FileText className="kpi-bg-icon" />
        </div>
      </section>

      {/* Revenue Breakdown Section - Elite Governance View */}
      {stats?.category_breakdown?.length > 0 && (
        <section className="revenue-breakdown-bar u-mb-8">
           <GlassCard hover={false} className="u-p-6">
              <div className="u-flex-center-between u-mb-6">
                 <div>
                    <h3 className="card-title-main u-mb-1">Revenue Breakdown</h3>
                    <p className="u-text-xs u-text-text-muted">Institutional income distribution across fee categories</p>
                 </div>
                 <div className="collection-summary-pill">
                    <Activity size={14} className="u-mr-2" />
                    Live Pulse
                 </div>
              </div>
              <div className="breakdown-grid">
                 {stats.category_breakdown.map((cat, idx) => (
                    <div key={idx} className="breakdown-item">
                       <div className="u-flex-center-between u-mb-2">
                          <span className="breakdown-cat-name">{cat.name}</span>
                          <span className="breakdown-cat-val">GH₵ {cat.amount.toLocaleString()}</span>
                       </div>
                       <div className="breakdown-progress-track">
                          <motion.div 
                             initial={{ width: 0 }}
                             animate={{ width: `${(cat.amount / stats.total_invoiced) * 100}%` }}
                             className="breakdown-progress-fill"
                             style={{ backgroundColor: `hsl(${200 + (idx * 40)}, 70%, 60%)` }}
                          />
                       </div>
                    </div>
                 ))}
              </div>
           </GlassCard>
        </section>
      )}

      <div className="finance-dashboard-grid">
        {/* Sidebar / Filters / Summary */}
        <aside className="finance-sidebar">
          <GlassCard hover={false} className="fee-structures-card">
            <div className="u-flex-center-between u-mb-4">
               <h3 className="card-title-premium no-margin">Billing Index</h3>
               {selectedClassId && (
                 <button className="u-text-tiny text-btn" onClick={() => setSelectedClassId(null)}>Clear Focus</button>
               )}
            </div>

            <div className="departmental-billing-index">
              {departments.map(dept => {
                const deptForms = forms.filter(f => f.department === dept.id);
                if (deptForms.length === 0) return null;

                return (
                  <div key={dept.id} className="dept-billing-group">
                    <div className="dept-billing-header">
                      <span>{dept.name}</span>
                    </div>
                    <div className="class-billing-list">
                      {deptForms.map(form => {
                        const isActive = selectedClassId === form.id;
                        return (
                          <div 
                            key={form.id} 
                            className={`class-billing-item ${isActive ? 'active' : ''}`}
                            onClick={() => setSelectedClassId(form.id)}
                          >
                            <span className="class-name">{form.name}</span>
                            <div className="class-actions">
                              <button 
                                className="class-action-btn config" 
                                title="Configure all fees"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingItem({ form: form.id });
                                  setShowModal('bulk-configure');
                                }}
                              >
                                <Settings size={14} />
                              </button>
                              <button 
                                className="class-action-btn record" 
                                title="Record fees for this class"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedClassId(form.id);
                                }}
                              >
                                <CreditCard size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="finance-sidebar-footer u-mt-4 u-gap-2 u-flex-col">
              <PremiumButton 
                variant="glass" 
                size="sm" 
                className="full-width"
                onClick={() => { setEditingItem(null); setSelectedForms([]); setShowModal('structure'); }}
              >
                Manual Entry
              </PremiumButton>
              <PremiumButton 
                variant="glass" 
                size="sm" 
                className="full-width"
                onClick={() => setShowModal('category')}
              >
                Fee Categories
              </PremiumButton>
            </div>
          </GlassCard>

          <GlassCard hover={false} className="reminders-card">
            <h3 className="card-title-premium">Reminders</h3>
            <div className="reminder-alert">
              <AlertTriangle className="icon-sm u-text-warning u-shrink-none" />
              <div>
                <p className="u-text-xs u-font-semibold u-text-white">Pending Invoices</p>
                <p className="u-text-10px u-text-text-secondary u-mt-1">Basic 7 PTA fees haven't been applied for Term 2.</p>
              </div>
            </div>
          </GlassCard>
        </aside>

        {/* Main Ledger Table */}
        <main className="finance-main-content">
          <GlassCard hover={false} className="u-overflow-hidden">
            <div className="ledger-search-bar">
              <h2 className="card-title-main">Student Ledgers</h2>
              <div className="search-input-wrapper">
                <Search className="search-icon-fixed" />
                <input 
                  type="text" 
                  placeholder="Student name or ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input-premium"
                />
              </div>
            </div>
            
            <div className="table-scroll-container">
              <table className="premium-ledger-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Admission No.</th>
                    <th>Current Balance</th>
                    <th>Status</th>
                    <th className="u-text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="5" className="table-empty-state">Loading financial records...</td>
                    </tr>
                  ) : filteredLedgers.map((ledger) => (
                    <tr key={ledger.id}>
                      <td>
                        <div className="student-info-cell">
                          <div className="student-avatar-mini">
                            <span>{ledger.student_name.charAt(0)}</span>
                          </div>
                          <span className="ledger-student-name">{ledger.student_name}</span>
                        </div>
                      </td>
                      <td className="u-text-text-secondary">
                        {ledger.admission_number}
                      </td>
                      <td>
                        <span className={`balance-ticker ${parseFloat(ledger.balance) < 0 ? 'negative' : 'positive'}`}>
                          GH₵ {Math.abs(ledger.balance).toLocaleString()} {parseFloat(ledger.balance) < 0 ? '(Debt)' : '(Credit)'}
                        </span>
                      </td>
                      <td>
                        <span className={`status-pill ${parseFloat(ledger.balance) < 0 ? 'pending' : 'cleared'}`}>
                          {parseFloat(ledger.balance) < 0 ? 'Pending' : 'Cleared'}
                        </span>
                      </td>
                      <td className="u-text-right">
                        <button className="text-btn u-transition-colors" onClick={() => handleShowDetails(ledger)}>Details</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {/* Recent Auditable Transactions */}
          <GlassCard hover={false}>
            <div className="transactions-header">
              <h2 className="card-title-main">Recent Transactions</h2>
              <PremiumButton variant="glass" size="sm">View All</PremiumButton>
            </div>
            <div className="transaction-list">
              {transactions.slice(0, 5).map(tx => (
                <div key={tx.id} className="transaction-item">
                  <div className="tx-main-info">
                    <div className={`tx-icon-badge ${tx.transaction_type === 'PAYMENT' ? 'payment' : 'bill'}`}>
                      {tx.transaction_type === 'PAYMENT' ? <Wallet className="icon-sm" /> : <FileText className="icon-sm" />}
                    </div>
                    <div>
                      <p className="tx-desc">{tx.description}</p>
                      <p className="tx-meta">{new Date(tx.timestamp).toLocaleDateString()} • {tx.payment_method_display || 'Debit'}</p>
                    </div>
                  </div>
                  <div className="tx-amount-col">
                    <p className="tx-amount-value">
                      {tx.transaction_type === 'PAYMENT' ? '+' : '-'} {tx.amount} GH₵
                    </p>
                    <p className="tx-ref">{tx.reference_number || 'Internal system'}</p>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>
        </main>
      </div>

      <PremiumModal 
        isOpen={showModal === 'structure'} 
        onClose={() => setShowModal(null)} 
        title={editingItem ? "Refine Fee Structure" : "Establish Fee Structure"}
        footer={
          <PremiumButton type="submit" form="fee-structure-form" loading={submitting} variant="primary" className="full-width">
            {editingItem ? "Commit Refinement" : `Deploy Structure for ${sessionYear ? years.find(y => y.id.toString() === sessionYear)?.year : activeYear?.year || 'Selection'}`}
          </PremiumButton>
        }
      >
        <form id="fee-structure-form" onSubmit={handleSubmitStructure} className="finance-form-stack">
          {renderAlert()}
          <div className="finance-input-group">
            <label className="finance-label">Fee Category</label>
            <select name="category" required className="finance-input-premium" defaultValue={editingItem?.category}>
              <option value="">Select Category</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          
          <div className="finance-grid-compact">
            <div className="finance-input-group">
              <label className="finance-label">
                Academic Year 
                {!editingItem && !sessionYear && activeYear && <span className="auto-fill-badge">Active Preferred</span>}
              </label>
              <select 
                name="academic_year" 
                required 
                className="finance-input-premium" 
                defaultValue={editingItem?.academic_year || sessionYear || activeYear?.id || ''}
                onChange={(e) => setSessionYear(e.target.value)}
              >
                <option value="">Select Year</option>
                {years.map(y => <option key={y.id} value={y.id}>{y.year} {y.is_active ? '(Active)' : ''}</option>)}
              </select>
              {sessionYear && sessionYear !== activeYear?.id?.toString() && (
                <p className="u-text-tiny u-text-warning u-mt-1">Note: You are deploying to a non-active year.</p>
              )}
            </div>
            <div className="finance-input-group">
              <label className="finance-label">Target Classes (Bulk Selector)</label>
              <div className="class-selection-matrix">
                <div className="matrix-header">
                    <span className="u-text-tiny u-opacity-60">{selectedForms.length} selected</span>
                    <button 
                      type="button" 
                      className="text-btn u-text-tiny"
                      onClick={() => {
                          if (selectedForms.length === forms.length) setSelectedForms([]);
                          else setSelectedForms(forms.map(f => f.id));
                      }}
                    >
                      {selectedForms.length === forms.length ? 'Deselect All' : 'Select All Institutional Classes'}
                    </button>
                </div>
                <div className="matrix-scroll-area">
                    {departments.map(dept => {
                      const deptForms = forms.filter(f => f.department === dept.id);
                      if (deptForms.length === 0) return null;
                      return (
                          <div key={dept.id} className="matrix-dept-group">
                            <p className="matrix-dept-label">{dept.name}</p>
                            <div className="matrix-grid">
                                {deptForms.map(f => (
                                  <div 
                                      key={f.id} 
                                      className={`matrix-item ${selectedForms.includes(f.id) ? 'active' : ''}`}
                                      onClick={() => {
                                          if (selectedForms.includes(f.id)) setSelectedForms(prev => prev.filter(id => id !== f.id));
                                          else setSelectedForms(prev => [...prev, f.id]);
                                      }}
                                  >
                                    {f.name}
                                  </div>
                                ))}
                            </div>
                          </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          <div className="finance-input-group">
            <label className="finance-label">Amount (GH₵)</label>
            <input 
              name="amount" 
              type="number" 
              step="0.01" 
              required 
              placeholder="0.00" 
              className="finance-input-premium" 
              defaultValue={editingItem?.amount} 
            />
          </div>

          </form>
      </PremiumModal>

      {/* Record Payment Modal */}
      <PremiumModal 
        isOpen={showModal === 'payment'} 
        onClose={() => setShowModal(null)} 
        title="Record Student Payment"
        footer={
          <PremiumButton type="submit" form="payment-form" loading={submitting} variant="primary" className="full-width">
            Record Payment for {sessionTerm ? terms.find(t => t.id.toString() === sessionTerm)?.name : activeTerm?.name || 'Selection'}
          </PremiumButton>
        }
      >
        <form id="payment-form" onSubmit={handleSubmitPayment} className="finance-form-stack">
          {renderAlert()}
          <div className="finance-input-group">
            <label className="finance-label">Student Ledger</label>
            <div className="search-dropdown-container">
              {paymentSelectedLedger ? (
                <div className="selected-student-pill">
                  <div className="u-flex u-items-center u-gap-3">
                    <div className="student-avatar-mini">
                      <span>{paymentSelectedLedger.student_name.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="u-font-bold u-text-white u-text-sm">{paymentSelectedLedger.student_name}</p>
                      <p className="u-text-10px u-text-text-muted">{paymentSelectedLedger.admission_number} • Bal: GH₵ {paymentSelectedLedger.balance}</p>
                    </div>
                  </div>
                  <button 
                    type="button" 
                    className="text-btn u-text-tiny" 
                    onClick={() => {
                        setPaymentSelectedLedger(null);
                        setPaymentSearchTerm('');
                    }}
                  >
                    Clear Selection
                  </button>
                  <input type="hidden" name="ledger" value={paymentSelectedLedger.id} required />
                </div>
              ) : (
                <div className="search-input-wrapper-modal">
                  <Search className="search-icon-fixed" />
                  <input 
                    type="text" 
                    placeholder="Search name or ID..."
                    value={paymentSearchTerm}
                    onChange={(e) => setPaymentSearchTerm(e.target.value)}
                    className="search-input-premium"
                    autoComplete="off"
                  />
                  {paymentFilteredResults.length > 0 && (
                    <div className="search-results-floating">
                      {paymentFilteredResults.map(l => (
                        <div 
                          key={l.id} 
                          className="search-result-item"
                          onClick={() => {
                            setPaymentSelectedLedger(l);
                            setPaymentSearchTerm('');
                          }}
                        >
                          <div className="student-avatar-mini">
                            <span>{l.student_name.charAt(0)}</span>
                          </div>
                          <div className="u-flex-col">
                            <span className="u-font-semibold u-text-sm u-text-white">{l.student_name}</span>
                            <span className="u-text-10px u-text-text-muted">{l.admission_number} • Bal: {l.balance}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="finance-grid-compact">
            <div className="finance-input-group">
              <label className="finance-label">Amount (GH₵)</label>
              <input name="amount" type="number" step="0.01" required className="finance-input-premium" />
            </div>
            <div className="finance-input-group">
              <label className="finance-label">Payment Method</label>
              <select name="payment_method" required className="finance-input-premium">
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="MOBILE_MONEY">Mobile Money</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
          </div>

          <div className="finance-input-group">
            <label className="finance-label">
                Academic Term
                {!sessionTerm && activeTerm && <span className="auto-fill-badge">Active Preferred</span>}
            </label>
            <select 
                name="term" 
                required 
                className="finance-input-premium"
                defaultValue={sessionTerm || activeTerm?.id || ''}
                onChange={(e) => setSessionTerm(e.target.value)}
            >
              <option value="">Select Term</option>
              {terms.map(t => (
                <option key={t.id} value={t.id}>{t.name} - {t.academic_year_name} {t.is_active ? '(Active)' : ''}</option>
              ))}
            </select>
            {sessionTerm && sessionTerm !== activeTerm?.id?.toString() && (
                <p className="u-text-tiny u-text-warning u-mt-1">Historical/Future period selected.</p>
            )}
          </div>

          <div className="finance-input-group">
            <label className="finance-label">Reference / Receipt No.</label>
            <div className="u-flex u-gap-2">
              <input 
                name="reference_number" 
                type="text" 
                value={paymentReference} 
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="TXN-123..." 
                className="finance-input-premium" 
              />
              <button 
                type="button" 
                className="class-action-btn config u-shrink-none"
                title="Regenerate Reference"
                onClick={() => setPaymentReference(generateReference())}
              >
                <RefreshCw size={18} />
              </button>
            </div>
          </div>

          <div className="finance-input-group">
            <label className="finance-label">Additional Notes / Comments</label>
            <textarea 
              name="description" 
              defaultValue="Fee Payment" 
              className="finance-input-premium u-min-h-100"
              placeholder="Provide context for this transaction..."
            />
          </div>

          </form>
      </PremiumModal>

      {/* Fee Category Modal */}
      <PremiumModal 
        isOpen={showModal === 'category'} 
        onClose={() => setShowModal(null)} 
        title="Institutional Fee Categories"
        footer={
          <PremiumButton type="submit" form="category-form" loading={submitting} variant="primary" className="full-width">
            Establish Revenue Category
          </PremiumButton>
        }
      >
        <form id="category-form" onSubmit={handleCreateCategory} className="finance-form-stack">
          {renderAlert()}
          <div className="finance-input-group">
            <label className="finance-label">Category Name</label>
            <input name="name" type="text" placeholder="e.g. Tuition, PTA, Library" required className="finance-input-premium" />
          </div>
          <div className="finance-input-group">
            <label className="finance-label">Description</label>
            <input name="description" type="text" placeholder="Brief explanation..." className="finance-input-premium" />
          </div>
          <div className="u-flex-items-center u-gap-2 u-mt-2">
            <input name="is_compulsory" type="checkbox" defaultChecked />
            <span className="u-text-xs u-text-white">Compulsory institutional fee</span>
          </div>
          </form>
      </PremiumModal>

      {/* Ledger Details Modal */}
      <PremiumModal 
        isOpen={showModal === 'details'} 
        onClose={() => setShowModal(null)} 
        title="Student Financial Statement"
      >
        {selectedLedger && (
          <div className="u-flex-col u-gap-4">
            <div className="entity-info-group u-border-b-glass u-pb-4">
               <h4 className="admin-text-large">{selectedLedger.student_name}</h4>
               <p className="u-text-xs u-text-text-muted u-mt-1">{selectedLedger.admission_number}</p>
            </div>
            
            <div className="finance-grid-compact u-mt-2">
               <div className="stat-item glass-mini u-p-3 u-rounded-lg">
                  <p className="u-text-tiny u-uppercase u-opacity-60">Closing Balance</p>
                  <p className={`u-text-lg u-font-bold ${parseFloat(selectedLedger.balance) < 0 ? 'u-text-danger' : 'u-text-success'}`}>
                     GH₵ {Math.abs(selectedLedger.balance).toLocaleString()}
                  </p>
               </div>
               <div className="stat-item glass-mini u-p-3 u-rounded-lg">
                  <p className="u-text-tiny u-uppercase u-opacity-60">Account Status</p>
                  <p className="u-text-sm u-font-medium u-text-white">
                     {parseFloat(selectedLedger.balance) < 0 ? 'Outstanding Debt' : 'Account Cleared'}
                  </p>
               </div>
            </div>

            <div className="u-mt-4">
               <p className="u-text-xs u-font-bold u-uppercase u-tracking-widest u-text-text-muted u-mb-2">History Summary</p>
               <div className="transaction-mini-list u-max-h-60 u-overflow-y-auto">
                  {transactions
                    .filter(tx => tx.ledger === selectedLedger.id)
                    .map(tx => (
                      <div key={tx.id} className="u-flex-center-between u-py-2 u-border-b-glass u-text-tiny">
                         <div className="u-flex-col">
                            <span className="u-text-white">{tx.description}</span>
                            <span className="u-opacity-60">{new Date(tx.timestamp).toLocaleDateString()}</span>
                         </div>
                         <span className={tx.transaction_type === 'PAYMENT' ? 'u-text-success' : 'u-text-danger'}>
                            {tx.transaction_type === 'PAYMENT' ? '+' : '-'} {tx.amount}
                         </span>
                      </div>
                    ))
                  }
               </div>
            </div>

            <PremiumButton variant="glass" className="full-width u-mt-4" onClick={() => setShowModal(null)}>
               Close Statement
            </PremiumButton>
          </div>
        )}
      </PremiumModal>

      {/* Bulk Configuration Matrix Modal */}
      <PremiumModal 
        isOpen={showModal === 'bulk-configure'} 
        onClose={() => setShowModal(null)} 
        title={`Billing Matrix: ${forms.find(f => f.id === editingItem?.form)?.name || 'Class'}`}
        maxWidth="650px"
        footer={
          <PremiumButton type="submit" form="bulk-config-form" loading={submitting} variant="primary" className="full-width">
            Synchronize Class Billing
          </PremiumButton>
        }
      >
        <form id="bulk-config-form" onSubmit={handleBulkClassUpdate} className="finance-form-stack">
          {renderAlert()}
          <p className="u-text-tiny u-text-text-muted u-mb-4 u-italic"> Adjust amounts for all fee categories below. Unchanged values will remain in their current state. </p>
          
          <div className="bulk-matrix-container">
            <table className="bulk-matrix-table">
              <thead>
                <tr>
                  <th className="u-text-left u-text-tiny u-opacity-60">Category</th>
                  <th className="u-text-left u-text-tiny u-opacity-60">Amount (GHS)</th>
                </tr>
              </thead>
              <tbody>
                {categories.map(cat => {
                  const current = structures.find(s => 
                    s.category === cat.id && 
                    s.form === editingItem?.form &&
                    s.academic_year === (sessionYear ? parseInt(sessionYear) : activeYear?.id)
                  );
                  
                  return (
                    <tr key={cat.id} className="bulk-matrix-row">
                      <td className="bulk-matrix-cell">
                        <span className="u-font-semibold u-text-sm u-text-white">{cat.name}</span>
                      </td>
                      <td className="bulk-matrix-cell">
                        <input 
                          name={`cat_${cat.id}`}
                          type="number" 
                          step="0.01"
                          defaultValue={current?.amount || 0}
                          className="finance-input-premium u-text-sm u-p-2"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </form>
      </PremiumModal>

      {/* Global Billing Success Modal - Premium Financial Victory */}
      <PremiumModal
        isOpen={showModal === 'billing-success'}
        onClose={() => setShowModal(null)}
        title="Institutional Billing Cycle"
        maxWidth="480px"
      >
        {billingSummary && (
          <div className="success-modal-content">
            <div className="victory-icon-container">
              <div className="pulsar-emerald"></div>
              <div className="victory-icon-badge">
                <Zap size={40} fill="currentColor" />
              </div>
            </div>

            <h3 className="victory-title">Cycle Complete</h3>
            <p className="victory-subtitle">
              The institutional billing for <span className="u-text-white u-font-bold">{activeTerm?.name}</span> has been synchronized and deployed across all student ledgers.
            </p>
            
            <div className="billing-receipt-card">
              <div className="receipt-header">
                <span>Transaction Recap</span>
                <span>{new Date().toLocaleDateString()}</span>
              </div>
              <div className="receipt-body">
                <div className="receipt-line">
                  <span className="label">Students Processed</span>
                  <span className="value">{billingSummary.students_invoiced} Accounts</span>
                </div>
                <div className="receipt-line total">
                  <span className="label">Total Invoiced</span>
                  <span className="value">GH₵ {billingSummary.total_billed.toLocaleString(undefined, {minimumFractionDigits: 2})}</span>
                </div>
              </div>
            </div>

            <div className="victory-action">
              <PremiumButton variant="primary" className="full-width" onClick={() => setShowModal(null)}>
                Finalize & Close
              </PremiumButton>
            </div>
          </div>
        )}
      </PremiumModal>
    </div>
  );
};

export default FinanceDashboard;
