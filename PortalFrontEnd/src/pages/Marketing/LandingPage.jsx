import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ShieldCheck, 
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
  Layers,
  Users,
  BookOpen,
  CalendarDays,
  WalletCards,
  FileText,
  ChevronDown,
  User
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


// AD Imports
import academicsCoreImg from '../../assets/marketing/AD/ACADEMICS CORE.png';
import assignHodImg from '../../assets/marketing/AD/ASSIGN HOD.png';
import batchOnboardImg from '../../assets/marketing/AD/BATCH ONBOARD STUDENTS .png';
import departmentsImg from '../../assets/marketing/AD/DEPARTMENTS.png';
import enrollmentIntelImg from '../../assets/marketing/AD/ENROLLMENT_INTELLIGENCE.png';
import financeOversightImg from '../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';
import financeReportImg from '../../assets/marketing/AD/FINANCE REPORT HUB.png';
import gradesAnalyticsImg from '../../assets/marketing/AD/GRADES ANALYTICS.png';
import gradesEntryImg from '../../assets/marketing/AD/GRADES ENTRY.png';
import gradingCriteriaImg from '../../assets/marketing/AD/GRADING CRITERA.png';

const MotionDiv = motion.div;
const MotionSection = motion.section;

const TikTokEmbed = ({ videoId, username = "genesisoperatingsystem" }) => {
  const [shouldLoad, setShouldLoad] = useState(false);
  const containerRef = React.useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setShouldLoad(true);
        observer.disconnect();
      }
    }, { rootMargin: '400px' }); // Load before it comes into view

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (shouldLoad && !document.querySelector('script[src="https://www.tiktok.com/embed.js"]')) {
      const script = document.createElement('script');
      script.src = "https://www.tiktok.com/embed.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [shouldLoad]);

  return (
    <div ref={containerRef} style={{ display: 'flex', justifyContent: 'center', width: '100%', maxWidth: '325px', height: '560px', overflow: 'hidden', background: '#1e293b', borderRadius: '12px' }}>
      {shouldLoad ? (
        <div style={{ transform: 'scale(0.85)', transformOrigin: 'top center', width: '100%' }}>
          <blockquote 
            className="tiktok-embed" 
            cite={`https://www.tiktok.com/@${username}/video/${videoId}`} 
            data-video-id={videoId} 
            style={{ maxWidth: '605px', minWidth: '325px', margin: 0, borderRadius: '12px' }}
          >
            <section></section>
          </blockquote>
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b' }}>
          <Sparkles size={18} style={{ marginRight: '8px' }} /> Loading Video...
        </div>
      )}
    </div>
  );
};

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
  
  // FAQ toggle state
  const [openFaq, setOpenFaq] = useState(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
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
      {/* 1. Navigation */}
      <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
        <div className="marketing-logo">
          <Logo size={32} />
          <span className="brand-name">
            <span>Genesis</span>
            <span className="u-text-gradient brand-os">OS</span>
          </span>
        </div>
        
        <div className="nav-center">
          <a href="#product">Product</a>
          <a href="#solutions">Solutions</a>
          <a href="#features">Features</a>
          <a href="#security">Security</a>
          <a href="#faq">FAQ</a>
        </div>

        <div className="nav-actions">
          <Link to="/login" className="btn-secondary u-hide-mobile">Explore Genesis OS</Link>
          <button className="btn-primary" onClick={() => setActiveModal('lead')}>
            Book a School Demo
          </button>
        </div>
      </nav>

      {/* CINEMATIC PRODUCT EXPERIENCE SCENES */}
      <SceneOneToFour />
      <SceneFiveProductReveal />
      <SceneSixToEight />
      <SceneElevenFinance />
      <SceneTwelveStudent />
      <SceneFourteenZoomOut />

      {/* CHAPTER 15: SECURITY */}
      <section className="story-chapter bg-slate" id="security" style={{ minHeight: '50vh', padding: '6rem 2rem' }}>
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title">Because school information should be controlled, not scattered.</h2>
        </MotionDiv>
        <div className="perspective-grid">
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Lock className="u-text-slate-700" size={32} />
            <h3>Role-Based Access</h3>
            <p>People access what they are responsible for.</p>
          </div>
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Globe className="u-text-slate-700" size={32} />
            <h3>Data Isolation</h3>
            <p>Schools remain logically separated.</p>
          </div>
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Fingerprint className="u-text-slate-700" size={32} />
            <h3>Accountability</h3>
            <p>Important actions can be tracked where supported.</p>
          </div>
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <ShieldCheck className="u-text-slate-700" size={32} />
            <h3>Controlled Permissions</h3>
            <p>Administrative capabilities are governed by permissions.</p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="story-chapter final-cta" style={{ minHeight: '40vh', padding: '6rem 2rem' }}>
        <h2 className="chapter-title" style={{ color: 'white' }}>Your school is already running.</h2>
        <p className="story-subtitle" style={{ color: '#cbd5e1', maxWidth: '600px', margin: '0 auto 2.5rem' }}>
          Genesis OS helps you see it. Book a short demonstration today.
        </p>
        <div className="hero-actions" style={{ marginBottom: 0, justifyContent: 'center' }}>
          <button className="btn-primary" style={{ background: 'white', color: '#0f172a' }} onClick={() => setActiveModal('lead')}>
            Book a School Demo
          </button>
        </div>
      </section>

      {/* Footer (Preserved exactly as requested) */}
      <footer className="marketing-footer">
        <div className="marketing-footer-shell">
          <div className="marketing-footer-brand">
            <div className="marketing-logo u-mb-4">
              <Logo size={28} />
              <span>Genesis OS</span>
            </div>
            <p className="u-text-muted u-text-sm u-mb-6">
              A calm, secure operating layer for schools that want better control, clearer governance, and smoother daily operations.
            </p>
            <div className="marketing-footer-socials">
              <Link to="/privacy" id="footer-privacy-link">Privacy policy</Link>
              <a href="https://wa.me/233558851197" target="_blank" rel="noreferrer">WhatsApp support</a>
            </div>
          </div>

          <div className="marketing-footer-legal">
            <div className="marketing-footer-legal-header">
              <p className="marketing-footer-eyebrow" style={{ color: '#0284c7', fontWeight: 600, fontSize: '0.85rem', textTransform: 'uppercase' }}>Legal readiness</p>
              <h3 style={{ margin: '0.5rem 0', fontSize: '1.25rem', color: '#0f172a' }}>Prepared for school review and lawyer finalisation.</h3>
              <p style={{ color: '#475569', fontSize: '0.95rem', lineHeight: 1.5 }}>Review the current Blue Orbit Solutions Limited legal package for Genesis OS. These are pre-lawyer review drafts for launch preparation.</p>
            </div>

            <div className="marketing-footer-legal-grid">
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:privacy-policy')}>
                <div className="marketing-footer-legal-card-top"><ShieldCheck size={16} /><span>Privacy Policy</span></div>
                <p>How Genesis OS handles school, staff, student, parent, payment, upload, and technical data.</p>
              </button>
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:terms-of-service')}>
                <div className="marketing-footer-legal-card-top"><BookOpen size={16} /><span>Terms of Service</span></div>
                <p>Platform terms for authorised users, student accounts, acceptable use, payments, providers, and liability alignment.</p>
              </button>
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:school-service-agreement')}>
                <div className="marketing-footer-legal-card-top"><School size={16} /><span>School Service Agreement</span></div>
                <p>The Blue Orbit Solutions Limited contract framework for free launch, later per-student monthly pricing, support, and service responsibilities.</p>
              </button>
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:data-processing-agreement')}>
                <div className="marketing-footer-legal-card-top"><Lock size={16} /><span>Data Processing Agreement</span></div>
                <p>Processing terms for school-controlled data, students, named launch subprocessors, incidents, export, and deletion.</p>
              </button>
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:order-form-template')}>
                <div className="marketing-footer-legal-card-top"><FileText size={16} /><span>Order Form Template</span></div>
                <p>The school-specific signing template for free launch dates, pricing, modules, contacts, Paystack terms, and document precedence.</p>
              </button>
            </div>
          </div>
        </div>
        <div className="marketing-footer-bottom">
          <p className="u-text-muted u-text-sm">© 2026 Genesis Operating System Platform. Developed for the West African Educational Standard.</p>
          <div className="marketing-footer-links">
            <Link to="/privacy">Privacy</Link>
            <a href="#security">Security</a>
            <a href="https://wa.me/233558851197" target="_blank" rel="noreferrer">Support</a>
          </div>
        </div>
      </footer>

      {/* Modals (Preserved identically to keep functionality) */}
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
                style={{ position: 'fixed', top: '1.5rem', right: '1.5rem', color: 'white', background: 'rgba(15, 23, 42, 0.6)', borderRadius: '50%', padding: '0.5rem', border: 'none', cursor: 'pointer', zIndex: 10000, backdropFilter: 'blur(4px)' }}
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
                          <option value="basic">Basic School (Pre-School to JHS)</option>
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
                          <>
                            <Sparkles size={18} className="loading" />
                            Booking Demo...
                          </>
                        ) : (
                          <>
                             Book a Demo
                             <ArrowUpRight size={16} />
                          </>
                        )}
                      </button>

                      <div className="u-text-center u-text-muted u-text-xs u-my-2" style={{ margin: '1rem 0 0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>OR</div>

                      <a 
                        href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20book%20a%20demo." 
                        className="btn-secondary whatsapp-btn u-w-full u-justify-center" 
                        target="_blank" 
                        rel="noreferrer"
                        style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}
                      >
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
                      className="btn-secondary whatsapp-btn u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                      style={{ flex: 1 }}
                    >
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
