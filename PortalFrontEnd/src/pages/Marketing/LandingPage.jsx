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

      {/* CHAPTER 1: THE SCHOOL */}
      <section className="story-chapter" id="product">
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.8 }}
        >
          <h1 className="story-headline">Your school is already generating the information you need.</h1>
          <p className="story-subtitle">Genesis OS brings academics, attendance, student records, finance and administration into one connected system.</p>
          <div className="hero-actions" style={{ justifyContent: 'center' }}>
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>Book a School Demo</button>
            <a href="#demo" className="btn-secondary">See Genesis OS in Action</a>
          </div>
        </MotionDiv>
        <MotionDiv 
          className="story-visual-large"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1, delay: 0.2 }}
        >
          <img src={financeOversightImg} alt="Genesis OS Administrator Dashboard" onClick={() => setActiveImage(financeOversightImg)} style={{ cursor: 'zoom-in' }} />
        </MotionDiv>
      </section>

      {/* CHAPTER 2: SCHOOL IN MOTION */}
      <section className="story-chapter bg-slate overflow-hidden">
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
        >
          <div className="flow-diagram">
            <span className="flow-node">Students</span> <ChevronRight className="flow-arrow"/>
            <span className="flow-node">Attendance</span> <ChevronRight className="flow-arrow"/>
            <span className="flow-node">Academic Records</span> <ChevronRight className="flow-arrow"/>
            <span className="flow-node">Teachers</span> <ChevronRight className="flow-arrow"/>
            <span className="flow-node">Finance</span> <ChevronRight className="flow-arrow"/>
            <span className="flow-node">Administration</span>
          </div>
        </MotionDiv>
      </section>

      {/* CHAPTER 3: THE CLASSROOM */}
      <section className="story-chapter" id="demo">
        <div className="story-split">
          <MotionDiv 
            className="story-text-side"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <h2 className="chapter-title">It starts in the classroom.</h2>
            <p className="chapter-subtitle">Teachers record attendance, enter grades and manage the information that keeps the school running.</p>
          </MotionDiv>
          <MotionDiv 
            className="story-visual-side"
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-100px" }}
          >
            <div className="simulated-ui-card">
              <div className="ui-header">
                <h3>JHS 2 Attendance</h3>
                <span className="ui-badge bg-emerald">Status OPEN</span>
              </div>
              <div className="ui-table">
                <div className="ui-row"><div className="ui-cell">Kwame Jesus</div><div className="ui-cell u-text-emerald-600">/</div><div className="ui-cell u-text-emerald-600">/</div></div>
                <div className="ui-row"><div className="ui-cell">Kofi Joseph</div><div className="ui-cell u-text-red-500">A</div><div className="ui-cell u-text-emerald-600">/</div></div>
                <div className="ui-row"><div className="ui-cell">Mary Koomson</div><div className="ui-cell u-text-emerald-600">/</div><div className="ui-cell u-text-emerald-600">/</div></div>
              </div>
              <div className="ui-footer">
                <button className="ui-btn"><Sparkles size={16}/> Magic Fill</button>
              </div>
            </div>
          </MotionDiv>
        </div>
      </section>

      {/* CHAPTER 4: THE RECORDS & THE PROBLEM */}
      <section className="story-chapter bg-slate">
        <MotionDiv 
          className="story-text-center u-mb-8"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title">Then the grades start coming in.</h2>
        </MotionDiv>
        
        <div className="story-split" style={{ alignItems: 'flex-start' }}>
          <MotionDiv 
            className="story-visual-side"
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
          >
             <img src={gradesEntryImg} alt="Grades Entry" className="story-image" onClick={() => setActiveImage(gradesEntryImg)} />
          </MotionDiv>
          
          <MotionDiv 
            className="story-text-side problem-state"
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: "-200px" }}
          >
            <h2 className="chapter-title u-text-amber-500">Something is missing.</h2>
            <div className="problem-alert">
              <div className="alert-row"><FileText size={20}/> <span>12 incomplete grades</span></div>
              <div className="alert-row"><Users size={20}/> <span>3 teachers require attention</span></div>
              <div className="alert-row"><Layers size={20}/> <span>2 classes affected</span></div>
            </div>
          </MotionDiv>
        </div>
      </section>

      {/* CHAPTER 5: THE HEADMASTER */}
      <section className="story-chapter">
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title">The headmaster shouldn't have to chase information.</h2>
          <p className="chapter-subtitle">Genesis OS turns school data into something administrators can act on.</p>
        </MotionDiv>
        <MotionDiv 
          className="story-visual-large"
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
        >
          <div style={{ position: 'relative' }}>
            <img src={academicsCoreImg} alt="Academic Dashboard" className="story-image" onClick={() => setActiveImage(academicsCoreImg)} />
            <MotionDiv 
              className="insight-pointer"
              initial={{ opacity: 0, scale: 0 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.5, type: 'spring' }}
              viewport={{ once: true }}
            >
              <span className="pulse-dot"></span>
              <div className="insight-card">
                <strong>Academic Records</strong>
                <span>3 teachers have incomplete submissions.</span>
              </div>
            </MotionDiv>
          </div>
        </MotionDiv>
      </section>

      {/* CHAPTER 6: THE SCHOOL OFFICE */}
      <section className="story-chapter bg-slate">
        <div className="story-split reverse">
          <MotionDiv 
            className="story-text-side"
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="chapter-title">And the school office has its own story.</h2>
            <div className="simulated-receipt">
              <div className="receipt-header">Student Ledger: Demo Student</div>
              <div className="receipt-row"><span>School Fees</span> <span>GHS 1,200.00</span></div>
              <div className="receipt-row paid"><span>Paid</span> <span>GHS 800.00</span></div>
              <div className="receipt-divider"></div>
              <div className="receipt-row total"><span>Outstanding</span> <span className="u-text-amber-600">GHS 400.00</span></div>
            </div>
          </MotionDiv>
          <MotionDiv 
            className="story-visual-side"
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
          >
             <img src={financeReportImg} alt="Finance Report" className="story-image" onClick={() => setActiveImage(financeReportImg)} />
          </MotionDiv>
        </div>
      </section>

      {/* CHAPTER 7: THE STUDENT */}
      <section className="story-chapter">
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title">One student. One connected record.</h2>
          <div className="student-thread">
            <div className="student-avatar"><User size={40}/></div>
            <div className="thread-lines">
               <div className="thread-line"><CalendarDays size={16}/> Attendance</div>
               <div className="thread-line"><BookOpen size={16}/> Academic records</div>
               <div className="thread-line"><WalletCards size={16}/> Finance</div>
               <div className="thread-line"><Activity size={16}/> Conduct</div>
               <div className="thread-line"><FileText size={16}/> Reports</div>
            </div>
          </div>
        </MotionDiv>
      </section>

      {/* CHAPTER 8: DIFFERENT PERSPECTIVES */}
      <section className="story-chapter bg-slate">
        <MotionDiv 
          className="story-text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title">Everyone sees the school differently.</h2>
        </MotionDiv>
        <div className="perspective-grid">
          <MotionDiv className="role-card" whileHover={{ y: -5 }}>
            <div className="role-icon"><ShieldCheck size={28} /></div>
            <h3>Headmaster</h3>
            <p>School-wide visibility.</p>
          </MotionDiv>
          <MotionDiv className="role-card" whileHover={{ y: -5 }}>
            <div className="role-icon"><BookOpen size={28} /></div>
            <h3>Teacher</h3>
            <p>Classroom workflow.</p>
          </MotionDiv>
          <MotionDiv className="role-card" whileHover={{ y: -5 }}>
            <div className="role-icon"><Layers size={28} /></div>
            <h3>Administrator</h3>
            <p>Records and operations.</p>
          </MotionDiv>
          <MotionDiv className="role-card" whileHover={{ y: -5 }}>
            <div className="role-icon"><WalletCards size={28} /></div>
            <h3>Accountant</h3>
            <p>Financial information.</p>
          </MotionDiv>
        </div>
      </section>

      {/* CHAPTER 9: ZOOM OUT */}
      <section className="story-chapter cinematic-zoom" style={{ minHeight: '60vh', display: 'flex', alignItems: 'center' }}>
        <MotionDiv 
          className="story-text-center"
          initial={{ scale: 0.8, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          viewport={{ once: true }}
        >
          <h2 className="chapter-title" style={{ marginBottom: '1rem', color: '#64748b' }}>One school. One connected system.</h2>
          <h1 className="payoff-title">Genesis OS</h1>
          <p className="payoff-subtitle">The operating system for your school.</p>
        </MotionDiv>
      </section>

      {/* CHAPTER 10: SECURITY */}
      <section className="story-chapter bg-slate" id="security">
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
      <section className="story-chapter final-cta">
        <h2 className="chapter-title" style={{ color: 'white' }}>Ready to see your school differently?</h2>
        <p className="story-subtitle" style={{ color: '#cbd5e1', maxWidth: '600px', margin: '0 auto 2.5rem' }}>
          Book a short Genesis OS demonstration and see how the platform fits into your school's workflow.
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
