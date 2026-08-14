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

export default function SchoolDaySection() {
  return (
    <>
<section className="school-day-section" id="school-day">
  <div className="story-section-shell story-split-layout">
    <div className="classroom-placeholder story-photo-placeholder">
      <GraduationCap size={44} />
      <span>Ghanaian classroom image placeholder</span>
    </div>
    <div className="story-copy-block">
      <span className="section-kicker">A school day starts here</span>
      <h2>Every lesson creates records the school depends on.</h2>
      <p>
        Attendance is marked. Grades begin to form. Student concerns are noticed.
        GenesisOs turns those daily classroom moments into records the whole school can use.
      </p>
    </div>
  </div>
</section>
    </>
  );
}
