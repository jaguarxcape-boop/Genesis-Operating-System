import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { UserPlus, CheckCircle2, Search, ShieldAlert, RefreshCw } from 'lucide-react'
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

import './AdmissionsManagement.css'

export default function AdmissionsManagement() {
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
    if (hasPerm('students.manage_student_records') || isSuperOrAdmin) {
      tabs.push({ id: 'approvals', label: 'Pending Approvals' })
      tabs.push({ id: 'students', label: 'Registered Students' })
    }
    if (hasPerm('staff.manage_staff_records') || isSuperOrAdmin) {
      tabs.push({ id: 'staff', label: 'Staff Roster' })
    }
    return tabs
  }, [permissions, isSuperOrAdmin])

  // If activeTab is not available, switch to first available
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some(t => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id)
    }
  }, [availableTabs, activeTab])

  // Data States
  const [pendingUsers, setPendingUsers] = useState([])
  const [students, setStudents] = useState([])
  const [staff, setStaff] = useState([])
  const [departments, setDepartments] = useState([])
  const [forms, setForms] = useState([])

  // UI / Filter States
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [deptFilter, setDeptFilter] = useState('ALL')
  const [formFilter, setFormFilter] = useState('ALL')
  const [roleFilter, setRoleFilter] = useState('ALL')
  
  // Modal / Drawer States
  const [regModalOpen, setRegModalOpen] = useState(false)
  const [regInitialRole, setRegInitialRole] = useState('STUDENT')
  const [selectedPerson, setSelectedPerson] = useState(null)
  const [selectedPersonType, setSelectedPersonType] = useState('STUDENT')

  // Pagination States
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 10

  const toList = (res) => {
    if (Array.isArray(res)) return res
    if (Array.isArray(res?.results)) return res.results
    return []
  }

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const [deptData, formData] = await Promise.all([
        getDepartments().catch(() => []),
        getForms().catch(() => [])
      ])
      setDepartments(toList(deptData))
      setForms(toList(formData))

      if (activeTab === 'approvals') {
        const pending = await getPendingUsers().catch(() => [])
        setPendingUsers(toList(pending))
      } else if (activeTab === 'students') {
        const studRes = await getStudents().catch(() => [])
        setStudents(toList(studRes))
      } else if (activeTab === 'staff') {
        const staffRes = await getStaff().catch(() => [])
        setStaff(toList(staffRes))
      }
    } catch (err) {
      notify(err.message || 'Failed to load admissions data', 'error')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [activeTab, notify])

  useEffect(() => {
    loadData()
    setCurrentPage(1)
  }, [loadData])

  const handleApprove = async (id, role) => {
    try {
      await approveUser(id)
      notify(`User successfully approved as active ${role}`, 'success')
      loadData(true)
    } catch (err) {
      notify(err.message || 'Approval failed', 'error')
    }
  }

  const handleOpenRegistration = (role) => {
    setRegInitialRole(role)
    setRegModalOpen(true)
  }

  // Filter Logic
  const filteredData = useMemo(() => {
    let list = []
    if (activeTab === 'approvals') list = pendingUsers
    else if (activeTab === 'students') list = students
    else if (activeTab === 'staff') list = staff

    if (!Array.isArray(list)) return []

    return list.filter(item => {
      const q = searchQuery.toLowerCase().trim()
      const name = `${item.first_name || item.user_first_name || ''} ${item.last_name || item.user_last_name || ''}`.toLowerCase()
      const email = (item.email || item.user_email || '').toLowerCase()
      const idStr = (item.admission_number || item.employee_id || item.username || '').toLowerCase()
      
      const matchesSearch = !q || name.includes(q) || email.includes(q) || idStr.includes(q)
      const matchesRole = roleFilter === 'ALL' || item.role === roleFilter
      const matchesForm = formFilter === 'ALL' || item.current_form === formFilter || String(item.form) === formFilter
      const matchesDept = deptFilter === 'ALL' || item.department_name === deptFilter || String(item.department) === deptFilter

      return matchesSearch && matchesRole && matchesForm && matchesDept
    })
  }, [activeTab, pendingUsers, students, staff, searchQuery, roleFilter, formFilter, deptFilter])

  // Paginated Data
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredData.slice(start, start + itemsPerPage)
  }, [filteredData, currentPage])

  const totalPages = Math.ceil(filteredData.length / itemsPerPage)

  return (
    <div className="vp-admissions-container fade-in">
      <header className="vp-admissions-header">
        <div className="header-left">
          <h1>Student & Staff Admissions Hub</h1>
          <p className="subtitle">Manage enrollment pipelines, approve account requests, and register personnel.</p>
        </div>

        <div className="header-actions">
          <button className={`refresh-btn ${refreshing ? 'spinning' : ''}`} onClick={() => loadData(true)}>
            <RefreshCw size={16} /> Refresh
          </button>

          {(hasPerm('students.manage_student_records') || isSuperOrAdmin) && (
            <PremiumButton variant="primary" icon={UserPlus} onClick={() => handleOpenRegistration('STUDENT')}>
              Admit Student
            </PremiumButton>
          )}

          {(hasPerm('staff.manage_staff_records') || isSuperOrAdmin) && (
            <PremiumButton variant="secondary" icon={UserPlus} onClick={() => handleOpenRegistration('STAFF')}>
              Onboard Staff
            </PremiumButton>
          )}
        </div>
      </header>

      {/* Tabs */}
      <div className="admissions-tabs">
        {availableTabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.id === 'approvals' && (Array.isArray(pendingUsers) ? pendingUsers.length : 0) > 0 && (
              <span className="count-badge">{pendingUsers.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Toolbar / Filters */}
      <div className="admissions-toolbar">
        <div className="search-field">
          <Search size={16} className="icon" />
          <input
            type="text"
            placeholder="Search by name, ID, or email..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
          />
        </div>

        <div className="filters-group">
          {activeTab === 'approvals' && (
            <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option value="ALL">All Roles</option>
              <option value="STUDENT">Students</option>
              <option value="STAFF">Staff</option>
            </select>
          )}

          {activeTab === 'students' && (
            <select value={formFilter} onChange={(e) => setFormFilter(e.target.value)}>
              <option value="ALL">All Forms/Classes</option>
              {Array.isArray(forms) && forms.map(f => <option key={f.id} value={f.name}>{f.name}</option>)}
            </select>
          )}

          {activeTab === 'staff' && (
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="ALL">All Departments</option>
              {Array.isArray(departments) && departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <GenesisLoader message="Loading admissions records..." />
      ) : filteredData.length === 0 ? (
        <GlassCard className="empty-card">
          <ShieldAlert size={48} className="icon" />
          <h3>No Records Found</h3>
          <p>No matching personnel found in this view.</p>
        </GlassCard>
      ) : (
        <>
          <div className="admissions-table-card">
            <table className="admissions-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Identifier</th>
                  <th>Role / Designation</th>
                  <th>Form / Dept</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.map(item => {
                  const fullName = `${item.first_name || item.user_first_name || ''} ${item.last_name || item.user_last_name || ''}`.trim() || item.username
                  const identifier = item.admission_number || item.employee_id || item.username
                  const role = item.role || (activeTab === 'students' ? 'STUDENT' : 'STAFF')
                  const subLabel = item.current_form || item.department_name || 'N/A'

                  return (
                    <tr key={item.id}>
                      <td className="font-bold">{fullName}</td>
                      <td><code>{identifier}</code></td>
                      <td><span className="role-tag">{role}</span></td>
                      <td>{subLabel}</td>
                      <td>
                        <span className={`status-pill ${item.is_active ? 'active' : 'pending'}`}>
                          {item.is_active ? 'Active' : 'Pending Approval'}
                        </span>
                      </td>
                      <td>
                        {activeTab === 'approvals' ? (
                          <button className="btn-approve" onClick={() => handleApprove(item.id, role)}>
                            <CheckCircle2 size={14} /> Approve
                          </button>
                        ) : (
                          <button
                            className="btn-view"
                            onClick={() => {
                              setSelectedPerson(item)
                              setSelectedPersonType(activeTab === 'students' ? 'STUDENT' : 'STAFF')
                            }}
                          >
                            View Detail
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(p) => setCurrentPage(p)}
            />
          )}
        </>
      )}

      {/* Registration Modal */}
      {regModalOpen && (
        <RegistrationModal
          isOpen={regModalOpen}
          onClose={() => setRegModalOpen(false)}
          onSuccess={() => loadData(true)}
          isVP={true}
          initialRole={regInitialRole}
        />
      )}

      {/* Detail Drawer */}
      {selectedPerson && (
        <PersonDetailDrawer
          isOpen={Boolean(selectedPerson)}
          onClose={() => setSelectedPerson(null)}
          person={selectedPerson}
          type={selectedPersonType}
        />
      )}
    </div>
  )
}
