import { apiGet, apiPost, apiPatch } from './auth/client';

const API_BASE = '/marketing/internal';

/**
 * Serializes a params object into a querystring.
 * - Arrays become repeated keys (`?status=A&status=B`) so django-filter works.
 * - `false`, `null`, `''` and `undefined` are omitted (keeps URLs clean).
 */
export const buildQuery = (params = {}) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '' || value === false) return;
        if (Array.isArray(value)) {
            value.forEach((item) => {
                if (item !== undefined && item !== null && item !== '') {
                    search.append(key, item);
                }
            });
        } else {
            search.append(key, value);
        }
    });
    const query = search.toString();
    return query ? `?${query}` : '';
};

// --- Leads ---
export const getSalesLeads = async (params = {}) =>
    await apiGet(`${API_BASE}/sales-leads/${buildQuery(params)}`);

export const createSalesLead = async (payload) =>
    await apiPost(`${API_BASE}/sales-leads/`, payload);

export const updateSalesLead = async (id, payload) =>
    await apiPatch(`${API_BASE}/sales-leads/${id}/`, payload);

/** Admin-only reassignment via the dedicated action endpoint. */
export const assignLead = async (id, assignedTo) =>
    await apiPost(`${API_BASE}/sales-leads/${id}/assign/`, { assigned_to: assignedTo });

export const getAssignableUsers = async () =>
    await apiGet(`${API_BASE}/sales-leads/assignees/`);

// --- Analytics ---
export const getSalesAnalytics = async () =>
    await apiGet(`${API_BASE}/analytics/`);

// --- Lead Activities ---
export const getLeadActivities = async (params = {}) =>
    await apiGet(`${API_BASE}/lead-activities/${buildQuery(params)}`);

export const createLeadActivity = async (payload) =>
    await apiPost(`${API_BASE}/lead-activities/`, payload);
