/**
 * Campaign + tenant-provisioning API façade.
 *
 * Lead CRUD lives in `api/sales.js`; this module covers the SMS campaign
 * composer (Phase 3) and admin onboarding (Phase 4).
 */

import { apiGet, apiPost, apiPatch } from './auth/client';
import { buildQuery } from './sales';

const API_BASE = '/marketing/internal';

// --- SMS Campaigns ---
export const getCampaigns = async (params = {}) =>
    await apiGet(`${API_BASE}/campaigns/${buildQuery(params)}`);

export const getCampaign = async (id) =>
    await apiGet(`${API_BASE}/campaigns/${id}/`);

export const createCampaign = async (payload) =>
    await apiPost(`${API_BASE}/campaigns/`, payload);

export const updateCampaign = async (id, payload) =>
    await apiPatch(`${API_BASE}/campaigns/${id}/`, payload);

/** Resolve the audience + render sample messages (no dispatch). */
export const previewCampaign = async (id) =>
    await apiPost(`${API_BASE}/campaigns/${id}/preview/`, {});

/** Admin-only: snapshot recipients and queue the campaign. */
export const launchCampaign = async (id) =>
    await apiPost(`${API_BASE}/campaigns/${id}/launch/`, {});

/** Queue only failed recipient logs for another send attempt. */
export const retryFailedCampaign = async (id) =>
    await apiPost(`${API_BASE}/campaigns/${id}/retry-failed/`, {});

export const getCampaignRecipients = async (id, params = {}) =>
    await apiGet(`${API_BASE}/campaigns/${id}/recipients/${buildQuery(params)}`);

// --- Onboarding (Phase 4) ---
/** Admin-only: create the tenant + administrator for an approved lead. */
export const provisionLead = async (leadUuid, payload = {}) =>
    await apiPost(`${API_BASE}/sales-leads/${leadUuid}/provision/`, payload);
