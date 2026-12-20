import React, { createContext, useContext, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/Dialog';
import { Button } from '../components/ui/Button';
import { playSound } from '../utils/soundEngine';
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
    const id = Math.random().toString(36).slice(2, 11);
    setToasts((prev) => [...prev, { id, message, type, duration: resolvedDuration }]);

    if (type === 'success') playSound('success');
    else if (type === 'error') playSound('error');
    else playSound('notify');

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
                role={toast.type === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, x: 40, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                drag="x"
                dragConstraints={{ left: 0, right: 200 }}
                dragElastic={{ left: 0.05, right: 0.5 }}
                onDragEnd={(_, info) => {
                  if (info.offset.x > 75 || info.velocity.x > 400) {
                    setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                  }
                }}
                className={`premium-toast ${toast.type}`}
              >
                <div className="toast-icon" aria-hidden="true">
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
                  type="button"
                  aria-label="Dismiss notification"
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

      {/* Global Accessible Confirmation Modal */}
      <Dialog open={!!confirmConfig} onOpenChange={(open) => { if (!open) handleCancel(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmConfig?.title || 'Confirm Action'}</DialogTitle>
            {confirmConfig?.message && (
              <DialogDescription className="pt-1 text-sm text-fg-secondary">
                {confirmConfig.message}
              </DialogDescription>
            )}
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={handleCancel}>
              {confirmConfig?.cancelText || 'Cancel'}
            </Button>
            <Button
              variant={confirmConfig?.variant === 'danger' ? 'danger' : 'primary'}
              onClick={handleConfirm}
            >
              {confirmConfig?.confirmText || 'Confirm'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
