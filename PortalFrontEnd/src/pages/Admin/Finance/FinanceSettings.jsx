import React, { useState, useEffect, useRef } from 'react';
import { useAuthStore } from '../../../store/authStore';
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
  FlaskConical
} from 'lucide-react';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminFinance.css';

export default function FinanceSettings() {
  useTitle('Payment Gateways');
  const { accessToken } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  // Paystack State
  const [isActive, setIsActive] = useState(false);
  const [publicKey, setPublicKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [hasSecretKey, setHasSecretKey] = useState(false); // Indicates if backend already has it securely stored
  const [isDirty, setIsDirty] = useState(false); // Unsaved changes flag

  const successTimerRef = useRef(null);

  // Auto-dismiss success message after 5 seconds
  useEffect(() => {
    if (success) {
      successTimerRef.current = setTimeout(() => {
        setSuccess(false);
      }, 5000);
    }
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, [success]);

  useEffect(() => {
    const fetchGatewayConfig = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/finance/payment-gateways/paystack/`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (response.ok) {
          const data = await response.json();
          setIsActive(data.is_active || false);
          setPublicKey(data.public_key || '');
          setHasSecretKey(data.has_secret_key || false);
        }
      } catch {
        setError("Failed to load gateway configuration.");
      } finally {
        setLoading(false);
      }
    };

    fetchGatewayConfig();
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
    setIsDirty(true);
    const err = validateField('publicKey', value);
    setFieldErrors(prev => ({ ...prev, publicKey: err }));
  };

  const handleSecretKeyChange = (e) => {
    const value = e.target.value;
    setSecretKey(value);
    setIsDirty(true);
    const err = validateField('secretKey', value);
    setFieldErrors(prev => ({ ...prev, secretKey: err }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(false);
    setFieldErrors({});

    // 0. Format Validation
    const publicKeyError = validateField('publicKey', publicKey);
    const secretKeyError = validateField('secretKey', secretKey);

    if (publicKeyError || secretKeyError) {
      setFieldErrors({
        publicKey: publicKeyError,
        secretKey: secretKeyError
      });
      setSaving(false);
      return;
    }

    // 1. Verify Secret Key if a new one is provided
    if (secretKey.trim() !== '') {
      try {
        const verifyRes = await fetch(`${API_BASE_URL}/finance/payment-gateways/verify_paystack/`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ secret_key: secretKey })
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok || !verifyData.valid) {
          setError(verifyData.error || "Invalid Paystack Secret Key.");
          setSaving(false);
          return; // Abort save
        }
      } catch {
        setError("Network error during verification.");
        setSaving(false);
        return;
      }
    }

    const payload = {
      is_active: isActive,
      public_key: publicKey,
    };

    // Only send secret key if it was updated
    if (secretKey.trim() !== '') {
      payload.secret_key = secretKey;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/finance/payment-gateways/paystack/`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        setSuccess(true);
        setIsDirty(false);
        if (secretKey.trim() !== '') {
            setHasSecretKey(true);
            setSecretKey(''); // Clear it from memory after save
        }
      } else {
        const errData = await response.json();
        setError(errData.detail || errData.error || "Failed to update gateway settings.");
      }
    } catch {
      setError("An error occurred while saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = () => {
    setIsActive(!isActive);
    setIsDirty(true);
  };

  const dismissError = () => setError(null);
  const dismissSuccess = () => setSuccess(false);

  const isLiveMode = publicKey.trim().startsWith('pk_live_');

  if (loading) {
    return (
      <div className="container-premium">
        <div className="finance-settings-loading" aria-label="Loading gateway configuration">
          <div className="finance-settings-skeleton">
            <div className="skeleton-block skeleton-header" />
            <div className="skeleton-block skeleton-line" />
            <div className="skeleton-block skeleton-line short" />
            <div className="skeleton-block skeleton-card" />
            <div className="skeleton-block skeleton-card" />
            <div className="skeleton-block skeleton-button" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container-premium finance-settings-page">
      {/* Page Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Payment Gateways</h1>
          <p className="admin-subtitle">Configure online payment providers for the student and parent portal.</p>
        </div>
        <div className="finance-settings-header-icon">
          <CreditCard size={24} />
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="finance-settings-alert alert-error" role="alert">
          <AlertTriangle size={20} className="finance-settings-alert-icon" />
          <div className="finance-settings-alert-content">
            <h3>Configuration Error</h3>
            <p>{error}</p>
          </div>
          <button
            type="button"
            className="finance-settings-alert-dismiss"
            onClick={dismissError}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Success Alert */}
      {success && (
        <div className="finance-settings-alert alert-success" role="status">
          <CheckCircle2 size={20} className="finance-settings-alert-icon" />
          <div className="finance-settings-alert-content">
            <h3>Configuration Saved</h3>
            <p>Your payment gateway settings have been securely updated.</p>
          </div>
          <button
            type="button"
            className="finance-settings-alert-dismiss"
            onClick={dismissSuccess}
            aria-label="Dismiss success message"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Unsaved Changes Alert */}
      {isDirty && !error && !success && (
        <div className="finance-settings-alert alert-warning" role="alert" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)', color: '#fbbf24' }}>
          <AlertTriangle size={20} className="finance-settings-alert-icon" />
          <div className="finance-settings-alert-content">
            <h3>Unsaved Changes</h3>
            <p>You have unsaved changes. Please click 'Save Configuration' to apply them.</p>
          </div>
        </div>
      )}

      <div className="finance-minimalist-card finance-settings-card">
        {/* Card Header */}
        <div className="finance-settings-card-header">
          <div className="finance-minimalist-icon-box">
            <Shield size={22} />
          </div>
          <div>
            <h2 className="finance-minimalist-title">Paystack Integration</h2>
            <p className="finance-minimalist-desc">
              Enable seamless digital payments via Mobile Money and Credit Cards across Ghana and Africa.
              API keys are encrypted and stored securely.
            </p>
          </div>
        </div>

        {/* Status Row */}
        <div className="finance-settings-status-row">
          <div className="finance-settings-status-info">
            <h3 className="finance-settings-status-title">Integration Status</h3>
            {hasSecretKey ? (
              <span className="finance-settings-status-pill status-verified">
                <CheckCircle2 size={14} /> Verified Account Connected
              </span>
            ) : (
              <span className="finance-settings-status-pill status-unverified">
                <AlertTriangle size={14} /> Unverified (Keys Required)
              </span>
            )}
          </div>

          <div className="finance-settings-toggle-group">
            <span className="finance-settings-toggle-label">
              {isActive ? 'Portal Payments Active' : 'Portal Payments Disabled'}
            </span>
            <button
              type="button"
              onClick={handleToggleActive}
              disabled={saving || !hasSecretKey}
              aria-pressed={isActive}
              aria-label="Toggle portal payments"
              className={`finance-minimalist-toggle ${isActive ? 'is-on' : ''} ${(saving || !hasSecretKey) ? 'is-disabled' : ''}`}
            >
              <span className="finance-minimalist-toggle-knob" />
            </button>
          </div>
        </div>

        {/* Environment Badge */}
        {publicKey.trim() !== '' && (
          <div className="finance-settings-env-badge">
            {isLiveMode ? (
              <>
                <Globe size={14} />
                <span>Live Mode — Real transactions will be processed</span>
              </>
            ) : (
              <>
                <FlaskConical size={14} />
                <span>Test Mode — Sandbox environment, no real charges</span>
              </>
            )}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSave} className="finance-settings-form" noValidate>
          <div className={`finance-settings-form-group ${fieldErrors.publicKey ? 'has-error' : ''}`}>
            <label className="finance-settings-form-label" htmlFor="paystack-public-key">
              <Key size={16} />
              Public Key
            </label>
            <input
              id="paystack-public-key"
              type="text"
              value={publicKey}
              onChange={handlePublicKeyChange}
              placeholder="pk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              className="finance-minimalist-input"
              required={isActive}
              autoComplete="off"
              data-1p-ignore
              aria-invalid={!!fieldErrors.publicKey}
              aria-describedby={fieldErrors.publicKey ? "public-key-error" : undefined}
            />
            {fieldErrors.publicKey && (
              <p className="finance-settings-field-error" id="public-key-error">
                <AlertTriangle size={12} />
                {fieldErrors.publicKey}
              </p>
            )}
          </div>

          <div className={`finance-settings-form-group ${fieldErrors.secretKey ? 'has-error' : ''}`}>
            <label className="finance-settings-form-label" htmlFor="paystack-secret-key">
              <Lock size={16} />
              Secret Key
            </label>
            <input
              id="paystack-secret-key"
              type="password"
              value={secretKey}
              onChange={handleSecretKeyChange}
              placeholder={hasSecretKey ? "•••••••••••••••••••••••••••••••••••••••• (Encrypted on Server)" : "sk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}
              className="finance-minimalist-input"
              required={isActive && !hasSecretKey}
              autoComplete="new-password"
              data-1p-ignore
              aria-invalid={!!fieldErrors.secretKey}
              aria-describedby={fieldErrors.secretKey ? "secret-key-error" : undefined}
            />
            {fieldErrors.secretKey && (
              <p className="finance-settings-field-error" id="secret-key-error">
                <AlertTriangle size={12} />
                {fieldErrors.secretKey}
              </p>
            )}
            {hasSecretKey && !secretKey && (
              <p className="finance-settings-form-hint">
                A valid secret key is already stored securely. Only enter a new key if you need to override the existing one.
              </p>
            )}
          </div>

          <div className="finance-settings-form-actions">
            <button
              type="submit"
              disabled={saving}
              className="finance-minimalist-btn finance-settings-save-btn"
            >
              {saving ? (
                <><RefreshCw size={18} className="spin-animation" /> Saving...</>
              ) : (
                'Save Configuration'
              )}
            </button>
          </div>
        </form>

        {/* Security Notice */}
        <div className="finance-settings-security-note">
          <div className="finance-settings-security-icon">
            <Info size={16} />
          </div>
          <div className="finance-settings-security-content">
            <h4>Security Notice</h4>
            <p>
              Secret keys are never returned to the frontend. They are immediately encrypted using Fernet cryptography
              upon saving and are decrypted in memory only when generating payment webhooks.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
