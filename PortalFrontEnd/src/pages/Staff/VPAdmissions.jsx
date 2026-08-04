import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { UserPlus, CheckCircle2, Search, Filter, ShieldAlert, RefreshCw, BookOpen, Building2 } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import RegistrationModal from '../../components/Admin/RegistrationModal'
import PersonDetailDrawer from '../../components/Admin/PersonDetailDrawer'
import Pagination from '../../components/Common/Pagination'
import GenesisLoader from '../../components/Common/GenesisLoader'

import { getPendingUsers, approveUser, getStudents, getStaff } from '../../api/staff/vpAdmissions'
import { getDepartments, getForms } from '../../api/admin/academics'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'

import './VPAdmissions.css'

export default function VPAdmissions() {
  const [searchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'approvals')
  const { notify } = usePremiumNotification()
  const { user } = useAuthStore()

  const permissions = user?.permissions || []
  const has = (permissionKey) => permissions.includes(permissionKey)
  const isSuperOrAdmin = user?.role === 'ADMIN' || user?.is_superuser
  const hasPerm = (key) => isSuperOrAdmin || has(key)

  // Determine available tabs based on permissions
  const availableTabs = useMemo(() => {
    const tabs = []
    if (hasPerm('students.manage_student_records') || hasPerm('staff.manage_staff_records')) tabs.push('approvals')
    if (hasPerm('students.manage_student_records')) tabs.push('students')
    if (hasPerm('staff.manage_staff_records')) tabs.push('staff')
    return tabs
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])
  const [selectedPerson, setSelectedPerson] = useState(null)

  const [pending, setPending] = useState([])
  const [students, setStudents] = useState([])
  const [staff, setStaff] = useState([])

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  // Departments and Forms fetch for VP admissions are now supported
  const [departments, setDepartments] = useState([])
  const [forms, setForms] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDept, setSelectedDept] = useState('all')
  const [selectedForm, setSelectedForm] = useState('all')

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 20
  const canCreateAdmissions = Boolean(hasPerm('students.manage_student_records') || hasPerm('staff.manage_staff_records'))

  // Validate activeTab against available tabs
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.includes(activeTab)) {
      setActiveTab(availableTabs[0])
    }
  }, [availableTabs, activeTab])

  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab && tab !== activeTab && availableTabs.includes(tab)) setActiveTab(tab)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, availableTabs])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, selectedDept, selectedForm, activeTab])

  const getPermissionErrorMessage = (error) => {
    if (error?.status === 403) {
      return 'You do not currently have permission to access this admissions area.'
    }
    return error?.message || 'Failed to load admissions data.'
  }

  const fetchData = useCallback(async (isSilent = false) => {
    if (availableTabs.length === 0 || !availableTabs.includes(activeTab)) {
      setLoading(false)
      setLoadError(null)
      return
    }

    if (!isSilent) setLoading(true)
    setLoadError(null)
    try {
      // Fetch departments and forms in parallel
      const [deptRes, formsRes] = await Promise.all([
        getDepartments(),
        getForms()
      ])
      setDepartments(deptRes?.results || deptRes || [])
      setForms(formsRes?.results || formsRes || [])

      if (activeTab === 'approvals') {
        const res = await getPendingUsers()
        setPending(res?.results || res || [])
      } else if (activeTab === 'students') {
        const res = await getStudents()
        setStudents(res?.results || res || [])
      } else if (activeTab === 'staff') {
        const res = await getStaff()
        setStaff(res?.results || res || [])
      }
    } catch (error) {
      // Keep page usable; show empty state
      setPending([])
      setStudents([])
      setStaff([])
      setLoadError(getPermissionErrorMessage(error))
    } finally {
      if (!isSilent) setLoading(false)
    }
  }, [activeTab, availableTabs])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleApprove = async (userUuid) => {
    try {
      await approveUser(userUuid)
      notify('User approved successfully.', 'success')
      fetchData()
    } catch (e) {
      notify(e.message || 'Failed to approve user.', 'error')
    }
  }

  const activeData = useMemo(() => {
    if (activeTab === 'approvals') return pending
    if (activeTab === 'students') return students
    return staff
  }, [activeTab, pending, students, staff])

  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    const matchesQuery = (person) => {
      if (!q) return true
      const name =
        (person?.name ||
          person?.full_name ||
          person?.user_full_name ||
          `${person?.user_first_name || ''} ${person?.user_last_name || ''}`.trim() ||
          '') + ''
      const admissionNumber = person?.admission_number || person?.student__admission_number || ''
      const email = person?.user_email || person?.email || ''
      return name.toLowerCase().includes(q) || String(admissionNumber).toLowerCase().includes(q) || String(email).toLowerCase().includes(q)
    }

    const matchesDept = (person) => {
      if (!selectedDept || selectedDept === 'all') return true
      return String(person?.department) === String(selectedDept)
    }

    const matchesForm = (person) => {
      if (!selectedForm || selectedForm === 'all') return true
      if (activeTab === 'students' && String(person?.form) !== String(selectedForm)) {
        return false
      }
      if (activeTab === 'staff') {
        const assignedIds = person?.assigned_forms || []
        if (!assignedIds.map(String).includes(String(selectedForm))) {
          return false
        }
      }
      return true
    }

    return activeData.filter((p) => matchesQuery(p) && matchesDept(p) && matchesForm(p))
  }, [activeData, activeTab, searchQuery, selectedDept, selectedForm])

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredData.slice(start, start + itemsPerPage)
  }, [filteredData, currentPage])

  const approvalCount = useMemo(() => pending?.length || 0, [pending])
  const studentCount = useMemo(() => students?.length || 0, [students])
  const staffCount = useMemo(() => staff?.length || 0, [staff])

  const tabButton = (key, label, count) => (
    <button
      type="button"
      className={`vp-tab-btn ${activeTab === key ? 'active' : ''}`}
      onClick={() => {
        setActiveTab(key)
        setSelectedDept('all')
        setSelectedForm('all')
      }}
    >
      {label}
      {typeof count === 'number' && <span className="vp-tab-count">{count}</span>}
    </button>
  )

  const getStaffStatusLabel = (person) => {
    const status = person?.status
    const labels = {
      ACTIVE: 'Active Duty',
      ON_LEAVE: 'Study Leave',
      SABBATICAL: 'Sabbatical',
      RESIGNED: 'Resigned'
    }
    return person?.status_display || labels[status] || (person?.is_active ? 'Active' : 'Pending')
  }

  const getStaffStatusClass = (person) => {
    if (!person?.status) return person?.is_active ? 'active' : 'inactive'
    return person.status.toLowerCase()
  }

  return (
    <div className="vp-page-wrap">
      <div className="vp-page-header">
        <div>
          <h1 className="vp-page-title">Admissions Hub</h1>
          <p className="vp-page-subtitle">Delegated oversight for student & staff admissions workflow.</p>
        </div>
        <div className="vp-page-actions">
          {canCreateAdmissions && (
            <PremiumButton
              variant="primary"
              fullWidth={false}
              onClick={() => setIsModalOpen(true)}
            >
              <UserPlus size={16} className="u-mr-2" /> New Admission
            </PremiumButton>
          )}
        </div>
      </div>

      <GlassCard>
        {availableTabs.length === 0 ? (
          <div className="u-py-12 u-text-center">
            <ShieldAlert className="u-w-8 u-h-8 u-text-text-muted u-mx-auto u-mb-3" />
            <p className="u-text-sm u-text-text-muted u-mb-2">No permissions assigned</p>
            <p className="u-text-xs u-text-text-muted">The Headmaster has not granted you access to any admissions features. Contact your administrator.</p>
          </div>
        ) : (
          <>
            <div className="vp-tabs-row">
              {availableTabs.includes('approvals') && tabButton('approvals', 'Pending approvals', approvalCount)}
              {availableTabs.includes('students') && tabButton('students', 'Students', studentCount)}
              {availableTabs.includes('staff') && tabButton('staff', 'Staffs', staffCount)}
            </div>

        <div className="vp-filter-grid">
          <div className="vp-filter-item">
            <Search size={16} />
            <input
              className="vp-filter-input"
              placeholder="Search by name, admission number, email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="vp-filter-item">
            <Filter size={16} />
            <select className="vp-filter-select" value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)}>
              <option value="all">All Departments</option>
              {departments.map(d => (
                <option key={d.id} value={d.id}>{d.name || d.get_name_display}</option>
              ))}
            </select>
          </div>

          <div className="vp-filter-item">
            <BookOpen size={16} />
            <select className="vp-filter-select" value={selectedForm} onChange={(e) => setSelectedForm(e.target.value)}>
              <option value="all">All Forms</option>
              {forms.map(f => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="vp-loader-wrap">
            <GenesisLoader />
          </div>
        ) : loadError ? (
          <div className="vp-error-state">
            <ShieldAlert size={28} />
            <p>{loadError}</p>
            <PremiumButton variant="secondary" size="sm" fullWidth={false} onClick={fetchData}>
              <RefreshCw size={14} className="u-mr-2" /> Retry
            </PremiumButton>
          </div>
        ) : activeTab === 'approvals' ? (
            <div className="approvals-list">
              {paginatedData.length === 0 ? (
                <p className="u-text-center u-text-text-muted u-py-8">No pending approvals match your filters.</p>
              ) : (
                paginatedData.map(user => (
                  <div key={user.uuid || user.id} className="approval-card">
                    <div className="u-flex-1">
                      <div className="approval-user-info">
                        <div className="user-avatar-placeholder">
                          {user.first_name?.[0]}
                        </div>
                        <div>
                          <h4 className="u-font-semibold u-text-white">{user.first_name} {user.last_name}</h4>
                          <p className="u-text-xs u-text-text-muted">{user.email} • Requested Role: <span className="role-badge">{user.role}</span></p>
                        </div>
                      </div>

                      {user.role === 'TEACHER' && (
                        <div className="approval-restrictions">
                          <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                            <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Governance Lockdown:
                          </p>
                          <ul className="restrictions-list">
                            <li>Cannot login to the portal or access assigned classes.</li>
                            <li>Restricted from recording attendance or academic marks.</li>
                            <li>No access to institutional reports or student rosters.</li>
                            <li>Cannot communicate with parents or students via the system.</li>
                            <li>Profile remains invisible in the institutional directory.</li>
                          </ul>
                        </div>
                      )}

                      {user.role === 'STUDENT' && (
                        <div className="approval-restrictions">
                          <p className="u-text-xs u-text-accent-gold u-mt-2 u-flex u-items-center u-font-bold">
                            <ShieldAlert className="u-w-3 u-h-3 u-mr-1" /> Enrollment Pending:
                          </p>
                          <ul className="restrictions-list">
                            <li>Portal access is disabled for this student.</li>
                            <li>Cannot view report cards or academic results.</li>
                            <li>Restricted from viewing financial ledger or paying fees.</li>
                            <li>Invisible to teachers in class lists and attendance registers.</li>
                            <li>Institutional identity remains 'Pending' in the registry.</li>
                          </ul>
                        </div>
                      )}
                    </div>

                    <PremiumButton onClick={() => handleApprove(user.uuid)} variant="glass" size="sm">
                      <CheckCircle2 className="icon-sm u-mr-2" /> Approve Access
                    </PremiumButton>
                  </div>
                ))
              )}
            </div>
        ) : (
          <>
            <div className="vp-table-scroll">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>Employee/Student ID</th>
                    <th>Name</th>
                    <th>
                      <div className="u-flex u-items-center u-gap-1">
                        <Building2 className="u-w-3-5 u-h-3-5" /> Dept
                      </div>
                    </th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedData.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="u-text-center u-py-8 u-text-text-muted">
                        No results found.
                      </td>
                    </tr>
                  ) : (
                    paginatedData.map((p) => (
                      <tr
                        key={p.id || p.uuid || p.user_uuid}
                        onClick={() => setSelectedPerson(p)}
                      >
                        <td className="id-cell">
                          {p.employee_id || p.admission_number || p.user_employee_id || '—'}
                        </td>
                        <td className="name-cell">
                          <p className="u-text-white u-font-medium">
                            {p.user_first_name || p.first_name ? `${p.user_first_name || p.first_name} ${p.user_last_name || p.last_name}` : p.name || p.full_name || '—'}
                          </p>
                          <p className="subtext">{p.user_email || p.email || ''}</p>
                        </td>
                        <td className="u-text-text-secondary">{p.department_name || p.department || '—'}</td>
                        <td className="u-text-text-secondary">
                          <span className={`status-indicator ${activeTab === 'staff' ? getStaffStatusClass(p) : (p.is_active ? 'active' : 'inactive')}`}>
                            {activeTab === 'staff' ? getStaffStatusLabel(p) : (p.is_active ? 'Active' : 'Pending')}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={filteredData.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
            />
          </>
        )}
        </>
        )}
      </GlassCard>

      <PersonDetailDrawer
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        role={activeTab === 'staff' ? 'STAFF' : 'STUDENT'}
        onUpdateSuccess={() => {
          setSelectedPerson(null)
          fetchData(true)
        }}
        isVP={true}
      />

      {isModalOpen && (
        <RegistrationModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => {
            setIsModalOpen(false)
            fetchData()
          }}
          initialRole={activeTab === 'staff' ? 'STAFF' : 'STUDENT'}
          isVP={true}
        />
      )}
    </div>
  )
}
