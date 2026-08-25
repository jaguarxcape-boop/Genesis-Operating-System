import { apiGet, apiPost, apiPatch } from './auth/client';

const API_BASE = '/marketing/internal';

// --- Leads ---
export const getSalesLeads = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/sales-leads/${query ? `?${query}` : ''}`);
};

export const createSalesLead = async (payload) => {
    return await apiPost(`${API_BASE}/sales-leads/`, payload);
};

export const updateSalesLead = async (id, payload) => {
    return await apiPatch(`${API_BASE}/sales-leads/${id}/`, payload);
};

// --- Lead Activities ---
export const getLeadActivities = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/lead-activities/${query ? `?${query}` : ''}`);
};

export const createLeadActivity = async (payload) => {
    return await apiPost(`${API_BASE}/lead-activities/`, payload);
};
