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

export default function MarketingNav({ scrolled, activeSection, onBookDemo }) {
  return (
    <>
    <nav className={`marketing-nav ${scrolled ? 'nav-scrolled' : ''}`}>
      <div className="marketing-logo">
        <Logo size={32} />
     
      </div>

      <div className="nav-center">
        <a href="#product" className={activeSection === 'product' ? 'nav-link-active' : ''}>Product</a>
        <a href="#solutions" className={activeSection === 'solutions' ? 'nav-link-active' : ''}>Solutions</a>
        <a href="#features" className={activeSection === 'features' ? 'nav-link-active' : ''}>Features</a>
        <a href="#security" className={activeSection === 'security' ? 'nav-link-active' : ''}>Security</a>
      </div>

      <div className="nav-actions">
 
        <button className="btn-primary" onClick={onBookDemo}>
          Free Access
        </button>
      </div>
    </nav>
    </>
  );
}
