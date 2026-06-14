import { useEffect, useState } from 'react';
import GlassCard from '../Common/GlassCard';
import PremiumButton from '../Common/PremiumButton';
import { listRoles, deleteRole } from '../../api/admin/roles';
import RoleForm from './RoleForm';
import { Shield, Edit2, Trash2, Plus } from 'lucide-react';
import './RolesList.css';

export default function RolesList() {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await listRoles();
      setRoles(res.results || res);
    } catch (e) {
      console.error('Failed to load roles', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load() }, []);

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this role?')) return;
    try {
      await deleteRole(id);
      load();
    } catch (e) {
      alert('Failed to delete role: ' + e.message);
    }
  };

  return (
    <div className="roles-list-container">
      <div className="roles-header-action">
        <div className="roles-header-text">
          <h3>Custom Roles</h3>
          <p className="section-desc-light">Manage access levels and permissions for the institutional staff.</p>
        </div>
        <PremiumButton onClick={() => setEditing({})} icon={<Plus size={18} />}>
          Create Role
        </PremiumButton>
      </div>

      <div className="roles-grid">
        {loading ? (
          <div className="profile-loading-overlay">
            <div className="spinner-quantum"></div>
            <p>Loading roles...</p>
          </div>
        ) : roles.length === 0 ? (
          <div className="empty-roles-state">
            <Shield size={48} className="empty-icon" />
            <h4>No Roles Defined</h4>
            <p>Get started by creating a custom role to manage permissions.</p>
            <PremiumButton onClick={() => setEditing({})} className="mgt-md">Create First Role</PremiumButton>
          </div>
        ) : (
          roles.map(r => (
            <GlassCard key={r.id} className="role-card">
              <div className="role-card-header">
                <div className="role-card-icon">
                  <Shield size={24} />
                </div>
                <div className="role-card-actions">
                  <button className="role-action-btn edit" onClick={() => setEditing(r)} title="Edit Role">
                    <Edit2 size={16} />
                  </button>
                  <button className="role-action-btn delete" onClick={() => handleDelete(r.id)} title="Delete Role">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="role-card-content">
                <h4 className="role-name">{r.name}</h4>
                <p className="role-desc">{r.description || 'No description provided.'}</p>
              </div>
              <div className="role-card-footer">
                <span className="role-badge">{r.permissions?.length || 0} Permissions</span>
              </div>
            </GlassCard>
          ))
        )}
      </div>

      <RoleForm
        role={editing}
        isOpen={Boolean(editing)}
        onClose={() => { setEditing(null); load(); }}
      />
    </div>
  )
}
