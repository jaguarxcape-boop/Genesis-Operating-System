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
  ChevronDown
} from 'lucide-react';
import './LandingPage.css';
import Logo from '../../components/Common/Logo';
import { API_BASE_URL } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import LegalDocumentPage from './LegalDocumentPage';

import heroImg from '../../assets/marketing/hero.png';
import academicsImg from '../../assets/marketing/academics.png';
import financeImg from '../../assets/marketing/finance.png';
import debtImg from '../../assets/marketing/debt.png';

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

      {/* 2. Hero Section - Show the Product Immediately */}
      <section className="hero-section" id="product">
        <MotionDiv 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <h1 className="hero-title">
            Run your school from one <span className="u-text-gradient">intelligent system.</span>
          </h1>
          <p className="hero-subtitle">
            Genesis OS brings academics, attendance, student records, finance and school administration together in one secure platform built for modern schools.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>
              Book a Demo <ArrowUpRight size={18} />
            </button>
            <a href="#solutions" className="btn-secondary">
              See How It Works <ChevronDown size={18} />
            </a>
          </div>
        </MotionDiv>

        <MotionDiv 
          className="hero-image-wrapper"
          initial={{ opacity: 0, scale: 0.95, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
        >
          {/* Actual Product Screenshot */}
          <img src={heroImg} alt="Genesis OS Administrator Dashboard showing real-time metrics" />
        </MotionDiv>
      </section>

      {/* 3. Trust Strip */}
      <div className="trust-strip">
        <h4>Designed around Ghanaian school workflows and academic requirements</h4>
        <div className="trust-metrics">
          <div className="trust-metric">
            <ShieldCheck className="u-text-emerald-600" size={24} />
            Secure Multi-School Architecture
          </div>
          <div className="trust-metric">
            <Users className="u-text-cyan-600" size={24} />
            Role-Based Access
          </div>
          <div className="trust-metric">
            <Activity className="u-text-amber-600" size={24} />
            Full Auditability
          </div>
        </div>
      </div>

      {/* 4. Problem Section */}
      <section className="section-padding bg-slate" id="solutions">
        <div className="section-header">
          <h2>School administration shouldn't feel this complicated.</h2>
          <p>Running a modern school generates thousands of records every day. When those records are disconnected, problems hide in the gaps.</p>
        </div>
        <div className="problem-grid">
          <div className="problem-card">
            <FileText className="u-text-red-500" size={32} />
            <h3>Fragmented Records</h3>
            <p>Student information is spread across books, spreadsheets, and different disconnected systems, making it hard to find what you need.</p>
          </div>
          <div className="problem-card">
            <BookOpen className="u-text-amber-500" size={32} />
            <h3>Missing Academic Info</h3>
            <p>Incomplete marks can remain completely unnoticed until the end of the term when results are frantically being prepared.</p>
          </div>
          <div className="problem-card">
            <CalendarDays className="u-text-cyan-500" size={32} />
            <h3>Attendance Gaps</h3>
            <p>Administrators struggle to quickly identify truancy patterns and missing daily registers across all classes.</p>
          </div>
          <div className="problem-card">
            <WalletCards className="u-text-emerald-500" size={32} />
            <h3>Financial Uncertainty</h3>
            <p>Schools lack a clear, instant picture of generated invoices, actual payments, and total outstanding balances.</p>
          </div>
        </div>
      </section>

      {/* 5. See Genesis OS in Action (Showcase) */}
      <section className="section-padding" id="features">
        <div className="section-header">
          <span>See Genesis OS in Action</span>
          <h2>Turn school data into actionable information.</h2>
        </div>

        {/* Academics Showcase */}
        <div className="showcase-row">
          <div className="showcase-content">
            <h3>Academic Records</h3>
            <p>Stop hunting down missing scores at the end of the term. Genesis OS instantly identifies exactly which subjects and teachers require attention before reports can be generated.</p>
            <div className="trust-metric u-mb-4" style={{ color: '#0f172a' }}>
              <ArrowUpRight className="u-text-cyan-600" />
              "12 students have incomplete grades."
            </div>
            <button className="btn-secondary" onClick={() => setActiveModal('lead')}>Explore Academic Records</button>
          </div>
          <div className="showcase-visual">
            <img src={academicsImg} alt="Genesis OS Academic Records tracking" />
          </div>
        </div>

        {/* Finance Showcase */}
        <div className="showcase-row reverse">
          <div className="showcase-content">
            <h3>Financial Certainty</h3>
            <p>Every cedi is tracked. Generate student ledgers, monitor outstanding balances, and securely log fee payments in real-time, giving you total financial clarity.</p>
            <div className="trust-metric u-mb-4" style={{ color: '#0f172a' }}>
              <ArrowUpRight className="u-text-emerald-600" />
              "GHS 12,450 outstanding this term."
            </div>
            <button className="btn-secondary" onClick={() => setActiveModal('lead')}>Explore Finance</button>
          </div>
          <div className="showcase-visual">
            <img src={debtImg} alt="Genesis OS Fee Arrears tracking" />
          </div>
        </div>
      </section>

      {/* 6. Built for Real School Work (Workflows) */}
      <section className="section-padding bg-slate">
        <div className="section-header">
          <h2>Built for real school work.</h2>
          <p>From the classroom to the headmaster's office, Genesis OS streamlines the actual processes that make your school function.</p>
        </div>

        <div className="workflow-track">
          <div className="workflow-step">
            <div className="workflow-icon"><BookOpen size={24} /></div>
            <div className="workflow-content">
              <h4>1. Teacher records grades</h4>
              <p>Teachers log into their focused portal to enter continuous assessments and exam marks for their specific subjects.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="workflow-icon"><Search size={24} /></div>
            <div className="workflow-content">
              <h4>2. System identifies gaps</h4>
              <p>Genesis OS automatically scans the database to find incomplete records or anomalies.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="workflow-icon"><Activity size={24} /></div>
            <div className="workflow-content">
              <h4>3. Administrator reviews</h4>
              <p>The Headmaster sees exactly which classes and teachers require attention on their dashboard.</p>
            </div>
          </div>
          <div className="workflow-step">
            <div className="workflow-icon"><FileText size={24} /></div>
            <div className="workflow-content">
              <h4>4. Final records prepared</h4>
              <p>Clean, accurate, GES-aligned report cards are generated instantly for the entire school.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6.5. Video Showcases */}
      <section className="section-padding" style={{ background: '#0f172a' }}>
        <div className="section-header">
          <h2 style={{ color: 'white' }}>Watch Genesis OS in Action</h2>
          <p style={{ color: '#cbd5e1' }}>See how schools are using Genesis OS to streamline fee collection, eliminate arrears, and automate financial accountability.</p>
        </div>
        <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <TikTokEmbed videoId="7672978835108990215" />
          <TikTokEmbed videoId="7672719160396270856" />
        </div>
      </section>

      {/* 6.75. Full Capabilities Array (Bento Grid) */}
      <section className="section-padding bg-slate" id="capabilities">
        <div className="section-header">
          <h2>Every module your school needs.</h2>
          <p>A comprehensive operating layer covering enrollment, academics, grading, and complex financial reporting.</p>
        </div>
        <div className="bento-grid">
          
          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Intelligent Enrollment</h3>
              <p>Track admission metrics, onboard hundreds of students instantly via batch upload, and monitor year-over-year enrollment trends.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(enrollmentIntelImg)}>
              <img src={enrollmentIntelImg} alt="Enrollment Intelligence Dashboard" />
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Academic Core & Grading</h3>
              <p>Define dynamic grading criteria, track continuous assessments, and let the system automatically compute term results and class rankings.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(academicsCoreImg)}>
              <img src={academicsCoreImg} alt="Academic Core Dashboard" />
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Finance Oversight</h3>
              <p>Get a bird's eye view of the school's total revenue, expected fee inflows, and departmental budgeting.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(financeOversightImg)}>
              <img src={financeOversightImg} alt="Finance Oversight Dashboard" />
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Grade Entry & Analytics</h3>
              <p>Teachers use a focused interface to enter marks, while administrators view macro analytics to identify struggling cohorts.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(gradesEntryImg)}>
              <img src={gradesEntryImg} alt="Grades Entry Screen" />
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Batch Operations</h3>
              <p>Migrate thousands of legacy student records in seconds with structured, error-checked batch onboarding tools.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(batchOnboardImg)}>
              <img src={batchOnboardImg} alt="Batch Onboard Students" />
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-content">
              <h3>Financial Reporting Hub</h3>
              <p>Generate precise, auditable reports on ledgers, arrears, and fee collections required for stakeholders and board meetings.</p>
            </div>
            <div className="bento-card-visual" onClick={() => setActiveImage(financeReportImg)}>
              <img src={financeReportImg} alt="Finance Report Hub" />
            </div>
          </div>

        </div>
      </section>

      {/* 7. Role-Based Experience */}
      <section className="section-padding">
        <div className="section-header">
          <h2>One system. Different perspectives.</h2>
          <p>Genesis OS understands that different people work differently. Everyone gets exactly the tools they need.</p>
        </div>
        <div className="role-grid">
          <div className="role-card">
            <div className="role-icon"><ShieldCheck size={28} /></div>
            <h3>Headmaster</h3>
            <p>Monitor the school, track overall attendance, and make informed decisions from a high-level view.</p>
          </div>
          <div className="role-card">
            <div className="role-icon"><BookOpen size={28} /></div>
            <h3>Teacher</h3>
            <p>Manage daily attendance, input grades effortlessly, and focus on classroom responsibilities.</p>
          </div>
          <div className="role-card">
            <div className="role-icon"><WalletCards size={28} /></div>
            <h3>Accountant</h3>
            <p>Manage fee structures, process payments, and maintain accurate financial student ledgers.</p>
          </div>
          <div className="role-card">
            <div className="role-icon"><Users size={28} /></div>
            <h3>Parent</h3>
            <p>Access relevant student information, track term progress, and stay informed on fee requirements.</p>
          </div>
        </div>
      </section>

      {/* 8. Security & Accountability */}
      <section className="section-padding bg-slate" id="security">
        <div className="section-header">
          <h2>Security & Accountability</h2>
          <p>Trust is critical for school software. Genesis OS is built on strict data governance principles.</p>
        </div>
        <div className="role-grid">
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Lock className="u-text-slate-700" size={32} />
            <h3>Role-Based Access</h3>
            <p>People only access information appropriate to their responsibilities.</p>
          </div>
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Globe className="u-text-slate-700" size={32} />
            <h3>Data Isolation</h3>
            <p>Each school's data remains logically separated using strict multi-tenant architecture.</p>
          </div>
          <div className="problem-card" style={{ border: 'none', background: 'transparent' }}>
            <Fingerprint className="u-text-slate-700" size={32} />
            <h3>Accountability</h3>
            <p>Important administrative and financial actions are tracked with secure audit logs.</p>
          </div>
        </div>
      </section>

      {/* 9. FAQ Section */}
      <section className="section-padding" id="faq">
        <div className="section-header">
          <h2>Got questions? We have answers.</h2>
          <p>Everything you need to know about setting up Genesis OS in your school.</p>
        </div>
        <div className="faq-grid">
          {[
            { q: "What type of schools is Genesis OS designed for?", a: "It is built for Ghanaian early childhood, primary, and Junior High Schools aligned with GES/NaCCA frameworks." },
            { q: "Can Genesis OS manage multiple classes and subjects?", a: "Yes. You can configure any number of departments, classes, and subjects to match your exact curriculum." },
            { q: "Can teachers enter grades themselves?", a: "Absolutely. Teachers get secure logins to enter continuous assessments and exam marks for only their assigned subjects." },
            { q: "Can administrators see incomplete academic records?", a: "Yes. The academic engine explicitly highlights missing grades, making it impossible for incomplete records to slip through." },
            { q: "Can Genesis OS manage school fees and payments?", a: "Yes. The finance module tracks invoices, logs payments, generates receipts, and calculates outstanding arrears instantly." },
            { q: "How are user permissions handled?", a: "Strict role-based access ensures teachers cannot see financial data, and accountants cannot alter academic records." },
            { q: "Can Genesis OS work with our existing school processes?", a: "Yes. The system is designed around standard Ghanaian workflows, meaning it easily maps onto your current operational habits." },
            { q: "Can we request a demonstration?", a: "Yes! Click the 'Book a School Demo' button anywhere on this page to schedule a guided walkthrough." }
          ].map((faq, i) => (
            <div className="faq-card" key={i} onClick={() => setOpenFaq(openFaq === i ? null : i)} style={{ cursor: 'pointer' }}>
              <div className="faq-question">
                {faq.q}
                <ChevronDown size={20} style={{ transform: openFaq === i ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }} />
              </div>
              <AnimatePresence>
                {openFaq === i && (
                  <MotionDiv
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    style={{ overflow: 'hidden' }}
                  >
                    <p className="faq-answer">{faq.a}</p>
                  </MotionDiv>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </section>

      {/* 10. Final CTA */}
      <section className="final-cta">
        <h2>Your school already generates the information you need.</h2>
        <p>Genesis OS helps you turn it into something useful.</p>
        <div className="hero-actions" style={{ marginBottom: 0 }}>
          <button className="btn-primary" style={{ background: 'white', color: '#0f172a' }} onClick={() => setActiveModal('lead')}>
            Book a Demo
          </button>
          <Link to="/login" className="btn-outline-white">
            Explore the Platform
          </Link>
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
