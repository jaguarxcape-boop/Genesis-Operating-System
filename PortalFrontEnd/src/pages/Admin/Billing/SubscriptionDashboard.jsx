import { useState, useEffect } from 'react'
import { 
  CreditCard, Users, CalendarClock, AlertTriangle, 
  CheckCircle2, Receipt, Loader2, 
  ArrowRight, Shield, Clock 
} from 'lucide-react'
import './SubscriptionDashboard.css'

import { useAuthStore } from '../../../store/authStore'
import { usePremiumNotification } from '../../../context/PremiumNotificationProvider'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

export default function SubscriptionDashboard() {
  const [subscription, setSubscription] = useState(null)
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState(null)

  const accessToken = useAuthStore(state => state.accessToken)
  const user = useAuthStore(state => state.user)
  const { notify } = usePremiumNotification()

  // Extract features from auth profile
  const planName = user?.subscription_plan_name || 'No Plan'
  const features = user?.subscription_features_detailed || []

  const fetchData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [statusRes, invoiceRes] = await Promise.all([
        fetch(`${API_BASE_URL}/api/billing/status/`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        }),
        fetch(`${API_BASE_URL}/api/billing/invoices/`, {
          headers: { Authorization: `Bearer ${accessToken}` }
        })
      ])

      if (!statusRes.ok) throw new Error('Failed to fetch subscription status')
      if (!invoiceRes.ok) throw new Error('Failed to fetch invoices')

      const statusData = await statusRes.json()
      const invoiceData = await invoiceRes.json()

      setSubscription(statusData)
      setInvoices(invoiceData)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()

    // Dynamically load Paystack Inline SDK if not already loaded
    if (!window.PaystackPop) {
      const script = document.createElement('script')
      script.src = 'https://js.paystack.co/v1/inline.js'
      script.async = true
      document.body.appendChild(script)
    }
  }, [])

  const handlePay = async () => {
    setPaying(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/api/billing/pay/`, {
        method: 'POST',
        headers: { 
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || data.details || 'Payment initialization failed')
      }

      const hasInline = Boolean(window.PaystackPop && (data.access_code || data.public_key))

      if (hasInline) {
        const handler = window.PaystackPop.setup({
          key: data.public_key,
          email: data.email || user?.email,
          amount: data.amount,
          currency: data.currency || 'GHS',
          ref: data.reference,
          access_code: data.access_code,
          callback: async function(response) {
            notify('Payment received! Verifying and activating subscription...', 'info', 5000)
            setPaying(true)
            try {
              const verifyRes = await fetch(`${API_BASE_URL}/api/billing/verify/`, {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({ reference: response.reference || data.reference })
              })
              const verifyData = await verifyRes.json()
              if (verifyRes.ok && verifyData.success) {
                notify('Subscription payment verified! Your platform subscription is now active.', 'success', 8000)
              } else {
                notify('Payment received. Subscription status will update shortly via webhook.', 'info', 8000)
              }
            } catch (vErr) {
              console.error('Verification error', vErr)
              notify('Payment completed. Updating subscription status...', 'info', 6000)
            } finally {
              fetchData()
              setPaying(false)
            }
          },
          onClose: function() {
            setPaying(false)
            notify('Payment checkout window closed.', 'info', 3000)
          }
        })
        handler.openIframe()
      } else if (data.checkout_url) {
        // Fallback to hosted redirect if inline SDK is blocked or unavailable
        window.location.href = data.checkout_url
      } else {
        setError(data.error || 'Payment initialization failed')
        setPaying(false)
      }
    } catch (err) {
      setError(err.message || 'Failed to initialize payment')
      notify(err.message || 'Payment initialization failed', 'error')
      setPaying(false)
    }
  }

  const getStatusBadge = (status) => {
    const statusMap = {
      ACTIVE: { label: 'Active', className: 'badge-active', icon: CheckCircle2 },
      FREE_LAUNCH: { label: 'Free Launch', className: 'badge-free', icon: Shield },
      PAST_DUE: { label: 'Past Due', className: 'badge-past-due', icon: AlertTriangle },
      CANCELED: { label: 'Canceled', className: 'badge-canceled', icon: AlertTriangle },
      TRIALING: { label: 'Trial', className: 'badge-trial', icon: Clock },
    }
    const config = statusMap[status] || statusMap.ACTIVE
    const Icon = config.icon
    return (
      <span className={`sub-status-badge ${config.className}`}>
        <Icon size={14} />
        {config.label}
      </span>
    )
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', year: 'numeric'
    })
  }

  const formatCurrency = (amount) => {
    if (amount == null) return '—'
    return `GH₵ ${Number(amount).toLocaleString('en-GH', { minimumFractionDigits: 2 })}`
  }

  if (loading) {
    return (
      <div className="sub-loading">
        <Loader2 className="sub-spinner" size={32} />
        <p>Loading subscription details...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="sub-error">
        <AlertTriangle size={24} />
        <p>{error}</p>
        <button onClick={fetchData} className="sub-retry-btn">Retry</button>
      </div>
    )
  }

  return (
    <div className="sub-dashboard">
      <div className="sub-header">
        <div>
          <h1 className="sub-title">Subscription & Billing</h1>
          <p className="sub-subtitle">Manage your Genesis OS platform subscription</p>
        </div>
      </div>

      {/* Status Overview Cards */}
      <div className="sub-cards-grid">
        {/* Current Plan Card */}
        <div className="sub-card sub-plan-card">
          <div className="sub-card-header">
            <Shield size={20} />
            <span>Current Plan: <strong>{planName}</strong></span>
          </div>
          <div className="sub-card-body">
            {getStatusBadge(subscription?.status)}
            <div className="sub-plan-price">
              <span className="sub-price-amount">{formatCurrency(subscription?.price_per_student)}</span>
              <span className="sub-price-label">per student / year</span>
            </div>
          </div>
        </div>

        {/* Active Students Card */}
        <div className="sub-card">
          <div className="sub-card-header">
            <Users size={20} />
            <span>Active Students</span>
          </div>
          <div className="sub-card-body">
            <div className="sub-metric">{subscription?.student_count ?? 0}</div>
            <p className="sub-metric-label">Currently enrolled</p>
          </div>
        </div>

        {/* Estimated Bill Card */}
        <div className="sub-card">
          <div className="sub-card-header">
            <CreditCard size={20} />
            <span>Estimated Annual Bill</span>
          </div>
          <div className="sub-card-body">
            <div className="sub-metric sub-metric-currency">
              {formatCurrency(subscription?.estimated_annual_bill)}
            </div>
            <p className="sub-metric-label">Based on current enrollment</p>
          </div>
        </div>

        {/* Next Renewal Card */}
        <div className="sub-card">
          <div className="sub-card-header">
            <CalendarClock size={20} />
            <span>Subscription Ends</span>
          </div>
          <div className="sub-card-body">
            <div className="sub-metric sub-metric-date">
              {formatDate(subscription?.current_period_end)}
            </div>
            <p className="sub-metric-label">
              {subscription?.current_period_end 
                ? 'Grace period starts 30 days before'
                : 'No active subscription period'}
            </p>
          </div>
        </div>
      </div>

      {/* Subscription Features Grid */}
      <div className="sub-features-section">
        <div className="sub-section-header">
          <CheckCircle2 size={20} />
          <h2>Unlocked Features</h2>
        </div>
        {features.length === 0 ? (
          <div className="sub-empty-state">
            <Shield size={40} />
            <p>No features unlocked for this plan.</p>
          </div>
        ) : (
          <div className="sub-features-grid">
            {features.map((feature, idx) => (
              <div key={idx} className="sub-feature-card">
                <CheckCircle2 size={16} className="feature-check" />
                <div>
                  <h4>{feature.name}</h4>
                  <p>{feature.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Payment Action */}
      {subscription?.has_pending_invoice && (
        <div className="sub-payment-banner">
          <div className="sub-payment-info">
            <AlertTriangle size={20} />
            <div>
              <h3>Outstanding Invoice</h3>
              <p>
                Amount due: <strong>{formatCurrency(subscription.pending_invoice_amount)}</strong>
                {' · '}
                Reference: <code>{subscription.pending_invoice_reference}</code>
              </p>
            </div>
          </div>
          <button 
            onClick={handlePay} 
            disabled={paying}
            className="sub-pay-btn"
          >
            {paying ? (
              <><Loader2 className="sub-spinner-sm" size={16} /> Processing...</>
            ) : (
              <>Pay Now <CreditCard size={16} /></>
            )}
          </button>
        </div>
      )}

      {/* Generate Invoice (when no pending invoice exists) */}
      {!subscription?.has_pending_invoice && (
        <div className="sub-generate-section">
          <button onClick={handlePay} disabled={paying} className="sub-generate-btn">
            {paying ? (
              <><Loader2 className="sub-spinner-sm" size={16} /> Generating...</>
            ) : (
              <>Generate & Pay Annual Invoice <ArrowRight size={16} /></>
            )}
          </button>
        </div>
      )}

      {/* Invoice History */}
      <div className="sub-invoices-section">
        <div className="sub-section-header">
          <Receipt size={20} />
          <h2>Invoice History</h2>
        </div>
        
        {invoices.length === 0 ? (
          <div className="sub-empty-state">
            <Receipt size={40} />
            <p>No invoices yet. Your billing history will appear here.</p>
          </div>
        ) : (
          <div className="sub-table-wrapper">
            <table className="sub-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Students</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Issued</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(inv => (
                  <tr key={inv.id}>
                    <td><code>{inv.reference}</code></td>
                    <td>{inv.student_count}</td>
                    <td>{formatCurrency(inv.amount_due)}</td>
                    <td>
                      <span className={`sub-inv-status sub-inv-${inv.status.toLowerCase()}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td>{formatDate(inv.issued_at)}</td>
                    <td>{formatDate(inv.paid_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
