import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';


import GenesisLogo from '../../../components/GenesisLogo';
import { PATHS, getLearnBlogUrl, getLearnCoachUrl } from '../../../routes/paths';

const MotionDiv = motion.div;

export default function MarketingNav({ scrolled, activeSection, onBookDemo }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <>
    <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
      <div className="marketing-logo">
        <GenesisLogo height="64px" theme="light" />
      </div>

      

      <div className="nav-actions">
        <a
          href={getLearnCoachUrl()}
          className="hide-on-mobile"
          style={{
            color: '#1e293b',
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          GenesisOs AI Coach
        </a>
        <a
          href={getLearnBlogUrl()}
          className="hide-on-mobile"
          style={{
            color: '#1e293b',
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          Blog
        </a>
        <a 
          href={PATHS.AMBASSADOR.APPLY} 
          className="hide-on-mobile nav-ambassador-link"
        >
          Ambassador Program
        </a>
        
        <button className="btn-primary hide-on-mobile" onClick={onBookDemo}>
          Get Free Setup
        </button>

        {/* Mobile Hamburger Button */}
        <button className="show-on-mobile" onClick={() => setMenuOpen(true)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', display: 'flex', alignItems: 'center' }} aria-label="Open Menu">
          <svg className="nav-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M3 6h18M3 12h18M3 18h18" stroke="#1e293b" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>
      </div>
    </nav>

    {/* Mobile Drawer (Moved out of <nav> for cleaner layout) */}
    <AnimatePresence>
      {menuOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mobile-drawer-overlay"
            onClick={() => setMenuOpen(false)}
          />
          <MotionDiv
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.3 }}
            className="mobile-drawer"
          >
            <div className="mobile-drawer-header">
              <GenesisLogo height="48px" theme="light" />
              <button className="mobile-drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close">
                <svg className="nav-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M6 6l12 12M6 18L18 6" stroke="#1e293b" strokeWidth="2" strokeLinecap="round"/>
                </svg>
              </button>
            </div>
            
            <nav className="mobile-drawer-nav">
              <a href={getLearnCoachUrl()} onClick={() => setMenuOpen(false)}>GenesisOs AI Coach</a>
              <a href={getLearnBlogUrl()} onClick={() => setMenuOpen(false)}>Blog</a>
              <a href={PATHS.AMBASSADOR.APPLY} onClick={() => setMenuOpen(false)}>Ambassador Program</a>

               <div className="mobile-drawer-footer">
              <button className="btn-primary" onClick={() => { setMenuOpen(false); onBookDemo(); }} style={{ width: '100%', justifyContent: 'center' }}>
                Get Free Setup
              </button>
            </div>
            </nav>

            <div className="mobile-drawer-footer">
              <button className="btn-primary" onClick={() => { setMenuOpen(false); onBookDemo(); }} style={{ width: '100%', justifyContent: 'center' }}>
                Get Free Setup
              </button>
            </div>
          </MotionDiv>
        </>
      )}
    </AnimatePresence>
    </>
  );
}
