import React, { createContext, useContext, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import PremiumModal from '../components/Common/PremiumModal';
import PremiumButton from '../components/Common/PremiumButton';
import './PremiumNotification.css';

const NotificationContext = createContext(null);

/**
 * Smart default durations by toast type.
 * success/info are brief confirmations; warnings and errors need more reading time.
 * Callers can override by passing an explicit duration as the third argument to notify().
 */
const DURATIONS = {
  success: 2500,
  info:    3000,
  warning: 6000,
  error:   8000,
};

export const PremiumNotificationProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [confirmConfig, setConfirmConfig] = useState(null);

  const notify = useCallback((message, type = 'info', duration) => {
    const resolvedDuration = duration ?? DURATIONS[type] ?? 5000;
    const id = Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message, type, duration: resolvedDuration }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, resolvedDuration);
  }, []);

  const confirm = useCallback((title, message, options = {}) => {
    return new Promise((resolve) => {
      setConfirmConfig({
        title,
        message,
        resolve,
        confirmText: options.confirmText || 'Confirm',
        cancelText: options.cancelText || 'Cancel',
        variant: options.variant || 'primary'
      });
    });
  }, []);

  const handleConfirm = () => {
    if (confirmConfig) {
      confirmConfig.resolve(true);
      setConfirmConfig(null);
    }
  };

  const handleCancel = () => {
    if (confirmConfig) {
      confirmConfig.resolve(false);
      setConfirmConfig(null);
    }
  };

  return (
    <NotificationContext.Provider value={{ notify, confirm }}>
      {children}
      
      {/* Global Toast Container */}
      <div className="premium-toast-container">
        <AnimatePresence>
          {toasts.map((toast) => {
            // Support structured error objects
            const isObject = typeof toast.message === 'object' && toast.message !== null;
            const header = isObject ? toast.message.code : (toast.type === 'error' ? 'SYSTEM_ALERT' : toast.type.toUpperCase());
            const content = isObject ? (toast.message.message || Object.values(toast.message)[0]?.[0] || Object.values(toast.message)[0] || 'Unknown Alert') : toast.message;
            const details = isObject ? toast.message.technical_details : null;

            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, x: 50, scale: 0.9 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 20, scale: 0.9 }}
                className={`premium-toast ${toast.type}`}
              >
                <div className="toast-icon">
                  {toast.type === 'success' && <CheckCircle2 size={22} />}
                  {toast.type === 'error' && <AlertCircle size={22} />}
                  {toast.type === 'warning' && <AlertTriangle size={22} />}
                  {toast.type === 'info' && <Info size={22} />}
                </div>
                
                <div className="toast-body">
                  <div className="toast-header">{header}</div>
                  <div className="toast-content">{content}</div>
                  {details && (
                    <div className="toast-details">
                      {details}
                    </div>
                  )}
                </div>

                <button 
                  className="toast-close" 
                  onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                >
                  <X size={16} />
                </button>

                {/* Animated progress bar showing remaining display time */}
                <div
                  className="toast-progress-bar"
                  style={{ animationDuration: `${toast.duration}ms` }}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Global Confirmation Modal */}
      <PremiumModal
        isOpen={!!confirmConfig}
        onClose={handleCancel}
        title={confirmConfig?.title || 'Confirm Action'}
        footer={
          <div className="u-flex u-gap-2">
            <PremiumButton variant="ghost" onClick={handleCancel}>
              {confirmConfig?.cancelText}
            </PremiumButton>
            <PremiumButton variant={confirmConfig?.variant} onClick={handleConfirm}>
              {confirmConfig?.confirmText}
            </PremiumButton>
          </div>
        }
      >
        <p className="admin-subtitle" style={{ fontSize: '1rem', color: 'rgba(255,255,255,0.8)' }}>
          {confirmConfig?.message}
        </p>
      </PremiumModal>
    </NotificationContext.Provider>
  );
};

export const usePremiumNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('usePremiumNotification must be used within a PremiumNotificationProvider');
  }
  return context;
};
