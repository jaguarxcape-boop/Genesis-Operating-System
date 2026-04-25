import React from 'react';
import { motion } from 'framer-motion';

const GlassCard = ({ children, className = '', hover = true, illuminated = false, ...props }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ 
        duration: 0.8, 
        ease: [0.16, 1, 0.3, 1] // Custom premium easing
      }}
      whileHover={hover ? { 
        y: -8, 
        scale: 1.01,
        transition: { duration: 0.4, ease: "easeOut" } 
      } : {}}
      className={`glass-card ${illuminated ? 'stfrancis-illuminated' : ''} ${className}`}
      {...props}
    >
      {/* Premium Noise Overlay */}
      <div className="glass-noise-overlay" />
      {children}
    </motion.div>
  );
};

export default GlassCard;
