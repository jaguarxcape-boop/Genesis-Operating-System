import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTitle } from '../../hooks/useTitle';
import { PATHS } from '../../routes/paths';
import { MoveLeft, HelpCircle } from 'lucide-react';
import './NotFound.css';

export default function NotFound() {
  useTitle('Page Not Found');
  const navigate = useNavigate();

  return (
    <div className="not-found-container">
      <div className="not-found-glass">
        <div className="error-code">404</div>
        <div className="error-icon">
          <HelpCircle size={80} strokeWidth={1.5} />
        </div>
        <h1 className="error-title">Page Not Found</h1>
        <p className="error-message">
          The requested resource could not be found or has been moved to a new location.
        </p>
        <div className="error-actions">
          <button 
            className="btn-back-home"
            onClick={() => navigate(PATHS.COMMON.DASHBOARD)}
          >
            <MoveLeft size={20} />
            Return to Dashboard
          </button>
        </div>
      </div>
      
      {/* Dynamic Background Elements */}
      <div className="bg-blob blob-1"></div>
      <div className="bg-blob blob-2"></div>
    </div>
  );
}

