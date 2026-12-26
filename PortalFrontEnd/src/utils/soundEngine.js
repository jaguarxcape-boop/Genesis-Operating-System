/**
 * GenesisOS Sound Engine — Web Audio API
 * 
 * Provides calm, subtle, professional auditory feedback for educational environments.
 * Zero external audio assets, 100% synthesized in-browser, fully offline-ready.
 * Respects user mute preference and system accessibility settings.
 */

const STORAGE_KEY = 'genesis_sound_muted';
const STORAGE_KEY_VOLUME = 'genesis_sound_volume';
const STORAGE_KEY_CATEGORIES = 'genesis_sound_categories';
const DEFAULT_VOLUME = 0.85; // Classroom-ready, clear and loud default

const DEFAULT_CATEGORIES = {
  ui: true,
  feedback: true,
  notifications: true,
  learning: true,
};

const TYPE_TO_CATEGORY = {
  click: 'ui',
  tap: 'ui',
  navigate: 'ui',
  page_enter: 'ui',
  page_back: 'ui',
  panel_open: 'ui',
  panel_close: 'ui',
  step_advance: 'ui',
  select: 'ui',
  toggle: 'ui',
  success: 'feedback',
  error: 'feedback',
  copy: 'feedback',
  delete: 'feedback',
  notify: 'notifications',
  generate: 'learning',
  duo_correct: 'learning',
  duo_incorrect: 'learning',
};

let audioCtx = null;
let masterGain = null;
let compressor = null;
let unlockListenersAttached = false;
const subscribers = new Set();

function isMutedInitial() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getVolumeInitial() {
  if (typeof window === 'undefined') return DEFAULT_VOLUME;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VOLUME);
    if (raw === null || raw === undefined) return DEFAULT_VOLUME;
    const parsed = parseFloat(raw);
    return isNaN(parsed) ? DEFAULT_VOLUME : Math.min(1.0, Math.max(0.0, parsed));
  } catch {
    return DEFAULT_VOLUME;
  }
}

function getCategoriesInitial() {
  if (typeof window === 'undefined') return { ...DEFAULT_CATEGORIES };
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (!raw) return { ...DEFAULT_CATEGORIES };
    return { ...DEFAULT_CATEGORIES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CATEGORIES };
  }
}

let soundMuted = isMutedInitial();
let soundVolume = getVolumeInitial();
let soundCategories = getCategoriesInitial();

function notifySubscribers() {
  subscribers.forEach((callback) => {
    try {
      callback(soundMuted, soundVolume, soundCategories);
    } catch {
      // Ignore subscriber callback errors
    }
  });
}

function attachUnlockListeners() {
  if (unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = true;

  const unlock = () => {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { once: true, passive: true });
  window.addEventListener('keydown', unlock, { once: true, passive: true });
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
      attachUnlockListeners();

      // Dynamics compressor prevents digital clipping when sounds are played loud
      // and provides broadcast-quality perceptual fullness in large rooms
      compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, audioCtx.currentTime);
      compressor.knee.setValueAtTime(15, audioCtx.currentTime);
      compressor.ratio.setValueAtTime(6, audioCtx.currentTime);
      compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
      compressor.release.setValueAtTime(0.12, audioCtx.currentTime);

      masterGain = audioCtx.createGain();
      const currentGain = soundMuted ? 0 : soundVolume;
      masterGain.gain.setValueAtTime(currentGain, audioCtx.currentTime);

      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    } catch (e) {
      console.warn('Could not initialize AudioContext:', e);
      return null;
    }
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  return audioCtx;
}

/**
 * Check if sounds are currently muted.
 */
export function isSoundMuted() {
  return soundMuted;
}

/**
 * Get current volume level (0.0 to 1.0).
 */
export function getSoundVolume() {
  return soundVolume;
}

/**
 * Set sound volume (0.0 to 1.0) and persist to storage.
 */
export function setSoundVolume(volume) {
  const parsed = typeof volume === 'number' && !isNaN(volume) ? volume : DEFAULT_VOLUME;
  soundVolume = Math.min(1.0, Math.max(0.0, Math.round(parsed * 100) / 100));

  try {
    localStorage.setItem(STORAGE_KEY_VOLUME, String(soundVolume));
  } catch {
    // Ignore storage errors
  }

  if (masterGain && audioCtx && !soundMuted) {
    try {
      masterGain.gain.setValueAtTime(soundVolume, audioCtx.currentTime);
    } catch {
      // Ignore audio parameter errors
    }
  }

  notifySubscribers();
  return soundVolume;
}

/**
 * Get current sound category preferences.
 */
export function getSoundCategories() {
  return { ...soundCategories };
}

/**
 * Enable or disable a specific sound category ('ui' | 'feedback' | 'notifications' | 'learning').
 */
export function setSoundCategoryEnabled(category, enabled) {
  if (!(category in DEFAULT_CATEGORIES)) return getSoundCategories();
  soundCategories = { ...soundCategories, [category]: Boolean(enabled) };
  try {
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(soundCategories));
  } catch {
    // Ignore storage errors
  }
  notifySubscribers();
  return getSoundCategories();
}

/**
 * Set sound mute state and persist to storage.
 */
export function setSoundMuted(muted) {
  soundMuted = Boolean(muted);
  try {
    localStorage.setItem(STORAGE_KEY, soundMuted ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }

  if (masterGain && audioCtx) {
    try {
      masterGain.gain.setValueAtTime(soundMuted ? 0 : soundVolume, audioCtx.currentTime);
    } catch {
      // Ignore audio parameter errors
    }
  }

  notifySubscribers();
}

/**
 * Toggle sound mute state.
 */
export function toggleSound() {
  setSoundMuted(!soundMuted);
  return soundMuted;
}

/**
 * Subscribe to sound mute changes (e.g. for header toggle button sync).
 */
export function subscribeSound(callback) {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

/**
 * Play a specific sound feedback type.
 * All sounds are designed to be subtle, calm, and non-distracting for school staff and learners.
 *
 * @param {'click' | 'tap' | 'navigate' | 'select' | 'generate' | 'success' | 'error' | 'copy' | 'toggle' | 'delete' | 'duo_correct' | 'duo_incorrect'} type
 */
export function playSound(type) {
  if (soundMuted) return;

  const category = TYPE_TO_CATEGORY[type];
  if (category && soundCategories[category] === false) return;

  // Respect system reduced-motion / sensory preference if specified
  if (typeof window !== 'undefined' && window.matchMedia) {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // We still allow sound unless user explicitly muted, but keep it minimal
    if (prefersReducedMotion && type === 'navigate') return;
  }

  const ctx = getAudioContext();
  if (!ctx || !masterGain) return;

  const now = ctx.currentTime;

  try {
    switch (type) {
      case 'click':
      case 'tap': {
        // Soft acoustic micro-click (gentle wooden haptic tap)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(950, now);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.025);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.025);
        break;
      }

      case 'navigate': {
        // Subtle airy transition cue (warm breath tone)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(460, now);
        filter.Q.setValueAtTime(1.8, now);

        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.linearRampToValueAtTime(540, now + 0.05);

        gain.gain.setValueAtTime(0.03, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.06);
        break;
      }

      case 'page_enter': {
        // Playful ascending two-note harmonic shimmer when a new page opens
        const notes = [
          { freq: 440, overtone: 880, time: 0.0, dur: 0.11 }, // A4
          { freq: 659.25, overtone: 1318.5, time: 0.045, dur: 0.13 }, // E5
        ];

        notes.forEach(({ freq, overtone, time, dur }) => {
          const noteTime = now + time;
          const baseOsc = ctx.createOscillator();
          const shimmerOsc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          const shimmerGain = ctx.createGain();

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2200, noteTime);

          baseOsc.type = 'sine';
          baseOsc.frequency.setValueAtTime(freq, noteTime);
          shimmerOsc.type = 'triangle';
          shimmerOsc.frequency.setValueAtTime(overtone, noteTime);

          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.065, noteTime + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          shimmerGain.gain.setValueAtTime(0.22, noteTime);

          baseOsc.connect(filter);
          shimmerOsc.connect(shimmerGain);
          shimmerGain.connect(filter);
          filter.connect(gain);
          gain.connect(masterGain);

          baseOsc.start(noteTime);
          shimmerOsc.start(noteTime);
          baseOsc.stop(noteTime + dur);
          shimmerOsc.stop(noteTime + dur);
        });
        break;
      }

      case 'page_back': {
        // Gentle descending two-note resolve when navigating back
        const notes = [
          { freq: 587.33, time: 0.0, dur: 0.08 }, // D5
          { freq: 440, time: 0.04, dur: 0.11 }, // A4
        ];

        notes.forEach(({ freq, time, dur }) => {
          const noteTime = now + time;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);

          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.055, noteTime + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      case 'panel_open': {
        // Soft upward wooden pop for drawers, menus, and accordions opening
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, now);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.065);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.06, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.065);
        break;
      }

      case 'panel_close': {
        // Soft downward tuck when panels collapse or dismiss
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.05, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'step_advance': {
        // Bright marimba-like double chime when advancing steps
        const notes = [
          { freq: 523.25, time: 0.0, dur: 0.085 }, // C5
          { freq: 783.99, time: 0.04, dur: 0.11 }, // G5
        ];

        notes.forEach(({ freq, time, dur }) => {
          const noteTime = now + time;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.015, noteTime + dur);

          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.07, noteTime + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      case 'select': {
        // Crisp haptic selection feedback for dropdowns, radios, pills
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.035);

        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.035);
        break;
      }

      case 'generate': {
        // Ambient calm educational start cue (soft blend of C5 and G5)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, now); // C5
        osc2.frequency.setValueAtTime(783.99, now); // G5

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(masterGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.22);
        osc2.stop(now + 0.22);
        break;
      }

      case 'success': {
        // Harmonic 3-note ascending triad (C5 -> E5 -> G5) — warm, reassuring, dignified
        const notes = [
          { freq: 523.25, time: 0.00, dur: 0.16 }, // C5
          { freq: 659.25, time: 0.07, dur: 0.18 }, // E5
          { freq: 783.99, time: 0.14, dur: 0.26 }, // G5
        ];

        notes.forEach(({ freq, time, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const noteTime = now + time;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);

          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.08, noteTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      case 'error': {
        // Subdued, polite caution chime (two soft low tones) — never jarring or harsh
        const notes = [
          { freq: 330, time: 0.00, dur: 0.12 }, // E4
          { freq: 260, time: 0.09, dur: 0.16 }, // C4
        ];

        notes.forEach(({ freq, time, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const noteTime = now + time;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);

          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.08, noteTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(gain);
          gain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      case 'copy': {
        // Clean, pleasant micro-pop with bright sheen for clipboard actions
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.04);

        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }

      case 'toggle': {
        // Subtle toggle switch tick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(580, now);
        osc.frequency.linearRampToValueAtTime(820, now + 0.02);

        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.025);
        break;
      }

      case 'delete': {
        // Low, respectful soft thud for deletions or discards
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.07);

        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

        osc.connect(gain);
        gain.connect(masterGain);

        osc.start(now);
        osc.stop(now + 0.07);
        break;
      }

      case 'duo_correct': {
        // Duolingo-style signature correct chime: cheerful, bright two-tone ascending bell (G5 -> C6)
        // High classroom presence and clarity, protected by master limiter
        const notes = [
          { freq: 783.99, time: 0.00, dur: 0.15, gainVal: 0.65 }, // G5
          { freq: 1046.50, time: 0.10, dur: 0.38, gainVal: 0.82 }  // C6
        ];

        notes.forEach(({ freq, time, dur, gainVal }) => {
          const osc = ctx.createOscillator();
          const overtone = ctx.createOscillator();
          const noteGain = ctx.createGain();
          const noteTime = now + time;

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, noteTime);

          overtone.type = 'sine';
          overtone.frequency.setValueAtTime(freq * 2, noteTime);

          noteGain.gain.setValueAtTime(0.001, noteTime);
          noteGain.gain.linearRampToValueAtTime(gainVal, noteTime + 0.015);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(noteGain);
          overtone.connect(noteGain);
          noteGain.connect(masterGain);

          osc.start(noteTime);
          overtone.start(noteTime);
          osc.stop(noteTime + dur);
          overtone.stop(noteTime + dur);
        });
        break;
      }

      case 'duo_incorrect': {
        // Duolingo-style signature gentle double boop / down-tone: friendly and non-punitive
        // Audible and distinct in large rooms
        const notes = [
          { startFreq: 260, endFreq: 200, time: 0.00, dur: 0.16, gainVal: 0.60 },
          { startFreq: 190, endFreq: 135, time: 0.12, dur: 0.28, gainVal: 0.70 }
        ];

        notes.forEach(({ startFreq, endFreq, time, dur, gainVal }) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const noteGain = ctx.createGain();
          const noteTime = now + time;

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(550, noteTime);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(startFreq, noteTime);
          osc.frequency.exponentialRampToValueAtTime(endFreq, noteTime + dur);

          noteGain.gain.setValueAtTime(0.001, noteTime);
          noteGain.gain.linearRampToValueAtTime(gainVal, noteTime + 0.02);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(filter);
          filter.connect(noteGain);
          noteGain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      case 'notify': {
        // Gentle two-note notification ping (A5 -> E6)
        const notes = [
          { freq: 880, time: 0.0, dur: 0.12 },
          { freq: 1318.5, time: 0.07, dur: 0.18 },
        ];
        notes.forEach(({ freq, time, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const noteTime = now + time;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, noteTime);
          gain.gain.setValueAtTime(0.001, noteTime);
          gain.gain.linearRampToValueAtTime(0.055, noteTime + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);
          osc.connect(gain);
          gain.connect(masterGain);
          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      default:
        break;
    }
  } catch {
    // Non-blocking catch to ensure UI never fails on audio issues
  }
}

/**
 * Plays an ascending pentatonic marimba chime pitched by the learner's streak.
 */
export function playStreakChime(streak = 1) {
  if (soundMuted || soundCategories.feedback === false) return;
  const ctx = getAudioContext();
  if (!ctx || !masterGain) return;
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const idx = Math.max(0, Math.min(scale.length - 1, (Number(streak) || 1) - 1));
  const freq = scale[idx];
  const now = ctx.currentTime;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  } catch {
    // Non-blocking audio fallback
  }
}

/**
 * Plays a cheerful 4-note major arpeggio fanfare for completing a quiz or lesson.
 */
export function playFanfare() {
  if (soundMuted || soundCategories.feedback === false) return;
  const ctx = getAudioContext();
  if (!ctx || !masterGain) return;
  const now = ctx.currentTime;
  const notes = [
    { freq: 523.25, time: 0.0, dur: 0.14 },
    { freq: 659.25, time: 0.08, dur: 0.14 },
    { freq: 783.99, time: 0.16, dur: 0.16 },
    { freq: 1046.5, time: 0.25, dur: 0.34 },
  ];
  try {
    notes.forEach(({ freq, time, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + time;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + dur);
    });
  } catch {
    // Non-blocking audio fallback
  }
}
