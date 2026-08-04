import React from 'react';
import { ShieldAlert, CheckCircle2, Circle, Settings, RefreshCw } from 'lucide-react';
import './GovernanceLock.css';

export default function GovernanceLock({ roadmap, onSetupClick, onResyncClick }) {
  
  const ChecklistItem = ({ label, active }) => (
    <li className={`gov-lock-check-item ${active ? 'active' : 'pending'}`}>
      {active ? <CheckCircle2 className="gov-check-icon" /> : <Circle className="gov-check-icon" />}
      <span className="gov-check-label">{label}</span>
    </li>
  );

  return (
    <div className="gov-lock-wrapper">
      <div className="gov-lock-card">
        <div className="gov-lock-glow" />
        
        <header className="gov-lock-header">
          <div className="gov-lock-icon-container">
            <ShieldAlert className="gov-lock-shield" />
          </div>
          <div className="gov-lock-badge">LOCKED</div>
        </header>

        <div className="gov-lock-typography">
          <h2 className="gov-lock-title">Governance Protection Enabled</h2>
          <p className="gov-lock-subtitle">
            Personnel records cannot be created until the Academic Governance Core has been configured.
          </p>
        </div>

        <div className="gov-lock-checklist-section">
          <h3 className="gov-lock-section-title">Governance Checklist</h3>
          <ul className="gov-lock-checklist">
            <ChecklistItem label="Institution Profile" active={roadmap?.identity_ready} />
            <ChecklistItem label="Academic Year" active={roadmap?.temporal_ready} />
            <ChecklistItem label="Departments" active={roadmap?.depts_ready} />
            <ChecklistItem label="Programme Structure" active={roadmap?.curriculum_ready} />
            <ChecklistItem label="Forms & Templates" active={roadmap?.forms_ready} />
          </ul>
        </div>

        <hr className="gov-lock-divider" />

        <div className="gov-lock-status-section">
          <h3 className="gov-lock-section-title">Current Status</h3>
          <div className="gov-lock-status-box">
            <span className="gov-status-dot yellow" />
            Waiting for institutional governance setup.
          </div>
          <p className="gov-lock-status-hint">
            The People & Identity module will automatically unlock once the required academic architecture has been detected.
          </p>
          <div className="gov-lock-sync-time">
            Last Synchronization<br />
            <strong>Today • {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
          </div>
        </div>

        <div className="gov-lock-actions">
          <button className="gov-btn-primary" onClick={onSetupClick} aria-label="Setup Academic Core">
            <Settings className="gov-btn-icon" /> Setup Academic Core
          </button>
          <button className="gov-btn-secondary" onClick={onResyncClick} aria-label="Re-check Governance">
            <RefreshCw className="gov-btn-icon" /> Re-check Governance
          </button>
        </div>
      </div>
    </div>
  );
}
