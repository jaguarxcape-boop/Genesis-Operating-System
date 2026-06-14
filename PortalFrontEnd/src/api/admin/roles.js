import { apiGet, apiPost, apiPatch, apiDelete } from '../auth/client';

const API_BASE = '/admin/accounts/roles';

export const listRoles = async () => {
  return await apiGet(`${API_BASE}/`);
}

export const getRole = async (id) => {
  return await apiGet(`${API_BASE}/${id}/`);
}
export const listRolePermissions = async () => {
  return await apiGet(`${API_BASE}/permissions/`);
}


export const createRole = async (data) => {
  return await apiPost(`${API_BASE}/`, data);
}

export const updateRole = async (id, data) => {
  return await apiPatch(`${API_BASE}/${id}/`, data);
}

export const deleteRole = async (id) => {
  return await apiDelete(`${API_BASE}/${id}/`);
}
