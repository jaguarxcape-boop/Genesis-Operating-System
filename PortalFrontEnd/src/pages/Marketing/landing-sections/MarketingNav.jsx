import React from 'react';
import { motion } from 'framer-motion';


import GenesisLogo from '../../../components/GenesisLogo';
import { PATHS } from '../../../routes/paths';

const MotionDiv = motion.div;

export default function MarketingNav({ scrolled, activeSection, onBookDemo }) {
  return (
    <>
    <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
      <div className="marketing-logo">
        <GenesisLogo height="64px" theme="light" />
      </div>

      <div className="nav-center">
        <a href="#product" className={activeSection === 'product' ? 'nav-link-active' : ''}>Product</a>
        <a href="#solutions" className={activeSection === 'solutions' ? 'nav-link-active' : ''}>Solutions</a>
        <a href="#features" className={activeSection === 'features' ? 'nav-link-active' : ''}>Features</a>
        <a href="#security" className={activeSection === 'security' ? 'nav-link-active' : ''}>Security</a>
      </div>

      <div className="nav-actions">
        <a 
          href={PATHS.AMBASSADOR.APPLY} 
          className="hide-on-mobile" 
          style={{ 
            marginRight: '1rem', 
            textDecoration: 'none', 
            color: '#1e293b', 
            fontWeight: '600',
            fontSize: '0.95rem',
            padding: '0.5rem 1rem',
            borderRadius: '9999px',
            backgroundColor: '#f1f5f9',
            border: '1px solid #e2e8f0',
            transition: 'all 0.2s ease'
          }}
        >
          Ambassador Program
        </a>
        <button className="btn-primary" onClick={onBookDemo}>
          Get Free Setup
        </button>
      </div>
    </nav>
    </>
  );
}
