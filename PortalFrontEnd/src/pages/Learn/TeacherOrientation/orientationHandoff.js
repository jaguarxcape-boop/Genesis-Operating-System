export const ORIENTATION_HANDOFF_KEY = 'genesis_teacher_orientation_handoff_v1';
export const ORIENTATION_INTRO_SEEN_KEY = 'genesis_teacher_orientation_intro_seen_v1';
const HANDOFF_TTL_MS = 5 * 60 * 1000;

function getSessionStorage(storageOverride = null) {
  if (storageOverride) return storageOverride;
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function writeOrientationHandoff(
  { stepId, prevCount = 0, nextCount = 1, isFinale = false },
  storageOverride = null,
  nowMs = Date.now(),
) {
  const storage = getSessionStorage(storageOverride);
  if (!storage || !stepId) return null;
  const payload = {
    stepId: String(stepId),
    prevCount: Math.max(0, Number(prevCount) || 0),
    nextCount: Math.max(0, Number(nextCount) || 0),
    isFinale: Boolean(isFinale),
    timestamp: nowMs,
  };
  try {
    storage.setItem(ORIENTATION_HANDOFF_KEY, JSON.stringify(payload));
  } catch {
    // Ignore restricted storage errors.
  }
  return payload;
}

export function peekOrientationHandoff(storageOverride = null, nowMs = Date.now()) {
  const storage = getSessionStorage(storageOverride);
  if (!storage) return null;
  try {
    const raw = storage.getItem(ORIENTATION_HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.stepId) return null;
    if (
      !parsed.isFinale
      && typeof parsed.timestamp === 'number'
      && nowMs - parsed.timestamp > HANDOFF_TTL_MS
    ) {
      storage.removeItem(ORIENTATION_HANDOFF_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function consumeOrientationHandoff(storageOverride = null, nowMs = Date.now()) {
  const storage = getSessionStorage(storageOverride);
  const current = peekOrientationHandoff(storage, nowMs);
  if (!current) return null;
  // Keep finale handoff intact until the user explicitly clicks "Enter my workspace".
  if (!current.isFinale && storage) {
    try {
      storage.removeItem(ORIENTATION_HANDOFF_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return current;
}

export function clearOrientationHandoff(storageOverride = null) {
  const storage = getSessionStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(ORIENTATION_HANDOFF_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function hasSeenWelcomeIntro(profileId = 'default', storageOverride = null) {
  const storage = getSessionStorage(storageOverride);
  if (!storage) return false;
  try {
    const raw = storage.getItem(ORIENTATION_INTRO_SEEN_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed && parsed[String(profileId || 'default')]);
  } catch {
    return false;
  }
}

export function markWelcomeIntroSeen(profileId = 'default', storageOverride = null) {
  const storage = getSessionStorage(storageOverride);
  if (!storage) return;
  try {
    const raw = storage.getItem(ORIENTATION_INTRO_SEEN_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const next = parsed && typeof parsed === 'object' ? { ...parsed } : {};
    next[String(profileId || 'default')] = true;
    storage.setItem(ORIENTATION_INTRO_SEEN_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors.
  }
}

export function clearWelcomeIntroSeen(profileId = null, storageOverride = null) {
  const storage = getSessionStorage(storageOverride);
  if (!storage) return;
  try {
    if (!profileId) {
      storage.removeItem(ORIENTATION_INTRO_SEEN_KEY);
      return;
    }
    const raw = storage.getItem(ORIENTATION_INTRO_SEEN_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      delete parsed[String(profileId)];
      storage.setItem(ORIENTATION_INTRO_SEEN_KEY, JSON.stringify(parsed));
    }
  } catch {
    // Ignore storage errors.
  }
}
