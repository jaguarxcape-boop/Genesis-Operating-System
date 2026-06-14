import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Save, AlertCircle, ChevronDown } from 'lucide-react'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import GenesisLoader from '../../components/Common/GenesisLoader'
import { listRoles } from '../../api/admin/people'
import { updateRole } from '../../api/admin/roles'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { useTitle } from '../../hooks/useTitle'
import './AdminPermissions.css'

export default function AdminPermissions() {
  useTitle('Permissions')
  const { notify } = usePremiumNotification()
  const [allRoles, setAllRoles] = useState([])
  const [selectedRole, setSelectedRole] = useState(null)
  const [selectedPermissions, setSelectedPermissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadRoles = async () => {
      setLoading(true)
      try {
        const res = await listRoles('page_size=100')
        const roles = res?.results || res || []
        setAllRoles(roles)
        
        if (roles.length > 0) {
          setSelectedRole(roles[0])
          setSelectedPermissions(roles[0].permissions || [])
        }
      } catch (error) {
        notify(error.message || 'Failed to load roles.', 'error')
      } finally {
        setLoading(false)
      }
    }

    loadRoles()
  }, [notify])

  const enabledCount = useMemo(() => {
    return selectedPermissions?.length || 0
  }, [selectedPermissions])

  const handleRoleChange = (roleId) => {
    const role = allRoles.find(r => r.id === roleId)
    if (role) {
      setSelectedRole(role)
      setSelectedPermissions(role.permissions || [])
    }
  }

  const togglePermission = (permissionId) => {
    setSelectedPermissions((current) => {
      if (current.includes(permissionId)) {
        return current.filter((id) => id !== permissionId)
      } else {
        return [...current, permissionId]
      }
    })
  }

  const handleSave = async () => {
    if (!selectedRole) return
    setSaving(true)
    try {
      await updateRole(selectedRole.id, { permissions: selectedPermissions })
      notify('Role permissions updated successfully.', 'success')
    } catch (error) {
      notify(error.message || 'Failed to save role permissions.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="container-premium admin-permissions-page">
      <div className="admin-header">
        <div>
          <h1 className="admin-title u-text-white">Permissions</h1>
          <p className="admin-subtitle">Manage role permissions and capabilities. Select a role below to assign permissions.</p>
        </div>
        <div className="permissions-summary-pill">
          <ShieldCheck size={16} />
          <span>{enabledCount} permissions assigned</span>
        </div>
      </div>

      {loading ? (
        <div className="permissions-loader">
          <GenesisLoader />
        </div>
      ) : allRoles.length === 0 ? (
        <GlassCard className="permissions-matrix-panel" hover={false}>
          <div className="permissions-empty permissions-empty-main">
            <AlertCircle size={22} />
            <span>No roles found. Create a role first in the Role Definitions section.</span>
          </div>
        </GlassCard>
      ) : (
        <div className="permissions-layout">
          <GlassCard className="permissions-matrix-panel" hover={false}>
            <div className="permissions-role-selector">
              <label className="u-text-sm u-font-bold u-opacity-80">Select Role</label>
              <select
                className="premium-input-sm"
                value={selectedRole?.id || ''}
                onChange={(e) => handleRoleChange(Number(e.target.value))}
              >
                {allRoles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="permissions-selected-header">
              <div>
                <h2>{selectedRole?.name || 'Select Role'}</h2>
                <p>{selectedRole?.description || 'Administrative role'}</p>
              </div>
              <PremiumButton
                variant="primary"
                fullWidth={false}
                onClick={handleSave}
                disabled={!selectedRole}
                loading={saving}
              >
                <Save size={16} className="u-mr-2" /> Save Permissions
              </PremiumButton>
            </div>

            <div className="permissions-groups">
              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>📚 Academic Permissions</h3>
                  <p>Manage academic year, terms, subjects, and forms</p>
                </div>
                <div className="permissions-toggle-list">
                  <label className="permissions-toggle-row">
                    <span>View Academic Records</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Academic Years</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Terms</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Subjects</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                </div>
              </section>

              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>👥 People & Accounts</h3>
                  <p>Manage users, staff, and student accounts</p>
                </div>
                <div className="permissions-toggle-list">
                  <label className="permissions-toggle-row">
                    <span>Manage Users</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Approve Accounts</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Staff</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Students</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                </div>
              </section>

              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>💰 Finance & Billing</h3>
                  <p>Manage financial operations and transactions</p>
                </div>
                <div className="permissions-toggle-list">
                  <label className="permissions-toggle-row">
                    <span>View Finance Reports</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Fees</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Process Transactions</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Generate Reports</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                </div>
              </section>

              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>📊 Grading & Assessments</h3>
                  <p>Manage exams, grading, and student assessments</p>
                </div>
                <div className="permissions-toggle-list">
                  <label className="permissions-toggle-row">
                    <span>Enter Grades</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Create Exams</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>View Report Cards</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Mock Exams</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                </div>
              </section>

              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>⚙️ System Management</h3>
                  <p>System-level configurations and administrative tasks</p>
                </div>
                <div className="permissions-toggle-list">
                  <label className="permissions-toggle-row">
                    <span>Configure Settings</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>View Audit Logs</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>Manage Roles</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                  <label className="permissions-toggle-row">
                    <span>System Backup</span>
                    <input type="checkbox" disabled readOnly />
                  </label>
                </div>
              </section>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}
