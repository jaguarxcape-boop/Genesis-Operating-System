import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../../store/authStore';
import PremiumModal from '../../../components/Common/PremiumModal';
import { API_BASE_URL } from '../../../api/config';
import {
  CreditCard,
  Shield,
  Info,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Key,
  Lock,
  X,
  Globe,
  Wallet,
} from 'lucide-react';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminFinance.css';

export default function FinanceSettings() {
  useTitle('Finance Settings');
  const { accessToken, hasSubscriptionFeature } = useAuthStore();
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('gateway');
  const [fieldErrors, setFieldErrors] = useState({});

  // Paystack State
  const [isActive, setIsActive] = useState(false);
  const [publicKey, setPublicKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [hasSecretKey, setHasSecretKey] = useState(false);
  const [originalPaystack, setOriginalPaystack] = useState({ isActive: false, publicKey: '', hasSecretKey: false });
  const [savingPaystack, setSavingPaystack] = useState(false);
  const [successPaystack, setSuccessPaystack] = useState(false);

  // Cashier State
  const [cashierEnabled, setCashierEnabled] = useState(false);
  const [momoTolerance, setMomoTolerance] = useState('0.00');
  const [bankTolerance, setBankTolerance] = useState('0.00');
  const [originalCashier, setOriginalCashier] = useState({ enabled: false, momoTolerance: '0.00', bankTolerance: '0.00' });
  const [savingCashier, setSavingCashier] = useState(false);
  const [successCashier, setSuccessCashier] = useState(false);

  // Re-auth State
  const [showReauth, setShowReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthAction, setReauthAction] = useState('paystack');
  const [reauthToken, setReauthToken] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthLoading, setReauthLoading] = useState(false);
  const [pendingSave, setPendingSave] = useState(null); // fn to call after re-auth
  const successTimerRef = useRef(null);

  const dismissSuccess = () => {
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => {
      setSuccessPaystack(false);
      setSuccessCashier(false);
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const [gatewayRes, settingsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/finance/payment-gateways/paystack/`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          }),
          fetch(`${API_BASE_URL}/finance/settings/`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          })
        ]);

        if (gatewayRes.ok) {
          const gatewayData = await gatewayRes.json();
          const paystackState = {
            isActive: gatewayData.is_active || false,
            publicKey: gatewayData.public_key || '',
            hasSecretKey: gatewayData.has_secret_key || false,
          };
          setIsActive(paystackState.isActive);
          setPublicKey(paystackState.publicKey);
          setHasSecretKey(paystackState.hasSecretKey);
          setOriginalPaystack(paystackState);
        }

        if (settingsRes.ok) {
          const settingsData = await settingsRes.json();
          const cashierData = settingsData?.cashier || {};
          const cashierState = {
            enabled: cashierData.enabled ?? false,
            momoTolerance: cashierData.momo_variance_tolerance ?? '0.00',
            bankTolerance: cashierData.bank_variance_tolerance ?? '0.00',
          };
          setCashierEnabled(cashierState.enabled);
          setMomoTolerance(String(cashierState.momoTolerance));
          setBankTolerance(String(cashierState.bankTolerance));
          setOriginalCashier(cashierState);
        }
      } catch {
        setError('Failed to load settings. Please refresh the page.');
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [accessToken]);

  const validateField = (name, value) => {
    if (name === 'publicKey' && value.trim() !== '') {
      if (!value.trim().startsWith('pk_live_') && !value.trim().startsWith('pk_test_')) {
        return "Public Key must start with pk_live_ or pk_test_.";
      }
    }
    if (name === 'secretKey' && value.trim() !== '') {
      if (!value.trim().startsWith('sk_live_') && !value.trim().startsWith('sk_test_')) {
        return "Secret Key must start with sk_live_ or sk_test_.";
      }
    }
    return null;
  };

  const handlePublicKeyChange = (e) => {
    const value = e.target.value;
    setPublicKey(value);
    const err = validateField('publicKey', value);
    setFieldErrors(prev => ({ ...prev, publicKey: err }));
  };

  // Re-auth: called before sensitive saves
  const reauth = async (action, onSuccess) => {
    setReauthAction(action);
    setReauthPassword('');
    setReauthError('');
    setPendingSave(() => (token) => onSuccess(token));
    setShowReauth(true);
  };

  const handleReauthSubmit = async (e) => {
    e.preventDefault(); if (!reauthPassword.trim()) return;
    setReauthLoading(true); setReauthError('');
    try {
      const res = await fetch(`${API_BASE_URL}/finance/settings/verify-action/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
        body: JSON.stringify({ password: reauthPassword.trim(), action: reauthAction }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d?.error || 'Verification failed.'); }
      const d = await res.json();
      setReauthToken(d.token);
      setShowReauth(false);
      if (pendingSave) { const fn = pendingSave; setPendingSave(null); fn(d.token); }
    } catch (err) {
      setReauthError(err.message || 'Incorrect password.');
    } finally { setReauthLoading(false); }
  };
  const handleSecretKeyChange = (e) => {
    const value = e.target.value;
    setSecretKey(value);
    const err = validateField('secretKey', value);
    setFieldErrors(prev => ({ ...prev, secretKey: err }));
  };

  const isLiveMode = publicKey.trim().startsWith('pk_live_');
  const isTestMode = publicKey.trim().startsWith('pk_test_');

  const doSavePaystack = async (token) => {
    setSavingPaystack(true); setError(null);
    try {
      const payload = { is_active: isActive, public_key: publicKey.trim() };
      if (secretKey.trim()) payload.secret_key = secretKey.trim();

      const response = await fetch(`${API_BASE_URL}/finance/payment-gateways/paystack/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}`, 'X-Action-Token': token },
        body: JSON.stringify(payload),
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data?.detail || data?.error || 'Failed to save.'); }
      const data = await response.json();
      setHasSecretKey(data.has_secret_key || false); setSecretKey('');
      setOriginalPaystack({ isActive, publicKey: publicKey.trim(), hasSecretKey: data.has_secret_key || false });
      setSuccessPaystack(true); dismissSuccess();
    } catch (err) { setError(err.message || 'Failed to save Paystack configuration.'); }
    finally { setSavingPaystack(false); setReauthToken(''); }
  };

  const handleSavePaystack = (e) => {
    e.preventDefault();
    const pubErr = validateField('publicKey', publicKey); const secErr = validateField('secretKey', secretKey);
    if (pubErr || secErr) { setFieldErrors({ publicKey: pubErr, secretKey: secErr }); return; }
    if (reauthToken) { doSavePaystack(reauthToken); } else { reauth('paystack', doSavePaystack); }
  };

  const handleCancelPaystack = () => {
    setIsActive(originalPaystack.isActive);
    setPublicKey(originalPaystack.publicKey);
    setSecretKey('');
    setHasSecretKey(originalPaystack.hasSecretKey);
    setFieldErrors({});
  };

  const hasPaystackChanges =
    isActive !== originalPaystack.isActive ||
    publicKey.trim() !== originalPaystack.publicKey ||
    secretKey.trim() !== '';

  const doSaveCashier = async (token) => {
    setSavingCashier(true); setError(null);
    try {
      const response = await fetch(`${API_BASE_URL}/finance/settings/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}`, 'X-Action-Token': token },
        body: JSON.stringify({
          enable_cashier_sessions: cashierEnabled,
          momo_variance_tolerance: parseFloat(momoTolerance || 0).toFixed(2),
          bank_variance_tolerance: parseFloat(bankTolerance || 0).toFixed(2),
        }),
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data?.detail || data?.error || 'Failed to save.'); }
      setOriginalCashier({ enabled: cashierEnabled, momoTolerance: momoTolerance, bankTolerance: bankTolerance });
      setSuccessCashier(true); dismissSuccess();
    } catch (err) { setError(err.message || 'Failed to save cashier settings.'); }
    finally { setSavingCashier(false); setReauthToken(''); }
  };

  const handleSaveCashier = (e) => {
    e.preventDefault();
    if (reauthToken) { doSaveCashier(reauthToken); } else { reauth('cashier', doSaveCashier); }
  };

  const handleCancelCashier = () => {
    setCashierEnabled(originalCashier.enabled);
    setMomoTolerance(originalCashier.momoTolerance);
    setBankTolerance(originalCashier.bankTolerance);
  };

  const hasCashierChanges =
    cashierEnabled !== originalCashier.enabled ||
    momoTolerance !== originalCashier.momoTolerance ||
    bankTolerance !== originalCashier.bankTolerance;

  if (loading) {
    return (
      <div className="finance-settings-loading">
        <RefreshCw size={32} className="spin-animation" style={{ color: '#00d2ff' }} />
        <span>Loading finance settings...</span>
      </div>
    );
  }

  return (
    <div className="finance-settings-page">



      {/* Tabs */}
      <div className="finance-settings-tabs" style={{ marginBottom: '1.5rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('gateway')}
          className={`finance-settings-tab ${activeTab === 'gateway' ? 'active' : ''}`}
        >
          <Globe size={16} />
          Payment Gateway
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cashier')}
          className={`finance-settings-tab ${activeTab === 'cashier' ? 'active' : ''}`}
        >
          <Wallet size={16} />
          Cashier Drawer
        </button>
      </div>

      {activeTab === 'gateway' && (
        <div className="finance-minimalist-card finance-settings-card" style={{ padding: '1.5rem' }}>
          <form onSubmit={handleSavePaystack}>
            

            <div className="finance-settings-toggle-row" style={{ padding: '1rem 0' }}>
              <div className="finance-settings-toggle-text">
                <h3>Accept Online Payments</h3>
                <p>Allow parents and students to pay fees through Paystack.</p>
              </div>
              <div className="finance-settings-toggle-group">
                <span className="finance-settings-toggle-label">
                  {isActive ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!hasSubscriptionFeature('finance_online')) {
                      setPremiumUpsellModalOpen(true);
                      return;
                    }
                    setIsActive((v) => !v);
                  }}
                  disabled={savingPaystack}
                  aria-pressed={isActive}
                  aria-label="Toggle Paystack payments"
                  className={`finance-minimalist-toggle ${isActive ? 'is-on' : ''} ${savingPaystack ? 'is-disabled' : ''}`}
                >
                  <span className="finance-minimalist-toggle-knob" />
                </button>
                {!hasSubscriptionFeature('finance_online') && <span style={{fontSize: '14px', marginLeft: '8px'}}>🔒</span>}
              </div>
            </div>

            <div className="finance-settings-form-grid" style={{ marginBottom: '1rem' }}>
              <div className="finance-settings-form-group">
                <label className="finance-settings-label" htmlFor="publicKey">
                  <Key size={14} /> Public Key
                </label>
                <input
                  id="publicKey"
                  type="text"
                  value={publicKey}
                  onChange={handlePublicKeyChange}
                  placeholder="pk_live_... or pk_test_..."
                  disabled={savingPaystack}
                  className={`finance-settings-input ${fieldErrors.publicKey ? 'has-error' : ''}`}
                />
                {fieldErrors.publicKey && (
                  <span className="finance-settings-field-error">{fieldErrors.publicKey}</span>
                )}
              </div>

              <div className="finance-settings-form-group">
                <label className="finance-settings-label" htmlFor="secretKey">
                  <Lock size={14} /> Secret Key
                </label>
                <input
                  id="secretKey"
                  type="password"
                  value={secretKey}
                  onChange={handleSecretKeyChange}
                  placeholder={hasSecretKey ? '•••••••• (saved)' : 'sk_live_... or sk_test_...'}
                  disabled={savingPaystack}
                  className={`finance-settings-input ${fieldErrors.secretKey ? 'has-error' : ''}`}
                />
                {fieldErrors.secretKey && (
                  <span className="finance-settings-field-error">{fieldErrors.secretKey}</span>
                )}
              </div>
            </div>

            {publicKey.trim() !== '' && (
              <div className="finance-settings-env-badge" style={{ marginBottom: '1rem' }}>
                {isLiveMode ? (
                  <><Globe size={14} /><span>Live Environment — real transactions will be processed.</span></>
                ) : isTestMode ? (
                  <><Globe size={14} /><span>Test Environment — no real money will be charged.</span></>
                ) : (
                  <><AlertTriangle size={14} /><span>Unrecognized key format.</span></>
                )}
              </div>
            )}

            <div className="finance-settings-security-note" style={{ marginBottom: '1.25rem' }}>
              <div className="finance-settings-security-icon">
                <Info size={16} />
              </div>
              <div className="finance-settings-security-content">
                <h4>Security Notice</h4>
                <p>Secret keys are encrypted on save and never returned to the frontend.</p>
              </div>
            </div>

            <div className="finance-settings-form-actions">
              <button
                type="button"
                onClick={handleCancelPaystack}
                disabled={!hasPaystackChanges || savingPaystack}
                className="finance-minimalist-btn finance-minimalist-btn-secondary"
              >
                <X size={16} /> Cancel
              </button>
              <button
                type="submit"
                disabled={savingPaystack || !hasPaystackChanges}
                className="finance-minimalist-btn finance-settings-save-btn"
              >
                {savingPaystack ? (
                  <><RefreshCw size={18} className="spin-animation" /> Saving...</>
                ) : (
                  'Save Gateway'
                )}
              </button>
            </div>
          </form>
          {successPaystack && <div style={{ color: '#22c55e', fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}><CheckCircle2 size={14} /> Gateway settings saved.</div>}
          {error && activeTab === 'gateway' && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}><AlertTriangle size={14} /> {error}</div>}
        </div>
      )}

      {activeTab === 'cashier' && (
        <div className="finance-minimalist-card finance-settings-card" style={{ padding: '1.5rem' }}>
          <form onSubmit={handleSaveCashier}>
     
            <div className="finance-settings-toggle-row" style={{ padding: '1rem 0' }}>
              <div className="finance-settings-toggle-text">
                <h3>Require Cashier Shift</h3>
                <p>Cashiers must open a session before recording any payments.</p>
              </div>
              <div className="finance-settings-toggle-group">
                <span className="finance-settings-toggle-label">
                  {cashierEnabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  onClick={() => setCashierEnabled((v) => !v)}
                  disabled={savingCashier}
                  aria-pressed={cashierEnabled}
                  aria-label="Toggle cashier sessions"
                  className={`finance-minimalist-toggle ${cashierEnabled ? 'is-on' : ''} ${savingCashier ? 'is-disabled' : ''}`}
                >
                  <span className="finance-minimalist-toggle-knob" />
                </button>
              </div>
            </div>

            {cashierEnabled && (
              <>
                <div style={{
                  padding: '0.9rem 1rem', marginBottom: '1.25rem',
                  background: 'rgba(0,210,255,0.04)', border: '1px solid rgba(0,210,255,0.12)',
                  borderRadius: '8px', display: 'flex', gap: '0.75rem', alignItems: 'flex-start',
                }}>
                  <Info size={16} color="#00d2ff" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: '#cbd5e1' }}>
                      What is a tolerance?
                    </h4>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.55 }}>
                      At the end of a shift, the cashier counts the actual money in the drawer.
                      If the counted amount is <strong style={{ color: '#e2e8f0' }}>close enough</strong> to what the system expected,
                      the session is marked balanced. The tolerance is the maximum difference you'll accept as "close enough."
                    </p>
                  </div>
                </div>

                <div className="finance-settings-form-grid" style={{ marginBottom: '1rem' }}>
                  <div className="finance-settings-form-group">
                    <label className="finance-settings-label" htmlFor="momoTolerance">
                      Mobile Money tolerance (GH₵)
                    </label>
                    <input
                      id="momoTolerance"
                      type="number"
                      min="0"
                      step="0.01"
                      value={momoTolerance}
                      onChange={(e) => setMomoTolerance(e.target.value)}
                      disabled={savingCashier}
                      className="finance-settings-input"
                    />
                    <span className="finance-settings-help-text">
                      {momoTolerance === '0.00' || momoTolerance === '0' || parseFloat(momoTolerance) === 0 ? (
                        'Zero tolerance — every pesewa must match. Any difference flags a discrepancy.'
                      ) : (
                        <>Up to GH₵ {parseFloat(momoTolerance).toFixed(2)} off is fine. Anything more flags a discrepancy.</>
                      )}
                    </span>
                  </div>

                  <div className="finance-settings-form-group">
                    <label className="finance-settings-label" htmlFor="bankTolerance">
                      Bank / Cheque tolerance (GH₵)
                    </label>
                    <input
                      id="bankTolerance"
                      type="number"
                      min="0"
                      step="0.01"
                      value={bankTolerance}
                      onChange={(e) => setBankTolerance(e.target.value)}
                      disabled={savingCashier}
                      className="finance-settings-input"
                    />
                    <span className="finance-settings-help-text">
                      {bankTolerance === '0.00' || bankTolerance === '0' || parseFloat(bankTolerance) === 0 ? (
                        'Zero tolerance — every pesewa must match. Any difference flags a discrepancy.'
                      ) : (
                        <>Up to GH₵ {parseFloat(bankTolerance).toFixed(2)} off is fine. Anything more flags a discrepancy.</>
                      )}
                    </span>
                  </div>
                </div>

                {(parseFloat(momoTolerance) > 0 || parseFloat(bankTolerance) > 0) && (
                  <div style={{
                    padding: '0.7rem 0.9rem', marginBottom: '1.25rem',
                    background: 'rgba(234, 179, 8, 0.06)', border: '1px solid rgba(234, 179, 8, 0.15)',
                    borderRadius: '8px', fontSize: '0.78rem', color: '#eab308',
                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                  }}>
                    <AlertTriangle size={14} />
                    <span>A tolerance above zero means small cash-counting differences will not block a cashier from closing their shift.</span>
                  </div>
                )}
              </>
            )}

            <div className="finance-settings-env-badge" style={{ marginBottom: '1.25rem', background: cashierEnabled ? 'rgba(34, 197, 94, 0.1)' : 'rgba(148, 163, 184, 0.1)', borderColor: cashierEnabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.2)', color: cashierEnabled ? '#22c55e' : '#94a3b8' }}>
              {cashierEnabled ? (
                <><CheckCircle2 size={14} /><span>All cashier sessions are logged for audit.</span></>
              ) : (
                <><AlertTriangle size={14} /><span>Payments can be recorded without an open cashier shift.</span></>
              )}
            </div>

            <div className="finance-settings-form-actions">
              <button
                type="button"
                onClick={handleCancelCashier}
                disabled={!hasCashierChanges || savingCashier}
                className="finance-minimalist-btn finance-minimalist-btn-secondary"
              >
                <X size={16} /> Cancel
              </button>
              <button
                type="submit"
                disabled={savingCashier || !hasCashierChanges}
                className="finance-minimalist-btn finance-settings-save-btn"
              >
                {savingCashier ? (
                  <><RefreshCw size={18} className="spin-animation" /> Saving...</>
                ) : (
                  'Save Cashier Settings'
                )}
              </button>
            </div>
{successCashier && <div style={{ color: '#22c55e', fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}><CheckCircle2 size={14} /> Cashier settings saved.</div>}
            {error && activeTab === 'cashier' && <div style={{ color: '#ef4444', fontSize: '0.8rem', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}><AlertTriangle size={14} /> {error}</div>}
          </form>
        </div>
      )}
      {/* Re-auth Modal */}
      {showReauth && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setShowReauth(false)}>
          <div style={{ background: '#1a1f2e', border: '1px solid rgba(0,210,255,0.2)', borderRadius: '12px', padding: '1.5rem', width: '400px', maxWidth: '90vw' }}
            onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '8px', background: 'rgba(0,210,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
 <Shield size={22} color="#00d2ff" />
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#e2e8f0' }}>Verify Your Identity</h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                  Enter your password to {reauthAction === 'paystack' ? 'save gateway settings' : 'modify cashier settings'}.
                </p>
              </div>
              <button type="button" onClick={() => setShowReauth(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.25rem' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleReauthSubmit}>
              <label htmlFor="reauthPassword" style={{ display: 'block', fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.4rem' }}>Password</label>
              <input id="reauthPassword" type="password" value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                placeholder="Enter your account password" autoFocus
                autoComplete="off"
                disabled={reauthLoading}
                style={{ width: '100%', padding: '0.65rem 0.75rem', background: 'rgba(255,255,255,0.05)', border: reauthError ? '1px solid #ef4444' : '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#e2e8f0', fontSize: '0.9rem', outline: 'none', boxSizing: 'border-box' }} />
              {reauthError && <p style={{ color: '#ef4444', fontSize: '0.75rem', margin: '0.4rem 0 0' }}>{reauthError}</p>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowReauth(false)} disabled={reauthLoading}
                  style={{ padding: '0.5rem 1rem', background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#94a3b8', cursor: 'pointer', fontSize: '0.85rem' }}>Cancel</button>
                <button type="submit" disabled={reauthLoading || !reauthPassword.trim()}
                  style={{ padding: '0.5rem 1.25rem', background: 'linear-gradient(135deg, #00d2ff, #3a7bd5)', border: 'none', borderRadius: '8px', color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: '0.85rem', opacity: reauthLoading ? 0.6 : 1 }}>
                  {reauthLoading ? <><RefreshCw size={14} className="spin-animation" /> Verifying...</> : 'Verify & Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      
      <PremiumModal
        isOpen={premiumUpsellModalOpen}
        onClose={() => setPremiumUpsellModalOpen(false)}
        title="Upgrade to Core Plan"
        size="medium"
        closeOnOverlayClick={true}
        footer={(
          <div className="u-flex u-justify-end u-gap-2">
            <button
              className="btn-premium"
              onClick={() => setPremiumUpsellModalOpen(false)}
              type="button"
            >
              Close
            </button>
          </div>
        )}
      >
        <div className="u-flex u-flex-col u-gap-2">
          <p>
            The <strong>Online Payment Gateway</strong> feature is not included in your current subscription plan.
          </p>
          <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #10b981', margin: '8px 0' }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              <em>💡 Sneak Peek: Enable the Online Payment Gateway to allow parents to pay school fees directly from the Parent Portal using Mobile Money or Debit/Credit Cards. Payments are instantly reconciled with their ward's ledger—zero manual data entry required!</em>
            </p>
          </div>
          <p>
            Please contact your school administrator to upgrade to the <strong>Core</strong>, <strong>Convenience</strong>, or <strong>Super Intelligence</strong> package.
          </p>
        </div>
      </PremiumModal>
    </div>
  );
}
