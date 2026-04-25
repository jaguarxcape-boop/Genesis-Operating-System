import React from 'react';
import { ShieldAlert, BookOpen, Clock, Lock } from 'lucide-react';
import './StatusShield.css';

const StatusShield = ({ status }) => {
  const isLeave = status === 'ON_LEAVE' || status === 'SABBATICAL';
  
  const getStatusLabel = () => {
    switch(status) {
      case 'ON_LEAVE': return 'Study Leave';
      case 'SABBATICAL': return 'Sabbatical';
      default: return 'Restricted Access';
    }
  };

  return (
    <div className="status-shield-overlay">
      <div className="shield-content slide-in-bottom">
        <div className="shield-icon-ring">
          <Lock className="u-w-10 u-h-10 u-text-accent-gold" />
        </div>
        
        <div className="shield-header">
          <h2 className="shield-title">Institutional Access Restricted</h2>
          <p className="shield-subtitle">
            Operational mapping is currently suspended for accounts on 
            <span className="u-text-accent-gold u-font-bold u-ml-1">{getStatusLabel()}</span>
          </p>
        </div>

        <div className="shield-message-card">
          <ShieldAlert className="u-w-5 u-h-5 u-text-accent-gold u-flex-shrink-0" />
          <p>
            Your faculty account is formally recognized as being away from active duty. 
            Access to student records, grades, and academic tools is disabled to preserve institutional data integrity during your absence.
          </p>
        </div>

        <div className="shield-steps">
          <div className="shield-step">
            <Clock className="u-w-4 u-h-4 u-text-accent-gold" />
            <span>Access will be restored upon your return to <strong>Active Duty</strong>.</span>
          </div>
          <div className="shield-step">
            <BookOpen className="u-w-4 u-h-4 u-text-emerald-500" />
            <span>Direct your reporting queries to the <strong>Office of Administration</strong>.</span>
          </div>
        </div>

        <div className="shield-footer">
          <p>© {new Date().getFullYear()} St. Francis Governance Suite</p>
        </div>
      </div>
    </div>
  );
};

export default StatusShield;
