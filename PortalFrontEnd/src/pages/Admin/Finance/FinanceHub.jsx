import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, X, DollarSign, Users, Wallet, Receipt, Loader2,
  AlertTriangle, CheckCircle2, RefreshCw, Settings, Globe,
  Layers, FileSpreadsheet, FileText,
} from 'lucide-react';
import useCashierStore from '../../../store/cashierStore';
import { useAuth } from '../../../hooks/useAuth';
import { apiGet } from '../../../api/auth/client';
import { useTitle } from '../../../hooks/useTitle';
import StudentFinanceDrawer from './components/StudentFinanceDrawer';
import '../AdminFinance.css';
import './FinanceHub.css';

export default function FinanceHub() {
  useTitle('Finance Hub');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeSession, fetchActiveSession, openSession } = useCashierStore();

  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const userPerms = user?.permissions || [];
  const hasPerm = (p) => isSuperOrAdmin || userPerms.includes(p);

  const canCashier = hasPerm('finance.manage_collections') || hasPerm('finance.open_cash_session');
  const canViewStudentAccounts = hasPerm('finance.view_student_accounts');
  const canManageStudentAccounts = hasPerm('finance.manage_student_accounts');
  const canManageBilling = hasPerm('finance.manage_billing');
  const canManageSettings = hasPerm('finance.manage_finance_settings') || hasPerm('accounts.manage_school_settings');

  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef(null);
  const debounceRef = useRef(null);

  const [metrics, setMetrics] = useState({ todayCollections: 0, transactionsToday: 0, activeDebtors: 0, totalOutstanding: 0 });
  const [metricsLoading, setMetricsLoading] = useState(true);
  const [recentPayments, setRecentPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);

  // Billing-specific metrics state
  const [billingMetrics, setBillingMetrics] = useState({ feeStructures: 0, feeCategories: 0, studentsBilled: 0, totalBilled: 0 });
  const [recentCharges, setRecentCharges] = useState([]);

  const [cashierEnabled, setCashierEnabled] = useState(false);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const shiftBlocked = canCashier && cashierEnabled && !activeSession;

  const showCollectionMetrics = canCashier || canManageStudentAccounts || isSuperOrAdmin;
  const showBillingMetrics = canManageBilling && !canCashier && !canManageStudentAccounts && !isSuperOrAdmin;

  const fetchMetrics = useCallback(async () => {
    try {
      if (showBillingMetrics) {
        // Billing officer: fetch billing-specific metrics
        const [structures, categories, charges] = await Promise.all([
          apiGet('/finance/fee-structures/?limit=1'),
          apiGet('/finance/fee-categories/?limit=1'),
          apiGet('/finance/student-charges/?limit=1'),
        ]);
        const structureList = structures.results || structures || [];
        const categoryList = categories.results || categories || [];
        const chargeList = charges.results || charges || [];
        setBillingMetrics({
          feeStructures: structures.count ?? structureList.length,
          feeCategories: categories.count ?? categoryList.length,
          studentsBilled: charges.count ?? chargeList.length,
          totalBilled: chargeList.reduce((s, c) => s + parseFloat(c.amount || 0), 0),
        });
      } else {
        // Cashier / accountant / admin: fetch collection metrics
        const today = new Date().toISOString().split('T')[0];
        const [payments, profiles, settings] = await Promise.all([
          apiGet(`/finance/payments/?payment_date=${today}&limit=1`),
          apiGet('/finance/student-profiles/?outstanding_balance__gt=0&limit=1'),
          apiGet('/finance/settings/'),
        ]);
        let tc = 0, tt = 0, ad = 0, to = 0, en = false;
        const paymentList = payments.results || payments || [];
        const profileList = profiles.results || profiles || [];
        tc = paymentList.reduce((s, p) => s + parseFloat(p.amount || 0), 0);
        tt = paymentList.length;
        ad = profileList.length;
        to = profileList.reduce((s, profile) => s + parseFloat(profile.outstanding_balance || 0), 0);
        en = settings?.cashier?.enabled ?? false;
        setMetrics({ todayCollections: tc, transactionsToday: tt, activeDebtors: ad, totalOutstanding: to });
        setCashierEnabled(en);
      }
    } catch {
      setMetrics({ todayCollections: 0, transactionsToday: 0, activeDebtors: 0, totalOutstanding: 0 });
      setBillingMetrics({ feeStructures: 0, feeCategories: 0, studentsBilled: 0, totalBilled: 0 });
    } finally { setMetricsLoading(false); }
  }, [showBillingMetrics]);

  const fetchRecentPayments = useCallback(async () => {
    try {
      if (showBillingMetrics) {
        // Billing officer: fetch recent charges instead of payments
        const charges = await apiGet('/finance/student-charges/?limit=10&ordering=-created_at');
        setRecentCharges(charges.results || charges || []);
      } else if (showCollectionMetrics) {
        const payments = await apiGet('/finance/payments/?limit=20');
        setRecentPayments(payments.results || payments || []);
      }
    } catch {
      setRecentPayments([]);
      setRecentCharges([]);
    } finally { setPaymentsLoading(false); }
  }, [showBillingMetrics, showCollectionMetrics]);

  useEffect(() => { fetchMetrics(); fetchRecentPayments(); fetchActiveSession(); }, [fetchActiveSession, fetchMetrics, fetchRecentPayments]);

  useEffect(() => {
    const h = (e) => { if (searchRef.current && !searchRef.current.contains(e.target)) setShowResults(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
const handleSearch = (v) => {
    setSearch(v); setShowResults(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!v.trim()) { setResults([]); return; }
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const profiles = await apiGet(`/finance/student-profiles/?search=${encodeURIComponent(v)}&limit=8`);
        setResults(profiles.results || profiles || []);
      } catch { setResults([]); } finally { setSearching(false); }
    }, 300);
  };

  const openStudent = (s) => { setSelectedStudent(s); setDrawerOpen(true); setShowResults(false); setSearch(''); };

  const fmt = (v) => new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(parseFloat(v || 0));

  const methodIcon = (m) => {
    const map = {
      CASH: DollarSign, MOBILE_MONEY: Wallet, BANK_TRANSFER: RefreshCw, BANK_DRAFT: Receipt, CHEQUE: Receipt, ONLINE: Globe,
    };
    return map[m] || DollarSign;
  };

  const methodColor = (m) => {
    const map = {
      CASH: '#22c55e', MOBILE_MONEY: '#eab308', BANK_TRANSFER: '#a855f7', BANK_DRAFT: '#a855f7', CHEQUE: '#a855f7', ONLINE: '#06b6d4',
    };
    return map[m] || '#94a3b8';
  };

  const handleOpenShift = async (e) => {
    e.preventDefault(); setShiftLoading(true);
    try {
      await openSession(parseFloat(openingFloat) || 0);
      setShowShiftForm(false); setOpeningFloat('');
    } catch (err) {
      alert(err?.response?.data?.error || err.message || 'Failed to open shift');
    } finally { setShiftLoading(false); }
  };

  const actionCards = [];
  if (canCashier) {
    actionCards.push({ title: 'Collect Payment', desc: 'Search a student and record a payment.', icon: DollarSign, onClick: () => searchRef.current?.querySelector('input')?.focus() });
    actionCards.push({ title: 'Cashier Shift', desc: activeSession ? 'Shift is active.' : 'Open or manage cashier session.', icon: Wallet, onClick: () => navigate('/admin/finance/cashier') });
    actionCards.push({ title: 'Shift History', desc: 'Review closed shifts and past reconciliations.', icon: RefreshCw, onClick: () => navigate('/admin/finance/cashier?tab=history') });
  }
  if (canManageStudentAccounts || canViewStudentAccounts) {
    actionCards.push({ title: 'Review Ledgers', desc: 'View all student finance accounts & ledgers.', icon: Users, onClick: () => navigate('/admin/finance/student-finance') });
  }
  if (canManageStudentAccounts) {
    actionCards.push({ title: 'Fee Adjustments', desc: 'Manage scholarships, discounts, and waivers.', icon: Receipt, onClick: () => navigate('/admin/finance/adjustments') });
    actionCards.push({ title: 'Debtors Tracking', desc: 'Audit student balances and fee defaulters.', icon: AlertTriangle, onClick: () => navigate('/admin/finance/student-finance?status=ARREARS') });
  }
  if (canManageBilling) {
    actionCards.push({ title: 'Bill a Cohort', desc: 'Create charges for a class or group.', icon: FileSpreadsheet, onClick: () => navigate('/admin/finance/fee-structures') });
    actionCards.push({ title: 'Fee Categories', desc: 'Manage standard fee types & buckets.', icon: Layers, onClick: () => navigate('/admin/finance/fee-categories') });
    actionCards.push({ title: 'Student Charges', desc: 'Review student billing obligations.', icon: FileText, onClick: () => navigate('/admin/finance/charges') });
  }

  return (
    <div className="finance-hub">
      {shiftBlocked && (
        <div className="finance-shift-banner">
          <AlertTriangle size={18} /> <span>No open cashier shift — payments may be blocked.</span>
          {!showShiftForm && <button type="button" onClick={() => setShowShiftForm(true)}>Start Shift</button>}
          {showShiftForm && (
            <form onSubmit={handleOpenShift}>
              <input type="number" min="0" step="0.01" placeholder="Opening float" value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)} required />
              <button type="submit" disabled={shiftLoading}>{shiftLoading ? <Loader2 size={14} className="spin-animation" /> : 'Start'}</button>
              <button type="button" onClick={() => setShowShiftForm(false)}>Cancel</button>
            </form>
          )}
        </div>
      )}
      {cashierEnabled && activeSession && canCashier && (
        <div className="finance-shift-banner active">
          <CheckCircle2 size={18} /> <span>Shift #{activeSession.session_number} is active.</span>
        </div>
      )}
      <div className="finance-hub-header">
        <h1>Finance Hub</h1>
        {canManageSettings && (
          <button type="button" onClick={() => navigate('/admin/finance/settings')}><Settings size={20} /></button>
        )}
      </div>
      <div className="finance-search-wrapper" ref={searchRef}>
        <div className="finance-search-bar">
          <Search size={20} />
          <input type="text" value={search} placeholder="Search students by name or admission number..."
            onChange={(e) => handleSearch(e.target.value)} />
          {searching && <Loader2 size={18} className="spin-animation" />}
          {search && !searching && <button type="button" onClick={() => { setSearch(''); setResults([]); }}><X size={18} /></button>}
        </div>
        {showResults && results.length > 0 && (
          <div className="finance-search-results">
            {results.map((s) => (
              <div key={s.id || s.admission_number} className="finance-search-result-item" onClick={() => openStudent(s)}>
                <div className="result-name">{s.user?.full_name || s.full_name || s.name || 'Unknown'}</div>
                <div className="result-meta"><span>{s.admission_number || s.student_id}</span><span>·</span><span>{s.form || s.class_name || '—'}</span></div>
                <div className="result-balance" style={{ color: s.outstanding_balance > 0 ? '#ef4444' : '#22c55e' }}>{fmt(s.outstanding_balance || 0)}</div>
              </div>
            ))}
          </div>
        )}
        {showResults && search.length >= 2 && results.length === 0 && !searching && (
          <div className="finance-search-results"><div className="finance-search-empty">No students found.</div></div>
        )}
      </div>
      <div className="finance-action-cards">
        {actionCards.map((c) => {
          const I = c.icon;
          return (
            <button key={c.title} type="button" className="finance-action-card" onClick={c.onClick}>
              <div className="action-card-icon" style={{ backgroundColor: 'rgba(0,210,255,0.1)', color: '#00d2ff' }}><I size={22} /></div>
              <div className="action-card-text"><h3>{c.title}</h3><p>{c.desc}</p></div>
            </button>
          );
        })}
      </div>
      <div className="finance-metrics-strip">
        {showBillingMetrics ? (
          [
            { l: 'Fee Structures', v: billingMetrics.feeStructures, c: '#00d2ff' },
            { l: 'Fee Categories', v: billingMetrics.feeCategories, c: '#22c55e' },
            { l: 'Students Billed', v: billingMetrics.studentsBilled, c: '#a855f7' },
            { l: 'Total Billed', v: fmt(billingMetrics.totalBilled), c: '#eab308' },
          ].map((m) => (
            <div key={m.l} className="finance-metric-card">
              <div className="metric-value" style={{ color: m.c }}>{metricsLoading ? <Loader2 size={20} className="spin-animation" /> : m.v}</div>
              <div className="metric-label">{m.l}</div>
            </div>
          ))
        ) : (
          [
            { l: 'Today\'s Collections', v: fmt(metrics.todayCollections), c: '#22c55e' },
            { l: 'Transactions Today', v: metrics.transactionsToday, c: '#00d2ff' },
            { l: 'Active Debtors', v: metrics.activeDebtors, c: '#eab308' },
            { l: 'Total Outstanding', v: fmt(metrics.totalOutstanding), c: '#ef4444' },
          ].map((m) => (
            <div key={m.l} className="finance-metric-card">
              <div className="metric-value" style={{ color: m.c }}>{metricsLoading ? <Loader2 size={20} className="spin-animation" /> : m.v}</div>
              <div className="metric-label">{m.l}</div>
            </div>
          ))
        )}
      </div>
      {showBillingMetrics ? (
        <div className="finance-recent-payments">
          <h3>Recent Student Charges</h3>
          {paymentsLoading ? (
            <div className="finance-loading"><Loader2 size={24} className="spin-animation" /></div>
          ) : recentCharges.length === 0 ? (
            <div className="finance-empty">No student charges generated yet.</div>
          ) : (
            <div className="finance-payments-table">
              {recentCharges.slice(0, 10).map((c) => (
                <div key={c.id} className="finance-payment-row" onClick={() => { if (c.student_profile) openStudent(c.student_profile); }}>
                  <div className="payment-name">{c.student_name || c.student_profile?.user?.full_name || 'Unknown'}</div>
                  <div className="payment-method" style={{ color: '#00d2ff' }}><Receipt size={14} /> {c.fee_category_name || c.fee_category?.name || 'Charge'}</div>
                  <div className="payment-amount">{fmt(c.amount)}</div>
                  <div className="payment-receipt">{c.status || 'PENDING'}</div>
                  <div className="payment-date">{c.charge_date || c.created_at?.split('T')[0] || '—'}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : showCollectionMetrics ? (
        <div className="finance-recent-payments">
          <h3>Recent Payments</h3>
          {paymentsLoading ? (
            <div className="finance-loading"><Loader2 size={24} className="spin-animation" /></div>
          ) : recentPayments.length === 0 ? (
            <div className="finance-empty">No payments recorded yet.</div>
          ) : (
            <div className="finance-payments-table">
              {recentPayments.slice(0, 10).map((p) => {
                const I = methodIcon(p.payment_method);
                const co = methodColor(p.payment_method);
                return (
                  <div key={p.id} className="finance-payment-row" onClick={() => { if (p.student_profile) openStudent(p.student_profile); }}>
                    <div className="payment-name">{p.student_name || p.student_profile?.user?.full_name || 'Unknown'}</div>
                    <div className="payment-method" style={{ color: co }}><I size={14} /> {p.payment_method_display || p.payment_method}</div>
                    <div className="payment-amount">{fmt(p.amount)}</div>
                    <div className="payment-receipt">{p.receipt_number || '—'}</div>
                    <div className="payment-date">{p.payment_date || p.created_at?.split('T')[0] || '—'}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
      <StudentFinanceDrawer isOpen={drawerOpen} onClose={() => { setDrawerOpen(false); setSelectedStudent(null); }}
        student={selectedStudent} activeSession={activeSession} cashierEnabled={cashierEnabled}
        canRecordPayment={canCashier}
        onPaymentRecorded={() => { fetchMetrics(); fetchRecentPayments(); }} />
    </div>
  );
}
      