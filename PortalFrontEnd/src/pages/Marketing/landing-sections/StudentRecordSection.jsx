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

export default function StudentRecordSection({ onImageZoom }) {
  return (
    <>
<section className="student-record-section">
  <div className="story-section-shell">
    <div className="story-section-heading">
      <span className="section-kicker">One student, one connected record</span>
      <h2>The student story stays together.</h2>
      <p>
        Attendance, conduct, statements, and results are easier to understand
        when they are part of one continuous school record.
      </p>
    </div>
    <div className="student-journey-layout">
      <button type="button" className="student-journey-main" onClick={() => onImageZoom(studentDashboardImg)}>
        <img src={studentDashboardImg} alt="Student dashboard" />
        <span>Student portal: the learner sees their school life in one place.</span>
      </button>

      <div className="student-journey-rail">
        <button type="button" onClick={() => onImageZoom(studentStatementImg)}>
          <img src={studentStatementImg} alt="Student statement of account" />
          <span>Fees and balances stay connected.</span>
        </button>
        <button type="button" onClick={() => onImageZoom(studentConductImg)}>
          <img src={studentConductImg} alt="Student conduct view" />
          <span>Conduct records remain visible.</span>
        </button>
        <button type="button" onClick={() => onImageZoom(reportCardImg)}>
          <img src={reportCardImg} alt="Student results archive and report card" />
          <span>Results and reports are preserved.</span>
        </button>
      </div>
    </div>
  </div>
</section>
    </>
  );
}
