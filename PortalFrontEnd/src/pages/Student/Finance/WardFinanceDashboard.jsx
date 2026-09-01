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
import '../../Admin/AdminCommon.css';
import '../../Admin/AdminFinance.css';
import '../../Admin/Finance/StudentLedger.css';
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
        <GlassCard className="ward-finance-hero-card">
          <div className="ward-finance-hero-main">
            <span className="ward-finance-hero-label">Outstanding Balance</span>
            <h1 className="ward-finance-hero-value" style={{ color: totalOutstanding > 0 ? '#fb923c' : '#34d399' }}>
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
              <span className="metric-value" style={{ color: '#34d399' }}>GH₵ {summary.total_payments?.toFixed(2) || '0.00'}</span>
            </div>
          </div>
        </GlassCard>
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
                <GlassCard style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '3rem', textAlign: 'center' }}>
                  <CheckCircle2 size={48} className="animate-pulse" style={{ marginBottom: '1rem', color: 'var(--color-success)', opacity: 0.8 }} />
                  <p style={{ fontSize: '1.125rem', fontWeight: '500', color: 'var(--color-success)', margin: 0 }}>You have no outstanding fees!</p>
                </GlassCard>
              ) : (
                outstandingCharges.map(charge => {
                  return (
<GlassCard 
                      key={charge.id} 
                      onClick={() => handleSelectCharge(charge.id)}
                      className={`ward-finance-charge-card transition-all cursor-pointer ${
                        selectedCharges.includes(charge.id) ? 'is-selected' : ''
                      }`}
                      style={{ padding: '1.25rem', cursor: 'pointer', display: 'flex', gap: '1rem', alignItems: 'center' }}
                    >
                    <div style={{ flexShrink: 0 }}>
                      <div style={{
                        width: '1.25rem', height: '1.25rem', borderRadius: '4px', border: '1px solid',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        backgroundColor: selectedCharges.includes(charge.id) ? '#3b82f6' : 'transparent',
                        borderColor: selectedCharges.includes(charge.id) ? '#3b82f6' : '#64748b'
                      }}>
                        {selectedCharges.includes(charge.id) && <CheckCircle2 size={14} style={{ color: 'white' }} />}
                      </div>
                    </div>
                    <div className="ward-finance-charge-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <h3 style={{ fontWeight: '500', color: '#e2e8f0', margin: '0' }}>{charge.fee_category}</h3>
                          <p style={{ fontSize: '0.875rem', color: '#94a3b8', margin: '0.25rem 0 0 0' }}>Due: {charge.due_date ? new Date(charge.due_date).toLocaleDateString() : 'Immediate'}</p>
                        </div>
                        <div className="ward-finance-charge-amount">
                          <p style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#f1f5f9', margin: '0' }}>GH₵ {parseFloat(charge.amount_due).toFixed(2)}</p>
                        </div>
                      </div>
                    </div>
                  </GlassCard>
                );
              })
            )}
            </div>

            <div className="ward-finance-summary">
              <div className="sticky-side">
              <GlassCard className="relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-b from-blue-500/5 to-transparent pointer-events-none"></div>
                <h2 className="admin-title mb-6" style={{ fontSize: '1.1rem' }}>Payment Summary</h2>
                
                <div className="space-y-4 mb-6">
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                    <span>Total Outstanding</span>
                    <span style={{ fontWeight: '500', color: 'var(--color-text-primary)' }}>GH₵ {totalOutstanding.toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-text-muted)', fontSize: '0.875rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem', marginBottom: '1rem' }}>
                    <span>Selected to Pay</span>
                    <span style={{ fontWeight: 'bold', color: 'var(--color-primary)', fontSize: '1.125rem' }}>GH₵ {selectedAmount.toFixed(2)}</span>
                  </div>
                </div>

                {ledgerData?.online_payments_enabled ? (
                  <>
                  {/* Sleek Custom Amount Input */}
                  {selectedAmount > 0 && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <label style={{ display: 'block', color: 'var(--color-text-muted)', fontSize: '0.8rem', marginBottom: '0.5rem', fontWeight: '500' }}>
                        Amount to Pay (Edit if paying partially)
                      </label>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)', fontSize: '0.9rem', fontWeight: '600' }}>GH₵</span>
                        <input
                          type="number"
                          min="0.01"
                          max={selectedAmount}
                          step="0.01"
                          value={customAmount !== '' ? customAmount : selectedAmount.toFixed(2)}
                          onChange={(e) => setCustomAmount(e.target.value)}
                          style={{
                            width: '100%',
                            padding: '0.75rem 1rem 0.75rem 3.5rem',
                            backgroundColor: 'rgba(15, 23, 42, 0.4)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '12px',
                            color: 'var(--color-text-primary)',
                            fontSize: '1.1rem',
                            fontWeight: '600',
                            outline: 'none',
                            boxSizing: 'border-box',
                            transition: 'border-color 0.2s, box-shadow 0.2s'
                          }}
                          onFocus={(e) => {
                            e.target.style.borderColor = 'var(--color-primary)';
                            e.target.style.boxShadow = '0 0 0 2px rgba(59, 130, 246, 0.2)';
                          }}
                          onBlur={(e) => {
                            e.target.style.borderColor = 'rgba(255, 255, 255, 0.1)';
                            e.target.style.boxShadow = 'none';
                          }}
                        />
                        {parseFloat(customAmount) > selectedAmount && (
                          <p style={{ color: 'var(--color-danger)', fontSize: '0.75rem', margin: '0.5rem 0 0 0' }}>Cannot exceed selected charges total</p>
                        )}
                      </div>
                    </div>
                  )}
  
                  {studentInfo.guardian_email ? (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--card-bg-success)', border: '1px solid rgba(34, 197, 94, 0.2)', borderRadius: '8px', color: 'var(--color-success)', fontSize: '0.875rem', textAlign: 'center' }}>
                      A detailed school receipt will be emailed to <strong>{studentInfo.guardian_email}</strong>.
                    </div>
                  ) : (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: 'var(--card-bg-warning)', border: '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '8px', color: 'var(--color-warning)', fontSize: '0.875rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <AlertCircle size={16} />
                        <span>No parent email found. You will only receive the standard Paystack receipt.</span>
                      </div>
                      <Link to={PATHS.STUDENT.PROFILE} style={{ color: 'var(--color-primary)', textDecoration: 'underline', fontWeight: '500' }}>
                        Update Parent Email in Profile
                      </Link>
                    </div>
                  )}
  
                  {paymentError && (
                    <div style={{ marginBottom: '1rem', padding: '0.75rem', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '0.875rem', textAlign: 'center', display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
                      <AlertCircle size={16} />
                      <span>{paymentError}</span>
                    </div>
                  )}

                  <div className="ward-finance-sticky-cta">
                    <PremiumButton
                      variant="primary"
                      onClick={handlePay}
                      disabled={(customAmount !== '' ? (parseFloat(customAmount) <= 0 || parseFloat(customAmount) > selectedAmount) : selectedAmount <= 0) || initLoading}
                      style={{ width: '100%', justifyContent: 'center', padding: '1rem', fontSize: '1.1rem', borderRadius: '12px' }}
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
                  <div style={{ padding: '1.5rem', backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)', borderRadius: '8px', color: '#fbbf24', textAlign: 'center', marginBottom: '1rem' }}>
                    <AlertCircle size={24} style={{ margin: '0 auto 0.5rem auto' }} />
                    <p style={{ margin: 0, fontWeight: '500' }}>Online payments are currently unavailable.</p>
                    <p style={{ fontSize: '0.8rem', opacity: 0.8, marginTop: '0.25rem' }}>Please contact the administration to settle your fees.</p>
                  </div>
                )}

                {/* Trust Markers */}
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
                  <div style={{ width: '2.5rem', height: '1.5rem', borderRadius: '4px', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #334155', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} title="MTN MoMo">
                    <span style={{ fontSize: '0.5rem', fontWeight: 'bold', color: '#eab308' }}>MoMo</span>
                  </div>
                  <div style={{ width: '2.5rem', height: '1.5rem', borderRadius: '4px', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #334155', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} title="Visa">
                    <span style={{ fontSize: '0.55rem', fontWeight: 'bold', color: '#60a5fa', fontStyle: 'italic' }}>VISA</span>
                  </div>
                  <div style={{ width: '2.5rem', height: '1.5rem', borderRadius: '4px', backgroundColor: '#1e293b', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #334155', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }} title="Mastercard">
                    <div style={{ display: 'flex' }}>
                      <div style={{ width: '0.6rem', height: '0.6rem', borderRadius: '50%', backgroundColor: 'rgba(239, 68, 68, 0.8)', marginRight: '-0.25rem', mixBlendMode: 'screen' }}></div>
                      <div style={{ width: '0.6rem', height: '0.6rem', borderRadius: '50%', backgroundColor: 'rgba(234, 179, 8, 0.8)', mixBlendMode: 'screen' }}></div>
                    </div>
                  </div>
                </div>
                
<p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '1rem', textAlign: 'center' }}>
                  Payments are securely processed by the school's authorized payment provider.
                </p>
              </GlassCard>
              </div>
            </div>
          </div>
      ) : (
<div className="space-y-4">
          <GlassCard>
            <div className="ward-finance-table-scroll">
              <table className="ward-finance-table">
                <thead>
                  <tr>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem' }}>Date</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem' }}>Ref No.</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem' }}>Type & Details</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem', textAlign: 'right' }}>Debit</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem', textAlign: 'right' }}>Credit</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem', textAlign: 'right' }}>Balance</th>
                    <th style={{ padding: '1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', color: '#94a3b8', fontWeight: '600', fontSize: '0.875rem', textAlign: 'right' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.length === 0 ? (
                    <tr><td colSpan="7" style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>No transactions recorded for this period.</td></tr>
                  ) : (
                    ledger.map((entry, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid rgba(148, 163, 184, 0.1)', transition: 'background-color 0.2s' }}>
                        <td style={{ padding: '1rem', color: '#94a3b8', fontSize: '0.875rem' }}>{new Date(entry.date).toLocaleDateString('en-GB')}</td>
                        <td style={{ padding: '1rem', fontFamily: 'monospace', fontSize: '0.75rem', color: '#cbd5e1' }}>{entry.ref_no}</td>
                        <td style={{ padding: '1rem' }}>
                           <span style={{ 
                             padding: '0.25rem 0.75rem', 
                             fontSize: '0.75rem', 
                             borderRadius: '9999px', 
                             border: '1px solid',
                             backgroundColor: entry.type === 'ADJUSTMENT' ? 'rgba(139, 92, 246, 0.1)' : entry.debit > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                             borderColor: entry.type === 'ADJUSTMENT' ? 'rgba(139, 92, 246, 0.2)' : entry.debit > 0 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(16, 185, 129, 0.2)',
                             color: entry.type === 'ADJUSTMENT' ? '#c084fc' : entry.debit > 0 ? '#f87171' : '#34d399'
                           }}>
                             {entry.type === 'ADJUSTMENT' ? 'Adjustment' : entry.debit > 0 ? 'Charge' : 'Payment'}
                           </span>
                           {entry.description && (
                             <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#94a3b8' }}>
                               {entry.description}
                             </div>
                           )}
                        </td>
                        <td style={{ padding: '1rem', fontWeight: '500', color: '#e2e8f0', textAlign: 'right' }}>{entry.debit > 0 ? `GH₵ ${parseFloat(entry.debit).toFixed(2)}` : '-'}</td>
                        <td style={{ padding: '1rem', fontWeight: '500', color: '#34d399', textAlign: 'right' }}>{entry.credit > 0 ? `GH₵ ${parseFloat(entry.credit).toFixed(2)}` : '-'}</td>
                        <td style={{ padding: '1rem', fontWeight: '600', color: '#ffffff', textAlign: 'right' }}>GH₵ {parseFloat(entry.balance).toFixed(2)}</td>
                        <td style={{ padding: '1rem', textAlign: 'right' }}>
                          {entry.type !== 'ADJUSTMENT' && entry.credit > 0 && (
                            <button 
                              onClick={() => handlePrintReceipt(entry)}
                              style={{ padding: '0.35rem 0.75rem', backgroundColor: '#334155', color: '#f1f5f9', borderRadius: '4px', border: '1px solid #475569', cursor: 'pointer', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', transition: 'background-color 0.2s' }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#475569'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#334155'}
                            >
                              <Printer size={12} /> Receipt
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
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
