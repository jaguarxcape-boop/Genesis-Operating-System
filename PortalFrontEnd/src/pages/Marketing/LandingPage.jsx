import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
  GraduationCap,
  Sparkles,
  Lock,
  ChevronRight,
  Mail,
  Phone,
  MapPin,
  Layers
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
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // MAINTAINED LOGIC: handleDeploy
  const handleDeploy = async (e) => {
    e.preventDefault();
    setIsDeploying(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/marketing/leads/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: formData.schoolName,
          institution_level: formData.level || 'comprehensive',
          admin_email: formData.email,
          phone_number: formData.phone,
          location: formData.location
        }),
      });

      if (!response.ok) throw new Error('Calibration failed.');

      setIsSuccess(true);
      notify('Genesis Engine initialized successfully.', 'success');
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
      icon: <LineChart className="u-text-emerald-500" size={32} />,
      color: 'emerald'
    },
    {
      role: 'Administrators',
      vibe: 'Total Control',
      highlight: 'Calibrate your entire institution—classes, subjects, and GES standards—in exactly 60 seconds.',
      icon: <ShieldCheck className="u-text-cyan-500" size={32} />,
      color: 'cyan'
    },
    {
      role: 'Teachers',
      vibe: 'Zero Friction',
      highlight: 'Automated report cards and narrative grading that sounds human. Focus on teaching, not typing.',
      icon: <Zap className="u-text-amber-500" size={32} />,
      color: 'amber'
    }
  ];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
  };

  return (
    <div className="marketing-container">
      {/* Navigation */}
      <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
        <div className="marketing-logo">
          <Globe className="u-text-cyan-400" />
          <span>Genesis <span className="u-text-gradient">Engine</span></span>
        </div>
        <div className="nav-links">
          <a href="#security">Security</a>
          <a href="#governance">Governance</a>
          <button className="btn-secondary" onClick={() => setActiveModal('search')}>Sign In</button>
          <button className="btn-primary" onClick={() => setActiveModal('lead')}>
            Deploy Now <ChevronRight size={16} />
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="marketing-hero">
        <motion.div 
          className="hero-content"
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
        >
          <div className="hero-badge">
            <Sparkles size={14} className="u-mr-2" /> 
            The New Ghanaian Standard
          </div>
          <h1 className="hero-title">
            The Operating System for <span className="u-text-gradient">Elite</span> Institutions.
          </h1>
          <p className="hero-subtitle">
            Secure your revenue, automate your governance, and scale your institution with 
            industrial-grade tools. Engineered for the future of Ghanaian education.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>
              Set Up My School <ArrowUpRight size={18} />
            </button>
            <button className="btn-secondary" onClick={() => setActiveModal('search')}>
              Find My Portal
            </button>
          </div>
        </motion.div>

        <motion.div 
          className="hero-3d-preview"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, delay: 0.2 }}
        >
          <div className="preview-base">
            <img src={heroImage} alt="Genesis OS Dashboard" className="preview-img" />
            <div className="float-ui ui-left">
              <Fingerprint className="u-text-cyan-400" />
              <span>Identity Secure</span>
            </div>
            <div className="float-ui ui-right">
              <Activity className="u-text-emerald-500" />
              <span>Revenue Sync</span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Value Pillars */}
      <motion.section 
        className="marketing-grid"
        variants={containerVariants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
      >
        {pillars.map((p, i) => (
          <motion.div 
            key={i}
            variants={itemVariants}
            className="persona-card"
          >
            <div className="u-mb-6">{p.icon}</div>
            <div className={`u-text-${p.color}-500 u-text-xs u-font-black u-uppercase u-mb-2`}>{p.vibe}</div>
            <h3 className="u-mb-4">{p.role}</h3>
            <p className="u-text-secondary u-text-sm u-leading-relaxed">{p.highlight}</p>
          </motion.div>
        ))}
      </motion.section>

      {/* Social Proof / Security Section */}
      <section className="u-py-20 u-text-center">
         <div className="u-mb-10">
            <Lock className="u-text-cyan-500 u-mb-4" size={40} />
            <h2 className="u-font-serif u-text-2xl">Industrial Grade Security</h2>
            <p className="u-text-secondary u-max-w-md u-mx-auto">Your data is encrypted with military-grade protocols and stored in high-availability clusters.</p>
         </div>
      </section>

      {/* Footer */}
      <footer className="marketing-footer">
        <div className="u-text-center">
          <div className="marketing-logo u-justify-center u-mb-6">
            <Globe className="u-text-cyan-400" />
            <span>Genesis Engine</span>
          </div>
          <p className="u-text-muted u-text-sm u-mb-10">© 2026 Genesis Engine Platform. Developed for the West African Educational Standard.</p>
          <div className="u-flex u-justify-center u-gap-8 u-text-xs u-uppercase u-tracking-widest u-text-muted">
            <Link to="/privacy" id="footer-privacy-link">Privacy</Link>
            <a href="#">Terms</a>
            <a href="#">Security</a>
          </div>
        </div>
      </footer>

      {/* Modals */}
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
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="modal-container"
              onClick={(e) => e.stopPropagation()}
            >
              <button className="modal-close" onClick={() => setActiveModal('none')}><X size={20} /></button>

              {activeModal === 'lead' && (
                <div className="modal-view">
                   <h2 className="modal-title">Institutional Genesis</h2>
                   <p className="modal-subtitle">Configure your school to the Genesis Standard. Start your deployment below.</p>
                   <form className="modal-form" onSubmit={handleDeploy}>
                      <div className="input-group">
                        <input 
                          type="text" 
                          placeholder="Legal School Name" 
                          required 
                          value={formData.schoolName}
                          onChange={(e) => setFormData({...formData, schoolName: e.target.value})}
                        />
                        <School className="input-icon" size={18} />
                      </div>

                      <div className="u-grid u-grid-2 u-gap-4">
                        <div className="input-group">
                          <select 
                            required 
                            value={formData.level}
                            onChange={(e) => setFormData({...formData, level: e.target.value})}
                            className="u-w-full"
                          >
                            <option value="">Institution Level</option>
                            <option value="early_childhood">Pre-School (Creche/Nursery/KG)</option>
                            <option value="primary">Primary Only (Basic 1-6)</option>
                            <option value="jhs">Junior High Only (JHS 1-3)</option>
                            <option value="shs">Senior High Only (SHS 1-3)</option>
                            <option value="basic">Basic School (Pre-School to JHS)</option>
                            <option value="comprehensive">Comprehensive (Pre-School to SHS)</option>
                          </select>
                          <Layers className="input-icon" size={18} />
                        </div>
                        <div className="input-group">
                          <input 
                            type="email" 
                            placeholder="Admin Email" 
                            required 
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                          />
                          <Mail className="input-icon" size={18} />
                        </div>
                      </div>

                      <div className="u-grid u-grid-2 u-gap-4">
                        <div className="input-group">
                          <input 
                            type="tel" 
                            placeholder="Phone Number" 
                            required 
                            value={formData.phone}
                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                          />
                          <Phone className="input-icon" size={18} />
                        </div>
                        <div className="input-group">
                          <input 
                            type="text" 
                            placeholder="Location (City/Region)" 
                            required 
                            value={formData.location}
                            onChange={(e) => setFormData({...formData, location: e.target.value})}
                          />
                          <MapPin className="input-icon" size={18} />
                        </div>
                      </div>

                      <button 
                        type="submit" 
                        className={`btn-primary u-w-full u-justify-center ${isDeploying ? 'u-opacity-50' : ''}`}
                        disabled={isDeploying}
                      >
                        {isDeploying ? (
                          <>
                            <Sparkles size={18} className="loading" />
                            Seeding Engine...
                          </>
                        ) : (
                          <>
                            Initialize Deployment
                            <ArrowUpRight size={16} />
                          </>
                        )}
                      </button>
                   </form>
                </div>
              )}

              {activeModal === 'search' && (
                <div className="modal-view">
                  <h2 className="modal-title">Find Your Portal</h2>
                  <p className="modal-subtitle">Search for your institution to access the secure portal.</p>
                  <div className="search-box">
                    <input type="text" placeholder="Enter school name..." />
                    <Search className="search-icon" size={18} />
                  </div>
                  <div className="result-item u-flex u-justify-between u-items-center">
                      <div className="u-flex u-items-center u-gap-3">
                        <GraduationCap className="u-text-cyan-400" />
                        <span className="u-font-bold">St. Francis Academy</span>
                      </div>
                      <a href={getInstitutionalUrl('stfrancis')} className="u-text-cyan-400 u-text-xs u-font-black">Open Portal</a>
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
