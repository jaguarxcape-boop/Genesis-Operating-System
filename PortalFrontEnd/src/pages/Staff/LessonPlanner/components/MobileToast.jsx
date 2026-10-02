import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export default function MobileToast({ message, type = 'info', actionLabel, onAction, onClose }) {
  if (!message) return null;

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={18} className="toast-icon text-emerald" />;
      case 'error':
      case 'warning':
        return <AlertCircle size={18} className="toast-icon text-danger" />;
      default:
        return <Info size={18} className="toast-icon text-accent" />;
    }
  };

  return (
    <div className={`mobile-toast mobile-toast--${type}`} role="alert">
      <div className="mobile-toast-content">
        {getIcon()}
        <span className="mobile-toast-text">{message}</span>
      </div>
      <div className="mobile-toast-actions">
        {actionLabel && onAction && (
          <button type="button" className="mobile-toast-btn" onClick={onAction}>
            {actionLabel}
          </button>
        )}
        {onClose && (
          <button type="button" className="mobile-toast-dismiss" onClick={onClose} aria-label="Dismiss">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
