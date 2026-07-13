import { 
  LayoutDashboard, 
  BookOpen, 
  Users, 
  CreditCard, 
  Settings, 
  History, 
  UserCircle,
  RefreshCw,
  CheckCircle2,
  Crown,
  Calendar,
  BarChart3,
  PieChart,
  MessagesSquare,
  FileText,
  HelpCircle,
  LogOut,
  Shield,
  ShieldCheck,
  AlertCircle,
  AlertTriangle,
  ChevronDown
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useAuthStore } from '../../store/authStore'
import { PATHS } from '../../routes/paths'
import useTenantStore from '../../store/tenantStore'
import logo from '../../assets/logo.png'
import './Sidebar.css'

const StudentNav = () => {
  const location = useLocation()
  const { temporalDetails } = useAuthStore()
  const isActive = (path) => location.pathname.startsWith(path)
  const isTermActive = temporalDetails?.phase === 'TERM_ACTIVE'

  return (
    <>
      <Link to={PATHS.STUDENT.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.STUDENT.DASHBOARD) ? 'active' : ''}`}>
        <LayoutDashboard size={20} /> <span>Dashboard</span>
      </Link>
      {isTermActive && (
        <>
          <Link to={PATHS.STUDENT.SUBJECTS} className={`nav-link-premium ${isActive(PATHS.STUDENT.SUBJECTS) ? 'active' : ''}`}>
            <BookOpen size={20} /> <span>My Subjects</span>
          </Link>
          <Link to={PATHS.STUDENT.GRADES} className={`nav-link-premium ${isActive(PATHS.STUDENT.GRADES) ? 'active' : ''}`}>
            <CheckCircle2 size={20} /> <span>Exam Grades</span>
          </Link>
          <Link to={PATHS.STUDENT.ATTENDANCE} className={`nav-link-premium ${isActive(PATHS.STUDENT.ATTENDANCE) ? 'active' : ''}`}>
            <PieChart size={20} /> <span>My Attendance</span>
          </Link>
          <Link to={PATHS.STUDENT.REMARKS} className={`nav-link-premium ${isActive(PATHS.STUDENT.REMARKS) ? 'active' : ''}`}>
            <MessagesSquare size={20} /> <span>Teacher Remarks</span>
          </Link>
        </>
      )}
      <Link to={PATHS.STUDENT.REPORT_CARD_ACTIVE} className={`nav-link-premium ${isActive(PATHS.STUDENT.REPORT_CARD_ACTIVE) ? 'active' : ''}`}>
        <FileText size={20} /> <span>Report Cards</span>
      </Link>
      <Link to={PATHS.STUDENT.RESULTS} className={`nav-link-premium ${isActive(PATHS.STUDENT.RESULTS) ? 'active' : ''}`}>
        <History size={20} /> <span>Results Archive</span>
      </Link>
      <Link to={PATHS.STUDENT.PROFILE} className={`nav-link-premium ${isActive(PATHS.STUDENT.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>My Profile</span>
      </Link>
      {/* Ghosted for now: Finance & Payments
      <Link to={PATHS.STUDENT.FINANCE} className={`nav-link-premium ${isActive(PATHS.STUDENT.FINANCE) ? 'active' : ''}`}>
        <CreditCard size={20} /> <span>Finance & Payments</span>
      </Link>
      */}
      <Link to={PATHS.COMMON.FAQ} className={`nav-link-premium ${isActive(PATHS.COMMON.FAQ) ? 'active' : ''}`}>
        <HelpCircle size={20} /> <span>Help Hub (FAQ)</span>
      </Link>
    </>
  )
}

  const TeacherNav = () => {
  const location = useLocation()
  const { temporalDetails } = useAuthStore()
  const { user } = useAuth()
  const isActive = (path) => location.pathname.startsWith(path)
  const isTermActive = temporalDetails?.phase === 'TERM_ACTIVE'

  const dutyModules = user?.duty_modules || []
  const dutyKeys = new Set((dutyModules || []).map((m) => m?.capability_key || m?.key).filter(Boolean))

  const has = (capabilityKey) => dutyKeys.has(capabilityKey)

  return (
    <>
      <Link to={PATHS.TEACHER.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.TEACHER.DASHBOARD) ? 'active' : ''}`}>
        <LayoutDashboard size={20} /> <span>Dashboard</span>
      </Link>

      {dutyModules.length > 0 && (
        <>
          {has('can_approve_users') && (
            <Link
              to={PATHS.TEACHER.VP_DASHBOARD}
              className={`nav-link-premium ${isActive(PATHS.TEACHER.VP_DASHBOARD) ? 'active' : ''}`}
            >
              <ShieldCheck size={20} /> <span>Oversight</span>
            </Link>
          )}

          {has('can_manage_students') && (
            <Link
              to={PATHS.TEACHER.VP_ADMISSIONS}
              className={`nav-link-premium ${isActive(PATHS.TEACHER.VP_ADMISSIONS) ? 'active' : ''}`}
            >
              <Users size={20} /> <span>Admissions</span>
            </Link>
          )}

          {has('can_manage_grading') && (
            <Link
              to={PATHS.TEACHER.VP_GRADING}
              className={`nav-link-premium ${isActive(PATHS.TEACHER.VP_GRADING) ? 'active' : ''}`}
            >
              <CheckCircle2 size={20} /> <span>Grading Monitor</span>
            </Link>
          )}

          {has('can_view_assignment_deficits') && (
            <Link
              to={PATHS.TEACHER.VP_ASSIGNMENT_DEFICITS}
              className={`nav-link-premium ${isActive(PATHS.TEACHER.VP_ASSIGNMENT_DEFICITS) ? 'active' : ''}`}
            >
              <AlertCircle size={20} /> <span>Assignment Deficits</span>
            </Link>
          )}
        </>
      )}

      {isTermActive && (
        <>
          <Link to={PATHS.TEACHER.ASSIGNMENTS} className={`nav-link-premium ${isActive(PATHS.TEACHER.ASSIGNMENTS) ? 'active' : ''}`}>
            <Users size={20} /> <span>Classes & Subjects</span>
          </Link>
          <Link to={PATHS.TEACHER.AUDIT_LOG} className={`nav-link-premium ${isActive(PATHS.TEACHER.AUDIT_LOG) ? 'active' : ''}`}>
            <History size={20} /> <span>Grading Logs</span>
          </Link>
        </>
      )}
      <Link to={PATHS.TEACHER.PROFILE} className={`nav-link-premium ${isActive(PATHS.TEACHER.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>Profile</span>
      </Link>
      <Link to={PATHS.TEACHER.MOCK_EXAMS} className={`nav-link-premium ${isActive(PATHS.TEACHER.MOCK_EXAMS) ? 'active' : ''}`}>
        <PieChart size={20} /> <span>Mock Exams</span>
      </Link>
      <Link to={PATHS.COMMON.FAQ} className={`nav-link-premium ${isActive(PATHS.COMMON.FAQ) ? 'active' : ''}`}>
        <HelpCircle size={20} /> <span>Help Hub (FAQ)</span>
      </Link>
    </>
  )
}


const AdminNav = () => {
  const location = useLocation()
  const { roadmap } = useAuthStore()
  const isActive = (path) => location.pathname.startsWith(path)
  
  // Section state management
  const [openSections, setOpenSections] = useState({
    quickLaunch: true,
    setup: true,
    academic: true,
    finance: false,
    operations: false,
    account: false,
    support: false
  })

  const toggleSection = (section) => {
    setOpenSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  const SectionHeader = ({ id, icon: Icon, label }) => (
    <button
      onClick={() => toggleSection(id)}
      className="nav-section-header"
    >
      <div className="section-header-left">
        <Icon size={18} />
        <span>{label}</span>
      </div>
      <ChevronDown
        size={16}
        className={`section-chevron ${openSections[id] ? 'open' : ''}`}
      />
    </button>
  )

  const SectionContent = ({ id, children }) => (
    <div className={`nav-section-content ${openSections[id] ? 'open' : ''}`}>
      {children}
    </div>
  )

  return (
    <>
      {/* Quick Launch */}
      <SectionHeader id="quickLaunch" icon={LayoutDashboard} label="Quick Launch" />
      <SectionContent id="quickLaunch">
        <Link to={PATHS.ADMIN.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.DASHBOARD) ? 'active' : ''}`}>
          <LayoutDashboard size={20} /> <span>Command Center</span>
        </Link>
      </SectionContent>

      {/* System Setup */}
      <SectionHeader id="setup" icon={Shield} label="System Setup" />
      <SectionContent id="setup">
        {roadmap?.structural_ready && (
          <>
            <Link to={PATHS.ADMIN.PEOPLE_BASE} className={`nav-link-premium ${isActive(PATHS.ADMIN.PEOPLE_BASE) ? 'active' : ''}`}>
              <Users size={20} /> <span>People & Identity</span>
            </Link>
            {/* Ghosted for now: Role Definitions & Permissions
            <Link to={PATHS.ADMIN.ROLES} className={`nav-link-premium ${isActive(PATHS.ADMIN.ROLES) ? 'active' : ''}`}>
              <ShieldCheck size={20} /> <span>Role Definitions</span>
            </Link>
            <Link to={PATHS.ADMIN.PERMISSIONS} className={`nav-link-premium ${isActive(PATHS.ADMIN.PERMISSIONS) ? 'active' : ''}`}>
              <Shield size={20} /> <span>Permissions</span>
            </Link>
            */}
          </>
        )}
        <Link to={PATHS.ADMIN.GRADING_SETTINGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.GRADING_SETTINGS) ? 'active' : ''}`}>
          <Settings size={20} /> <span>System Calibrations</span>
        </Link>
      </SectionContent>

      {/* Academic Management */}
      <SectionHeader id="academic" icon={BookOpen} label="Academic" />
      <SectionContent id="academic">
        <Link to={PATHS.ADMIN.ENROLLMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.ENROLLMENTS) ? 'active' : ''}`}>
          <BarChart3 size={20} /> <span>Enrollment Hub</span>
        </Link>
        <Link to={PATHS.ADMIN.ACADEMICS_BASE} className={`nav-link-premium ${isActive(PATHS.ADMIN.ACADEMICS_BASE) ? 'active' : ''}`}>
          <BookOpen size={20} /> <span>Academics Core</span>
        </Link>
        <Link to={PATHS.ADMIN.ACADEMIC_CRUD} className={`nav-link-premium ${isActive(PATHS.ADMIN.ACADEMIC_CRUD) ? 'active' : ''}`}>
          <FileText size={20} /> <span>Academic Records</span>
        </Link>
        <Link to={PATHS.ADMIN.MOCK_EXAMS} className={`nav-link-premium ${isActive(PATHS.ADMIN.MOCK_EXAMS) ? 'active' : ''}`}>
          <PieChart size={20} /> <span>Mock Examinations</span>
        </Link>
      </SectionContent>

      {/* Ghosted for now: Finance
      {roadmap?.structural_ready && (
        <>
          <SectionHeader id="finance" icon={CreditCard} label="Finance" />
          <SectionContent id="finance">
            <Link to={PATHS.ADMIN.FINANCE_BASE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_BASE) ? 'active' : ''}`}>
              <CreditCard size={20} /> <span>Financial Hub</span>
            </Link>
          </SectionContent>
        </>
      )}
      */}

      {/* Operations */}
      <SectionHeader id="operations" icon={RefreshCw} label="Operations" />
      <SectionContent id="operations">
        {roadmap?.temporal_ready && (
          <Link to={PATHS.ADMIN.END_CYCLE} className={`nav-link-premium ${isActive(PATHS.ADMIN.END_CYCLE) ? 'active' : ''}`}>
            <RefreshCw size={20} /> <span>End Cycle</span>
          </Link>
        )}
        <Link to={PATHS.ADMIN.DISPUTES} className={`nav-link-premium ${isActive(PATHS.ADMIN.DISPUTES) ? 'active' : ''}`}>
          <History size={20} /> <span>Settle Disputes</span>
        </Link>
        {/* Ghosted for now: Results Clearance & Disciplinary
        <Link to={PATHS.ADMIN.RESULTS_CLEARANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.RESULTS_CLEARANCE) ? 'active' : ''}`}>
          <ShieldCheck size={20} /> <span>Results Clearance</span>
        </Link>
        <Link to={PATHS.ADMIN.DISCIPLINARY} className={`nav-link-premium ${isActive(PATHS.ADMIN.DISCIPLINARY) ? 'active' : ''}`}>
          <AlertTriangle size={20} /> <span>Disciplinary</span>
        </Link>
        */}
      </SectionContent>

      {/* Institutional Memory */}
      <SectionHeader id="records" icon={History} label="Records" />
      <SectionContent id="records">
        <Link to={PATHS.ADMIN.ARCHIVES_BASE} className={`nav-link-premium ${isActive(PATHS.ADMIN.ARCHIVES_BASE) ? 'active' : ''}`}>
          <History size={20} /> <span>Institutional Archives</span>
        </Link>
      </SectionContent>

      {/* Account */}
      <SectionHeader id="account" icon={UserCircle} label="Account" />
      <SectionContent id="account">
        <Link to={PATHS.ADMIN.PROFILE} className={`nav-link-premium ${isActive(PATHS.ADMIN.PROFILE) ? 'active' : ''}`}>
          <UserCircle size={20} /> <span>My Profile</span>
        </Link>
      </SectionContent>

      {/* Support */}
      <SectionHeader id="support" icon={HelpCircle} label="Support" />
      <SectionContent id="support">
        <Link to={PATHS.COMMON.FAQ} className={`nav-link-premium ${isActive(PATHS.COMMON.FAQ) ? 'active' : ''}`}>
          <HelpCircle size={20} /> <span>Help Hub (FAQ)</span>
        </Link>
      </SectionContent>
    </>
  )
}

export default function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth()
  const { temporalDetails } = useAuthStore()
  const { schoolName, logoUrl } = useTenantStore()

  const handleLogout = async () => {
    await logout()
    onClose()
  }

  const renderNav = () => {
    switch (user?.role) {
      case 'ADMIN': return <AdminNav />
      case 'TEACHER': return <TeacherNav />
      case 'STUDENT': return <StudentNav />
      default: return null
    }
  }

  return (
    <aside className={`sidebar-premium ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-header-premium">
        <div className="logo-box">
          {logoUrl ? (
            <img src={logoUrl} alt="School Logo" className="logo-icon-premium sidebar-logo-img" />
          ) : (
            <img src={logo} alt="Genesis OS Logo" className="logo-icon-premium sidebar-logo-img" style={{ objectFit: 'contain' }} />
          )}
          <div className="sidebar-branding-text">
            <h2 className="sidebar-title-premium">{schoolName}</h2>
          </div>
        </div>
        <button className="close-btn-premium" onClick={onClose}>
          ×
        </button>
      </div>
      <nav className="sidebar-nav-container">
        <div className="nav-group-premium">
          {renderNav()}
        </div>
        <div className="nav-group-logout">
          <button onClick={handleLogout} className="nav-link-logout">
            <LogOut size={20} /> <span>Logout</span>
          </button>
        </div>
      </nav>
      {/* Footer Branding */}
      <div className="sidebar-footer-premium">
       
        {temporalDetails?.year_label && (
          <div className="sidebar-temporal-context">
            <div className="temporal-tag">
               <Calendar size={14} />
               <span>{temporalDetails.year_label}</span>
            </div>
            <div className="temporal-badge">
               📚 {temporalDetails.term_label}
            </div>
          </div>
        )}
        
        <div className="genesis-engine-status">
          <div className="status-indicator">
            <div className="heartbeat-dot"></div>
            <span>System Healthy</span>
          </div>
          <div className="calibration-tag">✓ Calibrated</div>
        </div>
        
        <p className="footer-version-text">v2.4</p>
      </div>
    </aside>
  )
}



