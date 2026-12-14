import { 
  LayoutDashboard, 
  BookOpen, 
  Users, 
  CreditCard, 
  FilePlus2,
  Settings, 
  History, 
  UserCircle,
  RefreshCw,
  CheckCircle2,
  Calendar,
  CalendarCheck,
  BarChart3,
  PieChart,
  MessagesSquare,
  FileText,
  HelpCircle,
  LogOut,
  Shield,
  ShieldCheck,
  Building2,
  AlertTriangle,
  ChevronDown,
  Clock,
  Tag,
  Megaphone,
  Receipt,
  Sparkles
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useAuthStore } from '../../store/authStore'
import { PATHS } from '../../routes/paths'
import { ADMIN_ROUTE_MANIFEST, hasRoutePermission } from '../../routes/routeManifest'
import useTenantStore from '../../store/tenantStore'
import GenesisLogo from '../GenesisLogo'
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
      <Link to={PATHS.STUDENT.ANALYTICS} className={`nav-link-premium ${isActive(PATHS.STUDENT.ANALYTICS) ? 'active' : ''}`}>
        <BarChart3 size={20} /> <span>AI Analytics</span>
      </Link>
      <Link to={PATHS.STUDENT.FINANCE} className={`nav-link-premium ${isActive(PATHS.STUDENT.FINANCE) ? 'active' : ''}`}>
        <CreditCard size={20} /> <span>My Finance</span>
      </Link>
      <Link to={PATHS.STUDENT.RESULTS} className={`nav-link-premium ${isActive(PATHS.STUDENT.RESULTS) ? 'active' : ''}`}>
        <History size={20} /> <span>Results Archive</span>
      </Link>
      <Link to={PATHS.STUDENT.PROFILE} className={`nav-link-premium ${isActive(PATHS.STUDENT.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>My Profile</span>
      </Link>
      <Link to={PATHS.COMMON.FAQ} className={`nav-link-premium ${isActive(PATHS.COMMON.FAQ) ? 'active' : ''}`}>
        <HelpCircle size={20} /> <span>Help Hub (FAQ)</span>
      </Link>
    </>
  )
}

  const StaffNav = () => {
  const location = useLocation()
  const { temporalDetails } = useAuthStore()
  const { user } = useAuth()
  const isActive = (path) => location.pathname.startsWith(path)
  const isTermActive = temporalDetails?.phase === 'TERM_ACTIVE'
  const isTeachingStaff = user?.staff_profile?.staff_category === 'TEACHING'

  const permissions = user?.permissions || []
  const has = (permissionKey) => permissions.includes(permissionKey)
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser
  const hasPerm = (key) => isSuperOrAdmin || has(key)

  return (
    <>
      <Link to={PATHS.STAFF.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.STAFF.DASHBOARD) ? 'active' : ''}`}>
        <LayoutDashboard size={20} /> <span>Dashboard</span>
      </Link>

      {(permissions.length > 0 || isSuperOrAdmin) && (
        <div className="nav-section-content open" style={{ marginTop: '0.5rem', marginBottom: '0.5rem' }}>
          <div className="nav-section-header" style={{ cursor: 'default', opacity: 0.8 }}>
             <Shield size={14} style={{ marginRight: '8px' }}/>
             <span style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Delegated Management</span>
          </div>

          {/* Dynamic Delegated Management Navigation from Route Manifest */}
          {ADMIN_ROUTE_MANIFEST.filter(item => item.showInSidebar).map(item => {
            if (!hasRoutePermission(user, item.requiredPermissions)) return null;
            const IconComp = item.icon;
            return (
              <div key={item.id}>
                <Link 
                  to={item.path} 
                  className={`nav-link-premium ${isActive(item.path) ? 'active' : ''}`}
                >
                  <IconComp size={20} /> <span>{item.label}</span>
                </Link>
                {/* Render sublinks if they exist and user has permission */}
                {item.sublinks && item.sublinks.map(sublink => {
                  if (!hasRoutePermission(user, sublink.requiredPermissions)) return null;
                  const SubIcon = sublink.icon;
                  return (
                    <Link 
                      key={sublink.id} 
                      to={sublink.path} 
                      className={`nav-link-premium ${isActive(sublink.path) ? 'active' : ''}`}
                      style={{ paddingLeft: '2.5rem', marginTop: '0.25rem', height: '36px', fontSize: '0.85rem' }}
                    >
                      <SubIcon size={16} /> <span>{sublink.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {isTeachingStaff && (
        <>
          <Link to={PATHS.STAFF.ASSIGNMENTS} className={`nav-link-premium ${isActive(PATHS.STAFF.ASSIGNMENTS) ? 'active' : ''}`}>
            <Users size={20} /> <span>Classes & Subjects</span>
          </Link>
          <Link to={PATHS.STAFF.AUDIT_LOG} className={`nav-link-premium ${isActive(PATHS.STAFF.AUDIT_LOG) ? 'active' : ''}`}>
            <History size={20} /> <span>Grading Logs</span>
          </Link>
          <Link to={PATHS.STAFF.LESSON_PLANNER} className={`nav-link-premium ${isActive(PATHS.STAFF.LESSON_PLANNER) ? 'active' : ''}`}>
            <BookOpen size={20} /> <span>Lesson Planner</span>
          </Link>
          <Link to={PATHS.STAFF.AI_COACH} className={`nav-link-premium ${isActive(PATHS.STAFF.AI_COACH) ? 'active' : ''}`}>
            <Sparkles size={20} /> <span>AI Coach</span>
          </Link>
          <Link to={PATHS.STAFF.MOCK_EXAMS} className={`nav-link-premium ${isActive(PATHS.STAFF.MOCK_EXAMS) ? 'active' : ''}`}>
            <PieChart size={20} /> <span>Mock Exams</span>
          </Link>
        </>
      )}
      <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
      <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">My Employment</div>
      <Link to={PATHS.STAFF.PAYSLIPS} className={`nav-link-premium ${isActive(PATHS.STAFF.PAYSLIPS) ? 'active' : ''}`}>
        <FileText size={20} /> <span>Payslips</span>
      </Link>

      <Link to={PATHS.COMMON.FAQ} className={`nav-link-premium ${isActive(PATHS.COMMON.FAQ) ? 'active' : ''}`}>
        <HelpCircle size={20} /> <span>Help Hub (FAQ)</span>
      </Link>
    </>
  )
}


const AmbassadorNav = () => {
  const location = useLocation()
  const isActive = (path) => location.pathname.startsWith(path)

  return (
    <>
      <Link to={PATHS.AMBASSADOR.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.AMBASSADOR.DASHBOARD) ? 'active' : ''}`}>
        <LayoutDashboard size={20} /> <span>Ambassador Hub</span>
      </Link>
      <Link to={PATHS.AMBASSADOR.LEADS} className={`nav-link-premium ${isActive(PATHS.AMBASSADOR.LEADS) ? 'active' : ''}`}>
        <Users size={20} /> <span>My Leads</span>
      </Link>
      <Link to={PATHS.AMBASSADOR.WALLET} className={`nav-link-premium ${isActive(PATHS.AMBASSADOR.WALLET) ? 'active' : ''}`}>
        <CreditCard size={20} /> <span>Commissions Wallet</span>
      </Link>
      <Link to={PATHS.AMBASSADOR.PROFILE} className={`nav-link-premium ${isActive(PATHS.AMBASSADOR.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>My Profile</span>
      </Link>
    </>
  )
}

const SalesNav = () => {
  const location = useLocation()
  const isActive = (path) => location.pathname.startsWith(path)

  return (
    <>
      <Link to={PATHS.SALES.DASHBOARD} className={`nav-link-premium ${isActive(PATHS.SALES.DASHBOARD) ? 'active' : ''}`}>
        <LayoutDashboard size={20} /> <span>Pipeline</span>
      </Link>
      <Link to={PATHS.SALES.CAMPAIGNS} className={`nav-link-premium ${isActive(PATHS.SALES.CAMPAIGNS) ? 'active' : ''}`}>
        <Megaphone size={20} /> <span>Campaigns</span>
      </Link>
      <Link to={PATHS.SALES.PROFILE} className={`nav-link-premium ${isActive(PATHS.SALES.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>My Profile</span>
      </Link>
    </>
  )
}

const AdminNav = ({ onSectionToggle }) => {
  const location = useLocation()
  const { roadmap, schoolDetails } = useAuthStore()
  const { user } = useAuth()
  const isActive = (path) => location.pathname.startsWith(path)
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser

  // Load finance mode flags from backend
  const [advancedAccounting, setAdvancedAccounting] = useState(false)
  const [enterpriseModules, setEnterpriseModules] = useState(false)
  const [paystackVerified, setPaystackVerified] = useState(false)

  useEffect(() => {
    const token = sessionStorage.getItem('access_token')
    if (!token) return
    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''
    
    fetch(`${API_BASE_URL}/api/finance/settings/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (data?.features) {
          setAdvancedAccounting(!!data.features.advanced_accounting)
          setEnterpriseModules(!!data.features.enterprise_modules)
        }
      })
      .catch(() => {})

    fetch(`${API_BASE_URL}/api/finance/payment-gateways/paystack/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => r.json())
      .then(data => {
        if (data && data.has_secret_key) {
          setPaystackVerified(true)
        }
      })
      .catch(() => {})
  }, [])

  // Section state management initialized with active route checking
  const [openSections, setOpenSections] = useState(() => ({
    quickLaunch: true,
    setup: location.pathname.startsWith('/admin/institutional-profile') || location.pathname.startsWith('/admin/people') || location.pathname.startsWith('/admin/departments') || location.pathname.startsWith('/admin/roles') || location.pathname.startsWith('/admin/permissions') || location.pathname.startsWith('/admin/grading-settings'),
    academic: location.pathname.startsWith('/admin/academics') || location.pathname.startsWith('/admin/enrollments') || location.pathname.startsWith('/admin/mock-exams') || location.pathname.startsWith('/admin/report-card-templates'),
    attendance: location.pathname.startsWith('/admin/attendance'),
    finance: location.pathname.startsWith('/admin/finance'),
    operations: location.pathname.startsWith('/admin/end-cycle') || location.pathname.startsWith('/admin/disputes') || location.pathname.startsWith('/admin/results-clearance') || location.pathname.startsWith('/admin/disciplinary'),
    records: location.pathname.startsWith('/admin/archives'),
    account: location.pathname.startsWith('/admin/profile'),
    support: location.pathname.startsWith('/faq')
  }))

  useEffect(() => {
    if (location.pathname.startsWith('/admin/finance')) {
      setOpenSections(prev => ({ ...prev, finance: true }))
    } else if (location.pathname.startsWith('/admin/academics') || location.pathname.startsWith('/admin/enrollments') || location.pathname.startsWith('/admin/mock-exams') || location.pathname.startsWith('/admin/report-card-templates')) {
      setOpenSections(prev => ({ ...prev, academic: true }))
    } else if (location.pathname.startsWith('/admin/attendance')) {
      setOpenSections(prev => ({ ...prev, attendance: true }))
    } else if (location.pathname.startsWith('/admin/institutional-profile') || location.pathname.startsWith('/admin/people') || location.pathname.startsWith('/admin/departments') || location.pathname.startsWith('/admin/roles') || location.pathname.startsWith('/admin/permissions') || location.pathname.startsWith('/admin/grading-settings')) {
      setOpenSections(prev => ({ ...prev, setup: true }))
    } else if (location.pathname.startsWith('/admin/end-cycle') || location.pathname.startsWith('/admin/disputes') || location.pathname.startsWith('/admin/results-clearance') || location.pathname.startsWith('/admin/disciplinary')) {
      setOpenSections(prev => ({ ...prev, operations: true }))
    } else if (location.pathname.startsWith('/admin/archives')) {
      setOpenSections(prev => ({ ...prev, records: true }))
    }
  }, [location.pathname])

  const toggleSection = (section) => {
    onSectionToggle?.()
    setOpenSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  const SectionHeader = ({ id, icon: Icon, label }) => (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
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
        <Link to={PATHS.ADMIN.SCHOOL_PROFILE} className={`nav-link-premium ${isActive(PATHS.ADMIN.SCHOOL_PROFILE) ? 'active' : ''}`}>
          <Building2 size={20} /> <span>Institutional Profile</span>
        </Link>
        {roadmap?.structural_ready && (
          <>
            <Link to={PATHS.ADMIN.PEOPLE_BASE} className={`nav-link-premium ${isActive(PATHS.ADMIN.PEOPLE_BASE) ? 'active' : ''}`}>
              <Users size={20} /> <span>People & Identity</span>
            </Link>
            <Link to={PATHS.ADMIN.DEPARTMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.DEPARTMENTS) ? 'active' : ''}`}>
              <Building2 size={20} /> <span>Departments</span>
            </Link>
            <Link to={PATHS.ADMIN.ROLES} className={`nav-link-premium ${isActive(PATHS.ADMIN.ROLES) ? 'active' : ''}`}>
              <ShieldCheck size={20} /> <span>Role Definitions</span>
            </Link>
            <Link to={PATHS.ADMIN.PERMISSIONS} className={`nav-link-premium ${isActive(PATHS.ADMIN.PERMISSIONS) ? 'active' : ''}`}>
              <Shield size={20} /> <span>Permissions</span>
            </Link>
          </>
        )}
        <Link to={PATHS.ADMIN.GRADING_SETTINGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.GRADING_SETTINGS) ? 'active' : ''}`}>
          <Settings size={20} /> <span>System Calibrations</span>
        </Link>
        <Link to={PATHS.ADMIN.SECURITY_LOGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.SECURITY_LOGS) ? 'active' : ''}`}>
          <ShieldCheck size={20} /> <span>Security Logs</span>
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
        <Link to={PATHS.ADMIN.REPORT_CARD_TEMPLATES} className={`nav-link-premium ${isActive(PATHS.ADMIN.REPORT_CARD_TEMPLATES) ? 'active' : ''}`}>
          <FilePlus2 size={20} /> <span>Report Card Templates</span>
        </Link>
        <Link to={PATHS.ADMIN.MOCK_EXAMS} className={`nav-link-premium ${isActive(PATHS.ADMIN.MOCK_EXAMS) ? 'active' : ''}`}>
          <PieChart size={20} /> <span>Mock Examinations</span>
        </Link>
      </SectionContent>

      {/* Attendance Management */}
      <SectionHeader id="attendance" icon={CalendarCheck} label="Attendance" />
      <SectionContent id="attendance">
        <Link to={PATHS.ADMIN.ATTENDANCE_REVIEW} className={`nav-link-premium ${isActive(PATHS.ADMIN.ATTENDANCE_REVIEW) ? 'active' : ''}`}>
          <CheckCircle2 size={20} /> <span>View Attendance</span>
        </Link>
        <Link to={PATHS.ADMIN.ATTENDANCE_CONFIG} className={`nav-link-premium ${isActive(PATHS.ADMIN.ATTENDANCE_CONFIG) ? 'active' : ''}`}>
          <MessagesSquare size={20} /> <span>Configure Attendance Messages</span>
        </Link>
      </SectionContent>

      {/* Finance Management */}
      {(hasRoutePermission(user, [
        'finance.access',
        'finance.manage_billing',
        'finance.manage_cashier',
        'finance.manage_payments',
        'finance.manage_adjustments',
        'finance.manage_treasury',
        'finance.manage_accounting',
        'finance.view_reports',
        'finance.approve_actions'
      ]) || isSuperOrAdmin) && (
        <>
          <SectionHeader id="finance" icon={CreditCard} label="Finance" />
          <SectionContent id="finance">
            {/* 0. Overview */}
            

            <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
            <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">1. Foundation & Setup</div>

            {(hasRoutePermission(user, 'finance.manage_finance_settings') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_SETTINGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_SETTINGS) ? 'active' : ''}`}>
                <Settings size={20} /> 
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  Finance Settings 
                  {paystackVerified && <CheckCircle2 size={12} style={{ color: '#10b981' }} />}
                </span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.manage_billing') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_FEE_CATEGORIES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FEE_CATEGORIES) ? 'active' : ''}`}>
                <Tag size={20} /> <span>Fee Categories</span>
              </Link>
            )}

            <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
            <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">2. Billing & Receivables</div>

            {(hasRoutePermission(user, 'finance.manage_billing') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_FEE_STRUCTURES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FEE_STRUCTURES) ? 'active' : ''}`}>
                <Building2 size={20} /> <span>Fee Structures</span>
              </Link>
            )}
            
            {(hasRoutePermission(user, 'finance.view_student_accounts') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_STUDENT} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_STUDENT) ? 'active' : ''}`}>
                <UserCircle size={20} /> <span>Student Ledgers</span>
              </Link>
            )}

            {(hasRoutePermission(user, 'finance.manage_student_accounts') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_ADJUSTMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ADJUSTMENTS) ? 'active' : ''}`}>
                <AlertTriangle size={20} /> <span>Adjustments</span>
              </Link>
            )}

            <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
            <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">3. Daily Operations</div>

            {(hasRoutePermission(user, 'finance.manage_collections') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_CASHIER} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASHIER) ? 'active' : ''}`}>
                <Clock size={20} /> <span>Cashier Sessions</span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.manage_collections') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_PAYMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYMENTS) ? 'active' : ''}`}>
                <CreditCard size={20} /> <span>Payment Ledger</span>
              </Link>
            )}
          
 
            <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
            <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">4. Monitoring</div>


            {(hasRoutePermission(user, 'finance.manage_disputes') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.DISPUTES} className={`nav-link-premium ${isActive(PATHS.ADMIN.DISPUTES) ? 'active' : ''}`}>
                <History size={20} /> <span>Settle Disputes</span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.view_reports') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_REPORTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORTS) ? 'active' : ''}`}>
                <PieChart size={20} /> <span>Finance Reports</span>
              </Link>
            )}
          </SectionContent>
        </>
      )}



      {/* Operations */}
      {(isSuperOrAdmin || hasRoutePermission(user, 'communications.manage_announcements') || hasRoutePermission(user, 'communications.send_announcement')) && (
        <>
          <SectionHeader id="communications" icon={Megaphone} label="Communications" />
          <SectionContent id="communications">
            <Link to={PATHS.ADMIN.COMMUNICATIONS} className={`nav-link-premium ${isActive(PATHS.ADMIN.COMMUNICATIONS) ? 'active' : ''}`}>
              <Megaphone size={20} /> <span>Announcements & SMS</span>
            </Link>
          </SectionContent>
        </>
      )}

      <SectionHeader id="operations" icon={RefreshCw} label="Operations" />
      <SectionContent id="operations">
        {roadmap?.temporal_ready && (
          <Link to={PATHS.ADMIN.END_CYCLE} className={`nav-link-premium ${isActive(PATHS.ADMIN.END_CYCLE) ? 'active' : ''}`}>
            <RefreshCw size={20} /> <span>End Cycle</span>
          </Link>
        )}
        <Link to={PATHS.ADMIN.RESULTS_CLEARANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.RESULTS_CLEARANCE) ? 'active' : ''}`}>
          <ShieldCheck size={20} /> <span>Results Clearance</span>
        </Link>
        <Link to={PATHS.ADMIN.DISCIPLINARY} className={`nav-link-premium ${isActive(PATHS.ADMIN.DISCIPLINARY) ? 'active' : ''}`}>
          <AlertTriangle size={20} /> <span>Disciplinary</span>
        </Link>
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
        <Link to={PATHS.ADMIN.BILLING} className={`nav-link-premium ${isActive(PATHS.ADMIN.BILLING) ? 'active' : ''}`}>
          <Receipt size={20} /> <span>Subscription & Billing</span>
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
  const location = useLocation()
  const { user, logout } = useAuth()
  const { temporalDetails } = useAuthStore()
  const { schoolName, logoUrl } = useTenantStore()
  const navContainerRef = useRef(null)
  const savedScrollRef = useRef(0)

  const handleLogout = async () => {
    await logout()
    onClose()
  }

  const handleNavScroll = (e) => {
    savedScrollRef.current = e.target.scrollTop
  }

  useLayoutEffect(() => {
    if (navContainerRef.current && savedScrollRef.current > 0) {
      navContainerRef.current.scrollTop = savedScrollRef.current
    }
  }, [location.pathname])

  const preserveSidebarScroll = () => {
    const container = navContainerRef.current
    if (!container) return

    const currentScrollTop = container.scrollTop
    savedScrollRef.current = currentScrollTop
    requestAnimationFrame(() => {
      if (container) {
        container.scrollTop = currentScrollTop
      }
    })
  }

  const renderNav = () => {
    switch (user?.role) {
      case 'ADMIN': return <AdminNav onSectionToggle={preserveSidebarScroll} />
      case 'STAFF': return <StaffNav />
      case 'STUDENT': return <StudentNav />
      case 'SALES': return <SalesNav />
      case 'AMBASSADOR': return <AmbassadorNav />
      default: return null
    }
  }

  const getDisplayName = () => {
    if (schoolName === 'GenesisOs Internal') {
      switch (user?.role) {
        case 'AMBASSADOR': return 'Ambassador Hub';
        case 'SALES': return 'Sales Hub';
        case 'ADMIN': return 'Genesis OS Admin';
        default: return 'Genesis OS';
      }
    }
    return schoolName;
  }

  return (
    <aside className={`sidebar-premium ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-header-premium">
        <div className="logo-box">
          {logoUrl ? (
            <img src={logoUrl} alt="School Logo" className="logo-icon-premium sidebar-logo-img" />
          ) : (
            <GenesisLogo height="36px" className="logo-icon-premium sidebar-logo-img" />
          )}
          <div className="sidebar-branding-text">
            <h2 className="sidebar-title-premium">{getDisplayName()}</h2>
          </div>
        </div>
        <button className="close-btn-premium" onClick={onClose}>
          ×
        </button>
      </div>
      <nav ref={navContainerRef} onScroll={handleNavScroll} className="sidebar-nav-container">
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
        
     
      </div>
    </aside>
  )
}



