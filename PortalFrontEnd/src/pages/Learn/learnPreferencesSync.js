export const PREFERENCE_STORAGE_KEYS = Object.freeze({
  THEME: 'portal-theme',
  VIEW_MODE: 'genesis_learn_view_mode_v1',
  LEARNER_LEVEL: 'genesis_learner_level_v1',
  NOTES_LAST_LEVEL: 'genesis_notes_studio_last_level',
  LESSON_WEEK_PREFS: 'genesis_lesson_week_preferences',
  LESSON_TEMPLATE: 'genesis_lesson_plan_template',
  LEARNER_PRACTICE: 'genesis_learner_practice_v1',
  LEARNER_LESSONS: 'genesis_learner_lessons_v1',
  LEARNER_GOAL_HISTORY: 'genesis_learner_goal_history_v1',
  SOUND_MUTED: 'genesis_sound_muted',
  SOUND_VOLUME: 'genesis_sound_volume',
  SOUND_CATEGORIES: 'genesis_sound_categories',
  MUSIC_ENABLED: 'genesis_learner_music_enabled',
  VIBRATION_ENABLED: 'genesis_learner_vibration_enabled',
  VOICE_TUTOR_AUDIO: 'genesis-voice-tutor-audio-settings-v1',
  QUESTION_PROJECTION: 'questionProjectionSettings',
  TEACHER_ORIENTATION: 'genesis_teacher_orientation_v1',
});

export const USER_LOCAL_CACHE_KEYS = Object.freeze([
  PREFERENCE_STORAGE_KEYS.VIEW_MODE,
  PREFERENCE_STORAGE_KEYS.LEARNER_LEVEL,
  PREFERENCE_STORAGE_KEYS.NOTES_LAST_LEVEL,
  PREFERENCE_STORAGE_KEYS.LESSON_WEEK_PREFS,
  PREFERENCE_STORAGE_KEYS.LESSON_TEMPLATE,
  PREFERENCE_STORAGE_KEYS.LEARNER_PRACTICE,
  PREFERENCE_STORAGE_KEYS.LEARNER_LESSONS,
  PREFERENCE_STORAGE_KEYS.LEARNER_GOAL_HISTORY,
  PREFERENCE_STORAGE_KEYS.SOUND_MUTED,
  PREFERENCE_STORAGE_KEYS.SOUND_VOLUME,
  PREFERENCE_STORAGE_KEYS.SOUND_CATEGORIES,
  PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED,
  PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED,
  PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO,
  PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION,
  PREFERENCE_STORAGE_KEYS.TEACHER_ORIENTATION,
]);

export const NACCA_GRADE_GROUPS = Object.freeze([
  { label: 'Kindergarten', levels: ['KG 1', 'KG 2'] },
  { label: 'Lower Primary', levels: ['Basic 1', 'Basic 2', 'Basic 3'] },
  { label: 'Upper Primary', levels: ['Basic 4', 'Basic 5', 'Basic 6'] },
  { label: 'Junior High School (JHS)', levels: ['JHS 1', 'JHS 2', 'JHS 3'] },
  { label: 'Senior High School (SHS)', levels: ['SHS 1', 'SHS 2', 'SHS 3'] },
]);

export const NACCA_GRADE_LEVELS = Object.freeze(
  NACCA_GRADE_GROUPS.flatMap((group) => group.levels),
);

export const NACCA_SUBJECTS = Object.freeze([
  'Mathematics',
  'English Language',
  'Science',
  'Computing',
  'Social Studies',
  'Our World and Our People',
  'Religious and Moral Education',
  'Creative Arts and Design',
  'Career Technology',
  'History',
  'Ghanaian Language',
  'French',
  'Physical and Health Education',
  'Integrated Science',
  'Core Mathematics',
  'Elective Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Geography',
  'Literature in English',
]);

export const GHANAIAN_DIALECTS = Object.freeze([
  'Asante Twi',
  'Akuapem Twi',
  'Fante',
  'Ewe',
  'Ga',
  'Dangme',
  'Dagbani',
  'Nzema',
  'Kasem',
  'Gonja',
  'Dagaare',
]);

export const LESSON_TERMS = Object.freeze(['Term 1', 'Term 2', 'Term 3']);

export const VOICE_TUTOR_VOICES = Object.freeze(['Kore', 'Aoede', 'Puck', 'Zephyr', 'Charon']);

export const VOICE_TUTOR_RATES = Object.freeze([0.9, 1, 1.1]);

const DEFAULT_SOUND_CATEGORIES = Object.freeze({
  ui: true,
  feedback: true,
  notifications: true,
  learning: true,
});

const SHALLOW_OBJECT_PREF_KEYS = new Set([
  'sound_categories',
  'voice_tutor_audio',
  'question_projection',
]);

const registeredAdapters = {
  isAuthenticated: null,
  updatePreferences: null,
  setTheme: null,
  setSoundMuted: null,
  setSoundVolume: null,
  setSoundCategoryEnabled: null,
};

let pendingPatch = null;
let pendingTimer = null;
let pendingWaiters = [];

function getSafeStorage(overrideStorage) {
  if (overrideStorage !== undefined) return overrideStorage;
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readJsonFromStorage(storage, key) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function safeSetItem(storage, key, value) {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(storage, key) {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function emitSameTabStorageUpdate(key, newValue) {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    if (typeof window.StorageEvent === 'function') {
      window.dispatchEvent(new window.StorageEvent('storage', { key, newValue }));
    }
  } catch {
    // Some browsers disallow constructing StorageEvent directly; ignore safely.
  }
}

export function registerPreferenceSyncAdapters(adapters = {}) {
  if ('isAuthenticated' in adapters) {
    registeredAdapters.isAuthenticated = typeof adapters.isAuthenticated === 'function' ? adapters.isAuthenticated : null;
  }
  if ('updatePreferences' in adapters) {
    registeredAdapters.updatePreferences = typeof adapters.updatePreferences === 'function' ? adapters.updatePreferences : null;
  }
  if ('setTheme' in adapters) {
    registeredAdapters.setTheme = typeof adapters.setTheme === 'function' ? adapters.setTheme : null;
  }
  if ('setSoundMuted' in adapters) {
    registeredAdapters.setSoundMuted = typeof adapters.setSoundMuted === 'function' ? adapters.setSoundMuted : null;
  }
  if ('setSoundVolume' in adapters) {
    registeredAdapters.setSoundVolume = typeof adapters.setSoundVolume === 'function' ? adapters.setSoundVolume : null;
  }
  if ('setSoundCategoryEnabled' in adapters) {
    registeredAdapters.setSoundCategoryEnabled = typeof adapters.setSoundCategoryEnabled === 'function'
      ? adapters.setSoundCategoryEnabled
      : null;
  }
}

/**
 * Extract the 9-digit Ghana local mobile number (without leading 0 or +233).
 * Preserves 023 (Glo) prefixes like 233xxxxxx — only strips country code 233 when
 * the input explicitly starts with '+233' or contains at least 12 digits starting with '233'.
 */
export function extractGhanaLocalDigits(value) {
  const raw = String(value || '').trim();
  let digits = raw.replace(/\D/g, '');
  if (raw.startsWith('+233') || (digits.startsWith('233') && digits.length >= 12)) {
    digits = digits.slice(3);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, 9);
}

export function formatGhanaLocalDigits(digits) {
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 9)}`;
}

export function toGhanaE164(digits) {
  return digits ? `+233${digits}` : '';
}

export function resolveEffectiveTheme(themePreference, matchMediaFn) {
  const normalized = String(themePreference || '').trim().toLowerCase();
  if (normalized === 'light' || normalized === 'dark') {
    return normalized;
  }
  if (normalized === 'system') {
    const matcher = typeof matchMediaFn === 'function'
      ? matchMediaFn
      : (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? (query) => window.matchMedia(query)
        : null);
    if (matcher) {
      try {
        return matcher('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
      } catch {
        return 'dark';
      }
    }
    return 'dark';
  }
  return null;
}

export function formatSessionCountdown(expiresAt, nowMs = Date.now()) {
  if (!expiresAt) {
    return {
      expired: false,
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      label: 'Active 7-day session',
      formattedDate: '',
      isSoon: false,
    };
  }
  const expiresMs = Date.parse(expiresAt);
  if (!Number.isFinite(expiresMs)) {
    return {
      expired: false,
      remainingMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      label: 'Active 7-day session',
      formattedDate: '',
      isSoon: false,
    };
  }
  const remainingMs = Math.max(0, expiresMs - nowMs);
  const expired = remainingMs <= 0;
  const totalMinutes = Math.floor(remainingMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let formattedDate = '';
  try {
    formattedDate = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(expiresMs));
  } catch {
    formattedDate = new Date(expiresMs).toISOString();
  }

  let label = 'Session expired';
  if (!expired) {
    if (days >= 1) {
      label = `Expires in ${days}d ${hours}h`;
    } else if (hours >= 1) {
      label = `Expires in ${hours}h ${minutes}m`;
    } else {
      label = `Expires in ${Math.max(1, minutes)}m`;
    }
  }

  return {
    expired,
    remainingMs,
    days,
    hours,
    minutes,
    label,
    formattedDate,
    isSoon: !expired && remainingMs < 24 * 60 * 60 * 1000,
  };
}

export function getProfileToolDefaults(profile) {
  if (!profile || typeof profile !== 'object') {
    return {
      gradeLevel: '',
      subjects: [],
      preferredDialect: '',
      schoolName: '',
      lessonTerm: '',
      lessonClassStream: '',
      lessonTemplate: '',
      workspaceMode: '',
    };
  }

  const prefs = profile.preferences && typeof profile.preferences === 'object' ? profile.preferences : {};
  const gradeLevel = typeof profile.grade_level === 'string' ? profile.grade_level.trim() : '';
  const subjects = Array.isArray(profile.subjects)
    ? profile.subjects
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
    : [];
  const preferredDialect = typeof profile.preferred_dialect === 'string' ? profile.preferred_dialect.trim() : '';
  const schoolName = typeof profile.school_name === 'string' ? profile.school_name.trim() : '';
  const lessonTerm = typeof prefs.lesson_term === 'string' ? prefs.lesson_term.trim() : '';
  const lessonClassStream = typeof prefs.lesson_class_stream === 'string' ? prefs.lesson_class_stream.trim() : '';
  const lessonTemplate = typeof prefs.lesson_template === 'string' ? prefs.lesson_template.trim() : '';

  const rawWorkspaceMode = String(prefs.workspace_mode || profile.kind || '').trim().toLowerCase();
  const workspaceMode = rawWorkspaceMode === 'teacher' || rawWorkspaceMode === 'learner' ? rawWorkspaceMode : '';

  return {
    gradeLevel,
    subjects,
    preferredDialect,
    schoolName,
    lessonTerm,
    lessonClassStream,
    lessonTemplate,
    workspaceMode,
  };
}

export function hydrateLocalPreferencesFromProfile(profile, options = {}) {
  const hydratedKeys = [];
  if (!profile || typeof profile !== 'object') {
    return { hydratedKeys };
  }

  const usingCustomStorage = options.storage !== undefined;
  const storage = getSafeStorage(options.storage);
  const prefs = profile.preferences && typeof profile.preferences === 'object' ? profile.preferences : {};

  // 1. Theme -> useThemeStore / portal-theme
  const effectiveTheme = resolveEffectiveTheme(prefs.theme, options.matchMedia);
  if (effectiveTheme) {
    const setThemeFn = options.setTheme ?? (!usingCustomStorage ? registeredAdapters.setTheme : null);
    if (typeof setThemeFn === 'function') {
      try {
        setThemeFn(effectiveTheme);
      } catch {
        // Ignore store listener errors.
      }
    }
    if (!setThemeFn || usingCustomStorage) {
      safeSetItem(
        storage,
        PREFERENCE_STORAGE_KEYS.THEME,
        JSON.stringify({ state: { theme: effectiveTheme }, version: 0 }),
      );
    }
    if (!usingCustomStorage && typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-theme', effectiveTheme);
    }
    hydratedKeys.push(PREFERENCE_STORAGE_KEYS.THEME);
  }

  // 2. Grade level -> Learner Practice & Notes Studio
  const gradeLevel = typeof profile.grade_level === 'string' ? profile.grade_level.trim() : '';
  if (gradeLevel) {
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.LEARNER_LEVEL, gradeLevel)) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.LEARNER_LEVEL);
    }
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.NOTES_LAST_LEVEL, gradeLevel)) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.NOTES_LAST_LEVEL);
    }
  }

  // 3. Lesson week preferences (term & class stream)
  const hasLessonTerm = typeof prefs.lesson_term === 'string';
  const hasClassStream = typeof prefs.lesson_class_stream === 'string';
  if (hasLessonTerm || hasClassStream) {
    const existing = readJsonFromStorage(storage, PREFERENCE_STORAGE_KEYS.LESSON_WEEK_PREFS);
    const mergedWeekPrefs = {
      term: hasLessonTerm ? prefs.lesson_term.trim() : (typeof existing.term === 'string' ? existing.term : ''),
      classStream: hasClassStream
        ? prefs.lesson_class_stream.trim()
        : (typeof existing.classStream === 'string' ? existing.classStream : ''),
    };
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.LESSON_WEEK_PREFS, JSON.stringify(mergedWeekPrefs))) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.LESSON_WEEK_PREFS);
    }
  }

  // 4. Lesson plan template
  if (typeof prefs.lesson_template === 'string' && prefs.lesson_template.trim()) {
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.LESSON_TEMPLATE, prefs.lesson_template.trim())) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.LESSON_TEMPLATE);
    }
  }

  // 5. Sound muted
  if (typeof prefs.sound_muted === 'boolean') {
    const serialized = prefs.sound_muted ? 'true' : 'false';
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.SOUND_MUTED, serialized)) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.SOUND_MUTED);
    }
    const setMutedFn = options.setSoundMuted ?? (!usingCustomStorage ? registeredAdapters.setSoundMuted : null);
    if (typeof setMutedFn === 'function') {
      try {
        setMutedFn(prefs.sound_muted);
      } catch {
        // Ignore sound engine runtime errors.
      }
    }
  }

  // 6. Sound volume
  if (typeof prefs.sound_volume === 'number' && Number.isFinite(prefs.sound_volume)) {
    const clamped = Math.min(1, Math.max(0, Math.round(prefs.sound_volume * 100) / 100));
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.SOUND_VOLUME, String(clamped))) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.SOUND_VOLUME);
    }
    const setVolumeFn = options.setSoundVolume ?? (!usingCustomStorage ? registeredAdapters.setSoundVolume : null);
    if (typeof setVolumeFn === 'function') {
      try {
        setVolumeFn(clamped);
      } catch {
        // Ignore sound engine runtime errors.
      }
    }
  }

  // 7. Sound categories
  if (prefs.sound_categories && typeof prefs.sound_categories === 'object' && !Array.isArray(prefs.sound_categories)) {
    const existing = readJsonFromStorage(storage, PREFERENCE_STORAGE_KEYS.SOUND_CATEGORIES);
    const mergedCategories = { ...DEFAULT_SOUND_CATEGORIES, ...existing };
    for (const [category, enabled] of Object.entries(prefs.sound_categories)) {
      if (typeof enabled === 'boolean') {
        mergedCategories[category] = enabled;
      }
    }
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.SOUND_CATEGORIES, JSON.stringify(mergedCategories))) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.SOUND_CATEGORIES);
    }
    const setCategoryFn = options.setSoundCategoryEnabled
      ?? (!usingCustomStorage ? registeredAdapters.setSoundCategoryEnabled : null);
    if (typeof setCategoryFn === 'function') {
      for (const [category, enabled] of Object.entries(prefs.sound_categories)) {
        if (typeof enabled === 'boolean') {
          try {
            setCategoryFn(category, enabled);
          } catch {
            // Ignore sound engine runtime errors.
          }
        }
      }
    }
  }

  // 8. Learner music enabled
  if (typeof prefs.music_enabled === 'boolean') {
    const serialized = String(prefs.music_enabled);
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED, serialized)) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED);
    }
    if (!usingCustomStorage) {
      emitSameTabStorageUpdate(PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED, serialized);
    }
  }

  // 9. Learner vibration enabled
  if (typeof prefs.vibration_enabled === 'boolean') {
    const serialized = String(prefs.vibration_enabled);
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED, serialized)) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED);
    }
    if (!usingCustomStorage) {
      emitSameTabStorageUpdate(PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED, serialized);
    }
  }

  // 10. Voice tutor audio settings
  if (prefs.voice_tutor_audio && typeof prefs.voice_tutor_audio === 'object' && !Array.isArray(prefs.voice_tutor_audio)) {
    const existing = readJsonFromStorage(storage, PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO);
    const mergedVoice = { ...existing, ...prefs.voice_tutor_audio };
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO, JSON.stringify(mergedVoice))) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO);
    }
  }

  // 11. Question projection settings
  if (prefs.question_projection && typeof prefs.question_projection === 'object' && !Array.isArray(prefs.question_projection)) {
    const existing = readJsonFromStorage(storage, PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION);
    const mergedProjection = { ...existing, ...prefs.question_projection };
    if (safeSetItem(storage, PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION, JSON.stringify(mergedProjection))) {
      hydratedKeys.push(PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION);
    }
  }

  return { hydratedKeys };
}

export function clearUserLocalCachesOnLogout(options = {}) {
  cancelPendingPreferenceSync();
  const storage = getSafeStorage(options.storage);
  const clearedKeys = [];
  for (const key of USER_LOCAL_CACHE_KEYS) {
    if (safeRemoveItem(storage, key)) {
      clearedKeys.push(key);
    }
  }
  return { clearedKeys };
}

function mergePatches(base, incoming) {
  const next = { ...(base || {}) };
  for (const [key, value] of Object.entries(incoming || {})) {
    if (
      SHALLOW_OBJECT_PREF_KEYS.has(key)
      && value
      && typeof value === 'object'
      && !Array.isArray(value)
      && next[key]
      && typeof next[key] === 'object'
      && !Array.isArray(next[key])
    ) {
      next[key] = { ...next[key], ...value };
    } else {
      next[key] = value;
    }
  }
  return next;
}

export function cancelPendingPreferenceSync() {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  pendingPatch = null;
  const waiters = pendingWaiters;
  pendingWaiters = [];
  for (const resolve of waiters) {
    resolve(null);
  }
}

export async function flushPendingPreferenceSync(options = {}) {
  if (pendingTimer !== null) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  const patchToSend = pendingPatch;
  const waiters = pendingWaiters;
  pendingPatch = null;
  pendingWaiters = [];

  if (!patchToSend || Object.keys(patchToSend).length === 0) {
    for (const resolve of waiters) resolve(null);
    return null;
  }

  const checkAuth = options.isAuthenticated ?? registeredAdapters.isAuthenticated;
  const authenticated = typeof checkAuth === 'function' ? Boolean(checkAuth()) : Boolean(checkAuth);
  if (!authenticated) {
    for (const resolve of waiters) resolve(null);
    return null;
  }

  const sender = options.updatePreferences ?? registeredAdapters.updatePreferences;
  if (typeof sender !== 'function') {
    for (const resolve of waiters) resolve(null);
    return null;
  }

  try {
    const result = await sender(patchToSend);
    for (const resolve of waiters) resolve(result);
    return result;
  } catch (error) {
    if (typeof options.onError === 'function') {
      options.onError(error);
    } else {
      console.warn('Could not sync Learn preference patch.', error);
    }
    for (const resolve of waiters) resolve(null);
    return null;
  }
}

export function syncPreferencePatch(patch, options = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).length === 0) {
    return Promise.resolve(null);
  }

  const checkAuth = options.isAuthenticated ?? registeredAdapters.isAuthenticated;
  const authenticated = typeof checkAuth === 'function' ? Boolean(checkAuth()) : Boolean(checkAuth);
  if (!authenticated) {
    return Promise.resolve(null);
  }

  pendingPatch = mergePatches(pendingPatch, patch);

  if (options.immediate) {
    return flushPendingPreferenceSync(options);
  }

  const delayMs = typeof options.delayMs === 'number' && options.delayMs >= 0 ? options.delayMs : 300;
  return new Promise((resolve) => {
    pendingWaiters.push(resolve);
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
    }
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      flushPendingPreferenceSync(options);
    }, delayMs);
  });
}
