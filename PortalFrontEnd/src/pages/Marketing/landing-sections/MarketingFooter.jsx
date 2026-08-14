import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Globe,
  ArrowUpRight,
  Fingerprint,
  School,
  GraduationCap,
  ChevronRight,
  ChevronDown,
  MessageCircle,
  Maximize2,
  BookOpen,
  CalendarDays,
  FileText,
  Lock,
} from 'lucide-react';
import Logo from '../../../components/Common/Logo';
import teachersAttendanceImg from '../../../assets/marketing/AD/teachers_attendance_students.png';
import gradesEntryImg from '../../../assets/marketing/AD/GRADES ENTRY.png';
import gradesAnalyticsImg from '../../../assets/marketing/AD/GRADES ANALYTICS.png';
import financeOversightImg from '../../../assets/marketing/AD/FINANCE OVERSIGHT DASHBOARD.png';
import financeReportImg from '../../../assets/marketing/AD/FINANCE REPORT HUB.png';
import adminDashboardOverviewImg from '../../../assets/marketing/AD/admin_dashboard_overview.png';
import academicsCoreImg from '../../../assets/marketing/AD/ACADEMICS CORE.png';
import studentDashboardImg from '../../../assets/marketing/AD/studentdashboard.png';
import studentStatementImg from '../../../assets/marketing/AD/student_statement_of_account.png';
import studentConductImg from '../../../assets/marketing/AD/student_conduct.png';
import reportCardImg from '../../../assets/marketing/AD/student_results_archive_report_card.png';
import wordmark from '../../../assets/genesisos-wordmark.svg';

const MotionDiv = motion.div;

export default function MarketingFooter({ onOpenLegal }) {
  return (
    <>
{/* FOOTER */}
<footer className="marketing-footer">
  <div className="marketing-footer-shell">
    <div className="marketing-footer-brand">
      <div className="marketing-logo u-mb-4">
        <Logo size={28} />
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
        Blue Orbit Solutions Limited — GenesisOs legal package.
      </p>
      {/* <div className="marketing-footer-legal-links">
        <button className="footer-legal-link" onClick={() => onOpenLegal('privacy-policy')}>
          <ShieldCheck size={13} /> Privacy Policy
        </button>
        <button className="footer-legal-link" onClick={() => onOpenLegal('terms-of-service')}>
          <BookOpen size={13} /> Terms of Service
        </button>
        <button className="footer-legal-link" onClick={() => onOpenLegal('school-service-agreement')}>
          <School size={13} /> School Agreement
        </button>
        <button className="footer-legal-link" onClick={() => onOpenLegal('data-processing-agreement')}>
          <Lock size={13} /> Data Processing
        </button>
        <button className="footer-legal-link" onClick={() => onOpenLegal('order-form-template')}>
          <FileText size={13} /> Order Form
        </button>
      </div> */}
    </div>
  </div>

  <div className="marketing-footer-bottom">
    <p className="u-text-muted u-text-sm">
      &copy; 2026 GenesisOs Platform. Developed for the West African Educational Standard.
    </p>
    <div className="marketing-footer-links">
      <Link to="/privacy">Privacy</Link>
      <a href="#security">Security</a>
      <a href="https://wa.me/233558851197" target="_blank" rel="noreferrer">Support</a>
    </div>
  </div>
</footer>
    </>
  );
}
