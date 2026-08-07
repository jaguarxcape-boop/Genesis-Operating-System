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
  FileText
} from 'lucide-react';
import './LandingPage.css';
import Logo from '../../components/Common/Logo';
import { API_BASE_URL } from '../../api/config';
import { usePremiumNotification } from '../../context/PremiumNotificationProvider';
import LegalDocumentPage from './LegalDocumentPage';

const MotionDiv = motion.div;
const MotionSection = motion.section;

export default function LandingPage() {
  const { notify } = usePremiumNotification();
  const [activeModal, setActiveModal] = useState('none');
  const [formData, setFormData] = useState({ schoolName: '', level: '', email: '', phone: '', location: '' });
  const [submittedLead, setSubmittedLead] = useState(null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const closeModal = () => {
    setActiveModal('none');
    setIsSuccess(false);
  };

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

  const pillars = [
    {
      role: 'Proprietors',
      vibe: 'Revenue Security',
      highlight: 'Track GHS fee collections, arrears, receipts, and admissions exposure before term pressure starts.',
      icon: <LineChart className="u-text-emerald-500" size={32} />,
      color: 'emerald',
      proofKey: 'GHS',
      proofDesc: 'Receipts, arrears, and daily collections',
    },
    {
      role: 'Administrators',
      vibe: 'Total Control',
      highlight: 'Manage classes, subjects, attendance, and GES-aligned grading from one school command centre.',
      icon: <ShieldCheck className="u-text-cyan-500" size={32} />,
      color: 'cyan',
      proofKey: 'GES',
      proofDesc: 'Setup, roles, classes, and reports',
    },
    {
      role: 'Teachers',
      vibe: 'Zero Friction',
      highlight: 'Automated report cards and narrative grading that sounds human. Focus on teaching, not typing.',
      icon: <Zap className="u-text-amber-500" size={32} />,
      color: 'amber',
      proofKey: 'Auto',
      proofDesc: 'Marks, comments, and report cards',
    },
    {
      role: 'Students',
      vibe: 'Clarity & Progress',
      highlight: 'See attendance, grades, and feedback in one clean learning view—so performance improves every term.',
      icon: <GraduationCap className="u-text-cyan-500" size={32} />,
      color: 'cyan',
      proofKey: 'Live',
      proofDesc: 'Attendance, grades, remarks, and progress signals',
    },
    {
      role: 'Finance Officers',
      vibe: 'Accurate Ledgers',
      highlight: 'Reconcile fee postings, track arrears, and generate receipts with fewer manual checks and faster closures.',
      icon: <WalletCards className="u-text-emerald-500" size={32} />,
      color: 'emerald',
      proofKey: 'Audit',
      proofDesc: 'Collections, arrears, receipts, and closure-ready summaries',
    },
  ];

  const mockStats = [
    { label: 'Active Learners', value: '1,284', icon: <Users size={17} />, tone: 'cyan' },
    { label: 'Today Attendance', value: '94%', icon: <Activity size={17} />, tone: 'emerald' },
    { label: 'Fees Collected', value: 'GHS 86.4k', icon: <WalletCards size={17} />, tone: 'gold' },
  ];

  const mockClasses = [
    { subject: 'Mathematics', className: 'JHS 2 Adinkra', score: '78%', teacher: 'Mr. Kofi Mensah' },
    { subject: 'Integrated Science', className: 'JHS 3 Volta', score: '82%', teacher: 'Madam Akosua Owusu' },
    { subject: 'English Language', className: 'Basic 6 Ashanti', score: '74%', teacher: 'Ms. Efua Boateng' },
  ];

  const mockEvents = [
    { date: 'Mon', title: 'BECE Mock 2', meta: 'JHS 3, 8:00 AM' },
    { date: 'Wed', title: 'PTA Meeting', meta: 'Main Hall, 3:30 PM' },
    { date: 'Fri', title: 'Fee Arrears Review', meta: 'Finance Office' },
  ];

  const containerVariants = {
    hidden: { opacity: 1 },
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
          <Logo size={32} />
          <span className="brand-name">
            <span>Genesis</span>
            <span className="u-text-gradient brand-os">OS</span>
          </span>

          {/* <span className="ghana-coat-arms u-hide-mobile">🇬🇭 GES APPROVED</span> */}
        </div>
        <div className="nav-links">
          <Link to="/login" className="btn-secondary u-hide-mobile">Sign In</Link>
          <button className="btn-primary u-hide-mobile" onClick={() => setActiveModal('lead')}>
            Get Free Access <ChevronRight size={16} />
          </button>
          <button className="btn-primary u-show-mobile" onClick={() => setActiveModal('lead')}>
            Access for Free <ChevronRight size={16} />
          </button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="marketing-hero">
        <MotionDiv 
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
            Frictionless school management built for <span className="u-text-gradient">Ghanaian</span> institutions.
          </h1>
          <p className="hero-subtitle">
            Collect school fees, track arrears, manage classrooms, and print report cards compliant with GES requirements from one secure place.
          </p>
          <div className="hero-actions">
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>
              Get Free Access Now <ArrowUpRight size={18} />
            </button>
            <a href="https://wa.me/233240000000?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20register%20my%20school." className="btn-secondary whatsapp-btn" target="_blank" rel="noreferrer">
              Chat on WhatsApp
            </a>
          </div>
        </MotionDiv>

        <MotionDiv 
          className="hero-3d-preview"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, delay: 0.2 }}
        >
          <div className="preview-base">
            <div className="ghana-dashboard-mockup" aria-label="Ghanaian school dashboard mockup">
              <div className="mockup-sidebar">
                <div className="mockup-school-mark">GS</div>
                <span className="active">Dashboard</span>
                <span>Students</span>
                <span>Teachers</span>
                <span>Fees</span>
                <span>Reports</span>
              </div>
              <div className="mockup-main">
                <div className="mockup-topbar">
                  <div>
                    <span className="mockup-kicker">Adinkra International School</span>
                    <h3>Good morning, Mrs. Abena Osei</h3>
                    <p>Accra, Greater Accra Region</p>
                  </div>
                  <div className="mockup-admin-pill">Headmistress</div>
                </div>

                <div className="mockup-stat-grid">
                  {mockStats.map((stat) => (
                    <div className={`mockup-stat ${stat.tone}`} key={stat.label}>
                      <div className="mockup-stat-icon">{stat.icon}</div>
                      <span>{stat.label}</span>
                      <strong>{stat.value}</strong>
                    </div>
                  ))}
                </div>

                <div className="mockup-content-grid">
                  <div className="mockup-panel class-panel">
                    <div className="mockup-panel-header">
                      <span>Class Performance</span>
                      <BookOpen size={16} />
                    </div>
                    {mockClasses.map((item) => (
                      <div className="mockup-class-row" key={item.subject}>
                        <div>
                          <strong>{item.subject}</strong>
                          <span>{item.className} - {item.teacher}</span>
                        </div>
                        <em>{item.score}</em>
                      </div>
                    ))}
                  </div>

                  <div className="mockup-panel event-panel">
                    <div className="mockup-panel-header">
                      <span>Academic Calendar</span>
                      <CalendarDays size={16} />
                    </div>
                    {mockEvents.map((event) => (
                      <div className="mockup-event-row" key={event.title}>
                        <strong>{event.date}</strong>
                        <div>
                          <span>{event.title}</span>
                          <small>{event.meta}</small>
                        </div>
                      </div>
                    ))}
                  </div>
</div>
              </div>
            </div>
          </div>
        </MotionDiv>
      </section>

      {/* Trust Strip */}
      <div className="trust-strip">
        <div className="trust-content">
          <div className="trust-item">
            <ShieldCheck className="u-text-emerald-500" size={20} />
            <span>Built for GES & NaCCA Standards</span>
          </div>
          <div className="trust-divider" />
          <div className="trust-item">
            <Lock className="u-text-cyan-500" size={20} />
            <span>Securely Hosted Data</span>
          </div>
          <div className="trust-divider" />
          <div className="trust-item">
            <Zap className="u-text-cyan-500" size={20} />
            <span>Zero Data Entry Overhead for Teachers</span>
          </div>
        </div>
      </div>

      {/* How It Works Section */}
      <section className="how-it-works-section" id="how-it-works">
        <div className="section-heading">
          <span>Simple Setup Process</span>
          <h2>Go live in three simple steps</h2>
          <p>We do the heavy lifting so your school can switch without any operational downtime.</p>
        </div>
        <div className="steps-grid">
          <div className="step-card">
            <div className="step-num">1</div>
            <h3>Register Your School</h3>
            <p>Fill out the quick setup request form or text us directly via WhatsApp. We will reach out to verify details.</p>
          </div>
          <div className="step-card">
            <div className="step-num">2</div>
            <h3>Guided Data Import</h3>
            <p>Send us your current student rosters, staff lists, and fee structures. Our team handles the formatting and uploads everything for you.</p>
          </div>
          <div className="step-card">
            <div className="step-num">3</div>
            <h3>Staff & Parent Onboarding</h3>
            <p>We provide training videos, quick-start guides, and step-by-step launch sessions for your teachers and administrators.</p>
          </div>
        </div>
      </section>

      {/* Value Pillars */}
      <MotionSection 
        className="marketing-grid"
        variants={containerVariants}
        initial="visible"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
      >
        <div className="section-heading">
          <span>Built around real school operations</span>
          <h2>Premium control for Ghanaian proprietors, administrators, teachers, students & finance officers.</h2>
          <p>Every dashboard surface is designed around the daily pressure points of private schools: fees, attendance, assessment, and accountability.</p>
        </div>
        {pillars.map((p, i) => (
          <MotionDiv 
            key={p.role}
            variants={itemVariants}
            className="persona-card"
          >
            <div className="persona-card-top">
              <div className={`persona-icon ${p.color}`}>{p.icon}</div>
              <span>0{i + 1}</span>
            </div>
            <div className={`persona-vibe u-text-${p.color}-500`}>{p.vibe}</div>
            <h3>{p.role}</h3>
            <p>{p.highlight}</p>
            <div className="persona-proof">
              <strong>{p.proofKey}</strong>
              <span>{p.proofDesc}</span>
            </div>
          </MotionDiv>
        ))}
      </MotionSection>

      {/* Social Proof / Security Section */}
      <section className="security-section" id="security">
        <div className="security-panel">
          <div className="security-copy">
            <div className="security-icon-lock">
              <Lock size={26} />
            </div>
            <span className="section-eyebrow">Security and governance</span>
            <h2>School records protected with platform-level controls.</h2>
            <p>Student records, finance ledgers, staff activity, and assessment data are handled through secure role-based access, audit trails, and tenant-isolated school portals.</p>
          </div>
          <div className="security-metrics">
            <div>
              <ShieldCheck size={20} />
              <strong>Role gated</strong>
              <span>Student, teacher, finance, and admin permissions</span>
            </div>
            <div>
              <Fingerprint size={20} />
              <strong>Audit visible</strong>
              <span>Track sensitive school actions and account access</span>
            </div>
            <div>
              <Activity size={20} />
              <strong>Always current</strong>
              <span>Operational data updates across each live portal</span>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="faq-section" id="faq">
        <div className="section-heading">
          <span>Frequently Asked Questions</span>
          <h2>Got questions? We have answers.</h2>
          <p>Everything you need to know about setting up and running Genesis OS in your school.</p>
        </div>
        <div className="faq-grid">
          <div className="faq-card">
            <h3>How much does Genesis OS cost?</h3>
            <p>Genesis OS is completely free to set up and get started, with zero cost. You can access all our core features—grading, report cards, and fee tracking—without paying a single Cedi.</p>
          </div>
          <div className="faq-card">
            <h3>Is it difficult to migrate our records from paper or other systems?</h3>
            <p>Not at all. We provide full data migration support. Simply share your Excel sheets or paper registers, and our team will securely upload them.</p>
          </div>
          <div className="faq-card">
            <h3>Does it work offline or during power cuts?</h3>
            <p>Genesis OS is a cloud-based platform, but it is built to run smoothly on low-bandwidth mobile data. Offline local caching is integrated so teachers don't lose progress during entry.</p>
          </div>
          <div className="faq-card">
            <h3>How secure is our school data?</h3>
            <p>School data is isolated per tenant, protected with role-based access controls, secured in transit, and handled with Ghana data-protection obligations in mind.</p>
          </div>
          <div className="faq-card">
            <h3>What training and support do you offer?</h3>
            <p>We provide comprehensive onboarding training for administrators and teachers, as well as dedicated WhatsApp and phone support for daily operations.</p>
          </div>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="final-cta-section">
        <div className="final-cta-card">
          <h2>Ready to secure your school's revenue?</h2>
          <p>Get started completely free and go live in less than 7 days at zero cost. Our team will guide you every step of the way.</p>
          <div className="final-cta-actions">
            <button className="btn-primary" onClick={() => setActiveModal('lead')}>
              Start Free Account <ArrowUpRight size={18} />
            </button>
            <a href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20register%20my%20school." className="btn-secondary whatsapp-btn" target="_blank" rel="noreferrer">
              Chat on WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="marketing-footer">
        <div className="marketing-footer-shell">
          <div className="marketing-footer-brand">
            <div className="marketing-logo u-justify-center u-mb-4">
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
              <p className="marketing-footer-eyebrow">Legal readiness</p>
              <h3>Prepared for school review and lawyer finalisation.</h3>
              <p>Review the current Blue Orbit Solutions Limited legal package for Genesis OS. These are pre-lawyer review drafts for launch preparation.</p>
            </div>

            <div className="marketing-footer-legal-grid">
              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:privacy-policy')}>
                <div className="marketing-footer-legal-card-top">
                  <ShieldCheck size={16} />
                  <span>Privacy Policy</span>
                </div>
                <p>How Genesis OS handles school, staff, student, parent, payment, upload, and technical data.</p>
              </button>

              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:terms-of-service')}>
                <div className="marketing-footer-legal-card-top">
                  <BookOpen size={16} />
                  <span>Terms of Service</span>
                </div>
                <p>Platform terms for authorised users, student accounts, acceptable use, payments, providers, and liability alignment.</p>
              </button>

              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:school-service-agreement')}>
                <div className="marketing-footer-legal-card-top">
                  <School size={16} />
                  <span>School Service Agreement</span>
                </div>
                <p>The Blue Orbit Solutions Limited contract framework for free launch, later per-student monthly pricing, support, and service responsibilities.</p>
              </button>

              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:data-processing-agreement')}>
                <div className="marketing-footer-legal-card-top">
                  <Lock size={16} />
                  <span>Data Processing Agreement</span>
                </div>
                <p>Processing terms for school-controlled data, students, named launch subprocessors, incidents, export, and deletion.</p>
              </button>

              <button className="marketing-footer-legal-card" onClick={() => setActiveModal('legal:order-form-template')}>
                <div className="marketing-footer-legal-card-top">
                  <FileText size={16} />
                  <span>Order Form Template</span>
                </div>
                <p>The school-specific signing template for free launch dates, pricing, modules, contacts, Paystack terms, and document precedence.</p>
              </button>            </div>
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

      {/* Modals */}
      <AnimatePresence>
        {activeModal !== 'none' && (
          <MotionDiv 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="modal-overlay"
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
                   <h2 className="modal-title">Get Free Access</h2>
                   <p className="modal-subtitle">Start your school setup in minutes.</p>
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
                      >
                        {isDeploying ? (
                          <>
                            <Sparkles size={18} className="loading" />
                            Setting Up School...
                          </>
                        ) : (
                          <>
                             Get Free Access
                             <ArrowUpRight size={16} />
                          </>
                        )}
                      </button>

                      <div className="u-text-center u-text-muted u-text-xs u-my-2" style={{ margin: '1rem 0 0.5rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>OR</div>

                      <a 
                        href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20would%20like%20to%20register%20my%20school." 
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
                  <p className="confirmation-kicker">Application received</p>
                  <h2 className="modal-title confirmation-title">Your school access request is in review</h2>
                  <p className="modal-subtitle confirmation-subtitle">
                    We have received the application for {submittedLead?.schoolName || 'your school'}.
                    Our team will verify the details and contact you within 24 hours.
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
                    <div>
                      <span>Level</span>
                      <strong>KG - JHS</strong>
                    </div>
                  </div>

                  <div className="confirmation-steps">
                    <div>
                      <CalendarDays size={18} />
                      <span>Application review and school profile verification</span>
                    </div>
                    <div>
                      <Phone size={18} />
                      <span>Follow-up call or WhatsApp confirmation from Genesis OS</span>
                    </div>
                    <div>
                      <School size={18} />
                      <span>Free school workspace setup after approval</span>
                    </div>
                  </div>

                  <div className="confirmation-actions">
                    <button type="button" className="btn-primary u-justify-center" onClick={closeModal}>
                      Done
                    </button>
                    <a
                      href="https://wa.me/233558851197?text=Hello%20Genesis%20OS,%20I%20just%20submitted%20a%20school%20access%20application."
                      className="btn-secondary whatsapp-btn u-justify-center"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Confirm on WhatsApp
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




