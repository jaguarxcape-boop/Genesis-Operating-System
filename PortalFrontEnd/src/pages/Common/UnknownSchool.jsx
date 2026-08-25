import React from 'react';
import { motion } from 'framer-motion';
import { School, HelpCircle, ArrowLeft, PlusCircle } from 'lucide-react';
import './UnknownSchool.css';
import { getPlatformRootUrl } from '../../api/config';
import { PATHS } from '../../routes/paths';

/**
 * UnknownSchool Page
 * Rendered when a user accesses a subdomain that is not registered in our database.
 */
export default function UnknownSchool() {
  const handleGoHome = () => {
    // Redirect to the root marketing site
    window.location.href = getPlatformRootUrl();
  };

  return (
    <div className="unknown-school-page">
      <motion.div 
        className="unknown-school-card glass-panel"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="icon-badge danger">
          <School size={48} />
          <div className="badge-overlay">
            <HelpCircle size={24} />
          </div>
        </div>

        <h1 className="error-title">Institutional Not Found</h1>
        <p className="error-description">
          The school or institution you are looking for is not currently registered on the 
          <strong> GenesisOs Platform</strong>.
        </p>

        <div className="guidance-box">
          <h3>Common Reasons:</h3>
          <ul>
            <li>Typo in the school's subdomain URL</li>
            <li>Institutional account has not been activated yet</li>
            <li>School registration is pending approval</li>
          </ul>
        </div>

        <div className="action-stack">
          <button onClick={handleGoHome} className="btn-primary-premium">
            <ArrowLeft size={18} /> Return to Home
          </button>
          
          <button 
            onClick={() => window.location.href = `${getPlatformRootUrl()}#request-access`} 
            className="btn-secondary-premium"
          >
            <PlusCircle size={18} /> Register My School
          </button>
        </div>

        <div className="support-footer">
          Need help? <a href={PATHS.EXTERNAL.SUPPORT_EMAIL}>Contact Genesis Support</a>
        </div>
      </motion.div>
    </div>
  );
}

