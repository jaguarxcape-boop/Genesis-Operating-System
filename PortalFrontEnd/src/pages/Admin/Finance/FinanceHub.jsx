import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, X, DollarSign, Users, Wallet, Receipt, Loader2,
  AlertTriangle, CheckCircle2, RefreshCw, Settings, Globe,
} from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import useCashierStore from '../../../store/cashierStore';
import { API_BASE_URL } from '../../../api/config';
import { useTitle } from '../../../hooks/useTitle';
import StudentFinanceDrawer from './components/StudentFinanceDrawer';
import '../AdminFinance.css';

export default function FinanceHub() {
  useTitle('Finance Hub');
  const navigate = useNavigate();
  const { accessToken } = useAuthStore();
  const { activeSession, fetchActiveSession, openSession } = useCashierStore();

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

  const [cashierEnabled, setCashierEnabled] = useState(false);
  const [shiftLoading, setShiftLoading] = useState(false);
  const [showShiftForm, setShowShiftForm] = useState(false);
  const [openingFloat, setOpeningFloat] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const authHeaders = () => ({ Authorization: `Bearer ${accessToken}` });

  const fetchMetrics = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const [pRes, dRes, sRes] = await Promise.all([
        fetch(`${API_BASE_URL}/finance/payments/?payment_date=${today}&limit=1`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/finance/student-profiles/?outstanding_balance__gt=0&limit=1`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/finance/settings/`, { headers: authHeaders() }),
      ]);
      let tc = 0, tt = 0, ad = 0, to = 0, en = false;
      if (pRes.ok) { const d = await pRes.json(); const l = d.results || d || []; tc = l.reduce((s, p) => s + parseFloat(p.amount || 0), 0); tt = l.length; }
      if (dRes.ok) { const d = await dRes.json(); const l = d.results || d || []; ad = l.length; to = l.reduce((s, s2) => s + parseFloat(s2.outstanding_balance || 0), 0); }
      if (sRes.ok) { const d = await sRes.json(); en = d?.cashier?.enabled ?? false; }
      setMetrics({ todayCollections: tc, transactionsToday: tt, activeDebtors: ad, totalOutstanding: to });
      setCashierEnabled(en);
    } catch {} finally { setMetricsLoading(false); }
  }, []);

  const fetchRecentPayments = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/finance/payments/?limit=20`, { headers: authHeaders() });
      if (res.ok) { const d = await res.json(); setRecentPayments(d.results || d || []); }
    } catch {} finally { setPaymentsLoading(false); }
  }, []);

  useEffect(() => { fetchMetrics(); fetchRecentPayments(); fetchActiveSession(); }, []);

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
        const res = await fetch(`${API_BASE_URL}/finance/student-profiles/?search=${encodeURIComponent(v)}&limit=8`, { headers: authHeaders() });
        if (res.ok) { const d = await res.json(); setResults(d.results || d || []); }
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

const actionCards = [
    { title: 'Collect Payment', desc: 'Search a student and record a payment.', icon: DollarSign, onClick: () => searchRef.current?.querySelector('input')?.focus() },
    { title: 'Review Ledgers', desc: 'View all student finance accounts.', icon: Users, onClick: () => navigate('/admin/finance/student-finance') },
    { title: 'Cashier Shift', desc: activeSession ? 'Shift is active.' : 'Open or manage cashier session.', icon: Wallet, onClick: () => navigate('/finance/cashier') },
    { title: 'Bill a Cohort', desc: 'Create charges for a class or group.', icon: Receipt, onClick: () => navigate('/admin/finance/fee-structures') },
  ];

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
      {cashierEnabled && activeSession && (
        <div className="finance-shift-banner active">
          <CheckCircle2 size={18} /> <span>Shift #{activeSession.session_number} is active.</span>
        </div>
)}
<div className="finance-hub-header">
        <h1>Finance Hub</h1>
        <button type="button" onClick={() => navigate('/admin/finance/settings')}><Settings size={20} /></button>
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
        {[
          { l: 'Today\'s Collections', v: fmt(metrics.todayCollections), c: '#22c55e' },
          { l: 'Transactions Today', v: metrics.transactionsToday, c: '#00d2ff' },
          { l: 'Active Debtors', v: metrics.activeDebtors, c: '#eab308' },
          { l: 'Total Outstanding', v: fmt(metrics.totalOutstanding), c: '#ef4444' },
        ].map((m) => (
          <div key={m.l} className="finance-metric-card">
            <div className="metric-value" style={{ color: m.c }}>{metricsLoading ? <Loader2 size={20} className="spin-animation" /> : m.v}</div>
            <div className="metric-label">{m.l}</div>
          </div>
        ))}
      </div>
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
      <StudentFinanceDrawer isOpen={drawerOpen} onClose={() => { setDrawerOpen(false); setSelectedStudent(null); }}
        student={selectedStudent} activeSession={activeSession} cashierEnabled={cashierEnabled}
        onPaymentRecorded={() => { fetchMetrics(); fetchRecentPayments(); }} />
    </div>
  );
}
      