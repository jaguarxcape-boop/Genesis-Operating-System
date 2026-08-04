import React, { useState, useEffect } from 'react';
import { useAuthStore } from '../../../store/authStore';
import { API_BASE_URL } from '../../../api/config';
import {
  Settings,
  Shield,
  Info,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  BookOpen,
  PieChart,
  Briefcase,
  Landmark,
  RefreshCw
} from 'lucide-react';
import GlassCard from '../../../components/Common/GlassCard';
import { useTitle } from '../../../hooks/useTitle';
import '../AdminFinance.css';

export default function FinanceSettings() {
  useTitle('Finance Settings');
  const { accessToken, checkOnboardingStatus } = useAuthStore();
  const [isAdvanced, setIsAdvanced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/finance/settings/advanced-mode/`, {
          headers: { 'Authorization': `Bearer ${accessToken}` }
        });
        if (response.ok) {
          const data = await response.json();
          setIsAdvanced(data.is_advanced_finance_enabled);
        }
      } catch {
        setError("Failed to load settings.");
      } finally {
        setLoading(false);
      }
    };
    
    fetchSettings();
  }, [accessToken]);

  const handleToggle = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);
    const newValue = !isAdvanced;
    try {
      const response = await fetch(`${API_BASE_URL}/finance/settings/advanced-mode/`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ is_advanced_finance_enabled: newValue })
      });

      if (response.ok) {
        setIsAdvanced(newValue);
        setSuccess(true);
        // Refresh authStore to get updated schoolDetails in Sidebar
        await checkOnboardingStatus();
      } else {
        setError("Failed to update settings.");
      }
    } catch {
      setError("An error occurred while saving.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="container-premium">
        <div className="finance-settings-loading">
          <RefreshCw size={28} className="spin-animation" />
          <p>Loading finance settings...</p>
        </div>
      </div>
    );
  }

  const features = [
    { icon: BookOpen, label: 'Chart of Accounts', desc: 'Full double-entry ledger setup' },
    { icon: Briefcase, label: 'Budgeting', desc: 'Department & project budgets' },
    { icon: Landmark, label: 'Asset Management', desc: 'Fixed asset register & depreciation' },
    { icon: PieChart, label: 'Advanced Reporting', desc: 'Trial balance, P&L, balance sheet' }
  ];

  return (
    <div className="container-premium finance-settings-page">
      {/* Page Header */}
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Finance Settings</h1>
          <p className="admin-subtitle">Configure financial features and accounting modes for your institution.</p>
        </div>
        <div className="finance-settings-header-icon">
          <Settings size={24} />
        </div>
      </div>

      {/* Error / Success Alerts */}
      {error && (
        <div className="finance-alert finance-alert-error">
          <AlertTriangle size={20} className="finance-alert-icon" />
          <div>
            <h3>Error saving settings</h3>
            <p>{error}</p>
          </div>
        </div>
      )}

      {success && (
        <div className="finance-alert finance-alert-success">
          <CheckCircle2 size={20} className="finance-alert-icon" />
          <div>
            <h3>Settings Saved</h3>
            <p>Your finance configuration has been successfully updated.</p>
          </div>
        </div>
      )}

      {/* Main Settings Card */}
      <GlassCard className="finance-settings-card">
        {/* Card Header */}
        <div className="finance-settings-card-header">
          <div className="finance-settings-card-icon">
            <Shield size={22} />
          </div>
          <div>
            <h2>Enterprise Accounting Mode</h2>
            <p>
              Toggle this setting to enable full double-entry accounting, budgeting, asset management, and complex
              financial reporting. If disabled, the system will operate in a simplified billing-only mode suitable for
              basic schools.
            </p>
          </div>
        </div>

        {/* Toggle Row */}
        <div className={`finance-settings-toggle-row ${isAdvanced ? 'is-enabled' : ''}`}>
          <div className="finance-settings-toggle-text">
            <h3>Advanced Finance Features</h3>
            <span className={isAdvanced ? 'finance-status finance-status-enabled' : 'finance-status finance-status-disabled'}>
              {isAdvanced ? (
                <>
                  <CheckCircle2 size={13} /> Enabled — Full ERP capabilities are active
                </>
              ) : (
                <>
                  <XCircle size={13} /> Disabled — Running in simplified billing mode
                </>
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggle}
            disabled={saving}
            aria-pressed={isAdvanced}
            aria-label="Toggle Advanced Finance Mode"
            className={`finance-toggle ${isAdvanced ? 'is-on' : ''} ${saving ? 'is-saving' : ''}`}
          >
            <span className="finance-toggle-knob" />
          </button>
        </div>

        {/* Enterprise Feature List */}
        <div className="finance-settings-features">
          <h3 className="finance-settings-features-title">
            {isAdvanced ? 'Included with Enterprise mode' : 'What Enterprise mode unlocks'}
          </h3>
          <div className="finance-settings-features-grid">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.label} className={`finance-feature-chip ${isAdvanced ? 'is-active' : ''}`}>
                  <div className="finance-feature-icon">
                    <Icon size={18} />
                  </div>
                  <div>
                    <strong>{f.label}</strong>
                    <span>{f.desc}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Note Banner */}
        <div className="finance-settings-note">
          <Info size={18} className="finance-settings-note-icon" />
          <p>
            <strong>Note:</strong> Enabling Enterprise mode requires your finance team to have foundational accounting
            knowledge to manage the Chart of Accounts, Journals, and Trial Balances. The sidebar navigation will
            instantly update for all administrators upon saving.
          </p>
        </div>
      </GlassCard>
    </div>
  );
}

