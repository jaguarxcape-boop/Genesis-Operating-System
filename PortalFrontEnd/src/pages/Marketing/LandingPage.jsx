import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldCheck, 
  Globe, 
  ArrowUpRight, 
  Fingerprint, 
  School, 
  X, 
  GraduationCap,
  Sparkles,
  Lock,
  ChevronRight,
  ChevronDown,
  Mail,
  Phone,
  MapPin,
  Layers,
  BookOpen,
  CalendarDays,
  FileText,
  MessageCircle,
} from 'lucide-react';
import './LandingPage.css';
import Logo from '../../components/Common/Logo';
import { API_BASE_URL } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import LegalDocumentPage from './LegalDocumentPage';

import {
  SceneOneToFour,
  SceneFiveProductReveal,
  SceneSixToEight,
  SceneElevenFinance,
  SceneTwelveStudent,
  SceneFourteenZoomOut
} from './CinematicScenes';

const MotionDiv = motion.div;

export default function LandingPage() {
  const { notify } = usePremiumNotification();
  const [activeModal, setActiveModal] = useState('none');
  const [activeImage, setActiveImage] = useState(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [formData, setFormData] = useState({ schoolName: '', level: '', email: '', phone: '', location: '' });
  const [submittedLead, setSubmittedLead] = useState(null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('product');

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll spy — highlights the active nav link as user scrolls
  useEffect(() => {
    const sectionIds = ['product', 'solutions', 'features', 'security'];
    const observers = sectionIds.map(id => {
      const el = document.getElementById(id);
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) setActiveSection(id); },
        { threshold: 0.25, rootMargin: '-64px 0px 0px 0px' }
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach(obs => obs?.disconnect());
  }, []);

  const closeModal = () => {
    setActiveModal('none');
    setIsSuccess(false);
  };

  const handleDeploy = async (e) => {
    e.preventDefault();
    setIsDeploying(true);
    try {
      const response = await fetch(`${API_BASE_URL}/marketing/leads/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_name: formData.schoolName,
          institution_level: formData.level || 'basic',
          admin_email: formData.email,
          phone_number: formData.phone,
          location: formData.location
        }),
      });
      if (!response.ok) throw new Error('Registration failed.');
      setSubmittedLead({
        schoolName: formData.schoolName,
        email: formData.email,
        level: formData.level || 'basic',
      });
      setFormData({ schoolName: '', level: '', email: '', phone: '', location: '' });
      setIsSuccess(true);
      setActiveModal('confirmation');
    } catch {
      notify("Registration didn't complete. Please verify your connection and try again.", 'error');
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div className="marketing-container">

      {/* NAVIGATION */}
      <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
        <div className="marketing-logo">
          <Logo size={32} />
          <span className="brand-name">
            <span>Genesis</span>
            <span className="brand-os" style={{ color: '#0284c7' }}>OS</span>
          </span>
        </div>

        <div className="nav-center">
          <a href="#product"   className={activeSection === 'product'   ? 'nav-link-active' : ''}>Product</a>
          <a href="#solutions" className={activeSection === 'solutions' ? 'nav-link-active' : ''}>Solutions</a>
          <a href="#features"  className={activeSection === 'features'  ? 'nav-link-active' : ''}>Features</a>
          <a href="#security"  className={activeSection === 'security'  ? 'nav-link-active' : ''}>Security</a>
        </div>

        <div className="nav-actions">
          <Link to="/login" className="btn-secondary u-hide-mobile">Explore Genesis OS</Link>
          <button className="btn-primary" onClick={() => setActiveModal('lead')}>
            Book a School Demo
          </button>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="hero-landing" id="product">
        <div className="hero-landing-inner">
     
          <motion.h1
            className="hero-landing-headline"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            One connected system<br />
            for your school.
          </motion.h1>

          <motion.p
            className="hero-landing-sub"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <span style={{ color: 'greenyellow', fontWeight: 600 }}>Academics.</span>{' '}
            <span style={{ color: 'greenyellow', fontWeight: 600 }}>Finance.</span>{' '}
            <span style={{ color: 'greenyellow', fontWeight: 600 }}>Attendance.</span>{' '}
            <span style={{ color: 'greenyellow', fontWeight: 600 }}>Reporting.</span>{' '}
            Genesis OS gives school
            administrators, teachers, and accountants a single platform built
            for the Ghanaian school context.
          </motion.p>

          <motion.div
            className="hero-landing-actions"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <button className="btn-primary btn-primary--hero" onClick={() => setActiveModal('lead')}>
              Book a School Demo <ArrowUpRight size={18} />
            </button>
            <Link to="/login" className="btn-outline-white">
              Explore the Platform <ChevronRight size={18} />
            </Link>
          </motion.div>
        </div>

        <motion.div
          className="hero-scroll-hint"
          animate={{ y: [0, 8, 0] }}
          transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
        >
          <ChevronDown size={22} />
        </motion.div>
      </section>

      {/* CINEMATIC PRODUCT EXPERIENCE SCENES */}
     {/* <div id="solutions"><SceneOneToFour /></div> */}
      <SceneFiveProductReveal />
      <div id="features"><SceneSixToEight /></div> 
      <SceneElevenFinance /> 
      <SceneTwelveStudent /> 
      <SceneFourteenZoomOut />

      {/* SECURITY */}
      {/* <section className="story-chapter security-section" id="security" style={{ background: '#020617', color: 'white' }}>
        <MotionDiv
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title" style={{ color: 'white' }}>
            Because school information should be<br /><span style={{color:"greenyellow"}}>CONTROLLED</span>, not <span style={{ color: '#ef4444' }}>SCATTERED</span>.
          </h2>
          <p className="chapter-subtitle" style={{ marginTop: '0.75rem', color: '#94a3b8' }}>
            Every role sees exactly what they need. Nothing more.
          </p>
        </MotionDiv>

        <div className="security-bento">
          <MotionDiv className="security-card span-2" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.05 }}>
            <div className="security-card-content">
              <div className="security-card-icon"><Globe size={28} /></div>
              <div>
                <h3>Data Isolation</h3>
                <p>Schools remain logically separated in our multi-tenant architecture. Your institution's data is fundamentally siloed from everyone else.</p>
              </div>
            </div>
          </MotionDiv>

          <MotionDiv className="security-card" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.1 }}>
            <div className="security-card-content">
              <div className="security-card-icon"><Lock size={28} /></div>
              <div>
                <h3>Role-Based Access</h3>
                <p>Teachers, accountants, and admins only see what they are authorized to see.</p>
              </div>
            </div>
          </MotionDiv>

          <MotionDiv className="security-card" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.15 }}>
            <div className="security-card-content">
              <div className="security-card-icon"><Fingerprint size={28} /></div>
              <div>
                <h3>Accountability</h3>
                <p>Every significant action is tracked. Know who modified a grade and exactly when.</p>
              </div>
            </div>
          </MotionDiv>

          <MotionDiv className="security-card span-2" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: 0.2 }}>
            <div className="security-card-content">
              <div className="security-card-icon"><ShieldCheck size={28} /></div>
              <div>
                <h3>Controlled Permissions</h3>
                <p>Administrative capabilities are strictly governed by granular permissions, preventing unauthorized sweeping changes to school settings.</p>
              </div>
            </div>
          </MotionDiv>
        </div>
      </section> */}

      {/* FINAL CTA */}
      <section className="story-chapter final-cta">
        <MotionDiv
          style={{ textAlign: 'center', width: '100%', maxWidth: '700px' }}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="cta-headline">Your school is already running.</h2>
          <p className="cta-subtitle">
            Genesis OS helps you see it clearly. Book a short demonstration today.
          </p>
          <div className="cta-actions">
            <button className="btn-cta-primary" onClick={() => setActiveModal('lead')}>
              Book a School Demo <ArrowUpRight size={18} />
            </button>
            <a
              href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20book%20a%20demo."
              className="btn-cta-whatsapp"
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={18} />
              Chat on WhatsApp
            </a>
          </div>
        </MotionDiv>
      </section>

      {/* FOOTER */}
      <footer className="marketing-footer">
        <div className="marketing-footer-shell">
          <div className="marketing-footer-brand">
            <div className="marketing-logo u-mb-4">
              <Logo size={28} />
              <span>Genesis OS</span>
            </div>
            <p className="u-text-muted u-text-sm u-mb-6">
              A calm, secure operating layer for schools that want better control,
              clearer governance, and smoother daily operations.
            </p>
            <div className="marketing-footer-socials">
              <a href="https://wa.me/233558851197" target="_blank" rel="noreferrer">WhatsApp Support</a>
              <Link to="/privacy" id="footer-privacy-link">Privacy Policy</Link>
            </div>
          </div>

          <div className="marketing-footer-legal">
            <p className="marketing-footer-eyebrow" style={{ color: '#0284c7', fontWeight: 600, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.5rem' }}>
              Legal Documents
            </p>
            <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem', color: '#0f172a', fontWeight: 700 }}>
              Platform agreements &amp; policies
            </h3>
            <p style={{ color: '#64748b', fontSize: '0.875rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
              Blue Orbit Solutions Limited — Genesis OS legal package.
            </p>
            <div className="marketing-footer-legal-links">
              <button className="footer-legal-link" onClick={() => setActiveModal('legal:privacy-policy')}>
                <ShieldCheck size={13} /> Privacy Policy
              </button>
              <button className="footer-legal-link" onClick={() => setActiveModal('legal:terms-of-service')}>
                <BookOpen size={13} /> Terms of Service
              </button>
              <button className="footer-legal-link" onClick={() => setActiveModal('legal:school-service-agreement')}>
                <School size={13} /> School Agreement
              </button>
              <button className="footer-legal-link" onClick={() => setActiveModal('legal:data-processing-agreement')}>
                <Lock size={13} /> Data Processing
              </button>
              <button className="footer-legal-link" onClick={() => setActiveModal('legal:order-form-template')}>
                <FileText size={13} /> Order Form
              </button>
            </div>
          </div>
        </div>

        <div className="marketing-footer-bottom">
          <p className="u-text-muted u-text-sm">
            &copy; 2026 Genesis Operating System Platform. Developed for the West African Educational Standard.
          </p>
          <div className="marketing-footer-links">
            <Link to="/privacy">Privacy</Link>
            <a href="#security">Security</a>
            <a href="https://wa.me/233558851197" target="_blank" rel="noreferrer">Support</a>
          </div>
        </div>
      </footer>

      {/* IMAGE ZOOM MODAL */}
      <AnimatePresence>
        {activeImage && (
          <MotionDiv
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            onClick={() => { setActiveImage(null); setIsZoomed(false); }}
            style={{ zIndex: 9999, padding: '2rem' }}
          >
            <MotionDiv
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                overflow: 'auto',
                display: 'flex',
                justifyContent: isZoomed ? 'flex-start' : 'center',
                alignItems: isZoomed ? 'flex-start' : 'center'
              }}
            >
              <button
                className="modal-close"
                onClick={() => { setActiveImage(null); setIsZoomed(false); }}
                style={{ position: 'fixed', top: '1.5rem', right: '1.5rem', color: 'white', background: 'rgba(15,23,42,0.6)', borderRadius: '50%', padding: '0.5rem', border: 'none', cursor: 'pointer', zIndex: 10000, backdropFilter: 'blur(4px)' }}
              >
                <X size={28} />
              </button>
              <img
                src={activeImage}
                alt="Expanded interface view"
                onClick={() => setIsZoomed(!isZoomed)}
                style={{
                  width: isZoomed ? '250%' : 'auto',
                  maxWidth: isZoomed ? 'none' : '100%',
                  maxHeight: isZoomed ? 'none' : '100%',
                  objectFit: 'contain',
                  borderRadius: '8px',
                  boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
                  cursor: isZoomed ? 'zoom-out' : 'zoom-in',
                  transition: 'width 0.3s ease, max-width 0.3s ease, max-height 0.3s ease'
                }}
              />
            </MotionDiv>
          </MotionDiv>
        )}
      </AnimatePresence>

      {/* LEAD / LEGAL / CONFIRMATION MODAL */}
      <AnimatePresence>
        {activeModal !== 'none' && (
          <MotionDiv
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
            onClick={closeModal}
          >
            <MotionDiv
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className={`modal-container ${activeModal === 'confirmation' ? 'confirmation-modal' : ''} ${activeModal?.startsWith?.('legal:') ? 'legal-document-modal' : ''}`}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="modal-close" onClick={closeModal}><X size={20} /></button>

              {activeModal === 'lead' && (
                <div className="modal-view">
                  <h2 className="modal-title">Book a School Demo</h2>
                  <p className="modal-subtitle">Leave your details and we will schedule a walkthrough.</p>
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

                    <div className="input-group input-group--select">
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
                        <option value="basic">Basic School (Pre-School to JHS)</option>
                      </select>
                      <Layers className="input-icon" size={18} />
                      <ChevronDown className="select-chevron" size={16} />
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

                    <button
                      type="submit"
                      className={`btn-primary u-w-full u-justify-center ${isDeploying ? 'u-opacity-50' : ''}`}
                      disabled={isDeploying}
                      style={{ marginTop: '1rem' }}
                    >
                      {isDeploying ? (
                        <><Sparkles size={18} className="loading" /> Booking Demo...</>
                      ) : (
                        <> Book a Demo <ArrowUpRight size={16} /></>
                      )}
                    </button>

                    <div className="modal-divider">OR</div>

                    <a
                      href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20book%20a%20demo."
                      className="btn-whatsapp u-w-full u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <MessageCircle size={18} />
                      Chat on WhatsApp
                    </a>
                  </form>
                </div>
              )}

              {activeModal?.startsWith?.('legal:') && (
                <div className="modal-view modal-legal">
                  {(() => {
                    const slug = activeModal.split(':')[1];
                    const overridePath = `/legal/${slug}`;
                    return <LegalDocumentPage overridePath={overridePath} embedded />;
                  })()}
                </div>
              )}

              {activeModal === 'confirmation' && isSuccess && (
                <div className="modal-view confirmation-view">
                  <div className="confirmation-icon-ring">
                    <ShieldCheck size={34} />
                  </div>
                  <h2 className="modal-title confirmation-title">Demo Request Received</h2>
                  <p className="modal-subtitle confirmation-subtitle">
                    We have received the demo request for {submittedLead?.schoolName || 'your school'}.
                    Our team will contact you within 24 hours to schedule a time.
                  </p>

                  <div className="confirmation-summary">
                    <div>
                      <span>School</span>
                      <strong>{submittedLead?.schoolName || 'Submitted school'}</strong>
                    </div>
                    <div>
                      <span>Contact</span>
                      <strong>{submittedLead?.email || 'Submitted email'}</strong>
                    </div>
                  </div>

                  <div className="confirmation-steps">
                    <div>
                      <CalendarDays size={18} />
                      <span>We will review your school profile</span>
                    </div>
                    <div>
                      <Phone size={18} />
                      <span>Follow-up call or WhatsApp confirmation</span>
                    </div>
                  </div>

                  <div className="confirmation-actions">
                    <button type="button" className="btn-primary u-justify-center" onClick={closeModal} style={{ flex: 1 }}>
                      Done
                    </button>
                    <a
                      href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20just%20submitted%20a%20demo%20request."
                      className="btn-whatsapp u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                      style={{ flex: 1 }}
                    >
                      <MessageCircle size={18} />
                      WhatsApp
                    </a>
                  </div>
                </div>
              )}
            </MotionDiv>
          </MotionDiv>
        )}
      </AnimatePresence>
    </div>
  );
}
