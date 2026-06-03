import { apiGet, apiPost, apiPatch, apiDelete } from '../auth/client';

const API_BASE = '/admin';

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

export const getVPPermissions = async (uuid) => {
    return await apiGet(`${API_BASE}/staff/${uuid}/vp-permissions/`);
};

export const updateVPPermissions = async (uuid, data) => {
    return await apiPatch(`${API_BASE}/staff/${uuid}/vp-permissions/`, { vp_permissions: data });
};

export const registerUser = async (userData) => {
    return await apiPost(`${API_BASE}/accounts/users/`, userData);
};

export const registerStudentProfile = async (profileData) => {
    return await apiPost(`${API_BASE}/students/profiles/`, profileData);
};

export const validateStudentCredentials = async (data) => {
    return await apiPost(`${API_BASE}/students/profiles/validate_credentials/`, data);
};

export const registerTeacherProfile = async (profileData) => {
    return await apiPost(`${API_BASE}/staff/profiles/`, profileData);
};

export const getEnrollments = async () => {
    return await apiGet(`${API_BASE}/students/enrollments/`);
};

export const getEnrollmentSummary = async () => {
    return await apiGet(`${API_BASE}/students/enrollments/summary/`);
};

export const getSubjectAssignments = async () => {
    return await apiGet(`${API_BASE}/staff/subject-assignments/`);
};

export const assignSubjectToTeacher = async (payload) => {
    return await apiPost(`${API_BASE}/staff/subject-assignments/`, payload);
};

export const assignFormToTeacher = async (payload) => {
    return await apiPost(`${API_BASE}/staff/form-assignments/`, payload);
};

export const updateUserAuth = async (userId, payload) => {
    return await apiPatch(`${API_BASE}/accounts/users/${userId}/`, payload);
};

export const getUser = async (userId) => {
    return await apiGet(`${API_BASE}/accounts/users/${userId}/`);
};

export const fetchTeacherLoad = async (teacherId) => {
    const [subjects, forms] = await Promise.all([
        apiGet(`${API_BASE}/staff/subject-assignments/?teacher=${teacherId}`),
        apiGet(`${API_BASE}/staff/form-assignments/?teacher=${teacherId}`)
    ]);
    return {
        subjects: subjects.results || [],
        forms: forms.results || []
    };
};

export const deassignSubject = async (assignmentId) => {
    return apiDelete(`${API_BASE}/staff/subject-assignments/${assignmentId}/`);
};

export const deassignForm = async (assignmentId) => {
    return apiDelete(`${API_BASE}/staff/form-assignments/${assignmentId}/`);
};

// Re-export role helpers from roles module for convenience
export { listRoles } from './roles';
