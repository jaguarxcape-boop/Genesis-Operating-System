import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crown, Cpu, ShieldCheck, Zap } from 'lucide-react';
import logo from '../../assets/logo.png';
import './GenesisLoader.css';

const GenesisLoader = ({ 
  loading = false, 
  message = "Calibrating Genesis Operating System...",
  fullScreen = false 
}) => {
  const [show, setShow] = useState(loading);

  useEffect(() => {
    if (loading) {
      setShow(true);
    } else {
      const timer = setTimeout(() => setShow(false), 500); // Smooth exit
      return () => clearTimeout(timer);
    }
  }, [loading]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div 
          className={`genesis-loader-overlay ${fullScreen ? 'full-screen' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div className="loader-content-premium">
            <div className="loader-icon-container">
              <motion.div 
                className="loader-ring"
                animate={{ rotate: 360 }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
              />
              <motion.div 
                className="loader-ring-inner"
                animate={{ rotate: -360 }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              />
              <div className="loader-central-icon">
                <img src={logo} alt="Genesis OS Logo" className="icon-crown-premium" style={{ objectFit: 'contain' }} />
              </div>
            </div>
            
            <div className="loader-text-block">
              <motion.h3 
                className="loader-title-premium"
                animate={{ opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                {message}
              </motion.h3>
              
              <div className="loader-steps-premium">
                <div className="step-item-premium active">
                  <Cpu size={12} /> <span>Neural Link</span>
                </div>
                <div className="step-item-premium active">
                  <ShieldCheck size={12} /> <span>Tenant Guard</span>
                </div>
                <div className="step-item-premium">
                  <Zap size={12} /> <span>Pulse Sync</span>
                </div>
              </div>
            </div>
          </div>
          
          <div className="loader-background-effects">
            <div className="glow-orb-premium top-left" />
            <div className="glow-orb-premium bottom-right" />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default GenesisLoader;
