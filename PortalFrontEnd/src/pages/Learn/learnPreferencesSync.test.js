import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PREFERENCE_STORAGE_KEYS,
  USER_LOCAL_CACHE_KEYS,
  cancelPendingPreferenceSync,
  clearUserLocalCachesOnLogout,
  extractGhanaLocalDigits,
  formatSessionCountdown,
  getProfileToolDefaults,
  hydrateLocalPreferencesFromProfile,
  registerPreferenceSyncAdapters,
  resolveEffectiveTheme,
  syncPreferencePatch,
} from './learnPreferencesSync.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    keys() {
      return [...map.keys()];
    },
  };
}

test('extractGhanaLocalDigits preserves 023 Glo prefix and strips +233 / 12-digit country code', () => {
  // 9-digit local Glo number starting with 233 (from 0233xxxxxx) must NEVER be truncated
  assert.equal(extractGhanaLocalDigits('233123456'), '233123456');
  assert.equal(extractGhanaLocalDigits('23 312 3456'), '233123456');
  assert.equal(extractGhanaLocalDigits('0233123456'), '233123456');
  assert.equal(extractGhanaLocalDigits('023 312 3456'), '233123456');

  // Explicit +233 international prefix strips 233
  assert.equal(extractGhanaLocalDigits('+233233123456'), '233123456');
  assert.equal(extractGhanaLocalDigits('+233 23 312 3456'), '233123456');
  assert.equal(extractGhanaLocalDigits('+233 023 312 3456'), '233123456');
  assert.equal(extractGhanaLocalDigits('+233241234567'), '241234567');

  // 12-digit country-code format without '+' strips leading 233
  assert.equal(extractGhanaLocalDigits('233233123456'), '233123456');
  assert.equal(extractGhanaLocalDigits('233241234567'), '241234567');

  // Standard 10-digit local numbers with leading 0
  assert.equal(extractGhanaLocalDigits('0241234567'), '241234567');
  assert.equal(extractGhanaLocalDigits('055 987 6543'), '559876543');
});

test('hydrateLocalPreferencesFromProfile syncs profile and preferences into all expected localStorage keys', () => {
  const storage = createMemoryStorage();
  const appliedThemes = [];
  const mutedCalls = [];
  const volumeCalls = [];
  const categoryCalls = [];

  const profile = {
    id: 'prof-1',
    kind: 'teacher',
    display_name: 'Mr. Mensah',
    grade_level: 'JHS 2',
    subjects: ['Mathematics', 'Computing'],
    school_name: 'Achimota Basic School',
    preferred_dialect: 'Asante Twi',
    preferences: {
      theme: 'light',
      workspace_mode: 'teacher',
      lesson_term: 'Term 2',
      lesson_class_stream: 'B',
      lesson_template: 'classic',
      sound_muted: true,
      sound_volume: 0.65,
      sound_categories: { ui: false, learning: true },
      music_enabled: false,
      vibration_enabled: true,
      voice_tutor_audio: { aiVoice: 'Aoede', rate: 1.1 },
      question_projection: { defaultMode: 'timed', textSize: 1.75, autoReadOnNext: false },
    },
  };

  hydrateLocalPreferencesFromProfile(profile, {
    storage,
    setTheme: (theme) => appliedThemes.push(theme),
    setSoundMuted: (muted) => mutedCalls.push(muted),
    setSoundVolume: (vol) => volumeCalls.push(vol),
    setSoundCategoryEnabled: (cat, enabled) => categoryCalls.push([cat, enabled]),
  });

  assert.deepEqual(appliedThemes, ['light']);
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCE_STORAGE_KEYS.THEME)), {
    state: { theme: 'light' },
    version: 0,
  });
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.LEARNER_LEVEL), 'JHS 2');
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.NOTES_LAST_LEVEL), 'JHS 2');
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCE_STORAGE_KEYS.LESSON_WEEK_PREFS)), {
    term: 'Term 2',
    classStream: 'B',
  });
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.LESSON_TEMPLATE), 'classic');
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.SOUND_MUTED), 'true');
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.SOUND_VOLUME), '0.65');
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCE_STORAGE_KEYS.SOUND_CATEGORIES)), {
    ui: false,
    feedback: true,
    notifications: true,
    learning: true,
  });
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED), 'false');
  assert.equal(storage.getItem(PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED), 'true');
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO)), {
    aiVoice: 'Aoede',
    rate: 1.1,
  });
  assert.deepEqual(JSON.parse(storage.getItem(PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION)), {
    defaultMode: 'timed',
    textSize: 1.75,
    autoReadOnNext: false,
  });

  assert.deepEqual(mutedCalls, [true]);
  assert.deepEqual(volumeCalls, [0.65]);
  assert.deepEqual(categoryCalls, [['ui', false], ['learning', true]]);
});

test('resolveEffectiveTheme handles light, dark, system, and empty values', () => {
  assert.equal(resolveEffectiveTheme('light'), 'light');
  assert.equal(resolveEffectiveTheme('DARK'), 'dark');
  assert.equal(resolveEffectiveTheme('system', () => ({ matches: true })), 'light');
  assert.equal(resolveEffectiveTheme('system', () => ({ matches: false })), 'dark');
  assert.equal(resolveEffectiveTheme(''), null);
});

test('clearUserLocalCachesOnLogout clears all 15 user-specific caches while preserving unrelated keys', () => {
  const initial = { 'unrelated-key': 'keep-me' };
  for (const key of USER_LOCAL_CACHE_KEYS) {
    initial[key] = 'user-data';
  }
  const storage = createMemoryStorage(initial);

  const { clearedKeys } = clearUserLocalCachesOnLogout({ storage });
  assert.equal(clearedKeys.length, 15);

  for (const key of USER_LOCAL_CACHE_KEYS) {
    assert.equal(storage.getItem(key), null, `Expected ${key} to be removed`);
  }
  assert.equal(storage.getItem('unrelated-key'), 'keep-me');
});

test('getProfileToolDefaults extracts clean defaults for tools and handles empty/null profiles', () => {
  assert.deepEqual(getProfileToolDefaults(null), {
    gradeLevel: '',
    subjects: [],
    preferredDialect: '',
    schoolName: '',
    lessonTerm: '',
    lessonClassStream: '',
    lessonTemplate: '',
    workspaceMode: '',
  });

  const defaults = getProfileToolDefaults({
    kind: 'teacher',
    grade_level: '  Basic 6 ',
    subjects: [' Mathematics ', '', 'Science'],
    preferred_dialect: ' Akuapem Twi ',
    school_name: ' Presbyterian Basic ',
    preferences: {
      lesson_term: 'Term 1',
      lesson_class_stream: 'Gold',
      lesson_template: 'template_1',
      workspace_mode: 'learner',
    },
  });

  assert.deepEqual(defaults, {
    gradeLevel: 'Basic 6',
    subjects: ['Mathematics', 'Science'],
    preferredDialect: 'Akuapem Twi',
    schoolName: 'Presbyterian Basic',
    lessonTerm: 'Term 1',
    lessonClassStream: 'Gold',
    lessonTemplate: 'template_1',
    workspaceMode: 'learner',
  });

  // Falls back to profile.kind when workspace_mode preference is unset
  assert.equal(getProfileToolDefaults({ kind: 'learner', preferences: {} }).workspaceMode, 'learner');
});

test('syncPreferencePatch is a no-op for guests and debounces/coalesces patches for authenticated users', async () => {
  const sent = [];
  registerPreferenceSyncAdapters({
    isAuthenticated: () => false,
    updatePreferences: async (patch) => {
      sent.push(patch);
      return { ok: true, patch };
    },
  });

  const guestResult = await syncPreferencePatch({ theme: 'light' }, { delayMs: 10 });
  assert.equal(guestResult, null);
  assert.equal(sent.length, 0);

  // Authenticated coalescing across rapid calls
  registerPreferenceSyncAdapters({
    isAuthenticated: () => true,
    updatePreferences: async (patch) => {
      sent.push(patch);
      return { ok: true, patch };
    },
  });

  const p1 = syncPreferencePatch({ sound_volume: 0.4, sound_categories: { ui: false } }, { delayMs: 25 });
  const p2 = syncPreferencePatch({ sound_volume: 0.8, sound_categories: { learning: false } }, { delayMs: 25 });
  const [r1, r2] = await Promise.all([p1, p2]);

  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0], {
    sound_volume: 0.8,
    sound_categories: { ui: false, learning: false },
  });
  assert.deepEqual(r1, r2);

  // Clean up adapters after test
  cancelPendingPreferenceSync();
  registerPreferenceSyncAdapters({ isAuthenticated: null, updatePreferences: null });
});

test('formatSessionCountdown computes days/hours and flags sessions expiring within 24h', () => {
  const now = Date.parse('2026-12-01T12:00:00Z');
  const sixDaysLater = '2026-12-07T15:30:00Z';
  const res = formatSessionCountdown(sixDaysLater, now);
  assert.equal(res.expired, false);
  assert.equal(res.days, 6);
  assert.equal(res.hours, 3);
  assert.equal(res.label, 'Expires in 6d 3h');
  assert.equal(res.isSoon, false);

  const soon = formatSessionCountdown('2026-12-01T18:15:00Z', now);
  assert.equal(soon.expired, false);
  assert.equal(soon.isSoon, true);
  assert.equal(soon.label, 'Expires in 6h 15m');

  const past = formatSessionCountdown('2026-11-30T12:00:00Z', now);
  assert.equal(past.expired, true);
  assert.equal(past.label, 'Session expired');
});
