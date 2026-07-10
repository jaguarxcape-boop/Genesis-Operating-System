import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Globe,
  Shield,
  Database,
  Lock,
  Eye,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Mail,
  Users,
  Server,
  ChevronRight,
  ArrowLeft,
  FileText,
  List,
  X,
  Baby,
  Globe2,
} from 'lucide-react';
import './PrivacyPolicy.css';

const sections = [
  { id: 'introduction',      label: 'Introduction',              icon: FileText },
  { id: 'info-collected',    label: 'Information We Collect',    icon: Database },
  { id: 'how-we-use',        label: 'How We Use Your Data',      icon: Eye },
  { id: 'sharing',           label: 'Sharing & Disclosure',      icon: Users },
  { id: 'cookies',           label: 'Cookies & Tracking',        icon: Lock },
  { id: 'retention',         label: 'Retention & Security',      icon: Shield },
  { id: 'transfers',         label: 'International Transfers',   icon: Globe2 },
  { id: 'rights',            label: 'Your Privacy Rights',       icon: RefreshCw },
  { id: 'children',          label: "Children's Privacy",        icon: Baby },
  { id: 'changes',           label: 'Policy Changes',            icon: AlertTriangle },
  { id: 'contact',           label: 'Contact Us',                icon: Mail },
];

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  visible: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, delay: i * 0.07, ease: [0.4, 0, 0.2, 1] },
  }),
};

export default function PrivacyPolicy() {
  const navigate = useNavigate();
  const [isTocOpen, setIsTocOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // SEO: update title and meta description for /privacy
    const prevTitle = document.title;
    document.title = 'Privacy Policy | Genesis Operating System';
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') ?? '';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'Read the Genesis Operating System Privacy Policy. Learn how we collect, use, and protect data for Ghanaian educational institutions — compliant with the Ghana Data Protection Act 2012.'
      );
    }
    // Also update canonical link if present
    const canonical = document.querySelector('link[rel="canonical"]');
    const prevCanonical = canonical?.getAttribute('href') ?? '';
    if (canonical) canonical.setAttribute('href', 'https://genesisengine.org/privacy');

    return () => {
      // Restore on unmount
      document.title = prevTitle;
      if (metaDesc) metaDesc.setAttribute('content', prevDesc);
      if (canonical) canonical.setAttribute('href', prevCanonical);
    };
  }, []);

  const scrollTo = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="pp-root">
      {/* ── Atmospheric glow ── */}
      <div className="pp-glow pp-glow-1" />
      <div className="pp-glow pp-glow-2" />

      {/* ── Top bar ── */}
      <nav className="pp-topbar">
        <button className="pp-back-btn" onClick={() => navigate('/')} id="pp-back-btn">
          <ArrowLeft size={16} />
          <span className="pp-back-label">Back to Home</span>
        </button>
        <div className="pp-topbar-brand">
          <Globe className="pp-brand-icon" size={18} />
          <span>Genesis <span className="pp-gradient-text">Engine</span></span>
        </div>
        {/* Mobile TOC toggle — only visible on small screens */}
        <button
          className="pp-toc-toggle"
          onClick={() => setIsTocOpen(true)}
          id="pp-toc-toggle-btn"
          aria-label="Open table of contents"
        >
          <List size={18} />
          <span>Sections</span>
        </button>
      </nav>

      {/* ── Mobile TOC drawer ── */}
      {isTocOpen && (
        <div className="pp-toc-overlay" onClick={() => setIsTocOpen(false)}>
          <div className="pp-toc-drawer" onClick={e => e.stopPropagation()}>
            <div className="pp-toc-drawer-header">
              <span>Jump to Section</span>
              <button className="pp-toc-drawer-close" onClick={() => setIsTocOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <nav className="pp-toc-drawer-nav">
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  className="pp-toc-drawer-item"
                  onClick={() => { scrollTo(id); setIsTocOpen(false); }}
                >
                  <Icon size={15} className="pp-toc-icon" />
                  {label}
                  <ChevronRight size={13} className="pp-toc-arrow" />
                </button>
              ))}
            </nav>
            <div className="pp-sidebar-badge pp-toc-drawer-badge">
              <Shield size={13} />
              Ghana DPA 2012 Compliant
            </div>
          </div>
        </div>
      )}

      <div className="pp-layout">
        {/* ── Sticky sidebar TOC (desktop/tablet) ── */}
        <aside className="pp-sidebar">
          <p className="pp-sidebar-label">On this page</p>
          <nav className="pp-toc">
            {sections.map(({ id, label, icon: Icon }) => (
              <button key={id} className="pp-toc-item" onClick={() => scrollTo(id)}>
                <Icon size={14} className="pp-toc-icon" />
                {label}
                <ChevronRight size={12} className="pp-toc-arrow" />
              </button>
            ))}
          </nav>
          <div className="pp-sidebar-badge">
            <Shield size={14} />
            Ghana DPA 2012 Compliant
          </div>
        </aside>

        {/* ── Main content ── */}
        <main className="pp-main">

          {/* Hero header */}
          <motion.div className="pp-hero" initial="hidden" animate="visible" variants={fadeUp}>
            <div className="pp-hero-badge">
              <Shield size={14} />
              Privacy Policy
            </div>
            <h1 className="pp-hero-title">
              Your Privacy,<br />
              <span className="pp-gradient-text">Our Obligation.</span>
            </h1>
            <p className="pp-hero-sub">
              Effective Date: <strong>June 12, 2026</strong> &nbsp;·&nbsp; Last Updated: <strong>June 12, 2026</strong>
            </p>
          </motion.div>

          {/* ── § 1 Introduction ── */}
          <motion.section id="introduction" className="pp-section" custom={0} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={FileText} label="01" title="Introduction" />
            <p>
              Welcome to <strong>Genesis Operating System</strong> ("Genesis OS," "we," "our," or "us"). Genesis OS is
              a web-based school management platform designed to help Ghanaian educational institutions govern their
              operations, secure their revenue, and automate compliance with Ghana Education Service (GES) requirements.
            </p>
            <p>
              This Privacy Policy explains how we collect, use, store, share, and protect information about users
              ("you," "your") who access or use our web application at{' '}
              <a href="https://genesisengine.org" className="pp-link">genesisengine.org</a> (the "Platform").
            </p>
            <p>
              <strong>By accessing or using Genesis OS, you acknowledge that you have read and understood this Privacy
              Policy and agree to its terms.</strong> If you do not agree, please discontinue use of the Platform.
            </p>
            <Callout icon={AlertTriangle} color="amber">
              <strong>Note for School Administrators:</strong> Genesis OS operates on a <strong>multi-tenant
              model</strong>. Each subscribing school is an independent data controller; Genesis OS acts as a{' '}
              <strong>data processor</strong> on your behalf. Administrators are responsible for obtaining any necessary
              consents from students, parents, and staff.
            </Callout>
          </motion.section>

          {/* ── § 2 Information Collected ── */}
          <motion.section id="info-collected" className="pp-section" custom={1} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Database} label="02" title="Information We Collect" />

            <SubHeading>2.1 Information You Provide Directly</SubHeading>
            <p>When school administrators register their Institution and when staff or students are onboarded, the following personal data may be collected:</p>

            <div className="pp-card-grid">
              <InfoCard title="User Account Data" items={['Full name (first, last, other names)', 'Email address & username', 'Account role (Admin, Teacher, Student, etc.)', 'Profile picture / photograph', 'Account approval & activation state']} />
              <InfoCard title="Staff-Specific Data" items={['Employee ID', 'Qualification & specialisation', 'Designation (e.g., HOD, Vice Principal)', 'Department assignment', 'Employment status']} />
              <InfoCard title="Student-Specific Data" items={['Student ID number', 'Class/form assignment', 'Grades & examination results', 'Attendance records', 'Fee account balances']} />
              <InfoCard title="Financial Data" items={['School fee payment amounts & references (via Paystack)', 'Fee allocation details & outstanding balances', 'Inter-School Debt Ledger entries']} />
            </div>

            <SubHeading>2.2 Information Collected Automatically</SubHeading>
            <p>When you use the Platform, the following technical data is collected automatically:</p>
            <ul className="pp-list">
              <li><strong>Log Data:</strong> IP address, access timestamps, pages viewed, HTTP request/response data</li>
              <li><strong>Device Information:</strong> Browser type & version, operating system, device type</li>
              <li><strong>Session Information:</strong> JWT authentication tokens, session duration, activity logs</li>
              <li><strong>Usage Data:</strong> Features accessed, dashboard interactions, report generation events</li>
              <li><strong>Diagnostic Data:</strong> Application errors, API response times, performance metrics</li>
            </ul>
            <Callout icon={Shield} color="cyan">
              We do <strong>not</strong> use automatically collected data for advertising or marketing purposes.
            </Callout>

            <SubHeading>2.3 Information from Third Parties</SubHeading>
            <Table
              headers={['Service', 'What We Receive']}
              rows={[
                ['Paystack', 'Payment status confirmation and transaction reference numbers only. We never store card or bank account details.'],
                ['Cloudinary', 'Storage metadata (file URLs and identifiers) for uploaded profile pictures.'],
                ['Brevo', 'Email delivery status and bounce notifications for transactional emails.'],
                ['Turso', 'Database host — no additional data received beyond what we store.'],
              ]}
            />
          </motion.section>

          {/* ── § 3 How We Use ── */}
          <motion.section id="how-we-use" className="pp-section" custom={2} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Eye} label="03" title="How We Use Your Information" />
            <p>We process your personal data on the following legal bases under the <strong>Ghana Data Protection Act, 2012 (Act 843)</strong>:</p>
            <Table
              headers={['Purpose', 'Legal Basis']}
              rows={[
                ['Creating and managing user accounts and Institution tenants', 'Consent / Contract'],
                ['Authenticating users and maintaining secure sessions', 'Legitimate interest'],
                ['Processing school fee payments via Paystack', 'Contract'],
                ['Generating academic records, report cards, GES-compliant documentation', 'Contract'],
                ['Sending transactional emails (account creation, password resets)', 'Contract / Legitimate interest'],
                ['Maintaining the Inter-School Debt Ledger', 'Contract / Legitimate interest'],
                ['Monitoring Platform performance and improving features', 'Legitimate interest'],
                ['Complying with legal obligations and lawful government requests', 'Legal obligation'],
              ]}
            />
            <Callout icon={Shield} color="emerald">
              We <strong>never</strong> use your data for targeted advertising, behavioural marketing, or to sell/rent data to any third party.
            </Callout>
          </motion.section>

          {/* ── § 4 Sharing ── */}
          <motion.section id="sharing" className="pp-section" custom={3} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Users} label="04" title="How We Share and Disclose Your Information" />
            <p>We do not sell your personal data. We share data only in the following limited circumstances:</p>

            <SubHeading>4.1 Sub-Processors and Service Providers</SubHeading>
            <Table
              headers={['Provider', 'Purpose', 'Data Shared']}
              rows={[
                ['Paystack', 'Fee payment processing', 'Transaction amount, user & school identifier'],
                ['Cloudinary', 'Media file storage', 'Uploaded file content and metadata'],
                ['Brevo', 'Transactional email delivery', 'Name, email address, email content'],
                ['Turso', 'Cloud-hosted database', 'All Platform data (encrypted at rest)'],
                ['Render', 'Application hosting', 'All data processed by the application'],
              ]}
            />

            <SubHeading>4.2 Within Your Institution</SubHeading>
            <p>Data is <strong>strictly isolated per school</strong>. Within a school, access is governed by role:</p>
            <ul className="pp-list">
              <li><strong>Principals / Administrators</strong> — broad institutional access</li>
              <li><strong>Vice Principals</strong> — access defined by assigned function</li>
              <li><strong>Heads of Department</strong> — department-scoped data</li>
              <li><strong>Teachers</strong> — classes and subjects they are assigned to</li>
              <li><strong>Students</strong> — their own academic records only</li>
            </ul>

            <SubHeading>4.3 Legal Obligations</SubHeading>
            <p>We may disclose personal data when required by law, court order, or at the request of the <strong>Data Protection Commission of Ghana</strong>. We will notify affected users to the extent permitted by law.</p>

            <SubHeading>4.4 Business Transfers</SubHeading>
            <p>In the event of a merger, acquisition, or sale of assets, your data may transfer to a successor entity. You will be notified before data becomes subject to a different privacy policy.</p>
          </motion.section>

          {/* ── § 5 Cookies ── */}
          <motion.section id="cookies" className="pp-section" custom={4} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Lock} label="05" title="Tracking Technologies and Cookies" />
            <SubHeading>5.1 What We Use</SubHeading>
            <Table
              headers={['Technology', 'Purpose']}
              rows={[
                ['JWT (JSON Web Tokens)', 'Secure authentication tokens stored in browser session storage to maintain your logged-in session (deleted automatically when you close your browser tab)'],
                ['Session Cookies', 'Short-lived browser cookies used to manage authenticated sessions'],
                ['Browser Session Storage', 'Remembers user preferences (e.g., active academic year, UI state) on your device temporarily during your session'],
              ]}
            />
            <Callout icon={Shield} color="cyan">
              We do <strong>not</strong> use third-party advertising cookies, tracking pixels, or analytics tools such as Google Analytics or Facebook Pixel.
            </Callout>
            <SubHeading>5.2 Managing Cookies</SubHeading>
            <p>You can control cookie and session storage behaviour through your browser settings. Disabling cookies or clearing session storage may log you out of the Platform and prevent certain features from functioning correctly.</p>
          </motion.section>

          {/* ── § 6 Retention & Security ── */}
          <motion.section id="retention" className="pp-section" custom={5} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Shield} label="06" title="Data Retention and Security" />
            <SubHeading>6.1 How Long We Keep Your Data</SubHeading>
            <Table
              headers={['Data Category', 'Retention Period']}
              rows={[
                ['Active user accounts', 'Duration of active subscription + 12 months'],
                ['Financial transaction records', '7 years (Ghanaian financial record-keeping standard)'],
                ['Academic records (grades, reports)', 'Duration of active subscription + 12 months'],
                ['Server logs and diagnostic data', '90 days'],
                ['Deleted / deactivated accounts', '30 days, then permanently deleted'],
              ]}
            />
            <p>Upon subscription termination, schools receive a <strong>30-day data export window</strong> before all Institution data is permanently deleted.</p>

            <SubHeading>6.2 How We Protect Your Data</SubHeading>
            <ul className="pp-list">
              <li><strong>Encryption in Transit:</strong> TLS/HTTPS for all data between your browser and our servers</li>
              <li><strong>Encryption at Rest:</strong> Database contents on Turso are encrypted at rest</li>
              <li><strong>Authentication Security:</strong> Passwords hashed via Django's PBKDF2 algorithm; sessions use short-lived JWTs</li>
              <li><strong>Access Controls:</strong> Role-based permissions enforce strict data access boundaries</li>
              <li><strong>Multi-Tenant Isolation:</strong> All queries are filtered by Institution to prevent cross-tenant access</li>
              <li><strong>CORS & CSRF Protection:</strong> Industry-standard Django security middleware is enabled</li>
            </ul>
            <Callout icon={AlertTriangle} color="amber">
              No system is 100% secure. In the event of a data breach, we will notify affected users and the Data Protection Commission of Ghana as required by law.
            </Callout>
          </motion.section>

          {/* ── § 7 International Transfers ── */}
          <motion.section id="transfers" className="pp-section" custom={6} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Globe2} label="07" title="International Data Transfers" />
            <p>Genesis OS relies on cloud infrastructure located outside Ghana:</p>
            <Table
              headers={['Service', 'Server Location']}
              rows={[
                ['Turso (database)', 'AWS EU-West-1 — Dublin, Ireland'],
                ['Render (application hosting)', 'United States'],
                ['Cloudinary (media storage)', 'Distributed CDN (global)'],
                ['Brevo (email)', 'European Union'],
              ]}
            />
            <p>By using Genesis OS, you acknowledge that your data may be transferred to and processed in countries outside Ghana. We ensure these transfers comply with applicable requirements by relying on the data protection commitments of our sub-processors.</p>
          </motion.section>

          {/* ── § 8 Rights ── */}
          <motion.section id="rights" className="pp-section" custom={7} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={RefreshCw} label="08" title="User Privacy Rights" />
            <SubHeading>8.1 Rights Under the Ghana Data Protection Act, 2012 (Act 843)</SubHeading>
            <div className="pp-rights-grid">
              {[
                { title: 'Right of Access', desc: 'Request confirmation of whether we hold your personal data and receive a copy.' },
                { title: 'Right to Correction', desc: 'Request that inaccurate or incomplete personal data be corrected.' },
                { title: 'Right to Erasure', desc: 'Request deletion of your personal data, subject to legal retention obligations.' },
                { title: 'Right to Object', desc: 'Object to processing of your personal data in certain circumstances.' },
                { title: 'Right to Portability', desc: 'Receive your personal data in a structured, machine-readable format where technically feasible.' },
                { title: 'Right to Withdraw Consent', desc: 'Withdraw consent at any time without affecting the lawfulness of prior processing.' },
              ].map(({ title, desc }) => (
                <div key={title} className="pp-right-card">
                  <h4>{title}</h4>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
            <Callout icon={Users} color="cyan">
              <strong>Note for School Staff and Students:</strong> Because Genesis OS acts as a data processor for your school, many requests (e.g., record correction, deletion) should be directed to your school administrator in the first instance.
            </Callout>
            <p>To exercise any right, contact <a href="mailto:privacy@genesisengine.org" className="pp-link">privacy@genesisengine.org</a>. We will respond within <strong>30 days</strong> of receiving a verified request.</p>
            <p>You may also lodge a complaint with the <strong>Data Protection Commission of Ghana</strong> at <a href="https://www.dataprotection.org.gh" className="pp-link" target="_blank" rel="noreferrer">dataprotection.org.gh</a>.</p>
          </motion.section>

          {/* ── § 9 Children ── */}
          <motion.section id="children" className="pp-section" custom={8} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Baby} label="09" title="Children's Privacy" />
            <p>Genesis OS is an <strong>institutional platform</strong> deployed by and administered through schools. The Platform may contain data relating to students under the age of 18, including those under 13.</p>
            <p><strong>We do not knowingly collect personal data directly from children.</strong> All accounts are created and managed by authorised school administrators. Student data is entered by the subscribing school, which bears responsibility for its management.</p>
            <p>School administrators are responsible for:</p>
            <ul className="pp-list">
              <li>Obtaining required parental or guardian consent for processing student data</li>
              <li>Ensuring student data is accurate, minimal, and appropriately protected</li>
              <li>Complying with the <strong>Children's Act, 1998 (Act 560)</strong> of Ghana</li>
            </ul>
            <Callout icon={AlertTriangle} color="amber">
              If you believe a child's personal data has been collected without proper authorisation, contact us immediately at <a href="mailto:privacy@genesisengine.org" className="pp-link">privacy@genesisengine.org</a> and we will take prompt action.
            </Callout>
          </motion.section>

          {/* ── § 10 Changes ── */}
          <motion.section id="changes" className="pp-section" custom={9} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={AlertTriangle} label="10" title="Changes to This Privacy Policy" />
            <p>We may update this Privacy Policy from time to time. When we make material changes, we will:</p>
            <ol className="pp-ordered-list">
              <li>Update the <strong>"Last Updated"</strong> date at the top of this document.</li>
              <li>Post a prominent notice within the Platform and/or send an email to registered administrators.</li>
              <li>Where required by law, seek fresh consent from affected users.</li>
            </ol>
            <p>Your continued use of Genesis OS after the effective date of any changes constitutes acceptance of the updated Policy. We encourage you to review this Policy periodically.</p>
          </motion.section>

          {/* ── § 11 Contact ── */}
          <motion.section id="contact" className="pp-section" custom={10} initial="hidden" whileInView="visible" viewport={{ once: true, margin: '-80px' }} variants={fadeUp}>
            <SectionHeader icon={Mail} label="11" title="Contact Information" />
            <div className="pp-contact-card">
              <div className="pp-contact-icon-wrap">
                <Server size={28} className="pp-contact-icon" />
              </div>
              <div>
                <h3>Genesis Operating System — Privacy Office</h3>
                <p>For all privacy-related enquiries, requests, or complaints:</p>
                <div className="pp-contact-links">
                  <a href="mailto:privacy@genesisengine.org" className="pp-contact-link" id="pp-privacy-email">
                    <Mail size={16} />
                    privacy@genesisengine.org
                  </a>
                  <a href="https://genesisengine.org" className="pp-contact-link" id="pp-website-link">
                    <Globe size={16} />
                    genesisengine.org
                  </a>
                </div>
                <p className="pp-contact-note">
                  Please include your full name, registered email address, Institution name (if applicable), and a clear description of your request.
                  We will acknowledge within <strong>5 business days</strong> and respond fully within <strong>30 days</strong>.
                </p>
              </div>
            </div>
          </motion.section>

          {/* ── Footer note ── */}
          <div className="pp-footer-note">
            <em>
              This Privacy Policy was drafted in accordance with the <strong>Ghana Data Protection Act, 2012 (Act 843)</strong> and
              general international data protection best practices. It does not constitute legal advice. Genesis OS recommends
              that Institutions consult with a qualified legal professional to ensure their own compliance obligations are fully met.
            </em>
          </div>

        </main>
      </div>
    </div>
  );
}

/* ── Helper sub-components ── */

function SectionHeader({ icon: Icon, label, title }) {
  return (
    <div className="pp-section-header">
      <span className="pp-section-num">{label}</span>
      <Icon size={20} className="pp-section-icon" />
      <h2 className="pp-section-title">{title}</h2>
    </div>
  );
}

function SubHeading({ children }) {
  return <h3 className="pp-subheading">{children}</h3>;
}

function Callout({ icon: Icon, color, children }) {
  return (
    <div className={`pp-callout pp-callout-${color}`}>
      <Icon size={16} className="pp-callout-icon" />
      <p>{children}</p>
    </div>
  );
}

function InfoCard({ title, items }) {
  return (
    <div className="pp-info-card">
      <h4>{title}</h4>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Table({ headers, rows }) {
  return (
    <div className="pp-table-wrap">
      <table className="pp-table">
        <thead>
          <tr>
            {headers.map((h) => <th key={h}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => <td key={j}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
