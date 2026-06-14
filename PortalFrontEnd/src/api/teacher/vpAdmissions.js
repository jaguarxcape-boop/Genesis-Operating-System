import { apiGet, apiPost, apiPatch } from '../auth/client';

const API_BASE = '/teacher/vp-admissions';

export const getPendingUsers = async () => {
  return await apiGet(`${API_BASE}/accounts/users/pending/`);
};

export const approveUser = async (userUuid) => {
  return await apiPost(`${API_BASE}/accounts/users/${userUuid}/approve/`);
};

export const getStudents = async () => {
  return await apiGet(`${API_BASE}/students/profiles/`);
};

export const getStaff = async () => {
  return await apiGet(`${API_BASE}/staff/profiles/`);
};

export const updateStudentProfile = async (uuid, data) => {
  return await apiPatch(`${API_BASE}/students/profiles/${uuid}/`, data);
};

export const updateTeacherProfile = async (uuid, data) => {
  return await apiPatch(`${API_BASE}/staff/profiles/${uuid}/`, data);
};

export const registerStudentProfile = async (profileData) => {
  return await apiPost(`${API_BASE}/students/profiles/`, profileData);
};

export const registerTeacherProfile = async (profileData) => {
  return await apiPost(`${API_BASE}/staff/profiles/`, profileData);
};

export const validateStudentCredentials = async (data) => {
  return await apiPost(`${API_BASE}/students/profiles/validate_credentials/`, data);
};

export const registerUser = async (userData) => {
  return await apiPost(`${API_BASE}/accounts/users/`, userData);
};
