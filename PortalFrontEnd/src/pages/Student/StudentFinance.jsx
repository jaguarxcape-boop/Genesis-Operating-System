import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  History, 
  ArrowUpRight, 
  FileText, 
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Wallet,
  Clock
} from 'lucide-react';
import { getStudentDashboard, initializePayment, verifyPayment } from '../../api/student/finance';
import { motion, AnimatePresence } from 'framer-motion';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import ReceiptTerminal from '../../components/Finance/ReceiptTerminal';
import './StudentFinance.css';

export default function StudentFinance() {
  const { notify } = usePremiumNotification();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  
  // Payment State
  const [payType, setPayType] = useState('full'); // 'full' or 'custom'
  const [customAmount, setCustomAmount] = useState('');
  const [currentFee, setCurrentFee] = useState(0.60);
  
  // Receipt & Navigation State
  const [selectedTx, setSelectedTx] = useState(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [latestTx, setLatestTx] = useState(null);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const response = await getStudentDashboard();
      setData(response);
    } catch (err) {
      setError(err.message || "Failed to sync financial records.");
    } finally {
      setLoading(false);
    }
  };

  const calculateFee = (amt) => {
    const val = parseFloat(amt);
    if (!val || val <= 0) return 0.60;
    const blocks = Math.ceil(val / 50);
    return blocks * 0.60;
  };

  const handleAmountChange = (e) => {
    const val = e.target.value;
    setCustomAmount(val);
    setCurrentFee(calculateFee(val));
  };

  const processPayment = async () => {
    if (submitting) return;
    
    const amountToPay = payType === 'full' ? Math.abs(data.ledger.balance) : parseFloat(customAmount);
    
    if (!amountToPay || amountToPay <= 0) {
      notify("Institutional Alert: Please specify a valid payment amount.", 'warning');
      return;
    }

    try {
      setSubmitting(true);
      const initData = await initializePayment(amountToPay);
      
      if (!initData.email || !initData.access_code) {
        throw new Error("Gateway Error: Failed to generate secure access token.");
      }
      
      if (!window.PaystackPop) {
        throw new Error("System Alert: Paystack Gateway is still loading. Please wait 5 seconds.");
      }

      const handler = window.PaystackPop.setup({
        key: data.paystack_public_key,
        email: initData.email,
        amount: Math.round(initData.total_payable * 100),
        currency: "GHS",
        access_code: initData.access_code,
        reference: initData.reference,
        callback: function(response) {
          // Verify on backend
          verifyPayment(response.reference)
            .then((res) => {
              // Capture transaction and trigger success UI
              if (res.transaction) {
                setLatestTx(res.transaction);
                setShowSuccess(true);
              } else {
                notify("Payment Institutionalized Successfully!", 'success');
              }
              fetchDashboard();
            })
            .catch(() => {
              notify("Verification Lag: Please refresh your ledger in 60 seconds.", 'warning');
            })
            .finally(() => {
              setSubmitting(false);
            });
        },
        onClose: function() {
          setSubmitting(false);
        }
      });
      handler.openIframe();
    } catch (err) {
      notify(err.message || "Financial initialization failed.", 'error');
      setSubmitting(false);
    }
  };

  // Load Paystack Script
  useEffect(() => {
    const script = document.createElement("script");
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  if (loading) return (
    <div className="finance-loading">
      <div className="spinner-premium"></div>
      <p>Synchronizing your financial ledger...</p>
    </div>
  );

  if (error || !data) {
    const errorMessage = error || "We encountered an issue synchronizing your financial portfolio. Please ensure your session is active.";
    
    // Lifecycle Closed State (Term Sealed or Year Inactive)
    const isLifecycleClosed = errorMessage.toLowerCase().includes('term') || 
                              errorMessage.toLowerCase().includes('year is inactive') || 
                              errorMessage.toLowerCase().includes('restricted');

    return (
      <div className="student-finance premium-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '70vh' }}>
        <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', maxWidth: '460px', width: '100%', borderColor: isLifecycleClosed ? 'var(--border-glass)' : 'rgba(239, 68, 68, 0.3)' }}>
          <div style={{ 
            margin: '0 auto 1.5rem', 
            width: '72px', 
            height: '72px', 
            borderRadius: '50%', 
            background: isLifecycleClosed ? 'rgba(56, 189, 248, 0.1)' : 'rgba(239, 68, 68, 0.1)', 
            color: isLifecycleClosed ? 'var(--primary-accent)' : 'var(--color-danger)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            fontSize: '2rem' 
          }}>
            {isLifecycleClosed ? '⏳' : '⚠️'}
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', color: 'var(--color-text-primary)', fontWeight: '700' }}>
            {isLifecycleClosed ? 'Session Transition' : 'System Error'}
          </h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6' }}>
            {isLifecycleClosed 
              ? "The academic session is currently sealed for term-end processing. Financial synchronization will automatically resume once administration initializes the next cycle." 
              : errorMessage}
          </p>
          <button className={isLifecycleClosed ? "btn-paystack-premium" : "btn-paystack-premium"} style={{ width: 'auto', display: 'inline-flex' }} onClick={() => window.location.reload()}>
            {isLifecycleClosed ? 'Refresh Status' : 'Retry Synchronization'}
          </button>
        </div>
      </div>
    );
  }

  const balance = parseFloat(data?.ledger?.balance || 0);
  const isInDebt = balance < 0;

  const filteredBilling = data?.billing?.filter(item => item.amount >= 0 && item.category);

  return (
    <div className="student-finance premium-container finance-container">
      <div className="finance-header">
        <div className="header-content">
          <h1>Financial Hub</h1>
          <p>Institutional Account: <span className="u-text-white u-font-bold">{data?.school_name}</span></p>
        </div>
        <div className="balance-hero glass-panel">
          <div className="balance-label">CURRENT PORTFOLIO BALANCE</div>
          <div className={`balance-value ${isInDebt ? 'negative' : 'positive'}`}>
            GH₵ {Math.abs(balance || 0).toFixed(2)}
            <span className="balance-suffix">{isInDebt ? 'DEBT' : 'CREDIT'}</span>
          </div>
        </div>
      </div>

      <div className="finance-grid">
        {/* Payment Terminal */}
        <section className="payment-terminal glass-panel">
          <div className="section-header">
            <CreditCard size={20} className="u-text-cyan" />
            <h3>Institutional Settlement</h3>
          </div>
          
          <div className="payment-modes">
            <div 
              className={`mode-card ${payType === 'full' ? 'active' : ''}`}
              onClick={() => {
                setPayType('full');
                setCurrentFee(calculateFee(Math.abs(balance)));
              }}
            >
              <CheckCircle2 size={18} className="mode-icon" />
              <div className="mode-info">
                <span>Clear Full Balance</span>
                <small>Auto-calculate total debt</small>
              </div>
            </div>
            <div 
              className={`mode-card ${payType === 'custom' ? 'active' : ''}`}
              onClick={() => setPayType('custom')}
            >
              <Wallet size={18} className="mode-icon" />
              <div className="mode-info">
                <span>Installment / Custom</span>
                <small>Pay any specific amount</small>
              </div>
            </div>
          </div>

          <div className="payment-form-stack">
            {payType === 'custom' && (
              <div className="custom-amount-input">
                <label>Specify Amount (GH₵)</label>
                <input 
                  type="number" 
                  step="0.01"
                  value={customAmount}
                  onChange={handleAmountChange}
                  placeholder="0.00"
                  className="finance-input"
                />
              </div>
            )}

            <div className="fee-disclosure-box">
              <div className="disclosure-row">
                <span>Convenience Fee</span>
                <span>GH₵ {(currentFee || 0).toFixed(2)}</span>
              </div>
              <p className="disclosure-text">
                Incremental service charge of GH₵ 0.60 per GH₵ 50 block.
              </p>
            </div>

            <button 
              className="btn-paystack-premium" 
              onClick={processPayment}
              disabled={submitting || (payType === 'full' && balance >= 0)}
            >
              {submitting ? 'Initializing Gateway...' : `Proceed to Secure Checkout`}
              {!submitting && <ChevronRight size={18} />}
            </button>
            <p className="secure-tag">🔐 Powered by Paystack Secure Banking</p>
          </div>
        </section>

        {/* History / Receipt Ledger */}
        <section className="receipt-ledger-stack">
          {/* Fee Breakdown (New Section) */}
          <div className="fee-breakdown glass-panel u-mb-2">
            <div className="section-header">
              <FileText size={20} className="u-text-amber" />
              <h3>Fee Breakdown & Obligations</h3>
            </div>
            
            <div className="breakdown-grid">
              {data.billing && data.billing.length > 0 ? (
                data.billing.map(item => (
                  <div key={item.id} className="billing-item">
                    <div className="billing-meta">
                      <span className="billing-name">{item.name}</span>
                      <span className={`billing-status ${item.status.toLowerCase()}`}>
                        {item.status}
                      </span>
                    </div>
                    <div className="billing-amount">
                      GH₵ {(item.outstanding || 0).toFixed(2)}
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty-billing">
                  <CheckCircle2 size={32} className="u-text-emerald" />
                  <p>Your institutional obligations are currently fully settled.</p>
                </div>
              )}
            </div>
          </div>

          <div className="receipt-ledger glass-panel">
            <div className="section-header">
              <History size={20} className="u-text-emerald" />
              <h3>Receipt & Transaction Ledger</h3>
            </div>

          <div className="ledger-table-container">
            {data.history.length === 0 ? (
              <div className="empty-ledger">
                <Clock size={40} />
                <p>No financial history detected on this profile.</p>
              </div>
            ) : (
              <table className="ledger-table">
                <thead>
                  <tr>
                    <th>Description</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.history.map(tx => (
                    <tr key={tx.id}>
                      <td>
                        <div className="tx-info">
                          <span className="tx-desc">{tx.description}</span>
                          <small className="tx-date">{new Date(tx.timestamp).toLocaleDateString()}</small>
                        </div>
                      </td>
                      <td className={`tx-amt ${tx.transaction_type === 'PAYMENT' ? 'success' : 'danger'}`}>
                        {tx.transaction_type === 'PAYMENT' ? '+' : '-'} {(parseFloat(tx.amount) || 0).toFixed(2)}
                      </td>
                      <td>
                        <span className={`status-badge-premium ${tx.status.toLowerCase()}`}>
                          {tx.status_display || tx.status}
                        </span>
                      </td>
                      <td>
                        <button 
                          className="btn-view-receipt"
                          onClick={() => setSelectedTx(tx)}
                        >
                          <FileText size={14} />
                          <span>View Receipt</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>
    </div>

      {/* Premium Success Overlay */}
      <AnimatePresence>
        {showSuccess && latestTx && (
          <motion.div 
            className="payment-success-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div 
              className="success-hub-card glass-panel"
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
            >
              <div className="success-icon-wrapper">
                <CheckCircle2 size={64} className="u-text-emerald" />
              </div>
              
              <h2>Settlement Confirmed</h2>
              <p className="u-text-muted">Your institutional payment has been verified and applied to your ledger.</p>

              <div className="success-stats">
                <div className="stat-item">
                  <small>AMOUNT PAID</small>
                  <span>GH₵ {(parseFloat(latestTx.amount) || 0).toFixed(2)}</span>
                </div>
                <div className="stat-item">
                  <small>REFERENCE</small>
                  <span className="u-font-mono">{latestTx.reference_number}</span>
                </div>
              </div>

              <div className="success-actions">
                <button 
                  className="btn-paystack-premium"
                  onClick={() => {
                    setSelectedTx(latestTx);
                    setShowSuccess(false);
                  }}
                >
                  <FileText size={18} />
                  View Official Receipt
                </button>
                <button 
                  className="btn-close-success"
                  onClick={() => setShowSuccess(false)}
                >
                  Return to Dashboard
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {selectedTx && (
        <ReceiptTerminal 
          transaction={selectedTx} 
          school={{
            name: data.school_name,
            logo: data.school_logo,
            motto: data.ledger.motto // Or fetch from global
          }} 
          onClose={() => setSelectedTx(null)} 
        />
      )}
    </div>
  );
}

