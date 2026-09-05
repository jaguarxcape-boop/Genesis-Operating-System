import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../../../api/config';
import { CheckCircle2, AlertCircle, Printer, Loader2, X } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider';
import { PATHS } from '../../../routes/paths';
import GlassCard from '../../../components/Common/GlassCard';
import PremiumButton from '../../../components/Common/PremiumButton';
import PrintableStatementOfAccount from '../../Admin/Finance/PrintableStatementOfAccount';
import PrintableReceipt from '../../Admin/Finance/PrintableReceipt';
import '../../../css/neu.css';
import './WardFinanceDashboard.css';

export default function WardFinanceDashboard() {
  const { accessToken } = useAuthStore();
  const [activeTab, setActiveTab] = useState('fees');
  
  const [ledgerData, setLedgerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCharges, setSelectedCharges] = useState([]);
  const [initLoading, setInitLoading] = useState(false);
  const [error, setError] = useState(null);
  const [paymentError, setPaymentError] = useState(null);
  const [customAmount, setCustomAmount] = useState('');

  const { notify } = usePremiumNotification();

  // ── System ⇄ user communication during the payment lifecycle ──────────────
  const [verifying, setVerifying] = useState(false);        // overlay shown while the gateway is being confirmed
  const [paymentResult, setPaymentResult] = useState(null); // final success / not-confirmed / webhook-pending modal
  const [gatewayNotice, setGatewayNotice] = useState(null); // inline "secure window opened" guidance
  const [pendingReference, setPendingReference] = useState(null);
  const verifyingRef = useRef(false);

  const setVerifyingState = (value) => {
    verifyingRef.current = value;
    setVerifying(value);
  };
  
  const [printMode, setPrintMode] = useState('statement');
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  useEffect(() => {
    fetchData();
    // Dynamically load Paystack Inline SDK
    if (!window.PaystackPop) {
      const script = document.createElement('script');
      script.src = "https://js.paystack.co/v1/inline.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  const fetchData = async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      const res = await fetch(`${API_BASE_URL}/finance/my-ledger/`, { 
        headers: { 'Authorization': `Bearer ${accessToken}` } 
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load ledger data.");
      setLedgerData(data);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  const handlePrintStatement = () => {
    setPrintMode('statement');
    setTimeout(() => window.print(), 500);
  };

  const handlePrintReceipt = (entry) => {
    setSelectedReceipt(entry);
    setPrintMode('receipt');
    setTimeout(() => window.print(), 500);
  };

  if (loading) {
    return <div className="p-12 text-center text-slate-400">Loading your financial records...</div>;
  }

  if (error) {
    return (
      <div className="p-12 text-center">
        <AlertCircle size={48} className="mx-auto text-red-500 mb-4 opacity-80" />
        <h2 className="text-xl font-bold text-red-400">Error Loading Finance Data</h2>
        <p className="text-slate-400 mt-2">{error}</p>
      </div>
    );
  }

  const outstandingCharges = ledgerData?.outstanding_charges || [];
  const ledger = ledgerData?.ledger || [];
  const summary = ledgerData?.summary || {};
  const studentInfo = ledgerData?.student_info || {};

  const totalOutstanding = summary.current_outstanding || 0;

  const selectedAmount = selectedCharges.reduce((sum, id) => {
    const c = outstandingCharges.find(ch => ch.id === id);
    return sum + (c ? parseFloat(c.amount_due) : 0);
  }, 0);

  const handleSelectCharge = (id) => {
    setSelectedCharges(prev => 
      prev.includes(id) ? prev.filter(cId => cId !== id) : [...prev, id]
    );
  };

  const handlePay = async () => {
    if (selectedCharges.length === 0) return;
    setPaymentError(null);
    setGatewayNotice(null);
    setPaymentResult(null);
    
    const payAmount = customAmount ? parseFloat(customAmount) : selectedAmount;
    if (payAmount <= 0 || payAmount > selectedAmount) {
      setPaymentError(`Please enter an amount between GH₵ 0.01 and GH₵ ${selectedAmount.toFixed(2)}`);
      setInitLoading(false);
      return;
    }
    
    try {
      setInitLoading(true);
      const res = await fetch(`${API_BASE_URL}/finance/online-payments/init/`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          charge_ids: selectedCharges,
          amount: payAmount.toFixed(2)
        })
      });
      
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to initialize payment");
      }
      
      if (data.inline) {
        if (!window.PaystackPop) {
          setPaymentError("Payment gateway is still loading. Please try again in a moment.");
          notify("Payment gateway is still loading. Please try again in a moment.", 'warning');
          setInitLoading(false);
          return;
        }

        // Tell the user what is about to happen so they are never left guessing.
        setPendingReference(data.reference);
        setGatewayNotice({
          type: 'info',
          message: 'A secure payment window has opened. Complete the payment to finish — no charge is applied until you authorise it.'
        });

        const handler = window.PaystackPop.setup({
          key: data.public_key,
          email: data.email,
          amount: data.amount,
          currency: 'GHS',
          ref: data.reference,
          callback: function(response) {
            // The instant the user finishes paying we show progress, so the
            // verification delay never feels like a silent freeze.
            setGatewayNotice(null);
            setVerifyingState(true);
            (async () => {
              try {
                const verifyRes = await fetch(`${API_BASE_URL}/finance/online-payments/verify/`, {
                  method: 'POST',
                  headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                  },
                  body: JSON.stringify({ reference: response.reference })
                });
                const verifyData = await verifyRes.json().catch(() => ({}));

                if (verifyRes.ok && verifyData.transaction_status === 'SUCCESSFUL') {
                  setPaymentResult({
                    type: 'success',
                    title: 'Payment Successful',
                    message: `Your payment of GH₵ ${payAmount.toFixed(2)} was verified and applied to your account.`,
                    reference: response.reference
                  });
                  notify(`Payment of GH₵ ${payAmount.toFixed(2)} was successful. Reference: ${response.reference}`, 'success', 8000);
                } else if (verifyRes.ok && verifyData.transaction_status === 'FAILED') {
                  setPaymentResult({
                    type: 'error',
                    title: 'Payment Not Confirmed',
                    message: 'Your payment provider reported that the transaction was not completed. Nothing was charged to your account.',
                    reference: response.reference
                  });
                } else {
                  setPaymentResult({
                    type: 'pending',
                    title: 'Payment Received — Verifying Shortly',
                    message: (verifyData && verifyData.error) || 'Your payment could not be confirmed instantly. It will be finalised automatically by the background webhook — your balance will update without any further action from you.',
                    reference: response.reference
                  });
                }
              } catch (err) {
                console.error("Verification error:", err);
                setPaymentResult({
                  type: 'pending',
                  title: 'Payment Received — Verifying Shortly',
                  message: 'We could not confirm your payment right now. It will be verified shortly by the background webhook — no further action is needed.',
                  reference: response.reference
                });
              } finally {
                setVerifyingState(false);
              }
              // Refresh silently so the confirmation modal stays front and center.
              await fetchData(false);
              setSelectedCharges([]);
              setPendingReference(null);
              // If the webhook had not landed yet, let the ledger settle naturally.
              setTimeout(() => fetchData(false), 4000);
              setTimeout(() => fetchData(false), 10000);
            })();
          },
          onClose: function() {
            // User closed the popup without authorising the payment.
            setInitLoading(false);
            if (!verifyingRef.current) {
              setGatewayNotice(null);
              notify('Payment window closed — no amount was charged. Your outstanding balance remains unchanged.', 'info');
            }
          }
        });
        // Release the init button; the user is now in the secure window.
        setTimeout(() => setInitLoading(false), 300);
        handler.openIframe();
      } else if (data.checkout_url) {
        setGatewayNotice({ type: 'info', message: 'Redirecting you to the secure checkout page…' });
        window.location.href = data.checkout_url;
      } else {
        setPaymentError("Payment gateway configuration error. Please contact administration.");
      }
    } catch (err) {
      setPaymentError(err.message || "Failed to initialize payment. The payment gateway might not be properly configured.");
    } finally {
      setInitLoading(false);
    }
  };

return (
    <div className="ward-finance neu-container space-y-6">
      
      {/* Hidden Printables injected for printing */}
      {ledgerData && printMode === 'statement' && <PrintableStatementOfAccount ledgerData={ledgerData} />}
      {ledgerData && printMode === 'receipt' && selectedReceipt && <PrintableReceipt receiptData={selectedReceipt} ledgerData={ledgerData} />}

      <div className="admin-header hide-on-print">
        <div className="ward-finance-header">
          <div>
            <p className="admin-subtitle mt-2">Manage fees, view payment history, and download receipts.</p>
          </div>
        </div>
      </div>

      {/* Inline system communication while the secure payment window is open */}
      {gatewayNotice && (
        <div className="payment-gateway-notice hide-on-print" role="status" aria-live="polite">
          <div className={`payment-gateway-notice-icon ${gatewayNotice.type}`}>
            {gatewayNotice.type === 'info' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          </div>
          <div className="payment-gateway-notice-body">
            <span className="payment-gateway-notice-label">Payment Gateway</span>
            <p>{gatewayNotice.message}</p>
          </div>
          <button className="payment-gateway-notice-close" onClick={() => setGatewayNotice(null)} aria-label="Dismiss notice">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Hero Dashboard (Balance Overview) */}
      <div className="hide-on-print ward-finance-hero-container">
        <div className="ward-finance-hero-card">
          <div className="ward-finance-hero-main">
            <span className="ward-finance-hero-label">Outstanding Balance</span>
            <h1 className={`ward-finance-hero-value ${totalOutstanding > 0 ? 'neu-amount-due' : 'neu-amount-paid'}`}>
              GH₵ {totalOutstanding.toFixed(2)}
            </h1>
            <p className="ward-finance-hero-subtext">
              {totalOutstanding > 0 ? 'Action required to clear your balance.' : 'All fees are cleared!'}
            </p>
          </div>
          <div className="ward-finance-hero-secondary">
            <div className="ward-finance-hero-metric">
              <span className="metric-label">Total Billed</span>
              <span className="metric-value">GH₵ {summary.total_charges?.toFixed(2) || '0.00'}</span>
            </div>
            <div className="ward-finance-hero-divider"></div>
            <div className="ward-finance-hero-metric">
              <span className="metric-label">Total Paid</span>
              <span className="metric-value neu-amount-paid">GH₵ {summary.total_payments?.toFixed(2) || '0.00'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs and Actions */}
      <div className="hide-on-print ward-finance-tabs-container">
        <div className="ward-finance-tabs">
          <button
            onClick={() => setActiveTab('fees')}
            className={`ward-finance-tab ${activeTab === 'fees' ? 'neu-tab--active' : ''}`}
          >
            Outstanding Fees
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`ward-finance-tab ${activeTab === 'history' ? 'neu-tab--active' : ''}`}
          >
            Payment History
          </button>
        </div>
        
        {activeTab === 'history' && (
          <PremiumButton variant="outline" onClick={handlePrintStatement} style={{ padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
            <Printer size={16} className="mr-2" /> Statement
          </PremiumButton>
        )}
      </div>

<div className="hide-on-print">
      {activeTab === 'fees' ? (
          <div className="ward-finance-main">
            
            <div className="ward-finance-charges space-y-4">
              <h2 className="admin-title" style={{ fontSize: '1.25rem' }}>Pending Charges</h2>
              
              {outstandingCharges.length === 0 ? (
                <div className="neu-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3.5rem 1.5rem', textAlign: 'center' }}>
                  <CheckCircle2 size={48} className="neu-amount-paid" style={{ marginBottom: '1rem', opacity: 0.85 }} />
                  <p className="neu-amount-paid" style={{ fontSize: '1.15rem', fontWeight: '600', margin: 0 }}>You have no outstanding fees!</p>
                  <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: '0.4rem' }}>All tuition and mandatory charges for this term are settled.</p>
                </div>
              ) : (
                outstandingCharges.map(charge => {
                  const isSel = selectedCharges.includes(charge.id);
                  return (
                    <div
                      key={charge.id} 
                      onClick={() => handleSelectCharge(charge.id)}
                      className={`neu-charge-card ${isSel ? 'is-selected' : ''}`}
                    >
                      <div className={`neu-checkbox ${isSel ? 'is-checked' : ''}`}>
                        {isSel && <CheckCircle2 size={14} />}
                      </div>
                      <div className="ward-finance-charge-body">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <h3 className="neu-charge-title">{charge.fee_category}</h3>
                            <p className="neu-charge-due">Due: {charge.due_date ? new Date(charge.due_date).toLocaleDateString() : 'Immediate'}</p>
                          </div>
                          <div className="ward-finance-charge-amount">
                            <span className="neu-charge-price">GH₵ {parseFloat(charge.amount_due).toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="ward-finance-summary">
              <div className="sticky-side">
                <div className="neu-summary-card">
                  <h2 className="admin-title mb-6" style={{ fontSize: '1.15rem' }}>Payment Summary</h2>
                  
                  <div className="space-y-4 mb-6">
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                      <span>Total Outstanding</span>
                      <span style={{ fontWeight: '600', color: 'var(--color-text-primary)' }}>GH₵ {totalOutstanding.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-muted)', fontSize: '0.875rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', marginBottom: '1rem' }}>
                      <span>Selected to Pay</span>
                      <span className="neu-amount-due" style={{ fontSize: '1.2rem', fontWeight: '800' }}>GH₵ {selectedAmount.toFixed(2)}</span>
                    </div>
                  </div>

                  {ledgerData?.online_payments_enabled ? (
                    <>
                    {/* Sleek Custom Amount Input */}
                    {selectedAmount > 0 && (
                      <div style={{ marginBottom: '1.5rem' }}>
                        <label style={{ display: 'block', color: 'var(--color-text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontWeight: '600' }}>
                          Amount to Pay (Edit if paying partially)
                        </label>
                        <div className="neu-custom-amount-wrap">
                          <span className="neu-custom-amount-prefix">GH₵</span>
                          <input
                            type="number"
                            min="0.01"
                            max={selectedAmount}
                            step="0.01"
                            value={customAmount !== '' ? customAmount : selectedAmount.toFixed(2)}
                            onChange={(e) => setCustomAmount(e.target.value)}
                            className="neu-custom-amount-input"
                          />
                          {parseFloat(customAmount) > selectedAmount && (
                            <p style={{ color: 'var(--color-danger)', fontSize: '0.75rem', margin: '0.5rem 0 0 0' }}>Cannot exceed selected charges total</p>
                          )}
                        </div>
                      </div>
                    )}
    
                    {studentInfo.guardian_email ? (
                      <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--card-bg-success)', border: '1px solid rgba(34, 197, 94, 0.25)', borderRadius: '10px', color: 'var(--color-success)', fontSize: '0.82rem', textAlign: 'center', fontWeight: '500' }}>
                        A detailed school receipt will be emailed to <strong>{studentInfo.guardian_email}</strong>.
                      </div>
                    ) : (
                      <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--card-bg-warning)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '10px', color: 'var(--color-warning)', fontSize: '0.82rem', textAlign: 'center', fontWeight: '500' }}>
                        No parent email on file. You can download your official receipt upon payment completion.
                      </div>
                    )}
    
                    {paymentError && (
                      <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--card-bg-danger)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '10px', color: 'var(--color-danger)', fontSize: '0.82rem', textAlign: 'center', display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center', fontWeight: '500' }}>
                        <AlertCircle size={16} />
                        <span>{paymentError}</span>
                      </div>
                    )}

                    <div className="ward-finance-sticky-cta">
                      <PremiumButton
                        variant="primary"
                        onClick={handlePay}
                        disabled={(customAmount !== '' ? (parseFloat(customAmount) <= 0 || parseFloat(customAmount) > selectedAmount) : selectedAmount <= 0) || initLoading}
                        style={{ width: '100%', justifyContent: 'center', padding: '0.85rem', fontSize: '1rem', borderRadius: '12px' }}
                      >
                        {initLoading ? (
                          <span className="inline-flex items-center gap-2">
                            <Loader2 size={18} className="spin-animation" /> Contacting gateway…
                          </span>
                        ) : selectedAmount === 0 ? (
                          <>Select fees to pay</>
                        ) : (
                          <>Pay GH₵ {(customAmount !== '' ? parseFloat(customAmount) || 0 : selectedAmount).toFixed(2)} Securely</>
                        )}
                      </PremiumButton>
                    </div>
                    </>
                  ) : (
                    <div style={{ padding: '1.5rem', backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', borderRadius: '10px', color: '#fbbf24', textAlign: 'center', marginBottom: '1rem' }}>
                      <AlertCircle size={24} style={{ margin: '0 auto 0.5rem auto' }} />
                      <p style={{ margin: 0, fontWeight: '600' }}>Online payments are currently unavailable.</p>
                      <p style={{ fontSize: '0.8rem', opacity: 0.85, marginTop: '0.25rem' }}>Please contact the administration to settle your fees.</p>
                    </div>
                  )}

                  {/* Trust Markers */}
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '1.25rem' }}>
                    <div className="neu-trust-badge" title="MTN MoMo">
                      <span style={{ fontSize: '0.55rem', fontWeight: '800', color: '#eab308' }}>MoMo</span>
                    </div>
                    <div className="neu-trust-badge" title="Visa">
                      <span style={{ fontSize: '0.58rem', fontWeight: '800', color: '#3b82f6', fontStyle: 'italic' }}>VISA</span>
                    </div>
                    <div className="neu-trust-badge" title="Mastercard">
                      <div style={{ display: 'flex' }}>
                        <div style={{ width: '0.65rem', height: '0.65rem', borderRadius: '50%', backgroundColor: '#ef4444', marginRight: '-0.25rem' }}></div>
                        <div style={{ width: '0.65rem', height: '0.65rem', borderRadius: '50%', backgroundColor: '#f59e0b' }}></div>
                      </div>
                    </div>
                  </div>
                  
                  <p style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', marginTop: '0.85rem', textAlign: 'center' }}>
                    Payments are securely processed by the school's authorized payment provider.
                  </p>
                </div>
              </div>
            </div>
          </div>
      ) : (
        <div className="space-y-4">
          {/* Desktop Table */}
          <div className="neu-table-wrap neu-table-desktop">
            <div className="ward-finance-table-scroll">
              <table className="neu-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Ref No.</th>
                    <th>Type & Details</th>
                    <th style={{ textAlign: 'right' }}>Debit</th>
                    <th style={{ textAlign: 'right' }}>Credit</th>
                    <th style={{ textAlign: 'right' }}>Balance</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.length === 0 ? (
                    <tr><td colSpan="7" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>No transactions recorded for this period.</td></tr>
                  ) : (
                    ledger.map((entry, idx) => (
                      <tr key={idx}>
                        <td style={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>{new Date(entry.date).toLocaleDateString('en-GB')}</td>
                        <td style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--color-text-primary)' }}>{entry.ref_no}</td>
                        <td>
                          <span className={`neu-pill-badge ${entry.type === 'ADJUSTMENT' ? '' : entry.debit > 0 ? 'badge-charge' : 'badge-payment'}`}>
                            {entry.type === 'ADJUSTMENT' ? 'Adjustment' : entry.debit > 0 ? 'Charge' : 'Payment'}
                          </span>
                          {entry.description && (
                            <div style={{ marginTop: '0.35rem', fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                              {entry.description}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>
                          {entry.debit > 0 ? <span className="neu-amount-due">GH₵ {parseFloat(entry.debit).toFixed(2)}</span> : '-'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '600' }}>
                          {entry.credit > 0 ? <span className="neu-amount-paid">GH₵ {parseFloat(entry.credit).toFixed(2)}</span> : '-'}
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '700', color: 'var(--color-text-primary)' }}>
                          GH₵ {parseFloat(entry.balance).toFixed(2)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {entry.type !== 'ADJUSTMENT' && entry.credit > 0 && (
                            <button 
                              onClick={() => handlePrintReceipt(entry)}
                              className="neu-receipt-btn"
                            >
                              <Printer size={13} /> Receipt
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Transaction Cards */}
          <div className="neu-tx-cards-mobile">
            {ledger.length === 0 ? (
              <div className="neu-card" style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                No transactions recorded for this period.
              </div>
            ) : (
              ledger.map((entry, idx) => (
                <div key={idx} className="neu-tx-card-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                      {new Date(entry.date).toLocaleDateString('en-GB')}
                    </span>
                    <span className={`neu-pill-badge ${entry.type === 'ADJUSTMENT' ? '' : entry.debit > 0 ? 'badge-charge' : 'badge-payment'}`}>
                      {entry.type === 'ADJUSTMENT' ? 'Adjustment' : entry.debit > 0 ? 'Charge' : 'Payment'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.82rem', color: 'var(--color-text-primary)' }}>
                      {entry.ref_no}
                    </span>
                    <span style={{ fontSize: '1.05rem', fontWeight: '700' }}>
                      {entry.credit > 0 ? (
                        <span className="neu-amount-paid">+GH₵ {parseFloat(entry.credit).toFixed(2)}</span>
                      ) : entry.debit > 0 ? (
                        <span className="neu-amount-due">-GH₵ {parseFloat(entry.debit).toFixed(2)}</span>
                      ) : '-'}
                    </span>
                  </div>
                  {entry.description && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                      {entry.description}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                      Balance: <strong style={{ color: 'var(--color-text-primary)' }}>GH₵ {parseFloat(entry.balance).toFixed(2)}</strong>
                    </span>
                    {entry.type !== 'ADJUSTMENT' && entry.credit > 0 && (
                      <button onClick={() => handlePrintReceipt(entry)} className="neu-receipt-btn">
                        <Printer size={12} /> Receipt
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Sticky Mobile Checkout Bar (< 768px) */}
      {selectedAmount > 0 && ledgerData?.online_payments_enabled && activeTab === 'fees' && (
        <div className="neu-sticky-mobile-dock hide-on-print">
          <div>
            <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', display: 'block', fontWeight: '700', textTransform: 'uppercase' }}>Selected to Pay</span>
            <span className="neu-amount-due" style={{ fontSize: '1.25rem', fontWeight: '800' }}>
              GH₵ {(customAmount !== '' ? parseFloat(customAmount) || 0 : selectedAmount).toFixed(2)}
            </span>
          </div>
          <PremiumButton
            variant="primary"
            onClick={handlePay}
            disabled={(customAmount !== '' ? (parseFloat(customAmount) <= 0 || parseFloat(customAmount) > selectedAmount) : selectedAmount <= 0) || initLoading}
            style={{ padding: '0.65rem 1.4rem', fontSize: '0.92rem', borderRadius: '10px' }}
          >
            {initLoading ? <Loader2 size={16} className="spin-animation" /> : 'Pay Now'}
          </PremiumButton>
        </div>
      )}

      {/* Payment verification overlay — keeps the user informed while the gateway is being checked */}
      {verifying && (
        <div className="payment-verifying-overlay" role="alertdialog" aria-modal="true" aria-labelledby="pv-title">
          <div className="payment-verifying-card">
            <div className="payment-verifying-spinner" aria-hidden="true"></div>
            <h3 id="pv-title">Verifying your payment…</h3>
            <p>We are confirming your transaction with the payment provider. This usually takes just a few seconds.</p>
            <div className="payment-verifying-ref">
              <Loader2 size={14} className="spin-animation" />
              <span>Reference: {pendingReference || '…'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Payment result modal — shows the transaction number instead of a jarring browser alert */}
      {paymentResult && (
        <div className="payment-result-overlay" role="dialog" aria-modal="true" aria-labelledby="payment-result-title">
          <div className={`payment-result-card ${paymentResult.type}`}>
            <button className="payment-result-close" onClick={() => setPaymentResult(null)} aria-label="Dismiss">
              <X size={20} />
            </button>
            <div className={`payment-result-icon ${paymentResult.type}`}>
              {paymentResult.type === 'success'
                ? <CheckCircle2 size={40} />
                : <AlertCircle size={40} />}
            </div>
            <h3 id="payment-result-title">{paymentResult.title}</h3>
            <p>{paymentResult.message}</p>
            {paymentResult.reference && (
              <div className="payment-result-reference">
                <span>Transaction Reference</span>
                <code>{paymentResult.reference}</code>
              </div>
            )}
            {paymentResult.type === 'pending' && (
              <p className="payment-result-hint">Your updated statement is shown below as soon as it settles.</p>
            )}
            <button className={`payment-result-cta ${paymentResult.type}`} onClick={() => setPaymentResult(null)}>
              {paymentResult.type === 'success' ? 'Done' : 'OK'}
            </button>
          </div>
        </div>
      )}

      </div>
    </div>
  );
}
