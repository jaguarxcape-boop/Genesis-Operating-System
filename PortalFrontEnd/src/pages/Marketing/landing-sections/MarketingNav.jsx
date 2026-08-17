import React from 'react';
import { motion } from 'framer-motion';


import Logo from '../../../components/Common/Logo';

const MotionDiv = motion.div;

export default function MarketingNav({ scrolled, activeSection, onBookDemo }) {
  return (
    <>
    <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
      <div className="marketing-logo">
        <Logo size={32} />
     
      </div>

      <div className="nav-center">
        <a href="#product" className={activeSection === 'product' ? 'nav-link-active' : ''}>Product</a>
        <a href="#solutions" className={activeSection === 'solutions' ? 'nav-link-active' : ''}>Solutions</a>
        <a href="#features" className={activeSection === 'features' ? 'nav-link-active' : ''}>Features</a>
        <a href="#security" className={activeSection === 'security' ? 'nav-link-active' : ''}>Security</a>
      </div>

      <div className="nav-actions">
 
        <button className="btn-primary" onClick={onBookDemo}>
          Get Free Setup
        </button>
      </div>
    </nav>
    </>
  );
}
