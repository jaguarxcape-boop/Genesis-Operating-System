import { useEffect, useMemo, useState } from 'react';
import PremiumModal from '../Common/PremiumModal';
import PremiumButton from '../Common/PremiumButton';
import { listRolePermissions, createRole, updateRole } from '../../api/admin/roles';
import { ChevronDown, ChevronRight, CheckSquare, Square, Lock } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import './RoleForm.css';

const slugify = (value) => value
  .toString()
  .trim()
  .toLowerCase()
  .replace(/\s+/g, '-')
  .replace(/[^a-z0-9-]/g, '')
  .replace(/--+/g, '-')
  .replace(/^-+|-+$/g, '');

export default function RoleForm({ role, isOpen, onClose }) {
  const { hasPermission, user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN' || user?.is_superuser;
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [permissions, setPermissions] = useState([]);
  const [availablePermissions, setAvailablePermissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState({});

  useEffect(() => {
    if (!isOpen) return;

    setName(role?.name || '');
    setSlug(role?.slug || '');
    setDescription(role?.description || '');
    setPermissions((role?.permissions || []).map((perm) => typeof perm === 'number' ? perm : perm.id));
    setError('');
    setCollapsedGroups({});

    const loadPermissions = async () => {
      try {
        const data = await listRolePermissions();
        setAvailablePermissions(data || []);
      } catch (e) {
        setError('Failed to load permission options.');
      }
    };

    loadPermissions();
  }, [isOpen, role]);

  useEffect(() => {
    if (!slug && name) {
      setSlug(slugify(name));
    }
  }, [name]);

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

  const permissionGroups = useMemo(() => {
    return availablePermissions
      .filter((permission) => permission.content_type !== 'attendance')
      .reduce((acc, permission) => {
      // Group by the broader app category instead of fine-grained models
      const group = getGroupName(permission.content_type);
      acc[group] = acc[group] || [];
      acc[group].push({
        ...permission,
        displayName: formatPermissionName(permission.name)
      });
      return acc;
    }, {});
  }, [availablePermissions]);

  const togglePermission = (permissionId) => {
    setPermissions((current) => {
      if (current.includes(permissionId)) {
        return current.filter((id) => id !== permissionId);
      }
      return [...current, permissionId];
    });
  };

  const toggleGroup = (group) => {
    setCollapsedGroups(prev => ({ ...prev, [group]: !prev[group] }));
  };

  const isPermissionAssignable = (p) => {
    if (p.is_locked) return false;
    if (isAdmin) return true;
    return hasPermission(`${p.content_type}.${p.codename}`);
  };

  const toggleGroupPermissions = (group, groupPerms, e) => {
    e.stopPropagation();
    const assignablePerms = groupPerms.filter(isPermissionAssignable);
    const groupIds = assignablePerms.map(p => p.id);
    
    if (groupIds.length === 0) return;
    
    const isFullySelected = groupIds.every(id => permissions.includes(id));
    
    if (isFullySelected) {
      setPermissions(prev => prev.filter(id => !groupIds.includes(id)));
    } else {
      const toAdd = groupIds.filter(id => !permissions.includes(id));
      setPermissions(prev => [...prev, ...toAdd]);
    }
  };

  const allPermissionIds = availablePermissions.map(p => p.id);
  const assignableAllPerms = availablePermissions.filter(isPermissionAssignable);
  const assignableAllIds = assignableAllPerms.map(p => p.id);
  const isAllSelected = assignableAllIds.every(id => permissions.includes(id)) && assignableAllIds.length > 0;

  const toggleAllPermissions = () => {
    if (isAllSelected) {
      setPermissions(prev => prev.filter(id => !assignableAllIds.includes(id)));
    } else {
      const toAdd = assignableAllIds.filter(id => !permissions.includes(id));
      setPermissions(prev => [...prev, ...toAdd]);
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (!name) {
      setError('Role name is required.');
      return;
    }
    if (!slug) {
      setError('Role slug is required.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const payload = { name, slug, description, permissions };
      if (role?.id) {
        await updateRole(role.id, payload);
      } else {
        await createRole(payload);
      }
      onClose();
    } catch (e) {
      setError(e.message || 'Unable to save role.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={onClose}
      title={role?.id ? 'Edit Role' : 'Create Role'}
      maxWidth="720px"
      closeOnOverlayClick={!saving}
    >
      <form onSubmit={handleSave} className="role-form-container">
        <div className="role-form-grid">
          <div className="role-input-group">
            <label>Role Name</label>
            <input
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setSlug(slugify(event.target.value));
              }}
              placeholder="e.g. Assistant Headmaster"
              disabled={saving}
              required
            />
          </div>
          <div className="role-input-group">
            <label>Role Slug</label>
            <input
              value={slug}
              onChange={(event) => setSlug(slugify(event.target.value))}
              placeholder="e.g. assistant-headmaster"
              disabled={saving}
              required
            />
          </div>
        </div>

        <div className="role-input-group">
          <label>Description</label>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            placeholder="Describe role responsibilities and scope"
            disabled={saving}
          />
        </div>

        <div className="permissions-section">
          <div className="permissions-header">
            <div>
              <p className="permissions-title">Assigned Permissions</p>
              <p className="permissions-subtitle">Choose which system permissions this role should carry.</p>
            </div>
            {availablePermissions.length > 0 && (
              <button 
                type="button" 
                className="global-select-btn"
                onClick={toggleAllPermissions}
                disabled={saving}
              >
                {isAllSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                {isAllSelected ? 'Deselect All' : 'Select All'}
              </button>
            )}
          </div>

          {availablePermissions.length === 0 ? (
            <div className="permissions-loading">Loading permission list...</div>
          ) : (
            Object.keys(permissionGroups).map((group) => {
              const groupPerms = permissionGroups[group];
              const isCollapsed = collapsedGroups[group];
              const groupIds = groupPerms.map(p => p.id);
              const isGroupFullySelected = groupIds.every(id => permissions.includes(id));

              return (
                <div key={group} className="permission-group">
                  <div 
                    className={`permission-group-header ${isCollapsed ? 'collapsed' : ''}`}
                    onClick={() => toggleGroup(group)}
                  >
                    <h4 className="permission-group-title">
                      {isCollapsed ? <ChevronRight size={18} className="group-toggle-icon" /> : <ChevronDown size={18} className="group-toggle-icon" />}
                      {group}
                    </h4>
                    <div className="permission-group-actions">
                      <button 
                        type="button" 
                        className="group-select-btn"
                        onClick={(e) => toggleGroupPermissions(group, groupPerms, e)}
                        disabled={saving || (isAdmin ? false : groupPerms.filter(p => hasPermission(`${p.content_type}.${p.codename}`)).length === 0)}
                      >
                        {isGroupFullySelected ? 'Deselect Group' : 'Select Group'}
                      </button>
                    </div>
                  </div>
                  
                  {!isCollapsed && (
                    <div className="permission-grid">
                      {groupPerms.map((permission) => {
                        const permString = `${permission.content_type}.${permission.codename}`;
                        const isLocked = Boolean(permission.is_locked);
                        const canAssign = isPermissionAssignable(permission);
                        
                        return (
                          <label 
                            key={permission.id} 
                            className={`permission-item ${permissions.includes(permission.id) ? 'active' : ''} ${!canAssign ? 'disabled-permission' : ''} ${isLocked ? 'locked-permission' : ''}`}
                            title={isLocked ? (permission.locked_reason || `Requires ${permission.required_plan} plan`) : (!canAssign ? "You cannot grant this permission because you do not possess it." : "")}
                          >
                            <input
                              type="checkbox"
                              className="permission-checkbox"
                              checked={permissions.includes(permission.id)}
                              onChange={() => togglePermission(permission.id)}
                              disabled={saving || !canAssign}
                            />
                            <div className="permission-info-wrapper">
                              <span className="permission-name">{permission.displayName || permission.name}</span>
                              {isLocked && (
                                <span 
                                  className={`permission-locked-badge ${permission.required_plan_code === 'CONVENIENCE' ? 'badge-convenience' : 'badge-super-intelligence'}`}
                                  title={permission.locked_reason || `Requires ${permission.required_plan} plan`}
                                >
                                  <Lock size={12} />
                                  <span>{permission.required_plan || 'Upgrade'}</span>
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="role-form-actions">
          <button type="button" className="tab-link-premium" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <PremiumButton type="submit" variant="primary" loading={saving}>
            Save Role
          </PremiumButton>
        </div>

        {error && (
          <div className="role-form-error role-form-error--below">
            {error}
          </div>
        )}
      </form>
    </PremiumModal>
  );
}
