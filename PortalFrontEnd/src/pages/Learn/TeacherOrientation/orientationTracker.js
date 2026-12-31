import { DEFAULT_STARTER_PACK_ID, getStarterPack } from './starterPacks.js';

export const ORIENTATION_STEP_IDS = Object.freeze(['lesson_plan', 'study_note', 'assessment']);
export const ORIENTATION_STORAGE_KEY = 'genesis_teacher_orientation_v1';

export function createEmptyOrientationState(packId = DEFAULT_STARTER_PACK_ID) {
  return {
    pack_id: packId,
    status: 'not_started',
    steps: {
      lesson_plan: { done: false },
      study_note: { done: false },
      assessment: { done: false },
    },
  };
}

export function normalizeOrientationState(raw, packId = DEFAULT_STARTER_PACK_ID) {
  const base = createEmptyOrientationState(raw?.pack_id || packId);
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const allowedStatuses = new Set(['not_started', 'in_progress', 'completed', 'dismissed']);
  const status = typeof raw.status === 'string' && allowedStatuses.has(raw.status)
    ? raw.status
    : 'not_started';

  const normalizedSteps = { ...base.steps };
  const rawSteps = raw.steps && typeof raw.steps === 'object' ? raw.steps : {};
  for (const stepId of ORIENTATION_STEP_IDS) {
    const entry = rawSteps[stepId];
    if (entry && typeof entry === 'object') {
      normalizedSteps[stepId] = {
        done: entry.done === true,
        ...(typeof entry.done_at === 'string' && entry.done_at ? { done_at: entry.done_at } : {}),
        ...(typeof entry.artifact_ref === 'string' && entry.artifact_ref ? { artifact_ref: entry.artifact_ref } : {}),
      };
    }
  }

  return {
    pack_id: typeof raw.pack_id === 'string' && raw.pack_id ? raw.pack_id : base.pack_id,
    status,
    ...(typeof raw.dismissed_at === 'string' && raw.dismissed_at ? { dismissed_at: raw.dismissed_at } : {}),
    ...(typeof raw.completed_at === 'string' && raw.completed_at ? { completed_at: raw.completed_at } : {}),
    steps: normalizedSteps,
  };
}

export function getOrientationState(profile, storage = null) {
  const fromProfile = profile?.preferences?.teacher_orientation;
  if (fromProfile && typeof fromProfile === 'object') {
    return normalizeOrientationState(fromProfile);
  }
  if (storage) {
    try {
      const saved = storage.getItem(ORIENTATION_STORAGE_KEY);
      if (saved) {
        return normalizeOrientationState(JSON.parse(saved));
      }
    } catch {
      // Ignore corrupt localStorage entries.
    }
  }
  return createEmptyOrientationState();
}

export function persistLocalOrientationState(state, storage = null) {
  const target = storage || (typeof window !== 'undefined' ? window.localStorage : null);
  if (!target) return;
  try {
    target.setItem(ORIENTATION_STORAGE_KEY, JSON.stringify(normalizeOrientationState(state)));
  } catch {
    // Ignore storage quota errors.
  }
}

export function getProgressMetrics(rawState) {
  const state = normalizeOrientationState(rawState);
  const completedCount = ORIENTATION_STEP_IDS.reduce(
    (count, stepId) => count + (state.steps[stepId]?.done ? 1 : 0),
    0,
  );
  const totalCount = ORIENTATION_STEP_IDS.length;
  const percent = Math.round((completedCount / totalCount) * 100);
  const nextStepId = ORIENTATION_STEP_IDS.find((stepId) => !state.steps[stepId]?.done) || null;
  const isAllDone = completedCount === totalCount;
  return { completedCount, totalCount, percent, nextStepId, isAllDone };
}

export function shouldShowWelcomeOrientation(session, activeViewMode, storage = null) {
  if (!session?.authenticated || !session?.profile || session?.onboarding_required) {
    return false;
  }
  if (session.profile.kind !== 'teacher') {
    return false;
  }
  if (activeViewMode && activeViewMode !== 'teacher') {
    return false;
  }
  const state = getOrientationState(session.profile, storage);
  if (state.status === 'dismissed' || state.status === 'completed') {
    return false;
  }
  const metrics = getProgressMetrics(state);
  return !metrics.isAllDone;
}

export function shouldShowOrientationPill(session, activeViewMode, storage = null) {
  if (!session?.authenticated || !session?.profile || session?.onboarding_required) {
    return false;
  }
  if (session.profile.kind !== 'teacher') {
    return false;
  }
  if (activeViewMode && activeViewMode !== 'teacher') {
    return false;
  }
  const state = getOrientationState(session.profile, storage);
  const metrics = getProgressMetrics(state);
  if (metrics.isAllDone || state.status === 'completed') {
    return false;
  }
  return state.status === 'dismissed';
}

export function buildStepDonePatch(currentState, stepId, artifactRef = '', nowIso = new Date().toISOString()) {
  if (!ORIENTATION_STEP_IDS.includes(stepId)) {
    throw new Error(`Unknown orientation step: ${stepId}`);
  }
  const base = normalizeOrientationState(currentState);
  const nextSteps = {
    ...base.steps,
    [stepId]: {
      done: true,
      done_at: nowIso,
      ...(artifactRef ? { artifact_ref: String(artifactRef).slice(0, 160) } : {}),
    },
  };
  const completedCount = ORIENTATION_STEP_IDS.reduce(
    (count, id) => count + (nextSteps[id]?.done ? 1 : 0),
    0,
  );
  const isAllDone = completedCount === ORIENTATION_STEP_IDS.length;
  const pack = getStarterPack(base.pack_id);
  return {
    pack_id: pack.id,
    status: isAllDone ? 'completed' : 'in_progress',
    dismissed_at: null,
    completed_at: isAllDone ? nowIso : null,
    steps: {
      [stepId]: nextSteps[stepId],
    },
  };
}

export function buildDismissPatch(currentState, nowIso = new Date().toISOString()) {
  const base = normalizeOrientationState(currentState);
  return {
    pack_id: base.pack_id,
    status: 'dismissed',
    dismissed_at: nowIso,
  };
}

export function buildResumePatch(currentState) {
  const base = normalizeOrientationState(currentState);
  const metrics = getProgressMetrics(base);
  return {
    pack_id: base.pack_id,
    status: metrics.isAllDone ? 'completed' : (metrics.completedCount > 0 ? 'in_progress' : 'not_started'),
    dismissed_at: null,
  };
}

export function buildResetPatch(currentState) {
  const base = normalizeOrientationState(currentState);
  const resetSteps = {};
  for (const stepId of ORIENTATION_STEP_IDS) {
    resetSteps[stepId] = {
      done: false,
      done_at: null,
      artifact_ref: null,
    };
  }
  return {
    pack_id: base.pack_id,
    status: 'not_started',
    dismissed_at: null,
    completed_at: null,
    steps: resetSteps,
  };
}

export function canResetOrientation(session, activeViewMode) {
  if (!session?.authenticated || !session?.profile || session?.onboarding_required) {
    return false;
  }
  if (session.profile.kind !== 'teacher') {
    return false;
  }
  if (activeViewMode && activeViewMode !== 'teacher') {
    return false;
  }
  return true;
}

export function readOrientationFromSearchParams(searchParams, fallbackStep = '') {
  if (!searchParams || typeof searchParams.get !== 'function') {
    return { isFromOrientation: false, orientationStep: fallbackStep };
  }
  const fromParam = searchParams.get('from');
  const legacyFlag = searchParams.get('orientation');
  const isFromOrientation = fromParam === 'orientation' || legacyFlag === '1';

  const explicitStep = searchParams.get('orientation_step');
  const legacyStep = searchParams.get('step');
  let orientationStep = fallbackStep;
  if (explicitStep && ORIENTATION_STEP_IDS.includes(explicitStep)) {
    orientationStep = explicitStep;
  } else if (legacyStep && ORIENTATION_STEP_IDS.includes(legacyStep)) {
    orientationStep = legacyStep;
  }
  return { isFromOrientation, orientationStep };
}

export function getNextOrientationTask(rawState, currentStepId = '', packOverride = null) {
  const state = normalizeOrientationState(rawState);
  const pack = packOverride || getStarterPack(state.pack_id);
  const alreadyCompleted = Boolean(currentStepId && state.steps?.[currentStepId]?.done);

  const remainingSteps = (pack.steps || []).filter(
    (step) => step.id !== currentStepId && !state.steps?.[step.id]?.done,
  );

  if (remainingSteps.length > 0) {
    const nextStep = remainingSteps[0];
    return {
      kind: 'next_step',
      step: nextStep,
      label: nextStep.nextCta || `Next: ${nextStep.cta || nextStep.title}`,
    };
  }

  if (!alreadyCompleted && ORIENTATION_STEP_IDS.includes(currentStepId)) {
    return {
      kind: 'claim_badge',
      step: null,
      label: `Claim ${pack.badgeTitle || 'Ready to Teach'} Badge`,
    };
  }

  return {
    kind: 'return_hub',
    step: null,
    label: 'Back to Starter Kit',
  };
}

export function getActiveOrientationStep(rawState, packOverride = null) {
  const state = normalizeOrientationState(rawState);
  const pack = packOverride || getStarterPack(state.pack_id);
  const steps = pack.steps || [];
  const nextIndex = steps.findIndex((step) => !state.steps?.[step.id]?.done);
  if (nextIndex === -1) {
    return { step: null, stepNumber: steps.length, totalSteps: steps.length };
  }
  return {
    step: steps[nextIndex],
    stepNumber: nextIndex + 1,
    totalSteps: steps.length,
  };
}

export function getFirstName(displayName) {
  const raw = String(displayName || '').trim();
  if (!raw) return 'Teacher';
  return raw.split(/\s+/)[0] || 'Teacher';
}
