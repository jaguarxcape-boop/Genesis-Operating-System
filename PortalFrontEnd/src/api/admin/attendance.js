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
