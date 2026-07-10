import { apiGet } from '../auth/client';

const apiPost = (url, body = {}) => apiGet(url, { method: 'POST', body: JSON.stringify(body) });
const apiDelete = (url) => apiGet(url, { method: 'DELETE' });

export const archiveApi = {
  getYears: () => apiGet('/academics/archives/years/'),

  getSummaryMetrics: (yearId, termId = null) => {
    const qs = termId ? `?term_id=${termId}` : '';
    return apiGet(`/academics/archives/${yearId}/summary/${qs}`);
  },

  getEnrollments: (yearId, params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', params.page);
    if (params.search) queryParams.append('search', params.search);
    if (params.form_id) queryParams.append('form_id', params.form_id);
    if (params.status) queryParams.append('status', params.status);

    if (params.ordering) queryParams.append('ordering', params.ordering);
    if (params.direction) queryParams.append('direction', params.direction);

    const qs = queryParams.toString();
    return apiGet(`/academics/archives/${yearId}/enrollments/${qs ? '?' + qs : ''}`);
  },

  getGrades: (yearId, params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', params.page);
    if (params.term_id) queryParams.append('term_id', params.term_id);
    if (params.form_id) queryParams.append('form_id', params.form_id);

    if (params.ordering) queryParams.append('ordering', params.ordering);
    if (params.direction) queryParams.append('direction', params.direction);

    const qs = queryParams.toString();
    return apiGet(`/academics/archives/${yearId}/grades/${qs ? '?' + qs : ''}`);
  },

  getPivotGrades: (yearId, params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.term_id) queryParams.append('term_id', params.term_id);
    if (params.form_id) queryParams.append('form_id', params.form_id);

    const qs = queryParams.toString();
    return apiGet(
      `/academics/archives/${yearId}/pivot-grades/${qs ? '?' + qs : ''}`
    );
  },

  getTransactions: (yearId, params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', params.page);
    if (params.term_id) queryParams.append('term_id', params.term_id);
    const qs = queryParams.toString();
    return apiGet(`/academics/archives/${yearId}/transactions/${qs ? '?' + qs : ''}`);
  },

  getAttendance: (yearId, params = {}) => {
    const queryParams = new URLSearchParams();
    if (params.term_id) queryParams.append('term_id', params.term_id);
    if (params.form_id) queryParams.append('form_id', params.form_id);
    if (params.search) queryParams.append('search', params.search);
    const qs = queryParams.toString();
    return apiGet(`/academics/archives/${yearId}/attendance/${qs ? '?' + qs : ''}`);
  },

  getStudentHistory: (studentId) => apiGet(`/academics/archives/student-history/${studentId}/`),

  // ── Phase 1 — Secretary ──────────────────────────────────────────────────
  searchArchives: (q, yearIds = []) => {
    const params = new URLSearchParams({ q });
    if (yearIds.length) params.append('year_ids', yearIds.join(','));
    return apiGet(`/academics/archives/search/?${params.toString()}`);
  },

  getAccessLog: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.year_id) qs.append('year_id', params.year_id);
    if (params.action) qs.append('action', params.action);
    if (params.resource_type) qs.append('resource_type', params.resource_type);
    if (params.page) qs.append('page', params.page);
    return apiGet(`/academics/archives/access-log/?${qs.toString()}`);
  },

  getSavedFilters: (tab) => {
    const qs = tab ? `?tab=${tab}` : '';
    return apiGet(`/academics/archives/saved-filters/${qs}`);
  },

  saveFilter: (payload) => apiPost('/academics/archives/saved-filters/', payload),

  deleteSavedFilter: (id) => apiDelete(`/academics/archives/saved-filters/${id}/`),
};

