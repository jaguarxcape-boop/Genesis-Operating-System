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
  Building2,
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  Clock,
  Tag,
  Archive
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useAuthStore } from '../../store/authStore'
import { PATHS } from '../../routes/paths'
import { ADMIN_ROUTE_MANIFEST, hasRoutePermission } from '../../routes/routeManifest'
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
              <Link 
                key={item.id} 
                to={item.path} 
                className={`nav-link-premium ${isActive(item.path) ? 'active' : ''}`}
              >
                <IconComp size={20} /> <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      {isTermActive && isTeachingStaff && (
        <>
          <Link to={PATHS.STAFF.ASSIGNMENTS} className={`nav-link-premium ${isActive(PATHS.STAFF.ASSIGNMENTS) ? 'active' : ''}`}>
            <Users size={20} /> <span>Classes & Subjects</span>
          </Link>
          <Link to={PATHS.STAFF.AUDIT_LOG} className={`nav-link-premium ${isActive(PATHS.STAFF.AUDIT_LOG) ? 'active' : ''}`}>
            <History size={20} /> <span>Grading Logs</span>
          </Link>
        </>
      )}
      <Link to={PATHS.STAFF.PROFILE} className={`nav-link-premium ${isActive(PATHS.STAFF.PROFILE) ? 'active' : ''}`}>
        <UserCircle size={20} /> <span>Profile</span>
      </Link>
      {isTeachingStaff && (
        <Link to={PATHS.STAFF.MOCK_EXAMS} className={`nav-link-premium ${isActive(PATHS.STAFF.MOCK_EXAMS) ? 'active' : ''}`}>
          <PieChart size={20} /> <span>Mock Exams</span>
        </Link>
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


const AdminNav = ({ onSectionToggle }) => {
  const location = useLocation()
  const { roadmap, schoolDetails } = useAuthStore()
  const { user } = useAuth()
  const isActive = (path) => location.pathname.startsWith(path)
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser

  // Load finance mode flags from backend
  const [advancedAccounting, setAdvancedAccounting] = useState(false)
  const [enterpriseModules, setEnterpriseModules] = useState(false)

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
  }, [])

  // Section state management initialized with active route checking
  const [openSections, setOpenSections] = useState(() => ({
    quickLaunch: true,
    setup: location.pathname.startsWith('/admin/people') || location.pathname.startsWith('/admin/departments') || location.pathname.startsWith('/admin/roles') || location.pathname.startsWith('/admin/permissions') || location.pathname.startsWith('/admin/grading-settings'),
    academic: location.pathname.startsWith('/admin/academics') || location.pathname.startsWith('/admin/enrollments') || location.pathname.startsWith('/admin/mock-exams') || location.pathname.startsWith('/admin/report-card-templates'),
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
    } else if (location.pathname.startsWith('/admin/people') || location.pathname.startsWith('/admin/departments') || location.pathname.startsWith('/admin/roles') || location.pathname.startsWith('/admin/permissions') || location.pathname.startsWith('/admin/grading-settings')) {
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

      {/* Finance Management */}
      {(hasRoutePermission(user, [
        'finance.view_dashboard',
        'finance.view_student_finance',
        'finance.view_fee_categories',
        'finance.view_fee_structures',
        'finance.view_student_charges',
        'finance.record_payment',
        'finance.view_payments',
        'finance.view_receipts',
        'finance.open_cash_session',
        'finance.create_adjustment',
        'finance.view_reports',
        'finance.view_chart_of_accounts',
        'finance.view_journals',
        'finance.view_accounting_periods',
        'finance.view_general_ledger',
        'finance.view_posting_rules',
        'finance.view_financial_events',
        'finance.view_fiscal_calendar',
        'finance.view_trial_balance',
        'finance.view_income_statement',
        'finance.view_balance_sheet',
        'finance.view_cash_flow',
        'finance.view_general_ledger_reports',
        'finance.view_bank_accounts',
        'finance.import_bank_statements',
        'finance.view_bank_reconciliation',
        'finance.view_cash_position'
      ]) || isSuperOrAdmin) && (
        <>
          <SectionHeader id="finance" icon={CreditCard} label="Finance" />
          <SectionContent id="finance">
            {/* 1. Overview */}
            {(hasRoutePermission(user, 'finance.view_dashboard') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_DASHBOARD) ? 'active' : ''}`}>
                <LayoutDashboard size={20} /> <span>Finance Hub</span>
              </Link>
            )}
            
            {(hasRoutePermission(user, 'manage_school_settings') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_SETTINGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_SETTINGS) ? 'active' : ''}`}>
                <Settings size={20} /> <span>Finance Settings</span>
              </Link>
            )}

            {/* 2. Billing Setup */}
            {(hasRoutePermission(user, 'finance.view_fee_categories') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_FEE_CATEGORIES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FEE_CATEGORIES) ? 'active' : ''}`}>
                <Tag size={20} /> <span>Fee Categories</span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.view_fee_structures') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_FEE_STRUCTURES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FEE_STRUCTURES) ? 'active' : ''}`}>
                <Building2 size={20} /> <span>Fee Structures</span>
              </Link>
            )}

            {/* 3. Debits & Billing */}
            {(hasRoutePermission(user, 'finance.view_student_charges') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_CHARGES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CHARGES) ? 'active' : ''}`}>
                <AlertCircle size={20} /> <span>Student Charges</span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.view_student_finance') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_STUDENT} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_STUDENT) ? 'active' : ''}`}>
                <UserCircle size={20} /> <span>Student Accounts</span>
              </Link>
            )}

            {/* 4. Cashier & Payments */}
            {(hasRoutePermission(user, 'finance.open_cash_session') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_CASHIER} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASHIER) ? 'active' : ''}`}>
                <Clock size={20} /> <span>Cashier Sessions</span>
              </Link>
            )}
            {(hasRoutePermission(user, ['finance.record_payment', 'finance.view_payments']) || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_PAYMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYMENTS) ? 'active' : ''}`}>
                <CreditCard size={20} /> <span>Payments</span>
              </Link>
            )}
            {(hasRoutePermission(user, 'finance.view_receipts') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_RECEIPTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_RECEIPTS) ? 'active' : ''}`}>
                <FileText size={20} /> <span>Receipts</span>
              </Link>
            )}

            {/* 5. Adjustments & Audit */}
            {(hasRoutePermission(user, 'finance.create_adjustment') || isSuperOrAdmin) && (
              <Link to={PATHS.ADMIN.FINANCE_ADJUSTMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ADJUSTMENTS) ? 'active' : ''}`}>
                <AlertTriangle size={20} /> <span>Adjustments</span>
              </Link>
            )}
            
            {/* 6. Cash Management — Enterprise only */}
            {enterpriseModules && (
              <>
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Cash Management</div>

                {(hasRoutePermission(user, 'finance.view_cash_position') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_CASH_POSITION} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASH_POSITION) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Cash Position</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_bank_accounts') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_CASH_ACCOUNTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASH_ACCOUNTS) ? 'active' : ''}`}>
                    <Building2 size={20} /> <span>Bank Accounts</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.import_bank_statements') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_CASH_STATEMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASH_STATEMENTS) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Bank Statements</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_bank_reconciliation') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_CASH_RECONCILIATION} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_CASH_RECONCILIATION) ? 'active' : ''}`}>
                    <RefreshCw size={20} /> <span>Reconciliation</span>
                  </Link>
                )}
              </>
            )}

            {/* 6.5 Online Payments, Payroll, Procurement — Enterprise only */}
            {enterpriseModules && (
              <>
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Online Payments</div>

                {(hasRoutePermission(user, 'finance.view_payment_transactions') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ONLINE_TRANSACTIONS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ONLINE_TRANSACTIONS) ? 'active' : ''}`}>
                    <RefreshCw size={20} /> <span>Transactions</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.manage_payment_gateways') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_GATEWAYS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_GATEWAYS) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Gateways Config</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_settlement_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_SETTLEMENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_SETTLEMENTS) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Settlements</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_webhook_logs') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_WEBHOOK_LOGS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_WEBHOOK_LOGS) ? 'active' : ''}`}>
                    <History size={20} /> <span>Webhook Logs</span>
                  </Link>
                )}

                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Payroll</div>
                {(hasRoutePermission(user, 'finance.view_payroll') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PAYROLL_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYROLL_DASHBOARD) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Payroll Dashboard</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.manage_payroll') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PAYROLL_RUNS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYROLL_RUNS) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Payroll Runs</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.manage_salary_structures') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PAYROLL_STRUCTURES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYROLL_STRUCTURES) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Salary Structures</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.approve_payroll') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PAYROLL_APPROVALS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PAYROLL_APPROVALS) ? 'active' : ''}`}>
                    <CheckCircle2 size={20} /> <span>Payroll Approvals</span>
                  </Link>
                )}

                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Procurement</div>
                {(hasRoutePermission(user, 'finance.view_procurement') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PROCUREMENT_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PROCUREMENT_DASHBOARD) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Procurement Dash</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.manage_purchase_orders') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_PROCUREMENT_POS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_PROCUREMENT_POS) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Purchase Orders</span>
                  </Link>
                )}

                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Accounts Payable</div>
                {(hasRoutePermission(user, 'finance.manage_supplier_invoices') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_AP_INVOICES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_AP_INVOICES) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Supplier Invoices</span>
                  </Link>
                )}

                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Inventory</div>
                {(hasRoutePermission(user, 'finance.manage_stock') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.INVENTORY_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.INVENTORY_DASHBOARD) ? 'active' : ''}`}>
                    <Archive size={20} /> <span>Stock Dashboard</span>
                  </Link>
                )}
              </>
            )}

            {/* Advanced Accounting — gated by advancedAccounting flag */}
            {advancedAccounting && (
              <>
                {/* Phase 15 - Enterprise Budgeting, Assets, Grants & Executive */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Enterprise Finance</div>
                
                {(hasRoutePermission(user, 'finance.view_executive_dashboard') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Executive Dashboard</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_budgets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_BUDGET_LIST} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_BUDGET_LIST) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Budget Management</span>
                  </Link>
                )}
                
                {(hasRoutePermission(user, 'finance.view_budgets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_BUDGET_MONITOR} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_BUDGET_MONITOR) ? 'active' : ''}`}>
                    <RefreshCw size={20} /> <span>Budget Monitor</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_assets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ASSET_REGISTER} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ASSET_REGISTER) ? 'active' : ''}`}>
                    <Building2 size={20} /> <span>Asset Register</span>
                  </Link>
                )}
                
                {(hasRoutePermission(user, 'finance.manage_asset_maintenance') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ASSET_MAINTENANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ASSET_MAINTENANCE) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Asset Maintenance</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_grants') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_GRANT_LIST} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_GRANT_LIST) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Grants & Funds</span>
                  </Link>
                )}

                {/* Financial Reports */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Reports</div>

                {(hasRoutePermission(user, 'finance.view_trial_balance') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Trial Balance</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_income_statement') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Income Statement</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_balance_sheet') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Balance Sheet</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_cash_flow') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Cash Flow</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_GL} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_GL) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>General Ledger</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_ACCOUNT_SCHEDULE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_ACCOUNT_SCHEDULE) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Account Schedules</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORTS) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Operational Reports</span>
                  </Link>
                )}

                {/* Accounting Core */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Accounting Core</div>
                
                {(hasRoutePermission(user, 'finance.view_chart_of_accounts') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_COA} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_COA) ? 'active' : ''}`}>
                    <BookOpen size={20} /> <span>Chart of Accounts</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_accounting_periods') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS) ? 'active' : ''}`}>
                    <Calendar size={20} /> <span>Accounting Periods</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_journals') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS) ? 'active' : ''}`}>
                    <BookOpen size={20} /> <span>Journals</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_GL} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_GL) ? 'active' : ''}`}>
                    <BarChart3 size={20} /> <span>General Ledger</span>
                  </Link>
                )}

                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                
                {(hasRoutePermission(user, 'finance.view_fiscal_calendar') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_FISCAL_CALENDAR} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FISCAL_CALENDAR) ? 'active' : ''}`}>
                    <Calendar size={20} /> <span>Fiscal Calendar</span>
                  </Link>
                )}
                
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                
                {(hasRoutePermission(user, 'finance.view_posting_rules') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Event Rules</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_financial_events') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS) ? 'active' : ''}`}>
                    <History size={20} /> <span>Financial Events</span>
                  </Link>
                )}
              </>
            )}
          </SectionContent>
        </>
      )}
                
                {(hasRoutePermission(user, 'finance.view_executive_dashboard') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_EXECUTIVE_DASHBOARD) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Executive Dashboard</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_budgets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_BUDGET_LIST} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_BUDGET_LIST) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Budget Management</span>
                  </Link>
                )}
                
                {(hasRoutePermission(user, 'finance.view_budgets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_BUDGET_MONITOR} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_BUDGET_MONITOR) ? 'active' : ''}`}>
                    <RefreshCw size={20} /> <span>Budget Monitor</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_assets') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ASSET_REGISTER} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ASSET_REGISTER) ? 'active' : ''}`}>
                    <Building2 size={20} /> <span>Asset Register</span>
                  </Link>
                )}
                
                {(hasRoutePermission(user, 'finance.manage_asset_maintenance') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ASSET_MAINTENANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ASSET_MAINTENANCE) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Asset Maintenance</span>
                  </Link>
                )}

                {(hasRoutePermission(user, 'finance.manage_grants') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_GRANT_LIST} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_GRANT_LIST) ? 'active' : ''}`}>
                    <FileText size={20} /> <span>Grants & Funds</span>
                  </Link>
                )}

                {/* 7. Financial Reports */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Reports</div>

                {(hasRoutePermission(user, 'finance.view_trial_balance') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_TRIAL_BALANCE) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Trial Balance</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_income_statement') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_INCOME_STATEMENT) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Income Statement</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_balance_sheet') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_BALANCE_SHEET) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Balance Sheet</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_cash_flow') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_CASH_FLOW) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Cash Flow</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_GL} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_GL) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>General Ledger</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORT_ACCOUNT_SCHEDULE} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORT_ACCOUNT_SCHEDULE) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Account Schedules</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_reports') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_REPORTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_REPORTS) ? 'active' : ''}`}>
                    <PieChart size={20} /> <span>Operational Reports</span>
                  </Link>
                )}

                {/* 7. Accounting Core */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">Accounting Core</div>
                
                {(hasRoutePermission(user, 'finance.view_chart_of_accounts') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_COA} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_COA) ? 'active' : ''}`}>
                    <BookOpen size={20} /> <span>Chart of Accounts</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_accounting_periods') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_PERIODS) ? 'active' : ''}`}>
                    <Calendar size={20} /> <span>Accounting Periods</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_journals') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_JOURNALS) ? 'active' : ''}`}>
                    <BookOpen size={20} /> <span>Journals</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_general_ledger') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_GL} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_GL) ? 'active' : ''}`}>
                    <BarChart3 size={20} /> <span>General Ledger</span>
                  </Link>
                )}

                {/* 7. Fiscal Controls (Phase 9) */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                
                {(hasRoutePermission(user, 'finance.view_fiscal_calendar') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_FISCAL_CALENDAR} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_FISCAL_CALENDAR) ? 'active' : ''}`}>
                    <Calendar size={20} /> <span>Fiscal Calendar</span>
                  </Link>
                )}
                
                {/* 8. Posting Rules Engine (Phase 8) */}
                <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-4" />
                
                {(hasRoutePermission(user, 'finance.view_posting_rules') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_POSTING_RULES) ? 'active' : ''}`}>
                    <Settings size={20} /> <span>Event Rules</span>
                  </Link>
                )}
                {(hasRoutePermission(user, 'finance.view_financial_events') || isSuperOrAdmin) && (
                  <Link to={PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS} className={`nav-link-premium ${isActive(PATHS.ADMIN.FINANCE_ACCOUNTING_EVENTS) ? 'active' : ''}`}>
                    <History size={20} /> <span>Financial Events</span>
                  </Link>
                )}
              </>
            )}
          </SectionContent>
        </>
      )}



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



