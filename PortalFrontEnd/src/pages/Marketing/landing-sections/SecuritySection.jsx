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

export default function SecuritySection() {
  return (
    <>
<section className="landing-security-section" id="security">
  <div className="landing-section-shell landing-security-shell">
    <div className="landing-section-heading">
      <span className="section-kicker">Security and governance</span>
      <h2>School data needs clear boundaries.</h2>
      <p>
        GenesisOs is designed around accountable access, tenant separation,
        and practical controls for real school teams.
      </p>
    </div>

    <div className="landing-security-grid">
      <div className="landing-security-card">
        <Globe size={24} />
        <h3>Tenant isolation</h3>
        <p>Each school operates in its own institutional context, with records separated from other schools.</p>
      </div>
      <div className="landing-security-card">
        <Fingerprint size={24} />
        <h3>Traceable actions</h3>
        <p>Important operational changes are built to leave an accountability trail.</p>
      </div>
      <div className="landing-security-card">
        <ShieldCheck size={24} />
        <h3>Role permissions</h3>
        <p>Admins can govern what teachers, accountants, students, and staff are allowed to access.</p>
      </div>
    </div>
  </div>
</section>
    </>
  );
}
