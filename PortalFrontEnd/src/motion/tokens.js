/**
 * Genesis OS — Centralized Motion Tokens
 * GPU-friendly timings, easings, and springs for Motion for React.
 */

export const EASING = {
  expo: [0.16, 1, 0.3, 1],
  standard: [0.2, 0.75, 0.25, 1],
  exit: [0.4, 0, 1, 1],
};

export const DURATION = {
  instant: 0.1,
  fast: 0.14,
  ui: 0.21,
  panel: 0.28,
  slow: 0.38,
};

export const SPRING = {
  snappy: { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 },
  sheet: { type: 'spring', stiffness: 340, damping: 34, mass: 0.9 },
  gentle: { type: 'spring', stiffness: 260, damping: 26 },
  bouncy: { type: 'spring', stiffness: 380, damping: 22, mass: 0.85 },
  page: { type: 'spring', stiffness: 300, damping: 28, mass: 0.9 },
  pill: { type: 'spring', stiffness: 460, damping: 30, mass: 0.75 },
};

export const VIEWPORT = {
  once: true,
  amount: 0.2,
};
