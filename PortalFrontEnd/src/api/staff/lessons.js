/**
 * Lesson Planning API Service
 * Handles fetching curriculum trees, generating AI lesson plans, and retrieving saved plans.
 */

import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../auth/client';
import { postWeeklyLessonPlanStep } from '../lessonPlanRequests';

let memoryCatalogCache = null;
let inFlightCatalogPromise = null;

/**
 * Fetch every seeded (subject, level) pair with indicator counts.
 * Drives the subject/level dropdowns so no pair is hardcoded.
 * Deduplicates concurrent requests and caches in memory.
 * @returns {Promise<{pairs: Array, subjects: Array, levels: Array}>}
 */
export async function fetchCurriculumCatalog() {
  if (memoryCatalogCache) {
    return memoryCatalogCache;
  }
  if (!inFlightCatalogPromise) {
    inFlightCatalogPromise = apiGet('/lessons/catalog/', { skipAuth: true })
      .then((data) => {
        memoryCatalogCache = data;
        return data;
      })
      .finally(() => {
        inFlightCatalogPromise = null;
      });
  }
  return await inFlightCatalogPromise;
}

let memoryIndexCache = null;
let inFlightIndexPromise = null;

/**
 * Fetch the complete, compact list of all curriculum indicators for high-speed
 * in-memory searching on the client. Cached in memory and sessionStorage, and
 * deduplicated across concurrent callers.
 * @returns {Promise<Array<object>>}
 */
export async function fetchCurriculumSearchIndex() {
  if (memoryIndexCache && memoryIndexCache.length > 0) {
    return memoryIndexCache;
  }

  const STORAGE_KEY = 'genesis_curriculum_search_index_v1';
  try {
    const cached = sessionStorage.getItem(STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed?.indicators) && parsed.indicators.length > 0) {
        memoryIndexCache = parsed.indicators;
        return memoryIndexCache;
      }
    }
  } catch (err) {
    console.warn('Could not read curriculum search index from sessionStorage', err);
  }

  if (!inFlightIndexPromise) {
    inFlightIndexPromise = apiGet('/lessons/search-index/', { skipAuth: true })
      .then((data) => {
        if (Array.isArray(data?.indicators)) {
          memoryIndexCache = data.indicators;
          try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
          } catch (err) {
            // QuotaExceededError or private browsing
          }
          return memoryIndexCache;
        }
        return [];
      })
      .catch((err) => {
        console.error('Failed to fetch curriculum search index', err);
        throw err;
      })
      .finally(() => {
        inFlightIndexPromise = null;
      });
  }

  return await inFlightIndexPromise;
}

/**
 * Fetch the cascading curriculum tree for any (subject, level) pair.
 * Defaults to Basic 5 Science when called with no args, preserving the
 * behaviour of the old B5-only endpoint.
 * @param {object} [options] - { subject, level } e.g. { subject: 'Mathematics', level: 'Basic 5' }
 * @returns {Promise<object>} - Nested curriculum tree (Strands -> Sub-strands -> Content Standards -> Indicators)
 */
export async function fetchCurriculumTree({ subject = 'Science', level = 'Basic 5' } = {}) {
  const params = new URLSearchParams({ subject, level });
  return await apiGet(`/lessons/tree/?${params.toString()}`, { skipAuth: true });
}

/**
 * Fetch the complete cascading tree for Basic 5 Science.
 * Backwards-compatible alias kept for older callers; served by the same
 * generic tree endpoint.
 * @returns {Promise<object>} - Nested curriculum tree (Strands -> Sub-strands -> Content Standards -> Indicators)
 */
export async function fetchB5ScienceTree() {
  return await fetchCurriculumTree({ subject: 'Science', level: 'Basic 5' });
}

/**
 * Generate a new structured NaCCA document via AI
 * @param {object} payload - Single-indicator fields, or weekly-plan context:
 *   { weekly_plan, mode, subject, level, term, class_stream, week_number,
 *   date_range, lesson_count_mode, lesson_count, teaching_days,
 *   indicator_code, indicator_codes, duration_minutes, class_size, teacher_notes }.
 *   `mode` is 'lesson_plan' (default, formal GES 3-phase plan) or 'learner_notes'
 *   (learner-facing study notes with no teaching steps).
 *   Weekly plans support 1–5 lessons and at most 8 indicators from one sub-strand.
 *   `exemplar_scope: 'all'` requests a separate Coverage Plan, with one lesson per
 *   official exemplar of the selected indicator.
 * @returns {Promise<object>} - Structured document (includes artifact and document types) with plan_id
 */
export async function generateLessonPlan(payload, options = {}) {
  if (payload?.weekly_plan_step) {
    return await postWeeklyLessonPlanStep('/lessons/generate-plan/', payload, options);
  }
  // Coverage mode writes one full lesson per exemplar, so its output is several
  // times larger than a single lesson: it needs a longer budget before the
  // request is abandoned and the teacher is shown a timeout.
  const isCoverage = payload?.exemplar_scope === 'all';
  return await apiPost('/lessons/generate-plan/', payload, {
    timeoutMs: isCoverage ? 300000 : 150000,
  });
}

/** Draft lesson-sized outcomes for the teacher to review before Learner Notes generation. */
export async function generateLearnerNotesIndicators(payload) {
  return await apiPost('/lessons/generate-plan/', {
    ...payload,
    mode: 'learner_notes',
    prepare_learner_notes_indicators: true,
  }, { timeoutMs: 90000 });
}

/** Draft lesson outcomes from the selected NaCCA indicator and its exemplars. */
export async function generateIndicatorBasedLessonIndicators(payload) {
  return await apiPost('/lessons/generate-plan/', {
    ...payload,
    mode: 'lesson_plan',
    artifact_type: 'indicator_based_lesson',
    exemplar_scope: 'single',
    prepare_indicator_based_lesson_indicators: true,
  }, { timeoutMs: 90000 });
}

/** Suggest Bloom-aligned performance indicators for any NaCCA indicator. */
export async function suggestPerformanceIndicators(payload) {
  return await apiPost('/lessons/generate-plan/', {
    ...payload,
    prepare_performance_indicators: true,
  }, { timeoutMs: 90000 });
}

/**
 * Retrieve a saved planning document by ID
 * @param {number|string} planId
 * @returns {Promise<object>} - Persisted planning document with plan_data
 */
export async function fetchSavedLessonPlan(planId) {
  return await apiGet(`/lessons/plans/${planId}/`);
}

export async function fetchLessonSupportNotes(planId) {
  return await apiGet(`/lessons/plans/${planId}/support-notes/`);
}

export async function generateLessonSupportNotes(planId, payload) {
  return await apiPost(`/lessons/plans/${planId}/support-notes/`, payload, {
    timeoutMs: 150000,
  });
}

export async function generatePublicLessonSupportNotes(payload) {
  return await apiPost('/lessons/public/support-notes/', payload, {
    skipAuth: true,
    timeoutMs: 150000,
  });
}

/**
 * Store a teacher's edits to a saved lesson note.
 *
 * @param {number|string} planId
 * @param {object} payload - { edits: { [fieldPath]: string | string[] }, replace?: boolean }
 *   `edits` may be the editor's whole draft: fields whose text still matches the
 *   engine's own are dropped server-side, so only real changes are stored.
 *   `replace: true` (the default here) submits the draft as the complete set.
 * @returns {Promise<object>} - Updated envelope, including `edits`, `edited_by`,
 *   `edited_at` and `rejected_fields` for any path the server will not accept.
 */
export async function updateSavedLessonPlan(planId, payload) {
  return await apiPatch(`/lessons/plans/${planId}/`, { replace: true, ...payload });
}

/**
 * Retry persisting a generated document that was retained after a database
 * write failed. Existing recovery records include plan_id and expected_version.
 */
export async function persistGeneratedLessonPlan(payload) {
  return await apiPost('/lessons/plans/', payload);
}

/**
 * List recent generated planning documents
 * @returns {Promise<Array>} - List of saved planning-document summaries
 */
export async function fetchSavedLessonPlans() {
  return await apiGet('/lessons/plans/');
}

export async function fetchLessonPlanDrafts() {
  return await apiGet('/lessons/drafts/');
}

export async function fetchLessonPlanDraft(draftId) {
  return await apiGet(`/lessons/drafts/${encodeURIComponent(draftId)}/`);
}

export async function saveLessonPlanDraft(draftId, draftData, expectedRevision = 0) {
  return await apiPut(`/lessons/drafts/${encodeURIComponent(draftId)}/`, {
    draft_data: draftData,
    expected_revision: expectedRevision,
  });
}

export async function deleteLessonPlanDraft(draftId) {
  return await apiDelete(`/lessons/drafts/${encodeURIComponent(draftId)}/`);
}

/**
 * Run an AI Pedagogical Copilot targeted assistant action
 * @param {object} payload - { action, indicator_code, plan_id, current_plan_data }
 * @returns {Promise<object>} - { success, action, copilot_result, updated_plan_data }
 */
export async function runCopilotAction(payload) {
  const quickHelpActions = new Set([
    'regenerate_field', 'enrich_field', 'align_nacca',
    'generate_example', 'simplify', 'fix_grammar',
  ]);
  return await apiPost('/lessons/copilot/', payload, {
    timeoutMs: 165000,
    // Field suggestions are not saved to a school record. Keep them usable in
    // the public planner without sending an expired portal token or triggering
    // the shared client's login redirect.
    skipAuth: quickHelpActions.has(payload?.action),
  });
}
