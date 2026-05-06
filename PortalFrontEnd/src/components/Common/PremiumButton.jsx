import React from 'react';
import { motion } from 'framer-motion';
import './PremiumButton.css';

const PremiumButton = ({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  onClick, 
  className = '', 
  loading = false,
  fullWidth = false,
  disabled,
  ...props 
}) => {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      whileHover={{ scale: 1.02 }}
      onClick={onClick}
      className={`premium-button ${variant} ${size} ${fullWidth ? 'full-width' : ''} ${className}`}
      disabled={loading || disabled}
      {...props}
    >
      {loading ? (
        <span className="button-loader-content">
          <div className="spinner-button" />
          Processing...
        </span>
      ) : children}
    </motion.button>
  );
};

export default PremiumButton;

