import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Save, AlertCircle } from 'lucide-react'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import GenesisLoader from '../../components/Common/GenesisLoader'
import { listRoles } from '../../api/admin/people'
import { updateRole } from '../../api/admin/roles'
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

export default function AdminPermissions() {
  useTitle('Permissions')
  const { notify } = usePremiumNotification()
  const [vpRole, setVpRole] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [selectedPermissions, setSelectedPermissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadVpRole = async () => {
      setLoading(true)
      try {
        const res = await listRoles('page_size=100')
        const roles = res?.results || res || []
        const vpRole = roles.find((r) => r.name === 'Vice Principal')
        
        if (!vpRole) {
          notify('Vice Principal role not found. Create it first.', 'warning')
          setVpRole(null)
        } else {
          setVpRole(vpRole)
          setSelectedPermissions(vpRole.permissions || [])
        }
      } catch (error) {
        notify(error.message || 'Failed to load Vice Principal role.', 'error')
      } finally {
        setLoading(false)
      }
    }

    loadVpRole()
  }, [notify])

  const enabledCount = useMemo(() => {
    return selectedPermissions?.length || 0
  }, [selectedPermissions])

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
    if (!vpRole) return
    setSaving(true)
    try {
      await updateRole(vpRole.id, { permissions: selectedPermissions })
      notify('Vice Principal role permissions updated successfully.', 'success')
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
          <p className="admin-subtitle">Manage Vice Principal role permissions. Users assigned this role will have access to these capabilities.</p>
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
      ) : !vpRole ? (
        <GlassCard className="permissions-matrix-panel" hover={false}>
          <div className="permissions-empty permissions-empty-main">
            <AlertCircle size={22} />
            <span>Vice Principal role not found. Create it in the Roles management section first.</span>
          </div>
        </GlassCard>
      ) : (
        <div className="permissions-layout">
          <GlassCard className="permissions-matrix-panel" hover={false}>
            <div className="permissions-selected-header">
              <div>
                <h2>{vpRole.name}</h2>
                <p>{vpRole.description || 'Administrative role for Vice Principals'}</p>
              </div>
              <PremiumButton
                variant="primary"
                fullWidth={false}
                onClick={handleSave}
                disabled={!vpRole}
                loading={saving}
              >
                <Save size={16} className="u-mr-2" /> Save Permissions
              </PremiumButton>
            </div>

            <div className="permissions-groups">
              <section className="permissions-group">
                <div className="permissions-group-header">
                  <h3>Role Permissions</h3>
                  <p>Select Django permissions to assign to this role. These will control access across the system.</p>
                </div>
                <div className="permissions-toggle-list">
                  <p className="u-text-sm u-opacity-70">Coming soon: Permission selection UI. For now, configure permissions in Django admin.</p>
                </div>
              </section>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}
