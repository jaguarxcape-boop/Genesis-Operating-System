export const PLAYFUL_SPRING = Object.freeze({
  type: 'spring',
  stiffness: 380,
  damping: 20,
  mass: 0.85,
});

export const BADGE_POP_SPRING = Object.freeze({
  type: 'spring',
  stiffness: 460,
  damping: 18,
  mass: 0.75,
});

export const MORPH_SPRING = Object.freeze({
  type: 'spring',
  stiffness: 340,
  damping: 28,
  mass: 0.9,
});

export const SNAPPY_PRESS_SPRING = Object.freeze({
  type: 'spring',
  stiffness: 520,
  damping: 32,
  mass: 0.7,
});

export const cardGridVariants = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.06,
    },
  },
};

export const taskCardVariants = {
  initial: { opacity: 0, y: 26, scale: 0.94 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: PLAYFUL_SPRING,
  },
};

export const BADGE_SPARKLE_RAYS = Object.freeze(
  Array.from({ length: 8 }, (_, idx) => {
    const angleDeg = idx * 45;
    const rad = (angleDeg * Math.PI) / 180;
    return Object.freeze({
      id: idx,
      angleDeg,
      dx: Math.round(Math.cos(rad) * 28),
      dy: Math.round(Math.sin(rad) * 28),
      color: idx % 2 === 0 ? '#10b981' : '#fbbf24',
    });
  }),
);

const CONFETTI_PALETTE = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#f472b6', '#34d399'];

// Deterministic 32-particle dual-cannon trajectories (16 left + 16 right).
export const CONFETTI_CANNON_PARTICLES = Object.freeze(
  Array.from({ length: 32 }, (_, idx) => {
    const fromLeft = idx < 16;
    const localIdx = fromLeft ? idx : idx - 16;
    const spreadX = 85 + ((localIdx * 37) % 280);
    const peakY = -(190 + ((localIdx * 43) % 190));
    const settleY = 70 + ((localIdx * 29) % 130);
    const shape = localIdx % 3 === 0 ? 'circle' : localIdx % 3 === 1 ? 'ribbon' : 'diamond';
    return Object.freeze({
      id: idx,
      side: fromLeft ? 'left' : 'right',
      color: CONFETTI_PALETTE[idx % CONFETTI_PALETTE.length],
      shape,
      xEnd: fromLeft ? spreadX : -spreadX,
      yPeak: peakY,
      yEnd: settleY,
      rotateEnd: (fromLeft ? 1 : -1) * (240 + ((localIdx * 67) % 360)),
      delay: (localIdx % 5) * 0.045,
      duration: 1.55 + (localIdx % 4) * 0.18,
    });
  }),
);
