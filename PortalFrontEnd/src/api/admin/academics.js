import { apiGet, apiPost, apiPatch } from '../auth/client';

const API_BASE = '/academics';

export const getYears = async () => {
    return await apiGet(`${API_BASE}/years/`);
};

export const createYear = async (payload) => {
    return await apiPost(`${API_BASE}/years/`, payload);
};

export const getTerms = async () => {
    return await apiGet(`${API_BASE}/terms/`);
};

export const createTerm = async (payload) => {
    return await apiPost(`${API_BASE}/terms/`, payload);
};

export const updateYear = async (id, payload) => {
    return await apiPatch(`${API_BASE}/years/${id}/`, payload);
};

export const updateTerm = async (id, payload) => {
    return await apiPatch(`${API_BASE}/terms/${id}/`, payload);
};

export const validateYearDeactivation = async (id) => {
    return await apiGet(`${API_BASE}/years/${id}/validate-deactivation/`);
};

export const validateTermDeactivation = async (id) => {
    return await apiGet(`${API_BASE}/terms/${id}/validate-deactivation/`);
};

export const getDepartments = async () => {
    return await apiGet(`${API_BASE}/departments/`);
};

export const createDepartment = async (payload) => {
    return await apiPost(`${API_BASE}/departments/`, payload);
};

export const updateDepartment = async (id, payload) => {
    return await apiPatch(`${API_BASE}/departments/${id}/`, payload);
};

export const getForms = async () => {
    return await apiGet(`${API_BASE}/forms/`);
};

export const createForm = async (payload) => {
    return await apiPost(`${API_BASE}/forms/`, payload);
};

export const updateForm = async (id, payload) => {
    return await apiPatch(`${API_BASE}/forms/${id}/`, payload);
};

// --- Subjects ---
export const getSubjects = async () => {
    return await apiGet(`${API_BASE}/subjects/`);
};

export const createSubject = async (payload) => {
    return await apiPost(`${API_BASE}/subjects/`, payload);
};

export const updateSubject = async (id, payload) => {
    return await apiPatch(`${API_BASE}/subjects/${id}/`, payload);
};

export const closeTerm = async (termId) => {
    return await apiPost(`${API_BASE}/lifecycle/term/${termId}/close/`);
};

export const archiveYear = async (yearId) => {
    return await apiPost(`${API_BASE}/lifecycle/year/${yearId}/archive/`);
};

export const getIntegrityStats = async (termId) => {
    return await apiGet(`${API_BASE}/lifecycle/term/${termId}/integrity/`);
};

// --- Promotion Engine ---
export const recommendPromotions = async (yearId) => {
    return await apiPost(`${API_BASE}/lifecycle/year/${yearId}/recommend-promotions/`);
};

export const getPromotionDecisions = async (yearId) => {
    return await apiGet(`${API_BASE}/lifecycle/year/${yearId}/promotion-decisions/`);
};

export const applyPromotions = async (yearId) => {
    return await apiPost(`${API_BASE}/lifecycle/year/${yearId}/apply-promotions/`);
};
