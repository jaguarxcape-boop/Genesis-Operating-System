import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, User, Hash, RefreshCw, DollarSign, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiGet, apiRequest } from '../../../../api/auth/client';

export default function StudentFinanceDrawer({
  isOpen, onClose, student, activeSession, cashierEnabled, onPaymentRecorded, canRecordPayment = true,
}) {
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('charges');

  // Payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [payReference, setPayReference] = useState('');
  const [payAllocations, setPayAllocations] = useState({});
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState(null);
  const [paySuccess, setPaySuccess] = useState(null);

  const fetchLedger = useCallback(async () => {
    if (!student || !student.admission_number) return;
    setLoading(true); setError(null);
    try {
      const res = await apiGet(`/finance/ledgers/${encodeURIComponent(student.admission_number)}/statement/`);
      setLedger(res);
    } catch (err) { setError(err.message || 'Failed'); }
    finally { setLoading(false); }
  }, [student]);

  useEffect(() => {
    if (isOpen && student?.admission_number) { fetchLedger(); setTab('charges'); }
  }, [isOpen, student, fetchLedger]);

  if (!student) return null;
  const fmt = (v) => new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS' }).format(parseFloat(v || 0));
  const summary = ledger?.summary || {};
  const charges = (ledger?.charges || []).filter(c => c.status === 'PENDING' || c.status === 'PARTIALLY_PAID');
  const payments = ledger?.payments || [];
const shiftBlocked = cashierEnabled && !activeSession;
  const methodLabel = (m) => ({ CASH:'Cash',MOBILE_MONEY:'Mobile Money',BANK_TRANSFER:'Bank Transfer',BANK_DRAFT:'Bank Draft',CHEQUE:'Cheque',ONLINE:'Online' }[m] || m);

  // Auto-allocate payment to charges (oldest-first, up to entered amount)
  const handleAmountChange = (val) => {
    setPayAmount(val); setPaySuccess(null);
    const num = parseFloat(val) || 0; const newAllocs = {}; let remaining = num;
    for (const c of charges) {
      const bal = parseFloat(c.balance || c.amount || 0) - parseFloat(c.paid_amount || 0);
      if (remaining <= 0 || bal <= 0) break;
      const alloc = Math.min(bal, remaining); newAllocs[c.id] = alloc; remaining -= alloc;
    }
    setPayAllocations(newAllocs);
  };

  const toggleAlloc = (chargeId, balance) => {
    setPaySuccess(null);
    setPayAllocations(prev => { const n = {...prev}; n[chargeId] ? delete n[chargeId] : n[chargeId] = balance; return n; });
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault(); setPayError(null); setPaySuccess(null);
    const amount = parseFloat(payAmount) || 0;
    if (amount <= 0) { setPayError('Enter a valid amount.'); return; }
    const entries = Object.entries(payAllocations).filter(([,v]) => parseFloat(v) > 0);
    if (entries.length === 0) { setPayError('Select at least one charge to allocate.'); return; }
    const allocTotal = entries.reduce((s,[,v]) => s + parseFloat(v), 0);
    if (Math.abs(allocTotal - amount) > 0.01) { setPayError('Checked amounts must equal payment amount.'); return; }
    setPaying(true);
    try {
      const body = { student_id: student.student_id || student.id, amount, payment_method: payMethod, payment_reference: payReference, notes: '',
        allocations: entries.map(([chargeId, amt]) => ({ charge_id: chargeId, amount: parseFloat(amt) })) };
      const res = await apiRequest('/finance/record-payment/', { method: 'POST', body: JSON.stringify(body) });
      if (res && !res.error) { setPaySuccess(res); setPayAmount(''); setPayReference(''); setPayAllocations({}); fetchLedger(); if (onPaymentRecorded) onPaymentRecorded(); }
      else { setPayError(res?.error || 'Payment failed.'); }
    } catch (err) { setPayError(err.message || 'Network error.'); }
    finally { setPaying(false); }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose}
            style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }} />
          <motion.div
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 220 }}
            style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(560px, 100vw)', zIndex: 201, background: '#0f172a', borderLeft: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', boxShadow: '-10px 0 40px rgba(0,0,0,0.5)' }}
          >
            {/* HEADER */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(6,182,212,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#06b6d4' }}><User size={20} /></div>
                <div>
                  <h2 style={{ color: '#fff', fontSize: '1rem', fontWeight: 700, margin: 0 }}>{student.student_name || student.user_full_name || 'Student'}</h2>
                  <p style={{ color: '#64748b', fontSize: '0.75rem', margin: '2px 0 0 0' }}><Hash size={12} /> {student.admission_number}{student.form_name ? ` · ${student.form_name}` : ''}</p>
                </div>
              </div>
              <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.06)', border: 'none', color: '#94a3b8', borderRadius: 8, width: 36, height: 36, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={18} /></button>
            </div>
            {/* BODY */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
              {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}><RefreshCw size={24} className="spin-animation" style={{ color: '#64748b' }} /></div>
              ) : error ? (
                <div style={{ padding: 16, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 10, color: '#fca5a5', fontSize: '0.8125rem' }}>{error}</div>
              ) : ledger ? (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
                    {[{ label: 'Outstanding', value: fmt(summary.total_outstanding || summary.outstanding_balance || student.outstanding_balance) }, { label: 'Credit', value: fmt(summary.credit_balance || 0) }].map((s, i) => (
                      <div key={i} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: 10, padding: 12 }}>
                        <div style={{ color: '#64748b', fontSize: '0.6875rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>{s.label}</div>
                        <div style={{ color: '#fff', fontSize: '1rem', fontWeight: 700 }}>{s.value}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', marginBottom: 16 }}>
                    {['charges', 'history'].map(t => (
                      <button key={t} onClick={() => setTab(t)}
                        style={{ padding: '8px 16px', background: 'none', border: 'none', color: tab === t ? '#06b6d4' : '#64748b', fontWeight: tab === t ? 600 : 400, fontSize: '0.8125rem', borderBottom: tab === t ? '2px solid #06b6d4' : '2px solid transparent', cursor: 'pointer', textTransform: 'capitalize' }}>
                        {t === 'charges' ? 'Charges' : 'History'}
                      </button>
                    ))}
                  </div>
                  {tab === 'charges' && charges.length === 0 && (
                    <div style={{ color: '#64748b', textAlign: 'center', padding: '2rem 0', fontSize: '0.8125rem' }}>No outstanding charges.</div>
                  )}
                  {tab === 'charges' && charges.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
                      {charges.map(c => {
                        const balance = parseFloat(c.balance || c.amount || 0) - parseFloat(c.paid_amount || 0);
                        const checked = !!payAllocations[c.id];
                        return (
                          <div key={c.id} onClick={() => canRecordPayment && toggleAlloc(c.id, balance)}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 8, cursor: canRecordPayment ? 'pointer' : 'default',
                              background: checked ? 'rgba(6,182,212,0.08)' : 'rgba(255,255,255,0.02)',
                              border: `1px solid ${checked ? 'rgba(6,182,212,0.25)' : 'rgba(255,255,255,0.05)'}` }}>
                            <div style={{ flex: 1 }}>
                              <div style={{ color: '#e2e8f0', fontSize: '0.8125rem', fontWeight: 500 }}>{c.fee_category_name || c.fee_category || 'Charge'}</div>
                              <div style={{ color: '#64748b', fontSize: '0.6875rem', marginTop: 2 }}>{fmt(c.amount)} · Paid {fmt(c.paid_amount)} · Balance {fmt(balance)}</div>
                            </div>
                            {canRecordPayment && (
                              <div style={{ width: 20, height: 20, borderRadius: 4, flexShrink: 0, marginLeft: 12,
                                border: `2px solid ${checked ? '#06b6d4' : 'rgba(255,255,255,0.2)'}`,
                                background: checked ? '#06b6d4' : 'transparent',
                                display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                {checked && <span style={{ color: '#000', fontSize: 12, fontWeight: 700 }}>✓</span>}
                              </div>
                            )}
                          </div>);
                      })}
                    </div>
                  )}
                  {tab === 'charges' && canRecordPayment && (
                    <form onSubmit={handleRecordPayment} style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 16, marginTop: 4 }}>
                      <h4 style={{ color: '#cbd5e1', fontSize: '0.8125rem', fontWeight: 600, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Record Payment</h4>
                      {paySuccess && <div style={{ padding: 12, background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: 8, color: '#4ade80', fontSize: '0.8125rem', marginBottom: 12 }}>
                        <CheckCircle2 size={14} style={{ display: 'inline', marginRight: 6 }} />Payment of {fmt(paySuccess.amount || payAmount)} recorded. Receipt: {paySuccess.receipt_number || '—'}
                      </div>}
                      {payError && <div style={{ padding: 12, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, color: '#fca5a5', fontSize: '0.8125rem', marginBottom: 12 }}>{payError}</div>}
                      {shiftBlocked && <div style={{ padding: 10, background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.15)', borderRadius: 8, color: '#fcd34d', fontSize: '0.75rem', marginBottom: 12 }}>
                        <AlertTriangle size={12} style={{ display: 'inline', marginRight: 4 }} />Open a cashier shift to record payments.
                      </div>}
                      <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                        <div style={{ flex: 1 }}>
                          <label style={{ color: '#94a3b8', fontSize: '0.6875rem', display: 'block', marginBottom: 4 }}>Amount (GH₵)</label>
                          <input type="number" min="0" step="0.01" value={payAmount} onChange={e => handleAmountChange(e.target.value)} placeholder="0.00" disabled={paying || shiftBlocked} required
                            style={{ width: '100%', padding: '10px 12px', boxSizing: 'border-box', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#fff', fontSize: '0.9375rem', outline: 'none' }} />
                        </div>
                        <div style={{ flex: 1 }}>
                          <label style={{ color: '#94a3b8', fontSize: '0.6875rem', display: 'block', marginBottom: 4 }}>Method</label>
                          <select value={payMethod} onChange={e => setPayMethod(e.target.value)} disabled={paying || shiftBlocked}
                            style={{ width: '100%', padding: '10px 12px', boxSizing: 'border-box', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#fff', fontSize: '0.875rem', outline: 'none' }}>
                            {['CASH','MOBILE_MONEY','BANK_TRANSFER','BANK_DRAFT','CHEQUE','ONLINE'].map(m => <option key={m} value={m} style={{background:'#1e293b'}}>{methodLabel(m)}</option>)}
                          </select>
                        </div>
                      </div>
                      <div style={{ marginBottom: 14 }}>
                        <label style={{ color: '#94a3b8', fontSize: '0.6875rem', display: 'block', marginBottom: 4 }}>Reference (optional)</label>
                        <input type="text" value={payReference} onChange={e => setPayReference(e.target.value)} placeholder="e.g. Momo transaction ID" disabled={paying || shiftBlocked}
                          style={{ width: '100%', padding: '10px 12px', boxSizing: 'border-box', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, color: '#fff', fontSize: '0.8125rem', outline: 'none' }} />
                      </div>
                      <button type="submit" disabled={paying || shiftBlocked || payAmount === ''}
                        style={{ width: '100%', padding: 12, border: 'none', borderRadius: 10, fontWeight: 700, fontSize: '0.875rem', cursor: shiftBlocked ? 'not-allowed' : 'pointer',
                          background: shiftBlocked ? 'rgba(100,116,139,0.3)' : '#22c55e', color: shiftBlocked ? '#94a3b8' : '#000' }}>
                        {paying ? <><RefreshCw size={16} className="spin-animation" /> Processing...</> : shiftBlocked ? '🔒 Open a shift first' : <><DollarSign size={16} /> Record Payment</>}
                      </button>
                    </form>
                  )}
                  {tab === 'history' && payments.length === 0 && (
                    <div style={{ color: '#64748b', textAlign: 'center', padding: '2rem 0', fontSize: '0.8125rem' }}>No payment history.</div>
                  )}
                  {tab === 'history' && payments.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {payments.map((p, i) => (
                        <div key={p.id || i} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)', borderRadius: 8 }}>
                          <div><div style={{ color: '#e2e8f0', fontSize: '0.8125rem', fontWeight: 500 }}>{fmt(p.amount)}</div><div style={{ color: '#64748b', fontSize: '0.6875rem', marginTop: 2 }}>{p.payment_method} · {p.receipt_number || '—'}</div></div>
                          <div style={{ color: '#94a3b8', fontSize: '0.6875rem' }}>{new Date(p.payment_date || p.created_at).toLocaleDateString()}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : null}
            </div>
            <style>{`@keyframes spin {from{transform:rotate(0deg)}to{transform:rotate(360deg)}}.spin-animation{animation:spin 1s linear infinite}`}</style>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}