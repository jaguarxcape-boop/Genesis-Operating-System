import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BADGE_POP_SPRING,
  BADGE_SPARKLE_RAYS,
  CONFETTI_CANNON_PARTICLES,
} from './orientationMotion';

/**
 * 8-ray radial sparkle burst rendered around a newly unlocked badge pill.
 * Auto-unmounts cleanly after 750ms.
 */
export function BadgeSparkleBurst({ active = false }) {
  const shouldReduceMotion = useReducedMotion();
  const [visible, setVisible] = useState(active);

  useEffect(() => {
    if (!active || shouldReduceMotion) {
      setVisible(false);
      return undefined;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 750);
    return () => window.clearTimeout(timer);
  }, [active, shouldReduceMotion]);

  if (!visible || shouldReduceMotion) return null;

  return (
    <span className="teacher-orient-sparkle-burst" aria-hidden="true">
      {BADGE_SPARKLE_RAYS.map((ray) => (
        <motion.span
          key={ray.id}
          className="teacher-orient-sparkle-ray"
          style={{ backgroundColor: ray.color }}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
          animate={{ x: ray.dx, y: ray.dy, scale: [0.4, 1.15, 0], opacity: [1, 1, 0] }}
          transition={{ duration: 0.62, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </span>
  );
}

/**
 * Zero-dependency GPU-only dual-side confetti cannons (32 particles total).
 * Auto-unmounts cleanly after 2.4s and disables completely under prefers-reduced-motion.
 */
export function DualConfettiCannons({ active = true }) {
  const shouldReduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(active);

  useEffect(() => {
    if (!active || shouldReduceMotion) {
      setMounted(false);
      return undefined;
    }
    setMounted(true);
    const timer = window.setTimeout(() => setMounted(false), 2400);
    return () => window.clearTimeout(timer);
  }, [active, shouldReduceMotion]);

  if (!mounted || shouldReduceMotion) return null;

  return (
    <div className="teacher-orient-confetti-stage" aria-hidden="true">
      {CONFETTI_CANNON_PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          className={`teacher-orient-confetti-dot teacher-orient-confetti-dot--${p.shape} teacher-orient-confetti-dot--${p.side}`}
          style={{ backgroundColor: p.color }}
          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0, rotate: 0 }}
          animate={{
            x: [0, p.xEnd * 0.65, p.xEnd],
            y: [0, p.yPeak, p.yEnd],
            scale: [0.4, 1.15, 0.85],
            opacity: [0, 1, 1, 0],
            rotate: p.rotateEnd,
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.18, 0.88, 0.32, 1],
          }}
        />
      ))}
    </div>
  );
}

/**
 * Crisp animated SVG checkmark stroke draw on step completion.
 */
export function AnimatedCheckIcon({ size = 18, animateDraw = true }) {
  const shouldReduceMotion = useReducedMotion();
  const skipDraw = shouldReduceMotion || !animateDraw;

  return (
    <motion.svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      initial={skipDraw ? false : { scale: 0.65 }}
      animate={{ scale: 1 }}
      transition={BADGE_POP_SPRING}
    >
      <motion.path
        d="M5 13l4.5 4.5L19 7.5"
        initial={skipDraw ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
      />
    </motion.svg>
  );
}
