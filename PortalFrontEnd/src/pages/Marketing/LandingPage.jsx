import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldCheck, 
  Settings, 
  Users, 
  LineChart, 
  BookOpen, 
  Crown,
  ChevronRight,
  Globe,
  Database,
  ArrowUpRight,
  Fingerprint,
  Activity,
  Zap,
  Search,
  School,
  X,
  Mail,
  User,
  GraduationCap,
  MapPin,
  Phone
} from 'lucide-react';
import './LandingPage.css';
import { API_BASE_URL, getInstitutionalUrl } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';

// Project Assets
import heroImage from '../../assets/marketing/hero.png';
import financePreview from '../../assets/marketing/finance.png';
import academicPreview from '../../assets/marketing/academics.png';
import debtPreview from '../../assets/marketing/debt.png';

export default function LandingPage() {
  const { notify } = usePremiumNotification();
  const [activeModal, setActiveModal] = useState('none'); // none, lead, search, specs
  const [formData, setFormData] = useState({
    schoolName: '',
    level: '',
    email: '',
    phone: '',
    location: ''
  });
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [lastDeployedSchool, setLastDeployedSchool] = useState('');

  const handleDeploy = async (e) => {
    e.preventDefault();
    setIsDeploying(true);
    
    try {
      // Map frontend level keys to backend choices
      const levelMap = {
        'early_childhood': 'early_childhood',
        'primary': 'primary',
        'jhs': 'jhs',
        'shs': 'shs',
        'basic': 'basic',
        'comprehensive': 'comprehensive'
      };

      const payload = {
        school_name: formData.schoolName,
        institution_level: levelMap[formData.level] || 'comprehensive',
        admin_email: formData.email,
        phone_number: formData.phone,
        location: formData.location
      };

      const response = await fetch(`${API_BASE_URL}/marketing/leads/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error('Calibration failed. Please verify institutional details.');
      }

      // Success flow
      setLastDeployedSchool(formData.schoolName);
      setIsDeploying(false);
      setIsSuccess(true);
      
      // Auto-close after success
      setTimeout(() => {
        setActiveModal('none');
        setIsSuccess(false);
        setFormData({ schoolName: '', level: '', email: '', phone: '', location: '' });
      }, 5000);

    } catch (error) {
      console.error('Lead Capture Error:', error);
      notify(error.data || error.message, 'error');
      setIsDeploying(false);
    }
  };

  const personas = [
    {
      role: 'Proprietors',
      vibe: 'Financial Security',
      goal: 'Zero Revenue Leakage',
      highlight: 'Inter-School Debt Ledger identifies high-risk enrollments instantly.'
    },
    {
      role: 'Headmasters',
      vibe: 'Strategic Control',
      goal: 'Institutional Excellence',
      highlight: 'Standardized GES templates and real-time academic health metrics.'
    },
    {
      role: 'Teachers',
      vibe: 'Zero Friction',
      goal: 'Academic Focus',
      highlight: 'Automated report cards and one-tap attendance tracking.'
    }
  ];

  return (
    <div className="marketing-container">
      {/* Navigation */}
      <nav className="marketing-nav">
        <div className="marketing-logo">
          <Globe className="u-text-cyan-500" />
          <span className="u-font-serif u-italic u-tracking-tight u-text-white">Genesis <span className="u-font-sans u-font-black u-not-italic u-text-sm u-uppercase u-opacity-70">Engine</span></span>
        </div>
        <div className="nav-links">
          <a href="#genesis">Genesis Engine</a>
          <a href="#debt-ledger">Debt Security</a>
          <a href="#about">About</a>
          <button 
            className="nav-btn-outline"
            onClick={() => setActiveModal('search')}
          >
            Sign In
          </button>
          <button 
            className="nav-btn"
            onClick={() => setActiveModal('lead')}
          >
            Request Access
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="marketing-hero">
        <div className="hero-content">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="hero-badge"
          >
            <Zap size={14} className="u-inline u-mr-2" /> 
            Digitalized Governance 3.0
          </motion.div>
          
          <motion.h1 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="hero-title u-font-serif"
          >
            The Operating System for <span className="u-text-gradient">Elite</span> Institutions.
          </motion.h1>
          
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="hero-subtitle u-mb-12"
          >
            Deploy your entire institution at zero upfront cost. Secure your revenue and calibrate your governance first—pay only when you're ready to scale.
          </motion.p>
          
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 }}
            className="hero-actions"
          >
            <button 
              className="btn-primary"
              onClick={() => setActiveModal('lead')}
            >
              Set Up My School <ArrowUpRight size={18} />
            </button>
            <button 
              className="btn-secondary"
              onClick={() => setActiveModal('specs')}
            >
              Technical Blueprint
            </button>
          </motion.div>
        </div>

        <motion.div 
          initial={{ opacity: 0, rotateY: -15, scale: 0.9 }}
          animate={{ opacity: 1, rotateY: 0, scale: 1 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          className="hero-3d-preview"
        >
          <div className="preview-base glass-panel">
            <img src={heroImage} alt="Genesis OS Elite Dashboard Preview" className="preview-img" />
            
            {/* Floating UI Elements for depth */}
            <motion.div 
              animate={{ y: [0, -15, 0] }}
              transition={{ repeat: Infinity, duration: 4 }}
              className="float-ui ui-left"
            >
              <Fingerprint className="u-text-cyan-400" />
              <span>Biometric Sync Active</span>
            </motion.div>

            <motion.div 
              animate={{ y: [0, 15, 0] }}
              transition={{ repeat: Infinity, duration: 5 }}
              className="float-ui ui-right"
            >
              <Activity className="u-text-emerald-400" />
              <span>GES Calibrated</span>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* The Genesis Engine Section */}
      <section id="genesis" className="marketing-genesis u-py-32 u-bg-slate-950-50">
        <div className="container">
          <div className="marketing-grid">
            <div className="genesis-visual u-relative">
                <div className="u-absolute u-inset-neg-4 u-bg-cyan-500-10 u-blur-3xl u-rounded-full" />
                <motion.div 
                    whileInView={{ rotateX: 10, rotateY: 10 }}
                    transition={{ duration: 0.8 }}
                    className="glass-panel u-p-4"
                >
                    <img src={academicPreview} alt="Genesis Engine Academic Management Interface" className="u-rounded-xl preview-img" />
                </motion.div>
            </div>
            <div className="genesis-text">
                <div className="accent-text u-text-cyan-400 u-font-black u-mb-4 u-uppercase u-tracking-tighter">Instant Institutionalization</div>
                <h2 className="section-title u-font-serif">The <span className="u-text-white">Genesis</span> Engine.</h2>
                <p className="description-text u-mb-8">
                    Stop building from scratch. Our proprietary intelligence engine allows you to 
                    map your entire academic structure—Departments, Forms, Subjects, and Terms—to 
                    Ghana Education Service standards with a single click.
                </p>
                <ul className="genesis-list u-space-y-4">
                    <li className="u-flex u-items-start u-gap-3">
                        <div className="u-p-1 u-rounded-full u-bg-cyan-500-20 u-text-cyan-400 u-mt-1"><ShieldCheck size={16}/></div>
                        <div className="list-item-text"><strong>Zero-Manual Setup:</strong> KG to JHS structured in 60 seconds.</div>
                    </li>
                    <li className="u-flex u-items-start u-gap-3">
                        <div className="u-p-1 u-rounded-full u-bg-cyan-500-20 u-text-cyan-400 u-mt-1"><ShieldCheck size={16}/></div>
                        <div className="list-item-text"><strong>Automated Remarks:</strong> Narrative grading that sounds human.</div>
                    </li>
                </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Debt Ledger Section (Massive Relief Value) */}
      <section id="debt-ledger" className="marketing-debt u-py-32 u-relative u-overflow-hidden">
        <div className="container">
          <div className="marketing-grid reverse">
            <div className="debt-text">
                <div className="accent-text u-text-red-500 u-font-black u-mb-4 u-uppercase u-tracking-tighter">Revenue Security</div>
                <h2 className="section-title u-font-serif">Inter-School <span className="u-text-white">Debt</span> Ledger.</h2>
                <p className="description-text u-mb-10">
                    The biggest threat to your institution is untracked fee arrears. Genesis OS 
                    tracks student debt profiles across our entire network. If a student attempts 
                    to relocate without clearance, you’ll know <span className="u-text-red-400 u-font-bold u-underline">before</span> you enroll.
                </p>
                <div className="debt-highlight">
                    <div className="u-text-red-400 u-font-bold u-mb-2 u-flex u-items-center u-gap-2">
                        <LineChart size={20} /> Stop Fee Arrears at the Source
                    </div>
                    <p className="u-text-sm u-text-slate-500">
                        Our centralized ledger allows school owners to flag outstanding balances, 
                        securing the financial integrity of the entire educational ecosystem.
                    </p>
                </div>
            </div>
            <div className="debt-visual u-relative">
                 <motion.div 
                    whileInView={{ scale: [0.95, 1], rotate: [2, 0] }}
                    className="glass-panel u-p-2 u-relative u-z-10"
                >
                    <img src={debtPreview} alt="Debt Ledger Security" className="u-rounded-lg u-shadow-2xl preview-img" />
                    <div className="debt-alert">
                        <div className="u-text-red-500 u-text-xs u-font-black u-uppercase">Immediate Alert</div>
                        <div className="u-text-white u-text-sm">Transfer Clearance Pending</div>
                    </div>
                </motion.div>
                <img src={financePreview} alt="Revenue and Debt Management Analytics" className="u-absolute u-top-neg-10 u-right-neg-10 u-w-two-thirds u-opacity-20 u-z-neg-10 u-rounded-lg u-blur-sm" />
            </div>
          </div>
        </div>
      </section>

      {/* Personas Section */}
      <section className="marketing-personas u-py-32 u-border-t u-border-slate-900">
        <div className="container">
            <div className="u-text-center u-mb-20">
                <h2 className="section-title u-font-serif">Relief for the Entire Institution.</h2>
                <p className="u-text-slate-500">Every stakeholder gains a competitive edge.</p>
            </div>
            <div className="marketing-grid u-grid-3">
                {personas.map((p, i) => (
                    <motion.div 
                        key={i}
                        whileHover={{ y: -15, borderColor: 'rgba(6, 182, 212, 0.4)' }}
                        className="persona-card glass-panel"
                    >
                        <div className="persona-vibe u-text-cyan-400 u-text-xs u-font-black u-uppercase u-tracking-widest u-mb-2">{p.vibe}</div>
                        <h3 className="u-text-2xl u-font-serif u-text-white u-mb-4">{p.role}</h3>
                        <p className="u-text-slate-400 u-text-sm u-leading-relaxed u-mb-6">{p.highlight}</p>
                        <div className="u-text-white-40 u-text-xs u-italic">Efficiency Metric: {p.goal}</div>
                    </motion.div>
                ))}
            </div>
        </div>
      </section>

      {/* Simplified Proof Section */}
      <section id="trust" className="marketing-trust u-py-32 u-border-t u-border-slate-900-50">
        <div className="container u-text-center">
            <h2 className="section-title u-font-serif u-mb-16 u-opacity-50 u-uppercase u-tracking-widest u-text-sm">Industrial Grade Standards</h2>
            <div className="marketing-grid u-grid-4 u-opacity-70 u-grayscale">
                <div className="trust-item">
                    <div className="trust-icon-container"><ShieldCheck /></div>
                    <span className="trust-label">SOC2 COMPLIANT</span>
                </div>
                <div className="trust-item">
                    <div className="trust-icon-container"><Database /></div>
                    <span className="trust-label">CLOUD RESILIENT</span>
                </div>
                <div className="trust-item">
                    <div className="trust-icon-container"><Zap /></div>
                    <span className="trust-label">99.9% UPTIME</span>
                </div>
                <div className="trust-item">
                    <div className="trust-icon-container"><Users /></div>
                    <span className="trust-label">MULTI-TENANT</span>
                </div>
            </div>
        </div>
      </section>

      <footer className="marketing-footer u-px-6 u-md-px-20 u-py-20 u-border-t u-border-slate-950">
        <div className="container">
          <div className="footer-content">
            <div className="footer-brand u-col-span-1 u-md-col-span-1">
                <div className="marketing-logo u-mb-6 u-text-2xl u-font-serif u-text-white">
                    <Globe className="u-text-cyan-500" />
                    <span>Genesis Engine</span>
                </div>
                <p className="u-text-slate-500 u-text-sm u-leading-relaxed">
                    Digitalizing school governance with high-fidelity administrative tools, 
                    revenue security ledgers, and real-time across Ghana's educational ecosystem.
                </p>
            </div>
            <div>
                <h4 className="footer-heading">Genesis Engine</h4>
                <ul className="footer-links">
                    <li><a href="#genesis">Academic Seeding</a></li>
                    <li><a href="#debt-ledger">Debt Mitigation</a></li>
                    <li><a href="#trust">Security Atlas</a></li>
                </ul>
            </div>
            <div>
                <h4 className="footer-heading">Access Hub</h4>
                <ul className="footer-links">
                    <li><a href={getInstitutionalUrl('stfrancis')} target="_blank" className="u-text-cyan-400 u-font-bold">Demo Portal</a></li>
                    <li><a href="#about">About Genesis</a></li>
                    <li><a href="#">Technical Docs</a></li>
                </ul>
            </div>
            <div>
                <h4 className="footer-heading">Institutional Support</h4>
                <ul className="footer-links">
                    <li><button onClick={() => setActiveModal('lead')} className="text-link">Request Audit</button></li>
                    <li><button onClick={() => setActiveModal('lead')} className="text-link">Contact Lead</button></li>
                    <li><a href="#">Partner Program</a></li>
                </ul>
            </div>
        </div>
        <div className="footer-bottom u-border-t u-border-slate-900 u-pt-10 u-flex u-flex-col u-md-flex-row u-justify-between u-items-center u-text-slate-600 u-text-xs">
            <p>© 2026 Genesis Engine Platform. Built for the Genesis Standard. All Rights Reserved.</p>
            <div className="u-flex u-gap-8 u-mt-6 u-md-mt-0 u-font-black u-uppercase u-tracking-widest">
                <span className="u-hover-text-cyan-400 u-transition-colors u-pointer-events-auto u-cursor-pointer">Twitter</span>
                <span className="u-hover-text-cyan-400 u-transition-colors u-pointer-events-auto u-cursor-pointer">LinkedIn</span>
                <span className="u-hover-text-cyan-400 u-transition-colors u-pointer-events-auto u-cursor-pointer">Privacy Status</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Modal Systems */}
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
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="modal-container glass-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <button 
                className="modal-close" 
                onClick={() => setActiveModal('none')}
              >
                <X size={20} />
              </button>

              {activeModal === 'lead' && (
                <div className="modal-view">
                  <div className="modal-header">
                    <GraduationCap className="u-text-cyan-400 u-mb-4" size={32} />
                    <h2 className="modal-title u-font-serif">Begin Institutional Calibration</h2>
                    <p className="modal-subtitle">Deploy your school to the Genesis Standard at zero upfront cost. Secure your governance first, pay later.</p>
                  </div>
                  {isSuccess ? (
                    <motion.div 
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="u-text-center u-py-12"
                    >
                      <div className="u-w-20 u-h-20 u-bg-emerald-500-20 u-rounded-full u-flex u-items-center u-justify-center u-mx-auto u-mb-6">
                        <ShieldCheck className="u-text-emerald-400" size={48} />
                      </div>
                      <h3 className="u-text-2xl u-font-serif u-text-white u-mb-2">Institutional Genesis Initiated</h3>
                      <p className="u-text-slate-400 u-text-sm u-leading-relaxed">
                        Our engine is currently seeding the academic structure for <span className="u-text-emerald-400 u-font-bold">{lastDeployedSchool}</span>. 
                        A representative will contact you shortly to finalize your institutional calibration.
                      </p>
                    </motion.div>
                  ) : (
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
                      <div className="input-group">
                        <Settings className="input-icon" size={18} />
                        <select 
                          required 
                          className="modal-select"
                          value={formData.level}
                          onChange={(e) => setFormData({...formData, level: e.target.value})}
                        >
                          <option value="" disabled>Select Institution Level</option>
                          <option value="early_childhood">Early Childhood Only (Nursery-KG)</option>
                          <option value="primary">Primary Only (Basic 1-6)</option>
                          <option value="jhs">Junior High Only (JHS 1-3)</option>
                          <option value="shs">Senior High Only (SHS 1-3)</option>
                          <option value="basic">Basic School Composite (Nursery - JHS)</option>
                          <option value="comprehensive">Comprehensive (Kindergaten to SHS)</option>
                        </select>
                      </div>
                      <div className="input-group">
                        <Mail className="input-icon" size={18} />
                        <input 
                          type="email" 
                          placeholder="Administrator Email" 
                          required 
                          value={formData.email}
                          onChange={(e) => setFormData({...formData, email: e.target.value})}
                        />
                      </div>
                      <div className="input-group">
                        <Phone className="input-icon" size={18} />
                        <input 
                          type="tel" 
                          placeholder="Contact Number" 
                          required 
                          value={formData.phone}
                          onChange={(e) => setFormData({...formData, phone: e.target.value})}
                        />
                      </div>
                      <div className="input-group">
                        <MapPin className="input-icon" size={18} />
                        <input 
                          type="text" 
                          placeholder="School Location" 
                          required 
                          value={formData.location}
                          onChange={(e) => setFormData({...formData, location: e.target.value})}
                        />
                      </div>
                      
                      <div className="u-p-4 u-bg-emerald-500-10 u-border u-border-emerald-500-20 u-rounded-xl u-mb-6 u-flex u-items-center u-gap-3">
                          <ShieldCheck className="u-text-emerald-400" size={24} />
                          <div className="u-text-xs u-text-emerald-100 u-italic">
                              <strong>Zero Upfront Policy:</strong> Digitization begins immediately. Billing only commences after your first successful term cycle.
                          </div>
                      </div>

                      <button 
                        type="submit" 
                        className={`btn-primary u-w-full u-justify-center ${isDeploying ? 'u-opacity-50 u-cursor-not-allowed' : ''}`}
                        disabled={isDeploying}
                      >
                        {isDeploying ? (
                          <div className="u-flex u-items-center u-gap-2">
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                            >
                              <Settings size={18} />
                            </motion.div>
                            Seeding Genesis Engine...
                          </div>
                        ) : (
                          'Deploy My School'
                        )}
                      </button>
                      <p className="u-text-center u-text-xs u-text-slate-500 u-mt-4">
                          By deploying, you acknowledge our trust-based institutional governance model.
                      </p>
                    </form>
                  )}
                </div>
              )}

              {activeModal === 'search' && (
                <div className="modal-view">
                  <div className="modal-header">
                    <Search className="u-text-blue-400 u-mb-4" size={32} />
                    <h2 className="modal-title u-font-serif">Find Your Institution</h2>
                    <p className="modal-subtitle">Search for your school's subdomain to access the secure portal.</p>
                  </div>
                  <div className="search-box u-mb-8">
                    <input type="text" placeholder="Search school name..." className="u-w-full" />
                    <Search className="search-icon" size={18} />
                  </div>
                  <div className="search-results">
                    <div className="result-item">
                        <div className="u-flex u-items-center u-gap-3">
                            <GraduationCap className="u-text-cyan-500" />
                            <div>
                                <div className="u-font-bold u-text-white">Genesis Demo Academy</div>
                                <div className="u-text-xs u-text-slate-500 u-italic">demo.genesisos.com</div>
                            </div>
                        </div>
                        <a href={getInstitutionalUrl('stfrancis')} className="btn-enter u-text-xs u-font-black u-uppercase">Enter Portal</a>
                    </div>
                    <div className="u-text-center u-mt-8 u-pt-8 u-border-t u-border-white-5">
                        <p className="u-text-xs u-text-slate-500 u-mb-4">Don't see your school?</p>
                        <button onClick={() => setActiveModal('lead')} className="u-text-cyan-400 u-text-xs u-font-black u-uppercase u-tracking-widest u-hover-underline">Register Your Institution</button>
                    </div>
                  </div>
                </div>
              )}

              {activeModal === 'specs' && (
                <div className="modal-view u-p-8">
                    <h2 className="modal-title u-font-serif u-mb-6">Technical Architecture</h2>
                    <div className="u-space-y-6">
                        <div className="spec-item u-p-4 u-bg-white-5 u-rounded-xl u-border u-border-white-10">
                            <div className="u-flex u-items-center u-gap-3 u-mb-2 u-font-bold u-text-cyan-400">
                                <Database size={18} /> Multi-Tenant Resilience
                            </div>
                            <p className="u-text-xs u-text-slate-400">Each school is isolated at the database level with automated daily cold-storage backups.</p>
                        </div>
                        <div className="spec-item u-p-4 u-bg-white-5 u-rounded-xl u-border u-border-white-10">
                            <div className="u-flex u-items-center u-gap-3 u-mb-2 u-font-bold u-text-emerald-400">
                                <ShieldCheck size={18} /> AES-256 Core Encryption
                            </div>
                            <p className="u-text-xs u-text-slate-400">Financial ledgers and student remarks are encrypted at rest with military-grade standards.</p>
                        </div>
                        <div className="spec-item u-p-4 u-bg-white-5 u-rounded-xl u-border u-border-white-10">
                            <div className="u-flex u-items-center u-gap-3 u-mb-2 u-font-bold u-text-blue-400">
                                <Activity size={18} /> Genesis Seeding Atlas
                            </div>
                            <p className="u-text-xs u-text-slate-400">Dynamic template injection based on GES (Ghana Education Service) academic cycle models.</p>
                        </div>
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

