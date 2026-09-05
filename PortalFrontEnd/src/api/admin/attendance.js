import { apiGet, apiPost, apiPatch, apiDelete } from '../auth/client';

const API_BASE = '/attendance';

export const getCalendarDays = async (termId) => {
  const query = new URLSearchParams({ term: termId }).toString();
  return await apiGet(`${API_BASE}/calendar/?${query}`);
};

export const createCalendarDay = async (payload) => {
  return await apiPost(`${API_BASE}/calendar/`, payload);
};

export const updateCalendarDay = async (id, payload) => {
  return await apiPatch(`${API_BASE}/calendar/${id}/`, payload);
};

export const deleteCalendarDay = async (id) => {
  return await apiDelete(`${API_BASE}/calendar/${id}/`);
};

export const getAttendanceReview = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiGet(`/admin/attendance-review/${query ? `?${query}` : ''}`);
};

export const dispatchAttendanceSMS = async (payload = {}) => {
  return await apiPost('/admin/dispatch-attendance-sms/', payload);
};

export const overrideStudentAttendance = async (payload = {}) => {
  return await apiPost('/admin/attendance-override/', payload);
};

export const getAttendanceCommunicationSettings = async () => {
  return await apiGet('/admin/communication-settings/');
};

export const saveAttendanceCommunicationSettings = async (payload = {}) => {
  return await apiPost('/admin/communication-settings/', payload);
};
