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

export default function StoryFlowSection() {
  return (
    <>
<section className="story-flow-section" id="solutions">
  <div className="story-section-shell">
    <div className="story-section-heading">
      <span className="section-kicker">The scattered-school problem</span>
      <h2>Without one system, school work gets chased from desk to desk.</h2>
      <p>
        GenesisOs brings the moving parts together so teachers, accountants,
        administrators, and leaders work from the same institutional record.
      </p>
    </div>

    <div className="story-problem-grid">
      <div><CalendarDays size={22} /><strong>Attendance books</strong><span>Daily presence becomes visible.</span></div>
      <div><BookOpen size={22} /><strong>Grade sheets</strong><span>Academic progress stays current.</span></div>
      <div><FileText size={22} /><strong>Reports</strong><span>End-of-term pressure reduces.</span></div>
      <div><ShieldCheck size={22} /><strong>Permissions</strong><span>Access stays governed by role.</span></div>
    </div>
  </div>
</section>
    </>
  );
}
