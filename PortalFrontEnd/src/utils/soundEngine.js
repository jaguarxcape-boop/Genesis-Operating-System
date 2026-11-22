/**
 * GenesisOS Sound Engine — Web Audio API
 * 
 * Provides calm, subtle, professional auditory feedback for educational environments.
 * Zero external audio assets, 100% synthesized in-browser, fully offline-ready.
 * Respects user mute preference and system accessibility settings.
 */

const STORAGE_KEY = 'genesis_sound_muted';
let audioCtx = null;
let masterGain = null;
const subscribers = new Set();

function isMutedInitial() {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

let soundMuted = isMutedInitial();

function notifySubscribers() {
  subscribers.forEach((callback) => {
    try {
      callback(soundMuted);
    } catch (e) {
      console.warn('Sound subscriber error:', e);
    }
  });
}

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.12, audioCtx.currentTime); // Soft, comfortable default volume
      masterGain.connect(audioCtx.destination);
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
 * Set sound mute state and persist to storage.
 */
export function setSoundMuted(muted) {
  soundMuted = Boolean(muted);
  try {
    localStorage.setItem(STORAGE_KEY, soundMuted ? 'true' : 'false');
  } catch (e) {
    // Ignore storage errors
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
        const notes = [
          { freq: 783.99, time: 0.00, dur: 0.12, gainVal: 0.11 }, // G5
          { freq: 1046.50, time: 0.09, dur: 0.32, gainVal: 0.14 }  // C6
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
        const notes = [
          { startFreq: 240, endFreq: 190, time: 0.00, dur: 0.14 },
          { startFreq: 180, endFreq: 130, time: 0.11, dur: 0.22 }
        ];

        notes.forEach(({ startFreq, endFreq, time, dur }) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const noteGain = ctx.createGain();
          const noteTime = now + time;

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(450, noteTime);

          osc.type = 'sine';
          osc.frequency.setValueAtTime(startFreq, noteTime);
          osc.frequency.exponentialRampToValueAtTime(endFreq, noteTime + dur);

          noteGain.gain.setValueAtTime(0.001, noteTime);
          noteGain.gain.linearRampToValueAtTime(0.12, noteTime + 0.02);
          noteGain.gain.exponentialRampToValueAtTime(0.0001, noteTime + dur);

          osc.connect(filter);
          filter.connect(noteGain);
          noteGain.connect(masterGain);

          osc.start(noteTime);
          osc.stop(noteTime + dur);
        });
        break;
      }

      default:
        break;
    }
  } catch (err) {
    // Non-blocking catch to ensure UI never fails on audio issues
  }
}
