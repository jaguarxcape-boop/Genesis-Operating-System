from pathlib import Path

p = Path('PortalFrontEnd/src/pages/Admin/Finance/FinanceSettings.jsx')
lines = p.read_text(encoding='utf-8').splitlines()

# Find the second occurrence of '  if (loading) {' which starts JSX return
jsx_start = None
count = 0
for i, line in enumerate(lines):
    if line.strip() == 'if (loading) {':
        count += 1
        if count == 2:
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
'''

if jsx_start is not None:
    new_lines = lines[:jsx_start] + new_jsx.splitlines()
    p.write_text('\n'.join(new_lines) + '\n', encoding='utf-8')
    print('rewrote JSX start, lines:', len(new_lines))
else:
    print('could not find JSX start')
