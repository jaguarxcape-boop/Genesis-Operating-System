import { useEffect } from 'react';
import RolesList from '../../components/Admin/RolesList';
import { useTitle } from '../../hooks/useTitle';

export default function AdminRoles() {
  useTitle('Role Definitions');

  useEffect(() => {
    document.title = 'Role Definitions | Admin';
  }, []);

  return (
    <div className="container-premium">
      <div className="admin-header">
        <div>
          <h1 className="admin-title u-text-white">Role Definitions</h1>
          <p className="admin-subtitle">Create custom tenant roles and assign application permissions.</p>
        </div>
      </div>
      <RolesList />
    </div>
  );
}
