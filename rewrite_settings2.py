from pathlib import Path

p = Path('PortalFrontEnd/src/pages/Admin/Finance/FinanceSettings.jsx')
text = p.read_text(encoding='utf-8')
lines = text.splitlines()

# Find the first '  return (' after handlers
jsx_start = None
for i, line in enumerate(lines):
    if line.strip() == 'return (' and i > 50:
        jsx_start = i
        break

new_jsx = '''  if (loading) {
    return (
      <div className="finance-settings-loading">
        <RefreshCw size={32} className="spin-animation" style={{ color: '#00d2ff' }} />
        <span>Loading finance settings...</span>
      </div>
    );
  }

  return (
    <div className="finance-settings-page">
      <div className="finance-settings-header" style={{ marginBottom: '1.5rem' }}>
        <div className="finance-settings-header-content">
          <div className="finance-settings-header-icon">
            <CreditCard size={24} />
          </div>
          <div>
            <h1 className="finance-settings-title">Finance Settings</h1>
            <p className="finance-settings-subtitle">
              Configure payment gateway and cashier drawer controls.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="finance-alert finance-alert-error">
          <div className="finance-alert-icon">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3>Error</h3>
            <p>{error}</p>
          </div>
        </div>
      )}

      {(successPaystack || successCashier) && (
        <div className="finance-alert finance-alert-success">
          <div className="finance-alert-icon">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <h3>Saved</h3>
            <p>Your changes have been saved successfully.</p>
          </div>
        </div>
      )}

      <div className="finance-settings-tabs" style={{ marginBottom: '1.5rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('gateway')}
          className={inance-settings-tab }
        >
          <Globe size={16} />
          Payment Gateway
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cashier')}
          className={inance-settings-tab }
        >
          <Wallet size={16} />
          Cashier Drawer
        </button>
      </div>

      {activeTab === 'gateway' && (
        <div className="finance-minimalist-card finance-settings-card" style={{ padding: '1.5rem' }}>
          <form onSubmit={handleSavePaystack}>
            <div className="finance-settings-card-header" style={{ marginBottom: '1.25rem' }}>
              <div className="finance-minimalist-icon-box" style={{ width: '2.5rem', height: '2.5rem' }}>
                <Shield size={20} />
              </div>
              <div>
                <h2 className="finance-minimalist-title">Paystack Configuration</h2>
                <p className="finance-minimalist-desc">
                  Enable online payments and set your API keys.
                </p>
              </div>
            </div>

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
                  onClick={() => setIsActive((v) => !v)}
                  disabled={savingPaystack}
                  aria-pressed={isActive}
                  aria-label="Toggle Paystack payments"
                  className={inance-minimalist-toggle  }
                >
                  <span className="finance-minimalist-toggle-knob" />
                </button>
              </div>
            </div>

            <div className="finance-settings-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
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
                  className={inance-settings-input }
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
                  className={inance-settings-input }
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

            <div className="finance-settings-form-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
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
        </div>
      )}

      {activeTab === 'cashier' && (
        <div className="finance-minimalist-card finance-settings-card" style={{ padding: '1.5rem' }}>
          <form onSubmit={handleSaveCashier}>
            <div className="finance-settings-card-header" style={{ marginBottom: '1.25rem' }}>
              <div className="finance-minimalist-icon-box" style={{ width: '2.5rem', height: '2.5rem' }}>
                <Wallet size={20} />
              </div>
              <div>
                <h2 className="finance-minimalist-title">Cashier Drawer Sessions</h2>
                <p className="finance-minimalist-desc">
                  Require cashiers to open a shift before taking payments.
                </p>
              </div>
            </div>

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
                  className={inance-minimalist-toggle  }
                >
                  <span className="finance-minimalist-toggle-knob" />
                </button>
              </div>
            </div>

            {cashierEnabled && (
              <div className="finance-settings-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div className="finance-settings-form-group">
                  <label className="finance-settings-label" htmlFor="momoTolerance">
                    Mobile Money Tolerance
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
                    Allowable variance before a session is marked as a discrepancy.
                  </span>
                </div>

                <div className="finance-settings-form-group">
                  <label className="finance-settings-label" htmlFor="bankTolerance">
                    Bank / Cheque Tolerance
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
                    Allowable variance before a session is marked as a discrepancy.
                  </span>
                </div>
              </div>
            )}

            <div className="finance-settings-env-badge" style={{ marginBottom: '1.25rem', background: cashierEnabled ? 'rgba(34, 197, 94, 0.1)' : 'rgba(148, 163, 184, 0.1)', borderColor: cashierEnabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(148, 163, 184, 0.2)', color: cashierEnabled ? '#22c55e' : '#94a3b8' }}>
              {cashierEnabled ? (
                <><CheckCircle2 size={14} /><span>All cashier sessions are logged for audit.</span></>
              ) : (
                <><AlertTriangle size={14} /><span>Payments can be recorded without an open cashier shift.</span></>
              )}
            </div>

            <div className="finance-settings-form-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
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
          </form>
        </div>
      )}
    </div>
  );
}
'''

if jsx_start is not None:
    new_lines = lines[:jsx_start - 1] + new_jsx.splitlines()
    p.write_text('\n'.join(new_lines) + '\n', encoding='utf-8')
    print('rewrote JSX, total lines:', len(new_lines))
else:
    print('could not find JSX start')
