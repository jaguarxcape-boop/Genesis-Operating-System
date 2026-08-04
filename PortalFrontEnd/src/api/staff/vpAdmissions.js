import { apiGet, apiPost, apiPatch } from '../auth/client';

export const getPendingUsers = async () => {
  return await apiGet(`/admin/accounts/users/pending/`);
};

export const approveUser = async (userUuid) => {
  return await apiPost(`/admin/accounts/users/${userUuid}/approve/`);
};

export const getStudents = async () => {
  return await apiGet(`/admin/students/profiles/`);
};

export const getStaff = async () => {
  return await apiGet(`/admin/staff/profiles/`);
};

export const updateStudentProfile = async (uuid, data) => {
  return await apiPatch(`/admin/students/profiles/${uuid}/`, data);
};

export const updateTeacherProfile = async (uuid, data) => {
  return await apiPatch(`/admin/staff/profiles/${uuid}/`, data);
};

export const registerStudentProfile = async (profileData) => {
  return await apiPost(`/admin/students/profiles/`, profileData);
};

export const registerTeacherProfile = async (profileData) => {
  return await apiPost(`/admin/staff/profiles/`, profileData);
};

export const validateStudentCredentials = async (data) => {
  return await apiPost(`/admin/students/profiles/validate_credentials/`, data);
};

export const registerUser = async (userData) => {
  return await apiPost(`/admin/accounts/users/`, userData);
};
