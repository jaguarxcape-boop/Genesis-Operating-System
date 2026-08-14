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

const MotionDiv = motion.div;

export default function FinalCtaSection({ onBookDemo }) {
  return (
    <>
{/* FINAL CTA */}
<section className="story-chapter final-cta">
  <MotionDiv
    style={{ textAlign: 'center', width: '100%', maxWidth: '700px' }}
    initial={{ opacity: 0, y: 30 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
  >
    <h2 className="cta-headline">See GenesisOs with your school workflow.</h2>
    <p className="cta-subtitle">
      Book a short walkthrough and see how attendance, academics, finance, and reports connect around your real school operations.
    </p>
    <div className="cta-actions">
      <button className="btn-cta-primary" onClick={onBookDemo}>
        Get Free Access <ArrowUpRight size={18} />
      </button>
      <a
        href="https://wa.me/233558851197?text=Hello%20GenesisOs,%20I%20would%20like%20to%20book%20a%20demo."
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
    </>
  );
}
