import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Save, AlertCircle, ChevronDown, ChevronRight, CheckSquare, Square, FoldVertical, UnfoldVertical } from 'lucide-react'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import GenesisLoader from '../../components/Common/GenesisLoader'
import { listRoles } from '../../api/admin/people'
import { updateRole, listRolePermissions } from '../../api/admin/roles'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { useTitle } from '../../hooks/useTitle'
import './AdminPermissions.css'

const formatPermissionName = (name) => {
  let cleanName = name.replace(/^Can /i, '');
  cleanName = cleanName.replace(/^add /i, 'Create ');
  cleanName = cleanName.replace(/^change /i, 'Edit ');
  cleanName = cleanName.replace(/^delete /i, 'Delete ');
  cleanName = cleanName.replace(/^view /i, 'View ');
  
  return cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
};

const APP_CATEGORY_MAP = {
  'accounts': 'Administration & Access',
  'portal': 'System Settings',
  'students': 'Student Management',
  'staff': 'Staff & HR',
  'finance': 'Financial Management',
  'academics': 'Academics & Curriculum',
  'attendance': 'Attendance Tracking',
  'marketing': 'Marketing & Admissions',
  'exams': 'Examinations'
};

const getGroupName = (appLabel) => {
  return APP_CATEGORY_MAP[appLabel] || appLabel.charAt(0).toUpperCase() + appLabel.slice(1);
};

export default function AdminPermissions() {
  useTitle('Permissions')
  const { notify } = usePremiumNotification()
  const [allRoles, setAllRoles] = useState([])
  const [availablePermissions, setAvailablePermissions] = useState([])
  const [selectedRole, setSelectedRole] = useState(null)
  const [selectedPermissions, setSelectedPermissions] = useState([])
  const [collapsedGroups, setCollapsedGroups] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      try {
        const [rolesRes, permsRes] = await Promise.all([
          listRoles('page_size=100'),
          listRolePermissions()
        ])
        const roles = rolesRes?.results || rolesRes || []
        setAllRoles(roles)
        setAvailablePermissions(permsRes || [])
        
        if (roles.length > 0) {
          setSelectedRole(roles[0])
          setSelectedPermissions((roles[0].permissions || []).map(p => typeof p === 'number' ? p : p.id))
        }
      } catch (error) {
        notify(error.message || 'Failed to load data.', 'error')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [notify])

  const permissionGroups = useMemo(() => {
    return availablePermissions.reduce((acc, permission) => {
      const group = getGroupName(permission.content_type);
      acc[group] = acc[group] || [];
      acc[group].push({
        ...permission,
        displayName: formatPermissionName(permission.name)
      });
      return acc;
    }, {});
  }, [availablePermissions]);

  const enabledCount = useMemo(() => {
    return selectedPermissions?.length || 0
  }, [selectedPermissions])

  const handleRoleChange = (roleId) => {
    const role = allRoles.find(r => r.id === roleId)
    if (role) {
      setSelectedRole(role)
      setSelectedPermissions((role.permissions || []).map(p => typeof p === 'number' ? p : p.id))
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

  const toggleGroup = (group) => {
    setCollapsedGroups(prev => ({ ...prev, [group]: !prev[group] }))
  }

  const toggleGroupPermissions = (group, groupPerms, e) => {
    e.stopPropagation()
    const groupIds = groupPerms.map(p => p.id)
    const isFullySelected = groupIds.every(id => selectedPermissions.includes(id))
    
    if (isFullySelected) {
      setSelectedPermissions(prev => prev.filter(id => !groupIds.includes(id)))
    } else {
      const toAdd = groupIds.filter(id => !selectedPermissions.includes(id))
      setSelectedPermissions(prev => [...prev, ...toAdd])
    }
  }

  const allPermissionIds = availablePermissions.map(p => p.id)
  const isAllSelected = selectedPermissions.length === allPermissionIds.length && allPermissionIds.length > 0
  
  const toggleAllPermissions = () => {
    if (isAllSelected) {
      setSelectedPermissions([])
    } else {
      setSelectedPermissions(allPermissionIds)
    }
  }

  const allCollapsed = Object.keys(permissionGroups).length > 0 && Object.keys(permissionGroups).every(g => collapsedGroups[g])

  const toggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedGroups({})
    } else {
      const all = {}
      Object.keys(permissionGroups).forEach(g => {
        all[g] = true
      })
      setCollapsedGroups(all)
    }
  }

  const handleSave = async () => {
    if (!selectedRole) return
    setSaving(true)
    try {
      await updateRole(selectedRole.id, { permissions: selectedPermissions })
      
      // Update local state roles
      setAllRoles(prev => prev.map(r => r.id === selectedRole.id ? { ...r, permissions: selectedPermissions } : r))
      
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
              <div className="permissions-actions-row">
                <PremiumButton
                  variant="secondary"
                  fullWidth={false}
                  onClick={toggleAllPermissions}
                  disabled={!selectedRole || allPermissionIds.length === 0}
                >
                  {isAllSelected ? <Square size={16} className="u-mr-2" /> : <CheckSquare size={16} className="u-mr-2" />}
                  {isAllSelected ? 'Deselect All' : 'Select All'}
                </PremiumButton>
                
                <PremiumButton
                  variant="secondary"
                  fullWidth={false}
                  onClick={toggleCollapseAll}
                  disabled={!selectedRole || allPermissionIds.length === 0}
                >
                  {allCollapsed ? <UnfoldVertical size={16} className="u-mr-2" /> : <FoldVertical size={16} className="u-mr-2" />}
                  {allCollapsed ? 'Expand All' : 'Collapse All'}
                </PremiumButton>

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
            </div>

            <div className="permissions-groups">
              {Object.keys(permissionGroups).map(group => {
                const groupPerms = permissionGroups[group];
                const isCollapsed = collapsedGroups[group];
                const groupIds = groupPerms.map(p => p.id);
                const isGroupFullySelected = groupIds.every(id => selectedPermissions.includes(id));

                return (
                  <section key={group} className={`permissions-group ${isCollapsed ? 'collapsed' : ''}`}>
                    <div className="permissions-group-header" onClick={() => toggleGroup(group)}>
                      <div className="permissions-group-title">
                        {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                        <h3>{group}</h3>
                      </div>
                      <button 
                        className="group-select-btn"
                        onClick={(e) => toggleGroupPermissions(group, groupPerms, e)}
                      >
                        {isGroupFullySelected ? 'Deselect Group' : 'Select Group'}
                      </button>
                    </div>
                    
                    {!isCollapsed && (
                      <div className="permissions-toggle-list">
                        {groupPerms.map(permission => (
                          <label key={permission.id} className={`permissions-toggle-row ${selectedPermissions.includes(permission.id) ? 'active' : ''}`}>
                            <div className="permissions-info">
                              <span className="permission-name">{permission.displayName}</span>
                              <span className="permission-code">{permission.content_type}.{permission.codename}</span>
                            </div>
                            <input 
                              type="checkbox" 
                              checked={selectedPermissions.includes(permission.id)}
                              onChange={() => togglePermission(permission.id)}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  )
}
