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
  Sparkles,
  X
} from 'lucide-react'
import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../../hooks/useAuth'
import { useAuthStore } from '../../store/authStore'
import { useSound } from '../../hooks/useSound'
import { PATHS } from '../../routes/paths'
import { ADMIN_ROUTE_MANIFEST, hasRoutePermission } from '../../routes/routeManifest'
import useTenantStore from '../../store/tenantStore'
import { SPRING, DURATION } from '../../motion/tokens'
import { expandCollapse, navItemMotion, iconTap } from '../../motion/presets'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/Tooltip'
import GenesisLogo from '../GenesisLogo'
import './Sidebar.css'

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1025 : true
  )

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const mq = window.matchMedia('(min-width: 1025px)')
    const onChange = (e) => setIsDesktop(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return isDesktop
}

function SidebarNavItem({ to, icon: Icon, label, collapsed = false, nested = false, end = false, badge = null }) {
  const { playNavigate } = useSound()

  const linkNode = (
    <NavLink
      to={to}
      end={end}
      onClick={playNavigate}
      className="block no-underline"
    >
      {({ isActive }) => (
        <motion.div
          whileHover={collapsed ? { scale: 1.04 } : navItemMotion.whileHover}
          whileTap={navItemMotion.whileTap}
          transition={navItemMotion.transition}
          className={`nav-link-premium relative ${nested && !collapsed ? 'nav-link-nested' : ''} ${
            collapsed ? 'justify-center px-2' : ''
          } ${isActive ? 'active' : ''}`}
        >
          {isActive && (
            <motion.span
              layoutId="sidebar-active-pill"
              transition={SPRING.snappy}
              className="nav-active-pill"
              aria-hidden="true"
            />
          )}
          <Icon size={nested ? 16 : 20} className="relative z-10 shrink-0" />
          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.span
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                transition={{ duration: DURATION.instant }}
                className="relative z-10 flex items-center gap-1.5 truncate"
              >
                <span className="truncate">{label}</span>
                {badge}
              </motion.span>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </NavLink>
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="w-full">{linkNode}</div>
        </TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    )
  }

  return linkNode
}

const StudentNav = ({ collapsed }) => {
  const { temporalDetails } = useAuthStore()
  const isTermActive = temporalDetails?.phase === 'TERM_ACTIVE'

  return (
    <>
      <SidebarNavItem to={PATHS.STUDENT.DASHBOARD} icon={LayoutDashboard} label="Dashboard" collapsed={collapsed} />
      {isTermActive && (
        <>
          <SidebarNavItem to={PATHS.STUDENT.SUBJECTS} icon={BookOpen} label="My Subjects" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STUDENT.ATTENDANCE} icon={PieChart} label="My Attendance" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STUDENT.REMARKS} icon={MessagesSquare} label="Teacher Remarks" collapsed={collapsed} />
        </>
      )}
      <SidebarNavItem to={PATHS.STUDENT.REPORT_CARD_ACTIVE} icon={FileText} label="Report Cards" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.STUDENT.ANALYTICS} icon={BarChart3} label="AI Analytics" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.STUDENT.FINANCE} icon={CreditCard} label="My Finance" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.STUDENT.RESULTS} icon={History} label="Results Archive" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.STUDENT.PROFILE} icon={UserCircle} label="My Profile" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.COMMON.FAQ} icon={HelpCircle} label="Help Hub (FAQ)" collapsed={collapsed} />
    </>
  )
}

const StaffNav = ({ collapsed }) => {
  const { user } = useAuth()
  const isTeachingStaff = user?.staff_profile?.staff_category === 'TEACHING'
  const permissions = user?.permissions || []
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser

  return (
    <>
      <SidebarNavItem to={PATHS.STAFF.DASHBOARD} icon={LayoutDashboard} label="Dashboard" collapsed={collapsed} />

      {(permissions.length > 0 || isSuperOrAdmin) && (
        <div className="my-2 flex flex-col gap-1">
          {!collapsed && (
            <div className="nav-section-header" style={{ cursor: 'default', opacity: 0.8 }}>
              <div className="section-header-left">
                <Shield size={14} />
                <span>Delegated Management</span>
              </div>
            </div>
          )}

          {ADMIN_ROUTE_MANIFEST.filter(item => item.showInSidebar).map(item => {
            if (!hasRoutePermission(user, item.requiredPermissions)) return null
            return (
              <div key={item.id} className="flex flex-col gap-0.5">
                <SidebarNavItem
                  to={item.path}
                  icon={item.icon}
                  label={item.label}
                  collapsed={collapsed}
                  end={Boolean(item.sublinks?.length)}
                />
                {item.sublinks && item.sublinks.map(sublink => {
                  if (!hasRoutePermission(user, sublink.requiredPermissions)) return null
                  return (
                    <SidebarNavItem
                      key={sublink.id}
                      to={sublink.path}
                      icon={sublink.icon}
                      label={sublink.label}
                      collapsed={collapsed}
                      nested
                    />
                  )
                })}
              </div>
            )
          })}
        </div>
      )}

      {isTeachingStaff && (
        <>
          <SidebarNavItem to={PATHS.STAFF.ASSIGNMENTS} icon={Users} label="Classes & Subjects" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STAFF.AUDIT_LOG} icon={History} label="Grading Logs" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STAFF.LESSON_PLANNER} icon={BookOpen} label="Lesson Planner" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STAFF.AI_COACH} icon={Sparkles} label="AI Coach" collapsed={collapsed} />
          <SidebarNavItem to={PATHS.STAFF.MOCK_EXAMS} icon={PieChart} label="Mock Exams" collapsed={collapsed} />
        </>
      )}

      <div className="genesis-sidebar-divider my-2 border-t border-slate-700/50 mx-3" />
      {!collapsed && (
        <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">
          My Employment
        </div>
      )}
      <SidebarNavItem to={PATHS.STAFF.PAYSLIPS} icon={FileText} label="Payslips" collapsed={collapsed} />
      <SidebarNavItem to={PATHS.COMMON.FAQ} icon={HelpCircle} label="Help Hub (FAQ)" collapsed={collapsed} />
    </>
  )
}

const AmbassadorNav = ({ collapsed }) => (
  <>
    <SidebarNavItem to={PATHS.AMBASSADOR.DASHBOARD} icon={LayoutDashboard} label="Ambassador Hub" collapsed={collapsed} />
    <SidebarNavItem to={PATHS.AMBASSADOR.LEADS} icon={Users} label="My Leads" collapsed={collapsed} />
    <SidebarNavItem to={PATHS.AMBASSADOR.WALLET} icon={CreditCard} label="Commissions Wallet" collapsed={collapsed} />
    <SidebarNavItem to={PATHS.AMBASSADOR.PROFILE} icon={UserCircle} label="My Profile" collapsed={collapsed} />
  </>
)

const SalesNav = ({ collapsed }) => (
  <>
    <SidebarNavItem to={PATHS.SALES.DASHBOARD} icon={LayoutDashboard} label="Pipeline" collapsed={collapsed} />
    <SidebarNavItem to={PATHS.SALES.CAMPAIGNS} icon={Megaphone} label="Campaigns" collapsed={collapsed} />
    <SidebarNavItem to={PATHS.SALES.PROFILE} icon={UserCircle} label="My Profile" collapsed={collapsed} />
  </>
)

const getActiveAdminSection = (pathname) => {
  if (pathname.startsWith('/admin/finance')) return 'finance'
  if (
    pathname.startsWith('/admin/academics') ||
    pathname.startsWith('/admin/enrollments') ||
    pathname.startsWith('/admin/mock-exams') ||
    pathname.startsWith('/admin/report-card-templates') ||
    pathname.startsWith('/admin/academic-records')
  ) {
    return 'academic'
  }
  if (pathname.startsWith('/admin/attendance')) return 'attendance'
  if (
    pathname.startsWith('/admin/institutional-profile') ||
    pathname.startsWith('/admin/people') ||
    pathname.startsWith('/admin/departments') ||
    pathname.startsWith('/admin/roles') ||
    pathname.startsWith('/admin/permissions') ||
    pathname.startsWith('/admin/grading-settings') ||
    pathname.startsWith('/admin/security-logs')
  ) {
    return 'setup'
  }
  if (
    pathname.startsWith('/admin/end-cycle') ||
    pathname.startsWith('/admin/disputes') ||
    pathname.startsWith('/admin/clearance') ||
    pathname.startsWith('/admin/disciplinary')
  ) {
    return 'operations'
  }
  if (pathname.startsWith('/admin/archives')) return 'records'
  if (pathname.startsWith('/admin/profile') || pathname.startsWith('/admin/billing')) return 'account'
  if (pathname.startsWith('/support/faq') || pathname.startsWith('/faq')) return 'support'
  return null
}

function SectionHeader({ id, icon: Icon, label, isOpen, collapsed, onToggle }) {
  const button = (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      transition={SPRING.snappy}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onToggle(id)}
      className={`nav-section-header ${collapsed ? 'justify-center px-2' : ''}`}
      aria-label={collapsed ? label : undefined}
    >
      <div className={`section-header-left ${collapsed ? 'justify-center' : ''}`}>
        <Icon size={18} />
        {!collapsed && <span className="nav-section-title">{label}</span>}
      </div>
      {!collapsed && (
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={SPRING.snappy}
          className="flex items-center"
        >
          <ChevronDown size={16} className="section-chevron-icon" />
        </motion.div>
      )}
    </motion.button>
  )

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    )
  }

  return button
}

function SectionContent({ id, isOpen, children }) {
  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          key={id}
          variants={expandCollapse}
          initial="initial"
          animate="animate"
          exit="exit"
          className="flex flex-col gap-1 overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const AdminNav = ({ onSectionToggle, onExpand, collapsed }) => {
  const location = useLocation()
  const { roadmap } = useAuthStore()
  const { user } = useAuth()
  const { playClick } = useSound()
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser

  const [paystackVerified, setPaystackVerified] = useState(false)

  useEffect(() => {
    const token = sessionStorage.getItem('access_token')
    if (!token) return
    const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || ''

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

  const activeSection = getActiveAdminSection(location.pathname)
  const [sectionOverrides, setSectionOverrides] = useState({})

  const isSectionOpen = (id) => {
    if (id in sectionOverrides) return sectionOverrides[id]
    return id === 'quickLaunch' || id === activeSection
  }

  const toggleSection = (section) => {
    playClick()
    onSectionToggle?.()
    if (collapsed) {
      onExpand?.()
      setSectionOverrides(prev => ({
        ...prev,
        [section]: true
      }))
      return
    }
    setSectionOverrides(prev => ({
      ...prev,
      [section]: !isSectionOpen(section)
    }))
  }

  return (
    <>
      <SectionHeader id="quickLaunch" icon={LayoutDashboard} label="Quick Launch" isOpen={isSectionOpen('quickLaunch')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="quickLaunch" isOpen={isSectionOpen('quickLaunch')}>
        <SidebarNavItem to={PATHS.ADMIN.DASHBOARD} icon={LayoutDashboard} label="Command Center" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="setup" icon={Shield} label="System Setup" isOpen={isSectionOpen('setup')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="setup" isOpen={isSectionOpen('setup')}>
        <SidebarNavItem to={PATHS.ADMIN.SCHOOL_PROFILE} icon={Building2} label="Institutional Profile" collapsed={collapsed} nested />
        {roadmap?.structural_ready && (
          <>
            <SidebarNavItem to={PATHS.ADMIN.PEOPLE_BASE} icon={Users} label="People & Identity" collapsed={collapsed} nested />
            <SidebarNavItem to={PATHS.ADMIN.DEPARTMENTS} icon={Building2} label="Departments" collapsed={collapsed} nested />
            <SidebarNavItem to={PATHS.ADMIN.ROLES} icon={ShieldCheck} label="Role Definitions" collapsed={collapsed} nested />
            <SidebarNavItem to={PATHS.ADMIN.PERMISSIONS} icon={Shield} label="Permissions" collapsed={collapsed} nested />
          </>
        )}
        <SidebarNavItem to={PATHS.ADMIN.GRADING_SETTINGS} icon={Settings} label="System Calibrations" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.SECURITY_LOGS} icon={ShieldCheck} label="Security Logs" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="academic" icon={BookOpen} label="Academic" isOpen={isSectionOpen('academic')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="academic" isOpen={isSectionOpen('academic')}>
        <SidebarNavItem to={PATHS.ADMIN.ENROLLMENTS} icon={BarChart3} label="Enrollment Hub" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.ACADEMICS_BASE} icon={BookOpen} label="Academics Core" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.ACADEMIC_CRUD} icon={FileText} label="Academic Records" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.REPORT_CARD_TEMPLATES} icon={FilePlus2} label="Report Card Templates" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.MOCK_EXAMS} icon={PieChart} label="Mock Examinations" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="attendance" icon={CalendarCheck} label="Attendance" isOpen={isSectionOpen('attendance')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="attendance" isOpen={isSectionOpen('attendance')}>
        <SidebarNavItem to={PATHS.ADMIN.ATTENDANCE_REVIEW} icon={CheckCircle2} label="View Attendance" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.ATTENDANCE_CONFIG} icon={MessagesSquare} label="Configure Attendance Messages" collapsed={collapsed} nested />
      </SectionContent>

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
          <SectionHeader id="finance" icon={CreditCard} label="Finance" isOpen={isSectionOpen('finance')} collapsed={collapsed} onToggle={toggleSection} />
          <SectionContent id="finance" isOpen={isSectionOpen('finance')}>
            <div className="genesis-sidebar-divider my-1.5 border-t border-slate-700/50 mx-4" />
            {!collapsed && (
              <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">1. Foundation & Setup</div>
            )}

            {(hasRoutePermission(user, 'finance.manage_finance_settings') || isSuperOrAdmin) && (
              <SidebarNavItem
                to={PATHS.ADMIN.FINANCE_SETTINGS}
                icon={Settings}
                label="Finance Settings"
                collapsed={collapsed}
                nested
                badge={paystackVerified ? <CheckCircle2 size={12} className="text-emerald-500 shrink-0" /> : null}
              />
            )}
            {(hasRoutePermission(user, 'finance.manage_billing') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_FEE_CATEGORIES} icon={Tag} label="Fee Categories" collapsed={collapsed} nested />
            )}

            <div className="genesis-sidebar-divider my-1.5 border-t border-slate-700/50 mx-4" />
            {!collapsed && (
              <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">2. Billing & Receivables</div>
            )}

            {(hasRoutePermission(user, 'finance.manage_billing') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_FEE_STRUCTURES} icon={Building2} label="Fee Structures" collapsed={collapsed} nested />
            )}
            {(hasRoutePermission(user, 'finance.view_student_accounts') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_STUDENT} icon={UserCircle} label="Student Ledgers" collapsed={collapsed} nested />
            )}
            {(hasRoutePermission(user, 'finance.manage_student_accounts') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_ADJUSTMENTS} icon={AlertTriangle} label="Adjustments" collapsed={collapsed} nested />
            )}

            <div className="genesis-sidebar-divider my-1.5 border-t border-slate-700/50 mx-4" />
            {!collapsed && (
              <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">3. Daily Operations</div>
            )}

            {(hasRoutePermission(user, 'finance.manage_collections') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_CASHIER} icon={Clock} label="Cashier Sessions" collapsed={collapsed} nested />
            )}
            {(hasRoutePermission(user, 'finance.manage_collections') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_PAYMENTS} icon={CreditCard} label="Payment Ledger" collapsed={collapsed} nested />
            )}

            <div className="genesis-sidebar-divider my-1.5 border-t border-slate-700/50 mx-4" />
            {!collapsed && (
              <div className="px-4 py-1 text-xs font-semibold text-slate-400 uppercase tracking-wider">4. Monitoring</div>
            )}

            {(hasRoutePermission(user, 'finance.manage_disputes') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.DISPUTES} icon={History} label="Settle Disputes" collapsed={collapsed} nested />
            )}
            {(hasRoutePermission(user, 'finance.view_reports') || isSuperOrAdmin) && (
              <SidebarNavItem to={PATHS.ADMIN.FINANCE_REPORTS} icon={PieChart} label="Finance Reports" collapsed={collapsed} nested />
            )}
          </SectionContent>
        </>
      )}

      {(isSuperOrAdmin || hasRoutePermission(user, 'communications.manage_announcements') || hasRoutePermission(user, 'communications.send_announcement')) && (
        <>
          <SectionHeader id="communications" icon={Megaphone} label="Communications" isOpen={isSectionOpen('communications')} collapsed={collapsed} onToggle={toggleSection} />
          <SectionContent id="communications" isOpen={isSectionOpen('communications')}>
            <SidebarNavItem to={PATHS.ADMIN.COMMUNICATIONS} icon={Megaphone} label="Announcements & SMS" collapsed={collapsed} nested />
          </SectionContent>
        </>
      )}

      <SectionHeader id="operations" icon={RefreshCw} label="Operations" isOpen={isSectionOpen('operations')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="operations" isOpen={isSectionOpen('operations')}>
        {roadmap?.temporal_ready && (
          <SidebarNavItem to={PATHS.ADMIN.END_CYCLE} icon={RefreshCw} label="End Cycle" collapsed={collapsed} nested />
        )}
        <SidebarNavItem to={PATHS.ADMIN.RESULTS_CLEARANCE} icon={ShieldCheck} label="Results Clearance" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.DISCIPLINARY} icon={AlertTriangle} label="Disciplinary" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="records" icon={History} label="Records" isOpen={isSectionOpen('records')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="records" isOpen={isSectionOpen('records')}>
        <SidebarNavItem to={PATHS.ADMIN.ARCHIVES_BASE} icon={History} label="Institutional Archives" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="account" icon={UserCircle} label="Account" isOpen={isSectionOpen('account')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="account" isOpen={isSectionOpen('account')}>
        <SidebarNavItem to={PATHS.ADMIN.PROFILE} icon={UserCircle} label="My Profile" collapsed={collapsed} nested />
        <SidebarNavItem to={PATHS.ADMIN.BILLING} icon={Receipt} label="Subscription & Billing" collapsed={collapsed} nested />
      </SectionContent>

      <SectionHeader id="support" icon={HelpCircle} label="Support" isOpen={isSectionOpen('support')} collapsed={collapsed} onToggle={toggleSection} />
      <SectionContent id="support" isOpen={isSectionOpen('support')}>
        <SidebarNavItem to={PATHS.COMMON.FAQ} icon={HelpCircle} label="Help Hub (FAQ)" collapsed={collapsed} nested />
      </SectionContent>
    </>
  )
}

export default function Sidebar({ isOpen, onOpen, onClose }) {
  const location = useLocation()
  const { user, logout } = useAuth()
  const { temporalDetails } = useAuthStore()
  const { schoolName, logoUrl } = useTenantStore()
  const { playClick } = useSound()
  const isDesktop = useIsDesktop()
  const navContainerRef = useRef(null)
  const savedScrollRef = useRef(0)

  const collapsed = isDesktop && !isOpen

  const handleLogout = async () => {
    playClick()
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
      case 'ADMIN': return <AdminNav onSectionToggle={preserveSidebarScroll} onExpand={onOpen} collapsed={collapsed} />
      case 'STAFF': return <StaffNav collapsed={collapsed} />
      case 'STUDENT': return <StudentNav collapsed={collapsed} />
      case 'SALES': return <SalesNav collapsed={collapsed} />
      case 'AMBASSADOR': return <AmbassadorNav collapsed={collapsed} />
      default: return null
    }
  }

  const getDisplayName = () => {
    if (schoolName === 'GenesisOs Internal') {
      switch (user?.role) {
        case 'AMBASSADOR': return 'Ambassador Hub'
        case 'SALES': return 'Sales Hub'
        case 'ADMIN': return 'Genesis OS Admin'
        default: return 'Genesis OS'
      }
    }
    return schoolName
  }

  return (
    <TooltipProvider delayDuration={180}>
      <motion.aside
        className={`sidebar-premium ${isOpen ? 'open' : ''}`}
        initial={false}
        animate={
          isDesktop
            ? { width: isOpen ? 280 : 80, x: 0 }
            : { width: 280, x: isOpen ? 0 : '-100%' }
        }
        transition={SPRING.sheet}
        drag={!isDesktop && isOpen ? 'x' : false}
        dragConstraints={{ left: -280, right: 0 }}
        dragElastic={0.08}
        onDragEnd={(_, info) => {
          if (!isDesktop && (info.offset.x < -80 || info.velocity.x < -300)) {
            onClose()
          }
        }}
      >
        <div className={`sidebar-header-premium ${collapsed ? 'justify-center px-3' : ''}`}>
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <motion.button
                  type="button"
                  whileTap={iconTap.whileTap}
                  transition={iconTap.transition}
                  onClick={() => {
                    playClick()
                    onOpen?.()
                  }}
                  className="logo-box justify-center gap-0 p-2 border-0 cursor-pointer"
                  aria-label="Expand sidebar"
                >
                  {logoUrl ? (
                    <img src={logoUrl} alt="School Logo" className="logo-icon-premium sidebar-logo-img" />
                  ) : (
                    <GenesisLogo height="36px" className="logo-icon-premium sidebar-logo-img" />
                  )}
                </motion.button>
              </TooltipTrigger>
              <TooltipContent side="right">Expand sidebar</TooltipContent>
            </Tooltip>
          ) : (
            <div className="logo-box">
              {logoUrl ? (
                <img src={logoUrl} alt="School Logo" className="logo-icon-premium sidebar-logo-img" />
              ) : (
                <GenesisLogo height="36px" className="logo-icon-premium sidebar-logo-img" />
              )}
              <AnimatePresence initial={false}>
                <motion.div
                  initial={{ opacity: 0, width: 0 }}
                  animate={{ opacity: 1, width: 'auto' }}
                  exit={{ opacity: 0, width: 0 }}
                  transition={{ duration: DURATION.fast }}
                  className="sidebar-branding-text overflow-hidden"
                >
                  <h2 className="sidebar-title-premium whitespace-nowrap">{getDisplayName()}</h2>
                </motion.div>
              </AnimatePresence>
            </div>
          )}
          {!isDesktop && (
            <motion.button
              type="button"
              whileTap={iconTap.whileTap}
              transition={iconTap.transition}
              className="close-btn-premium"
              onClick={() => {
                playClick()
                onClose()
              }}
              aria-label="Close navigation"
            >
              <X size={18} strokeWidth={1.75} aria-hidden="true" />
            </motion.button>
          )}
        </div>

        <nav ref={navContainerRef} onScroll={handleNavScroll} className="sidebar-nav-container">
          <div className="nav-group-premium">
            {renderNav()}
          </div>
          <div className="nav-group-logout">
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={navItemMotion.whileTap}
                    transition={SPRING.snappy}
                    onClick={handleLogout}
                    className="nav-link-logout justify-center px-2"
                    aria-label="Logout"
                  >
                    <LogOut size={20} />
                  </motion.button>
                </TooltipTrigger>
                <TooltipContent side="right">Logout</TooltipContent>
              </Tooltip>
            ) : (
              <motion.button
                type="button"
                whileHover={navItemMotion.whileHover}
                whileTap={navItemMotion.whileTap}
                transition={SPRING.snappy}
                onClick={handleLogout}
                className="nav-link-logout"
              >
                <LogOut size={20} /> <span>Logout</span>
              </motion.button>
            )}
          </div>
        </nav>

        <AnimatePresence initial={false}>
          {!collapsed && temporalDetails?.year_label && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: DURATION.fast }}
              className="sidebar-footer-premium overflow-hidden"
            >
              <div className="sidebar-temporal-context">
                <div className="temporal-tag">
                  <Calendar size={14} />
                  <span>{temporalDetails.year_label}</span>
                </div>
                <div className="temporal-badge inline-flex items-center gap-1.5">
                  <BookOpen size={13} strokeWidth={1.75} aria-hidden="true" />
                  <span>{temporalDetails.term_label}</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>
    </TooltipProvider>
  )
}
