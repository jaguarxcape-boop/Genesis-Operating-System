import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Users, Save, Loader2, Search, AlertCircle } from 'lucide-react'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import GenesisLoader from '../../components/Common/GenesisLoader'
import { getStaff, getVPPermissions, updateVPPermissions } from '../../api/admin/people'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { useTitle } from '../../hooks/useTitle'
import './AdminPermissions.css'

const PERMISSION_GROUPS = [
  {
    title: 'VP Admissions',
    description: 'These permissions are active now and control the VP Admissions page and API access.',
    keys: [
      ['can_approve_users', 'Approve user accounts'],
      ['can_manage_students', 'Manage student profiles'],
      ['can_manage_staff', 'Manage staff profiles']
    ]
  },
  {
    title: 'Grading Oversight',
    description: 'Show the VP Grading Monitor for tracking teacher grade submissions.',
    keys: [
      ['can_manage_grading', 'View grading monitor']
    ]
  }
]

const getTeacherStatusLabel = (teacher) => {
  const labels = {
    ACTIVE: 'Active Duty',
    ON_LEAVE: 'Study Leave',
    SABBATICAL: 'Sabbatical',
    RESIGNED: 'Resigned'
  }
  return teacher?.status_display || labels[teacher?.status] || 'Status Unknown'
}

export default function AdminPermissions() {
  useTitle('Permissions')
  const { notify } = usePremiumNotification()
  const [staff, setStaff] = useState([])
  const [selectedUuid, setSelectedUuid] = useState('')
  const [permissions, setPermissions] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [loadingStaff, setLoadingStaff] = useState(true)
  const [loadingPermissions, setLoadingPermissions] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadStaff = async () => {
      setLoadingStaff(true)
      try {
        const res = await getStaff()
        const list = res?.results || res || []
        setStaff(list)
        const firstVp = list.find((person) => person.designation === 'VICE_PRINCIPAL')
        if (firstVp) setSelectedUuid(firstVp.uuid)
      } catch (error) {
        notify(error.message || 'Failed to load staff.', 'error')
      } finally {
        setLoadingStaff(false)
      }
    }

    loadStaff()
  }, [notify])

  useEffect(() => {
    if (!selectedUuid) {
      setPermissions(null)
      return
    }

    const loadPermissions = async () => {
      setLoadingPermissions(true)
      try {
        const res = await getVPPermissions(selectedUuid)
        setPermissions(res.vp_permissions || {})
      } catch (error) {
        setPermissions(null)
        notify(error.message || 'Failed to load VP permissions.', 'error')
      } finally {
        setLoadingPermissions(false)
      }
    }

    loadPermissions()
  }, [selectedUuid, notify])

  const vicePrincipals = useMemo(() => {
    return staff.filter((person) => person.designation === 'VICE_PRINCIPAL')
  }, [staff])

  const filteredVicePrincipals = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return vicePrincipals

    return vicePrincipals.filter((person) => {
      const name = `${person.user_first_name || ''} ${person.user_last_name || ''}`.toLowerCase()
      const employeeId = String(person.employee_id || '').toLowerCase()
      const email = String(person.user_email || '').toLowerCase()
      return name.includes(query) || employeeId.includes(query) || email.includes(query)
    })
  }, [searchQuery, vicePrincipals])

  const selectedVp = useMemo(() => {
    return vicePrincipals.find((person) => person.uuid === selectedUuid)
  }, [selectedUuid, vicePrincipals])

  const enabledCount = useMemo(() => {
    if (!permissions) return 0
    return Object.values(permissions).filter(Boolean).length
  }, [permissions])

  const togglePermission = (key) => {
    setPermissions((current) => ({
      ...(current || {}),
      [key]: !current?.[key]
    }))
  }

  const handleSave = async () => {
    if (!selectedUuid || !permissions) return
    setSaving(true)
    try {
      const res = await updateVPPermissions(selectedUuid, permissions)
      setPermissions(res.vp_permissions || permissions)
      notify('VP permissions updated successfully.', 'success')
    } catch (error) {
      notify(error.message || 'Failed to save VP permissions.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="container-premium admin-permissions-page">
      <div className="admin-header">
        <div>
          <h1 className="admin-title u-text-white">Permissions</h1>
          <p className="admin-subtitle">Delegate active Vice Principal admissions access. Additional modules will appear here after they are wired.</p>
        </div>
        <div className="permissions-summary-pill">
          <ShieldCheck size={16} />
          <span>{enabledCount} permissions enabled</span>
        </div>
      </div>

      <div className="permissions-layout">
        <GlassCard className="permissions-vp-panel" hover={false}>
          <div className="permissions-panel-header">
            <div>
              <h2>Vice Principals</h2>
              <p>Select a VP staff record to manage delegated access.</p>
            </div>
          </div>

          <div className="permissions-search">
            <Search size={16} />
            <input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search VP staff..."
            />
          </div>

          {loadingStaff ? (
            <div className="permissions-loader">
              <GenesisLoader />
            </div>
          ) : filteredVicePrincipals.length === 0 ? (
            <div className="permissions-empty">
              <AlertCircle size={18} />
              <span>No Vice Principal staff records found.</span>
            </div>
          ) : (
            <div className="permissions-vp-list">
              {filteredVicePrincipals.map((person) => (
                <button
                  type="button"
                  key={person.uuid}
                  className={`permissions-vp-card ${selectedUuid === person.uuid ? 'active' : ''}`}
                  onClick={() => setSelectedUuid(person.uuid)}
                >
                  <div className="permissions-vp-avatar">
                    {person.user_first_name?.[0] || 'V'}
                  </div>
                  <div className="permissions-vp-meta">
                    <span className="permissions-vp-name">{person.user_first_name} {person.user_last_name}</span>
                    <span className="permissions-vp-sub">{person.employee_id || 'No employee ID'}</span>
                    <span className={`permissions-status-tag ${(person.status || 'unknown').toLowerCase()}`}>
                      {getTeacherStatusLabel(person)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard className="permissions-matrix-panel" hover={false}>
          {!selectedVp ? (
            <div className="permissions-empty permissions-empty-main">
              <Users size={22} />
              <span>Select a Vice Principal to manage permissions.</span>
            </div>
          ) : (
            <>
              <div className="permissions-selected-header">
                <div>
                  <h2>{selectedVp.user_first_name} {selectedVp.user_last_name}</h2>
                  <p>{selectedVp.user_email || selectedVp.employee_id || 'Vice Principal'}</p>
                </div>
                <PremiumButton
                  variant="primary"
                  fullWidth={false}
                  onClick={handleSave}
                  disabled={!permissions || loadingPermissions}
                  loading={saving}
                >
                  <Save size={16} className="u-mr-2" /> Save Permissions
                </PremiumButton>
              </div>

              {loadingPermissions ? (
                <div className="permissions-loading-row">
                  <Loader2 size={18} className="u-animate-spin" />
                  <span>Loading permissions...</span>
                </div>
              ) : (
                <div className="permissions-groups">
                  {PERMISSION_GROUPS.map((group) => (
                    <section key={group.title} className="permissions-group">
                      <div className="permissions-group-header">
                        <h3>{group.title}</h3>
                        <p>{group.description}</p>
                      </div>
                      <div className="permissions-toggle-list">
                        {group.keys.map(([key, label]) => (
                          <label key={key} className="permissions-toggle-row">
                            <span>{label}</span>
                            <input
                              type="checkbox"
                              checked={Boolean(permissions?.[key])}
                              onChange={() => togglePermission(key)}
                            />
                          </label>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </GlassCard>
      </div>
    </div>
  )
}
