/**
 * Public Lesson Planning API Service
 * Unauthenticated calls for curriculum tree browsing and AI plan generation.
 */

import { apiGet, apiPost } from '../auth/client';
import { postWeeklyLessonPlanStep } from '../lessonPlanRequests';
import { getPublicLessonVisitorId } from '../../utils/publicLessonAnalytics';

import { fetchCurriculumCatalog as fetchCachedCurriculumCatalog } from '../staff/lessons';

/**
 * Fetch every seeded (subject, level) pair with indicator counts without authentication.
 * Shares the deduplicated in-memory cache with staff/lessons.
 * @returns {Promise<{pairs: Array, subjects: Array, levels: Array}>}
 */
export async function fetchCurriculumCatalog() {
  return await fetchCachedCurriculumCatalog();
}

/**
 * Fetch the cascading curriculum tree for any (subject, level) pair without authentication.
 * Defaults to Basic 5 Science when called with no args.
 * @param {object} [options] - { subject, level } e.g. { subject: 'Mathematics', level: 'Basic 5' }
 * @returns {Promise<object>} - Nested curriculum tree (Strands -> Sub-strands -> Content Standards -> Indicators)
 */
export async function fetchCurriculumTree({ subject = 'Science', level = 'Basic 5' } = {}) {
  const params = new URLSearchParams({ subject, level });
  return await apiGet(`/lessons/tree/?${params.toString()}`, { skipAuth: true });
}

/** Fetch one published NaCCA indicator and its curriculum context. */
export async function fetchCurriculumIndicator(code, { subject, level } = {}) {
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (level) params.set('level', level);
  const query = params.toString();
  return await apiGet(
    `/lessons/indicators/${encodeURIComponent(code)}/${query ? `?${query}` : ''}`,
    { skipAuth: true }
  );
}

/**
 * Generate a new structured NaCCA document via AI (unauthenticated & rate limited).
 * @param {object} payload - Single-indicator fields, or weekly-plan context:
 *   { weekly_plan, mode, subject, level, term, class_stream, week_number,
 *   date_range, lesson_count_mode, lesson_count, teaching_days,
 *   indicator_code, indicator_codes, duration_minutes, class_size, teacher_notes }.
 *   Weekly plans support 1–5 lessons and at most 8 indicators from one sub-strand.
 *   `exemplar_scope: 'all'` requests a separate Coverage Plan. Public coverage
 *   regeneration also sends the saved local exemplar lessons to preserve days
 *   that are not being regenerated.
 * @returns {Promise<object>} - Structured document (includes doc_type)
 */
export async function generateLessonPlanPublic(payload, options = {}) {
  if (payload?.weekly_plan_step) {
    return await postWeeklyLessonPlanStep('/lessons/public/generate-plan/', {
      ...payload,
      visitor_id: getPublicLessonVisitorId(),
    }, { ...options, skipAuth: true });
  }
  const isCoverage = payload?.exemplar_scope === 'all';
  return await apiPost('/lessons/public/generate-plan/', {
    ...payload,
    visitor_id: getPublicLessonVisitorId(),
  }, {
    skipAuth: true,
    timeoutMs: isCoverage ? 300000 : 150000,
  });
}

/** Draft Learner Notes outcomes through the public planner API without staff auth. */
export async function generateLearnerNotesIndicatorsPublic(payload) {
  return await apiPost('/lessons/public/generate-plan/', {
    ...payload,
    mode: 'learner_notes',
    prepare_learner_notes_indicators: true,
    visitor_id: getPublicLessonVisitorId(),
  }, {
    skipAuth: true,
    timeoutMs: 90000,
  });
}

/** Draft lesson outcomes from the selected NaCCA indicator and its exemplars. */
export async function generateIndicatorBasedLessonIndicatorsPublic(payload) {
  return await apiPost('/lessons/public/generate-plan/', {
    ...payload,
    mode: 'lesson_plan',
    artifact_type: 'indicator_based_lesson',
    exemplar_scope: 'single',
    prepare_indicator_based_lesson_indicators: true,
    visitor_id: getPublicLessonVisitorId(),
  }, { skipAuth: true, timeoutMs: 90000 });
}

/** Suggest Bloom-aligned performance indicators for any NaCCA indicator in public planner. */
export async function suggestPerformanceIndicatorsPublic(payload) {
  return await apiPost('/lessons/public/generate-plan/', {
    ...payload,
    prepare_performance_indicators: true,
    visitor_id: getPublicLessonVisitorId(),
  }, { skipAuth: true, timeoutMs: 90000 });
}

/**
 * Submit an anonymous plan rating and optional feedback without requiring signup.
 */
export async function submitPublicPlanFeedback(payload) {
  return await apiPost('/lessons/public/feedback/', {
    ...payload,
    visitor_id: getPublicLessonVisitorId(),
  }, {
    skipAuth: true,
  });
}

/**
 * Refine generated study notes (whole note or a single section) using the public
 * AI Lesson Copilot endpoint.
 */
export async function refineStudyNotes(payload) {
  return await apiPost('/lessons/copilot/', {
    action: 'refine_study_notes',
    ...payload,
  }, {
    skipAuth: true,
    timeoutMs: 90000,
  });
}

/**
 * Generate a short check-for-understanding quiz grounded in finalized study notes.
 */
export async function generateStudyNotesQuiz(payload) {
  return await apiPost('/lessons/copilot/', {
    action: 'generate_notes_quiz',
    ...payload,
  }, {
    skipAuth: true,
    timeoutMs: 90000,
  });
}
