import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldCheck, 
  Settings, 
  LineChart, 
  Globe, 
  ArrowUpRight, 
  Fingerprint, 
  Activity, 
  Zap, 
  Search, 
  School, 
  X, 
  GraduationCap 
} from 'lucide-react';
import './LandingPage.css';
import { API_BASE_URL, getInstitutionalUrl } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';

// Project Assets
import heroImage from '../../assets/marketing/hero.png';

export default function LandingPage() {
  const { notify } = usePremiumNotification();
  const [activeModal, setActiveModal] = useState('none');
  const [formData, setFormData] = useState({ schoolName: '', level: '', email: '', phone: '', location: '' });
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleDeploy = async (e) => {
    e.preventDefault();
    setIsDeploying(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/marketing/leads/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: formData.schoolName,
          institution_level: 'comprehensive',
          admin_email: 'pending@genesisos.com', // Simplified for now
          phone_number: 'pending',
          location: 'pending'
        }),
      });

      if (!response.ok) throw new Error('Calibration failed.');

      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        setActiveModal('none');
      }, 3000);
    } catch (error) {
      notify('Deployment failed. Please contact support.', 'error');
    } finally {
      setIsDeploying(false);
    }
  };

  const pillars = [
    {
      role: 'Proprietors',
      vibe: 'Revenue Security',
      highlight: 'The Inter-School Debt Ledger identifies high-risk enrollments before you sign a single paper.',
      icon: <LineChart className="u-text-emerald-400" />
    },
    {
      role: 'Administrators',
      vibe: 'Total Control',
      highlight: 'Calibrate your entire institution—classes, subjects, and GES standards—in exactly 60 seconds.',
      icon: <ShieldCheck className="u-text-cyan-400" />
    },
    {
      role: 'Teachers',
      vibe: 'Zero Friction',
      highlight: 'Automated report cards and narrative grading that sounds human. Focus on teaching, not typing.',
      icon: <Zap className="u-text-amber-400" />
    }
  ];

  return (
    <div className="marketing-container">
      {/* Navigation */}
      <nav className="marketing-nav">
        <div className="marketing-logo">
          <Globe className="u-text-cyan-500" />
          <span>Genesis <span className="u-text-gradient">Engine</span></span>
        </div>
        <div className="nav-links">
          <a href="#security">Security</a>
          <a href="#governance">Governance</a>
          <button className="btn-secondary" onClick={() => setActiveModal('search')}>Sign In</button>
          <button className="btn-primary" onClick={() => setActiveModal('lead')}>Deploy Now</button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="marketing-hero">
        <div className="hero-content">
          <div className="hero-badge">
            <Activity size={14} className="u-mr-2" /> 
            Ghanaian Institutional Standard
          </div>
          <h1 className="hero-title">
            The Operating System for <span className="u-text-gradient">Elite</span> Institutions.
          </h1>
          <p className="hero-subtitle">
            Secure your revenue, automate your governance, and scale your institution with 
            industrial-grade tools. Zero upfront cost.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>
              Set Up My School <ArrowUpRight size={18} />
            </button>
            <button className="btn-secondary" onClick={() => setActiveModal('search')}>
              Find My Portal
            </button>
          </div>
        </div>

        <div className="hero-3d-preview">
          <div className="preview-base">
            <img src={heroImage} alt="Genesis OS Elite Dashboard Preview" className="preview-img" />
            <div className="float-ui ui-left">
              <Fingerprint className="u-text-cyan-400" />
              <span>Biometric Sync</span>
            </div>
            <div className="float-ui ui-right">
              <Activity className="u-text-emerald-400" />
              <span>Revenue Secure</span>
            </div>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <section className="marketing-grid">
        {pillars.map((p, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="persona-card"
          >
            <div className="u-mb-6">{p.icon}</div>
            <div className="u-text-cyan-400 u-text-xs u-font-black u-uppercase u-mb-2">{p.vibe}</div>
            <h3 className="u-text-2xl u-font-serif u-mb-4">{p.role}</h3>
            <p className="u-text-slate-400 u-text-sm u-leading-relaxed">{p.highlight}</p>
          </motion.div>
        ))}
      </section>

      {/* Footer */}
      <footer className="marketing-footer u-py-20 u-border-t u-border-slate-900">
        <div className="u-text-center">
          <div className="marketing-logo u-justify-center u-mb-6">
            <Globe className="u-text-cyan-500" />
            <span>Genesis Engine</span>
          </div>
          <p className="u-text-slate-500 u-text-sm u-mb-10">© 2026 Genesis Engine Platform. Built for the Genesis Standard.</p>
          <div className="u-flex u-justify-center u-gap-8 u-text-xs u-uppercase u-tracking-widest u-text-slate-600">
            <a href="#">Privacy</a>
            <a href="#">Terms</a>
            <a href="#">Security Atlas</a>
          </div>
        </div>
      </footer>

      {/* Modals (Simplified Lead Capture) */}
      <AnimatePresence>
        {activeModal !== 'none' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            onClick={() => setActiveModal('none')}
          >
            <motion.div 
              className="modal-container"
              onClick={(e) => e.stopPropagation()}
            >
              <button className="modal-close" onClick={() => setActiveModal('none')}><X size={20} /></button>

              {activeModal === 'lead' && (
                <div className="modal-view">
                   <h2 className="modal-title">Institutional Genesis</h2>
                   <p className="modal-subtitle">Configure your school to the Genesis Standard. Zero upfront cost.</p>
                   <form className="modal-form" onSubmit={handleDeploy}>
                      <div className="input-group">
                        <School className="input-icon" size={18} />
                        <input 
                          type="text" 
                          placeholder="School Name" 
                          required 
                          value={formData.schoolName}
                          onChange={(e) => setFormData({...formData, schoolName: e.target.value})}
                        />
                      </div>
                      <button 
                        type="submit" 
                        className={`btn-primary u-w-full u-justify-center ${isDeploying ? 'u-opacity-50' : ''}`}
                        disabled={isDeploying}
                      >
                        {isDeploying ? 'Seeding Engine...' : 'Deploy My School'}
                      </button>
                   </form>
                </div>
              )}

              {activeModal === 'search' && (
                <div className="modal-view">
                  <h2 className="modal-title">Find Your Institution</h2>
                  <div className="search-box u-mb-8">
                    <input type="text" placeholder="Search school name..." className="u-w-full" />
                    <Search className="search-icon" size={18} />
                  </div>
                  <div className="result-item u-flex u-justify-between u-items-center u-p-4 u-bg-white-5 u-rounded-xl">
                      <div className="u-flex u-items-center u-gap-3">
                        <GraduationCap className="u-text-cyan-500" />
                        <span className="u-font-bold">St. Francis Academy</span>
                      </div>
                      <a href={getInstitutionalUrl('stfrancis')} className="u-text-cyan-400 u-text-xs u-font-black">Enter Portal</a>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
