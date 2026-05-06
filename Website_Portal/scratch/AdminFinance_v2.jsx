import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  Building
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
  updateFeeCategory,
  deleteFeeCategory,
  createTransaction,
  getFinanceStats,
  invoiceTerm
} from '../../api/admin/finance';
import { getYears, getForms, getTerms, getDepartments } from '../../api/admin/academics';
import './AdminFinance.css';

const AdminFinance = () => {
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

  // UI State
  const [showModal, setShowModal] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedDept, setSelectedDept] = useState(null);
  const [ledgerSearchTerm, setLedgerSearchTerm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const activeYear = years.find(y => y.is_active);
  const activeTerm = terms.find(t => t.is_active);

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
      setFetchError('System synchronization failure. Please verify connection to the institutional ledger.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const changeTab = (tab) => {
    setSearchParams({ tab });
  };

  // --- Actions ---
  const handleDeployBilling = async () => {
    if (!activeTerm) {
      alert("No active academic term found. Billing requires a temporal anchor.");
      return;
    }
    if (!window.confirm(`Deploy global billing for ${activeTerm.name}? This will generate invoices for all active students.`)) return;

    setSubmitting(true);
    try {
      await invoiceTerm(activeTerm.id);
      alert("Institutional billing deployment successful.");
      fetchData();
    } catch (err) {
      alert(err.message || "Billing deployment failed.");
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

  // --- Sub-components ---
  const Sidebar = () => (
    <div className="finance-sidebar-v2">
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
        <PremiumButton variant="primary" size="sm" className="full-width" onClick={handleDeployBilling} loading={submitting}>
          <Zap size={14} className="u-mr-2" />
          Deploy Billing
        </PremiumButton>
      </div>
    </div>
  );

  const DashboardTab = () => (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="tab-content-v2">
      <div className="stats-grid-v2">
        <GlassCard className="stats-card-v2 primary">
          <div className="stats-icon"><BarChart3 /></div>
          <div className="stats-info">
            <span className="label">Total Invoiced</span>
            <h2 className="value">GH₵ {stats?.total_invoiced?.toLocaleString() || '0'}</h2>
            <span className="sub">{activeTerm?.name || 'Current Term'}</span>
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

      <div className="dashboard-grid-v2">
        <GlassCard className="main-chart-card">
          <div className="card-header-v2">
            <h3>Revenue Breakdown</h3>
            <div className="actions">
              <PremiumButton variant="glass" size="xs">Weekly</PremiumButton>
              <PremiumButton variant="glass" size="xs">Monthly</PremiumButton>
            </div>
          </div>
          <div className="chart-placeholder">
            {/* Simple CSS-based bar chart for breakdown */}
            <div className="simple-bars">
              {stats?.category_breakdown?.map((cat, i) => (
                <div key={i} className="bar-row">
                  <span className="bar-label">{cat.name}</span>
                  <div className="bar-track">
                    <motion.div 
                      initial={{ width: 0 }} 
                      animate={{ width: `${(cat.amount / stats.total_invoiced) * 100}%` }} 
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
                <div className={`icon ${tx.transaction_type.toLowerCase()}`}><CreditCard size={14}/></div>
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
    </motion.div>
  );

  const DepartmentsTab = () => (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="tab-content-v2">
      <div className="section-header-v2">
        <h2>Departmental Billing Manager</h2>
        <p>Set standard fees at the department level to apply them to all classes within that department.</p>
      </div>

      <div className="dept-grid-v2">
        {departments.map(dept => {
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
        })}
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
                          }}><Edit size={14}/></button>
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
                      <button className="text-btn" onClick={() => {
                        setEditingItem({ form: form.id, academic_year: activeYear?.id });
                        setShowModal('edit-fee');
                      }}>Manage</button>
                    </div>
                  )
                })}
              </div>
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
              <label>Fee Category</label>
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

  const LedgerTab = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="tab-content-v2">
       <div className="section-header-v2">
        <div className="u-flex-col">
          <h2>Institutional Ledger</h2>
          <p>Real-time financial status of all registered students.</p>
        </div>
        <div className="search-box-v2">
          <Search size={18} />
          <input 
            type="text" 
            placeholder="Search student name or admission number..." 
            value={ledgerSearchTerm}
            onChange={(e) => setLedgerSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <GlassCard className="ledger-card-v2">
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
              {ledgers.filter(l => 
                l.student_name.toLowerCase().includes(ledgerSearchTerm.toLowerCase()) ||
                l.admission_number.toLowerCase().includes(ledgerSearchTerm.toLowerCase())
              ).map(ledger => (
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
                    <PremiumButton variant="glass" size="xs">View Ledger</PremiumButton>
                  </td>
                </tr>
              ))}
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
      <Sidebar />
      <main className="finance-main-v2">
        <header className="finance-top-bar">
          <div className="temporal-context">
            <span className="year">{activeYear?.year || '2024/2025'}</span>
            <span className="dot">•</span>
            <span className="term">{activeTerm?.name || 'First Term'}</span>
          </div>
          <div className="user-profile-mini">
            <div className="notification-bell"><Activity size={18}/></div>
            <div className="divider"></div>
            <span>Administrator</span>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && <DashboardTab key="dashboard" />}
          {activeTab === 'departments' && <DepartmentsTab key="departments" />}
          {activeTab === 'ledger' && <LedgerTab key="ledger" />}
          {activeTab === 'transactions' && <div className="tab-placeholder">Transactions History Component Coming Soon...</div>}
          {activeTab === 'settings' && <div className="tab-placeholder">Revenue Categories Manager Coming Soon...</div>}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default AdminFinance;
