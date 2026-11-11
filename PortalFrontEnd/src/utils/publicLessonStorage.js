/**
 * Public Lesson Plan Storage Service
 * Provides localStorage persistence for unauthenticated / public lesson planning.
 */

const STORAGE_KEY = 'genesis_public_lesson_plans';
const MAX_STORED_PLANS = 50;
export const PUBLIC_LESSON_STORAGE_UPDATED = 'genesis:public-lesson-storage-updated';

/**
 * Safely parse JSON from localStorage
 */
function readStorage() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Failed to parse public lesson plans from localStorage:', err);
    return [];
  }
}

/**
 * Safely write items to localStorage
 */
function writeStorage(items) {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_STORED_PLANS)));
    window.dispatchEvent(new Event(PUBLIC_LESSON_STORAGE_UPDATED));
  } catch (err) {
    console.error('Failed to write public lesson plans to localStorage:', err);
  }
}

/**
 * Retrieve all saved lesson plan envelopes from localStorage
 */
export function getPublicSavedPlans() {
  return readStorage();
}

/**
 * Retrieve a specific plan envelope by ID
 */
export function getPublicPlan(id) {
  const items = readStorage();
  return items.find((item) => String(item.id) === String(id)) || null;
}

/**
 * Save a newly generated or updated plan into localStorage.
 * Ensures the plan has a local ID and standard envelope shape.
 */
export function savePublicPlan(planData) {
  const items = readStorage();
  const { usage_id: usageId, ...documentData } = planData;
  const id = documentData.plan_id && String(documentData.plan_id).startsWith('local_')
    ? String(documentData.plan_id)
    : `local_${Date.now()}`;

  const planWithId = {
    ...documentData,
    plan_id: id,
  };

  const envelope = {
    id,
    plan_id: id,
    doc_type: planWithId.doc_type || 'lesson_plan',
    artifact_type: planWithId.artifact_type || 'lesson_plan',
    usage_id: usageId || null,
    class_size: planWithId.class_size || 35,
    class_duration: planWithId.class_duration || 60,
    created_at: planWithId.created_on || new Date().toISOString(),
    plan_data: planWithId,
    edits: planWithId.edits || {},
    curriculum_metadata: planWithId.curriculum_metadata || {},
    indicator: {
      code: planWithId.curriculum_metadata?.indicator_code || '',
      description: planWithId.curriculum_metadata?.indicator_description || '',
    },
    subject: planWithId.curriculum_metadata?.subject || '',
    level: planWithId.curriculum_metadata?.level || '',
  };

  // If item already exists, replace it, otherwise prepend
  const existingIndex = items.findIndex((item) => String(item.id) === id);
  if (existingIndex >= 0) {
    const existingUsageId = items[existingIndex].usage_id;
    envelope.feedback_status = existingUsageId === envelope.usage_id
      ? items[existingIndex].feedback_status || 'pending'
      : 'pending';
    envelope.feedback_helpful = existingUsageId === envelope.usage_id
      ? items[existingIndex].feedback_helpful ?? null
      : null;
    items[existingIndex] = envelope;
  } else {
    envelope.feedback_status = 'pending';
    envelope.feedback_helpful = null;
    items.unshift(envelope);
  }

  writeStorage(items);
  return envelope;
}

export function updatePublicPlanFeedbackStatus(id, feedbackStatus, helpful = null) {
  const items = readStorage();
  const item = items.find((entry) => String(entry.id) === String(id));
  if (!item) return;
  item.feedback_status = feedbackStatus;
  if (typeof helpful === 'boolean') item.feedback_helpful = helpful;
  writeStorage(items);
}

/**
 * Update an existing local plan with teacher edits.
 */
export function updatePublicPlan(id, { edits = {}, replace = false }) {
  const items = readStorage();
  const itemIndex = items.findIndex((item) => String(item.id) === String(id));

  if (itemIndex === -1) {
    throw new Error(`Plan ${id} not found in local storage.`);
  }

  const existing = items[itemIndex];
  const updatedEdits = replace ? edits : { ...(existing.edits || {}), ...edits };
  const updatedPlanData = {
    ...(existing.plan_data || {}),
    edits: updatedEdits,
    edited_at: new Date().toISOString(),
  };

  const updatedEnvelope = {
    ...existing,
    plan_data: updatedPlanData,
    edits: updatedEdits,
    edited_at: new Date().toISOString(),
  };

  items[itemIndex] = updatedEnvelope;
  writeStorage(items);
  return updatedEnvelope;
}

/**
 * Delete a plan from localStorage by ID.
 */
export function deletePublicPlan(id) {
  const items = readStorage();
  const filtered = items.filter((item) => String(item.id) !== String(id));
  writeStorage(filtered);
  return true;
}
