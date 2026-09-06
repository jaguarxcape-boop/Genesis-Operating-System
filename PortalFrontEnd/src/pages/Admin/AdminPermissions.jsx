import React, { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Save, AlertCircle, ChevronDown, ChevronRight, CheckSquare, Square, FoldVertical, UnfoldVertical, Calendar, BookOpen, Clock, Settings, Users, UserCheck, CheckCircle2, DollarSign, CreditCard, FileText, PieChart, Building2, BarChart3, AlertTriangle } from 'lucide-react'
import GlassCard from '../../components/Common/GlassCard'
import PremiumButton from '../../components/Common/PremiumButton'
import GenesisLoader from '../../components/Common/GenesisLoader'
import { listRoles } from '../../api/admin/people'
import { updateRole, listRolePermissions } from '../../api/admin/roles'
import { usePremiumNotification } from '../../context/PremiumNotificationProvider'
import { useTitle } from '../../hooks/useTitle'
import './AdminPermissions.css'

const permissionMeta = {
  'academics.manage_academics': { icon: BookOpen, desc: 'Manage academic calendar, years, terms, departments, forms, and subjects' },
  'academics.manage_academic_calendar': { icon: Calendar, desc: 'Create, modify, and lock school years and terms' },
  'academics.manage_curriculum': { icon: BookOpen, desc: 'Manage school forms, departments, and subjects' },
  'academics.manage_timetables': { icon: Clock, desc: 'Create and modify class timetables and teacher assignments' },
  'academics.manage_grades': { icon: CheckCircle2, desc: 'Can manage and monitor student grades and grading sheets' },
  'accounts.manage_school_settings': { icon: Settings, desc: 'Modify core school profile and system configurations' },
  'accounts.manage_users_roles': { icon: Users, desc: 'Assign roles, onboard staff, and manage user access permissions' },
  'students.manage_student_records': { icon: Users, desc: 'Manage student admissions, profiles, and form enrollments' },
  'students.manage_student_discipline': { icon: ShieldCheck, desc: 'Manage student conduct, disciplinary logs, and dispute settlements' },
  'staff.manage_staff_records': { icon: Users, desc: 'Manage staff directory and employee profiles' },
  'attendance.manage_attendance': { icon: UserCheck, desc: 'Manage and modify student attendance registers and overrides' },
  'exams.manage_mock_exams': { icon: BookOpen, desc: 'Manage mock examination cycles and target form setups' },
  
  // Finance Permissions
  'finance.view_dashboard': { icon: DollarSign, desc: 'View high-level financial KPIs and shortcuts' },
  'finance.manage_billing': { icon: BookOpen, desc: 'Manage Fee Categories, Structures, and Student Charges' },
  'finance.manage_collections': { icon: CreditCard, desc: 'Manage Collections (Collect Fees, Reversals, Cashier Sessions)' },
  'finance.view_student_accounts': { icon: Users, desc: 'View Student Financial Records and Ledgers' },
  'finance.manage_student_accounts': { icon: Settings, desc: 'Manage Student Financial Records (Adjustments, Waivers)' },
  'finance.view_expenses': { icon: PieChart, desc: 'View Expenses' },
  'finance.manage_expenses': { icon: FileText, desc: 'Manage Expenses' },
  'finance.approve_expenses': { icon: CheckCircle2, desc: 'Approve pending Expenses' },
  'finance.view_cashbook': { icon: Clock, desc: 'View Cashbook' },
  'finance.manage_cashbook': { icon: DollarSign, desc: 'Manage Cashbook and Cashier Sessions' },
  'finance.manage_bank_accounts': { icon: Building2, desc: 'Manage Bank Accounts' },
  'finance.view_reports': { icon: BarChart3, desc: 'Generate collections, debtor, and cashier performance reports' },
  'finance.export_reports': { icon: FileText, desc: 'Export Finance Reports' },
  'finance.manage_finance_settings': { icon: Settings, desc: 'Manage Finance Settings' },
  'finance.view_audit_logs': { icon: ShieldCheck, desc: 'View Finance Audit Logs' },
  'finance.manage_disputes': { icon: AlertTriangle, desc: 'Manage Dispute Settlements' },
  'default': { icon: ShieldCheck, desc: 'Administrative system permission' }
};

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
          const availableSet = new Set((permsRes || []).map(p => p.id))
          setSelectedPermissions(
            (roles[0].permissions || []).map(p => typeof p === 'number' ? p : p.id).filter(id => availableSet.has(id))
          )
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
    return availablePermissions
      .filter((permission) => permission.content_type !== 'attendance')
      .reduce((acc, permission) => {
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
      const availableSet = new Set((availablePermissions || []).map(p => p.id))
      setSelectedPermissions(
        (role.permissions || []).map(p => typeof p === 'number' ? p : p.id).filter(id => availableSet.has(id))
      )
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
                      <div 
                        className={`modern-toggle group-master-toggle ${isGroupFullySelected ? 'active' : ''}`}
                        onClick={(e) => toggleGroupPermissions(group, groupPerms, e)}
                        title={isGroupFullySelected ? 'Deselect Group' : 'Select Group'}
                      >
                        <div className="toggle-thumb" />
                      </div>
                    </div>
                    
                    {!isCollapsed && (
                      <div className="permissions-toggle-list">
                        {groupPerms.map(permission => {
                          const metaCode = `${permission.content_type}.${permission.codename}`;
                          const meta = permissionMeta[metaCode] || permissionMeta.default;
                          const IconComponent = meta.icon;
                          const isActive = selectedPermissions.includes(permission.id);

                          return (
                            <div 
                              key={permission.id} 
                              className={`glass-permission-pill ${isActive ? 'active' : ''}`}
                              onClick={() => togglePermission(permission.id)}
                            >
                              <div className="pill-icon-wrapper">
                                <IconComponent size={20} className="pill-icon" />
                              </div>
                              <div className="pill-content">
                                <span className="pill-title">{permission.displayName}</span>
                                <span className="pill-desc">{meta.desc}</span>
                              </div>
                              <div className={`modern-toggle ${isActive ? 'active' : ''}`}>
                                <div className="toggle-thumb" />
                              </div>
                            </div>
                          );
                        })}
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
