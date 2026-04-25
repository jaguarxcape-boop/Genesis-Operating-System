import { apiGet, apiPost } from '../auth/client';

const API_BASE = '/academics/onboarding';

/**
 * Get the current institutional setup checklist
 */
export const getOnboardingStatus = async () => {
    return await apiGet(`${API_BASE}/status/`);
};

/**
 * Update school identity (Motto, Logo, Tagline, Colors)
 * Note: Uses FormData because of the Logo file upload
 */
export const updateInstitutionalIdentity = async (formData) => {
    // Standardized apiPost handles the token and base URL
    // client.js is updated to allow FormData for multipart/form-data requests
    return await apiPost(`${API_BASE}/update_identity/`, formData);
};

/**
 * Apply the GES Standard Template to the school
 */
export const applyAcademicTemplate = async () => {
    return await apiPost(`${API_BASE}/apply_template/`);
};
/**
 * Bypass the onboarding wizard if academic records already exist
 */
export const bypassOnboarding = async () => {
    return await apiPost(`${API_BASE}/bypass/`);
};
