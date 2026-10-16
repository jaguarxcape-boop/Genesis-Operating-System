import { apiGet, apiPost, apiPatch, apiDelete } from '../auth/client';

const API_BASE = '/academics';

export const getYears = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/years/${query ? `?${query}` : ''}`);
};

export const createYear = async (payload) => {
    return await apiPost(`${API_BASE}/years/`, payload);
};

export const ensureNextAcademicYearForThirdTerm = async () => {
    return await apiPost(`${API_BASE}/lifecycle/ensure-next-year-for-third-term/`);
};

export const getTerms = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/terms/${query ? `?${query}` : ''}`);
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

export const generateCalendarDays = async (termId) => {
    return await apiPost(`${API_BASE}/terms/${termId}/generate-calendar-days/`);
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

export const deleteDepartment = async (id) => {
    return await apiDelete(`${API_BASE}/departments/${id}/`);
};

export const deleteForm = async (id) => {
    return await apiDelete(`${API_BASE}/forms/${id}/`);
};

// --- Subjects ---
export const getSubjects = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/subjects/${query ? `?${query}` : ''}`);
};

export const createSubject = async (payload) => {
    return await apiPost(`${API_BASE}/subjects/`, payload);
};

export const updateSubject = async (id, payload) => {
    return await apiPatch(`${API_BASE}/subjects/${id}/`, payload);
};

// --- Timetable ---
export const getTimetables = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/timetables/${query ? `?${query}` : ''}`);
};

export const createTimetable = async (payload) => {
    return await apiPost(`${API_BASE}/timetables/`, payload);
};

export const updateTimetable = async (id, payload) => {
    return await apiPatch(`${API_BASE}/timetables/${id}/`, payload);
};

export const deleteTimetable = async (id) => {
    return await apiDelete(`${API_BASE}/timetables/${id}/`);
};

export const closeTerm = async (termId, payload) => {
    return await apiPost(`${API_BASE}/lifecycle/term/${termId}/close/`, payload);
};

export const archiveYear = async (yearId) => {
    return await apiPost(`${API_BASE}/lifecycle/year/${yearId}/archive/`);
};

export const forceArchiveYear = async (yearId) => {
    return await apiPost(`${API_BASE}/lifecycle/year/${yearId}/force-archive/`);
};

export const getIntegrityStats = async (termId) => {
    return await apiGet(`${API_BASE}/lifecycle/term/${termId}/integrity/`);
};

export const getLifecycleStatus = async () => {
    return await apiGet(`${API_BASE}/lifecycle/status/`);
};

export const activateNextTerm = async (payload) => {
    return await apiPost(`${API_BASE}/lifecycle/activate-next-term/`, payload);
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

// --- Curriculum Matrix / Bulk Assignment ---
export const getSubjectMatrix = async (departmentId) => {
    return await apiGet(`${API_BASE}/departments/${departmentId}/subject-matrix/`);
};

export const bulkAssignSubjects = async (departmentId, matrix) => {
    return await apiPost(`${API_BASE}/departments/${departmentId}/bulk-assign-subjects/`, { matrix });
};

export const cloneFormCurriculum = async (departmentId, from_form_id, to_form_id) => {
    return await apiPost(`${API_BASE}/departments/${departmentId}/clone-form-curriculum/`, {
        from_form_id,
        to_form_id
    });
};

// --- Grade Result CRUD ---
export const getGrades = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/grades/${query ? `?${query}` : ''}`);
};

export const updateGrade = async (id, payload) => {
    return await apiPatch(`${API_BASE}/grades/${id}/`, payload);
};

export const createGrade = async (payload) => {
    return await apiPost(`${API_BASE}/grades/`, payload);
};

export const bulkRecalculateGrades = async (payload) => {
    return await apiPost(`${API_BASE}/grades/bulk-recalculate/`, payload);
};

export const bulkFinalizeGrades = async (payload) => {
    return await apiPost(`${API_BASE}/grades/bulk-finalize/`, payload);
};

// --- Class Teacher Remarks CRUD ---
export const getRemarks = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/remarks/${query ? `?${query}` : ''}`);
};

export const updateRemark = async (id, payload) => {
    return await apiPatch(`${API_BASE}/remarks/${id}/`, payload);
};

export const createRemark = async (payload) => {
    return await apiPost(`${API_BASE}/remarks/`, payload);
};

// --- Promotion Decisions CRUD ---
export const getPromotionsList = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/promotions/${query ? `?${query}` : ''}`);
};

export const updatePromotionDecision = async (id, payload) => {
    return await apiPatch(`${API_BASE}/promotions/${id}/`, payload);
};

// ─── Grading Windows ─────────────────────────────────────────────────────────

/** List all grading windows for a specific term. */
export const getGradingWindows = async (termId) => {
    return await apiGet(`${API_BASE}/grading-windows/?term=${termId}`);
};

/** Create a new grading window. */
export const createGradingWindow = async (payload) => {
    return await apiPost(`${API_BASE}/grading-windows/`, payload);
};

/** Update an existing grading window (partial update). */
export const updateGradingWindow = async (id, payload) => {
    return await apiPatch(`${API_BASE}/grading-windows/${id}/`, payload);
};

/** Delete a grading window. */
export const deleteGradingWindow = async (id) => {
    return await apiDelete(`${API_BASE}/grading-windows/${id}/`);
};


export const getAcademicRecordsMonitor = async () => {
    return await apiGet('/admin/academics/monitor/');
};

// ── Periods (Phase 4 endpoints) ─────────────────────────────────────────────
export const getPeriods = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/periods/${query ? `?${query}` : ''}`);
};

export const createPeriod = async (payload) => {
    return await apiPost(`${API_BASE}/periods/`, payload);
};

export const updatePeriod = async (id, payload) => {
    return await apiPatch(`${API_BASE}/periods/${id}/`, payload);
};

export const deletePeriod = async (id) => {
    return await apiDelete(`${API_BASE}/periods/${id}/`);
};

// ─── Rooms (Phase 4 endpoints) ───────────────────────────────────────────────
export const getRooms = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/rooms/${query ? `?${query}` : ''}`);
};

export const createRoom = async (payload) => {
    return await apiPost(`${API_BASE}/rooms/`, payload);
};

export const updateRoom = async (id, payload) => {
    return await apiPatch(`${API_BASE}/rooms/${id}/`, payload);
};

export const deleteRoom = async (id) => {
    return await apiDelete(`${API_BASE}/rooms/${id}/`);
};

// ─── Timetable clash pre-check (dry run, writes nothing) ────────────────────
/**
 * POST /api/academics/timetables/check-clash/
 * Returns { has_clash: false } or { has_clash: true, clash_type, message }.
 * Pass exclude_id when validating an existing row so it does not clash with itself.
 */
export const checkTimetableClash = async (payload) => {
    return await apiPost(`${API_BASE}/timetables/check-clash/`, payload);
};

// ─── Auto-generation (Phase 5) ──────────────────────────────────────────────
/**
 * POST /api/academics/timetables/generate/
 * Body: { term_id, overwrite_existing }
 * Returns { success, placed_entries, unplaced_rules: [...], removed_entries,
 *           skipped_locked_entries, rules_total, rules_fully_placed }.
 */
export const generateTimetable = async (payload) => {
    return await apiPost(`${API_BASE}/timetables/generate/`, payload);
};

// ─── Subject allocations (weekly load rules feeding the generator) ──────────
export const getSubjectAllocations = async (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return await apiGet(`${API_BASE}/subject-allocations/${query ? `?${query}` : ''}`);
};

export const createSubjectAllocation = async (payload) => {
    return await apiPost(`${API_BASE}/subject-allocations/`, payload);
};

export const updateSubjectAllocation = async (id, payload) => {
    return await apiPatch(`${API_BASE}/subject-allocations/${id}/`, payload);
};

export const deleteSubjectAllocation = async (id) => {
    return await apiDelete(`${API_BASE}/subject-allocations/${id}/`);
};

