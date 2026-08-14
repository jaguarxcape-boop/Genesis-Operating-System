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

import studentDashboardMp4 from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.mp4';
import studentDashboardWebm from '../../../assets/marketing/AD/motion ad/compressed/student_dashboard_big.webm';

const MotionDiv = motion.div;

export default function HeroSection({ onBookDemo }) {
  return (
    <>
{/* HERO SECTION */}
<section className="story-hero" id="product">
  <div className="story-hero-copy">
   

    <motion.h1
      className="story-hero-title"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.5 }}
    >
      Run your school from one connected system.
    </motion.h1>

    <motion.p
      className="story-hero-subtitle"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.24 }}
    >
      GenesisOs connects academics, finance, attendance, student records,
      reporting, and leadership oversight in one secure platform for Ghanaian schools.
    </motion.p>

    <motion.div
      className="story-hero-actions"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.32 }}
    >
      <button className="btn-primary btn-primary--hero" onClick={onBookDemo}>
        Get Free Access<ArrowUpRight size={18} />
      </button>
  
    </motion.div>

 
  </div>
  <motion.div
    className="story-hero-media"
    initial={{ opacity: 0, y: 26 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: 0.28 }}
  >
    <div className="story-media-label">Student Portal for Parents and Students</div>
    <div className="story-youtube-crop" aria-label="GenesisOs student portal production walkthrough">
      <video 
        autoPlay 
        muted 
        loop 
        playsInline 
        preload="auto" 
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      >
        <source src={studentDashboardWebm} type="video/webm" />
        <source src={studentDashboardMp4} type="video/mp4" />
      </video>
    </div>
  </motion.div>

  <motion.div
    className="hero-scroll-hint"
    animate={{ y: [0, 8, 0] }}
    transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
  >
    <ChevronDown size={22} />
  </motion.div>
</section>
    </>
  );
}
