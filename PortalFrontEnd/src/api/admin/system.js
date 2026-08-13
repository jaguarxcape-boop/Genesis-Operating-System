import { apiRequest } from '../auth/client';

/**
 * Fetch paginated security audit logs.
 * @param {Object} params - Query parameters (e.g., { page: 1, search: '', event_type: '' })
 */
export async function adminGetSecurityLogs(params = {}) {
    const query = new URLSearchParams(params).toString();
    const endpoint = `/admin/security-logs/${query ? `?${query}` : ''}`;
    return await apiRequest(endpoint, {
        method: 'GET'
    });
}
