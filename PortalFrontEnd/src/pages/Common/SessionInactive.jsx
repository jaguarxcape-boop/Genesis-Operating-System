import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTitle } from '../../hooks/useTitle';
import { PATHS } from '../../routes/paths';
import { ShieldAlert, RefreshCw, LogOut, FileText } from 'lucide-react';
import './SessionInactive.css';

export default function SessionInactive({ message }) {
  useTitle('Portal Access Restricted');
  const navigate = useNavigate();

  return (
    <div className="session-inactive-container">
      <div className="inactive-glass">
        <div className="status-label">SECURITY SIGNAL: RED</div>
        
        <div className="inactive-icon-wrapper">
          <ShieldAlert size={64} className="icon-pulse" />
          <div className="icon-glow"></div>
        </div>

        <h1 className="inactive-title">Access Restricted</h1>
        
        <p className="inactive-message">
          {message || "The current academic session has been deactivated by the administration. Portal features are restricted until a new term is initialized."}
        </p>

        <div className="inactive-actions">
          <button 
            className="btn-premium-refresh"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={18} />
            Synchronize
          </button>
          
          <button 
            className="btn-premium-vault"
            onClick={() => navigate(PATHS.STUDENT.RESULTS)}
          >
            <FileText size={18} />
            Academic Vault
          </button>

          <button 
            className="btn-premium-outline"
            onClick={() => navigate(PATHS.AUTH.LOGIN)}
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>

        <div className="inactive-footer">
          Institutional Security & Academic Integrity Module
        </div>
      </div>
      
      {/* Background Ambience */}
      <div className="ambient-blob red"></div>
      <div className="ambient-blob gold"></div>
    </div>
  );
}

