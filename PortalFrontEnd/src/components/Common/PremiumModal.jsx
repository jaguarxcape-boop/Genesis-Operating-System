import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import GlassCard from './GlassCard';
import './PremiumModal.css';

/**
 * PremiumModal
 * A glassmorphism modal with framer-motion animations.
 * Uses React Portal to ensure it renders at the root of the DOM,
 * escaping any layout-based stacking contexts.
 */
const PremiumModal = ({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  footer, 
  size = 'medium',
  maxWidth: customMaxWidth,
  closeOnOverlayClick = true 
}) => {
  const sizeMap = {
    small: '400px',
    medium: '600px',
    large: '900px'
  };

  const maxWidth = customMaxWidth || sizeMap[size] || sizeMap.medium;
  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <div className="modal-overlay-premium">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeOnOverlayClick ? onClose : undefined}
            className="modal-backdrop-premium"
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="modal-content-wrapper-premium"
            style={{ maxWidth }}
          >
            <GlassCard illuminated hover={false} className="modal-glass-container">
              <div className="modal-header-premium">
                <h3 className="modal-title-premium">{title}</h3>
                <button 
                  onClick={onClose}
                  className="modal-close-btn-premium"
                >
                  <X />
                </button>
              </div>
              
              <div className="modal-body-premium">
                {children}
              </div>

              {footer && (
                <div className="modal-footer-premium">
                  {footer}
                </div>
              )}
            </GlassCard>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
};

export default PremiumModal;

