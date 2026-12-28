import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { SPRING } from '../../motion/tokens';

const VIBRATION_KEY = 'genesis_learner_vibration_enabled';

/**
 * Trigger a subtle haptic micro-pulse on supported devices.
 * Respects reduced-motion and the user's vibration preference.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function triggerHaptic(pattern = 10) {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (typeof navigator.vibrate !== 'function') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (window.localStorage?.getItem(VIBRATION_KEY) === 'false') return;
  } catch {
    // Ignore storage access errors (e.g., private browsing).
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration errors on restricted devices.
  }
}

function updateSpotlightPosition(target, clientX, clientY) {
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = ((clientX - rect.left) / rect.width) * 100;
  const y = ((clientY - rect.top) / rect.height) * 100;
  target.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
  target.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
}

/**
 * Interactive Link card with playful spring lift, press compression,
 * and a GPU-composited cursor/touch-origin radial spotlight (zero React state).
 */
export function SpotlightLinkCard({
  to,
  className = '',
  onClick,
  onPointerMove,
  onPointerDown,
  scrollReveal = false,
  revealDelay = 0,
  children,
  ...rest
}) {
  const flashTimerRef = useRef(null);

  useEffect(() => () => {
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  }, []);

  const handlePointerMove = (event) => {
    updateSpotlightPosition(event.currentTarget, event.clientX, event.clientY);
    onPointerMove?.(event);
  };

  const handlePointerDown = (event) => {
    const target = event.currentTarget;
    updateSpotlightPosition(target, event.clientX, event.clientY);
    target.dataset.touchFlash = 'true';
    triggerHaptic(8);
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      delete target.dataset.touchFlash;
      flashTimerRef.current = null;
    }, 320);
    onPointerDown?.(event);
  };

  const motionProps = scrollReveal
    ? {
      initial: { opacity: 0, y: 22, scale: 0.96 },
      whileInView: { opacity: 1, y: 0, scale: 1 },
      viewport: { once: true, amount: 0.12 },
      transition: { ...SPRING.bouncy, delay: revealDelay },
    }
    : {
      initial: { opacity: 0, y: 22, scale: 0.96 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { ...SPRING.bouncy, delay: revealDelay },
    };

  return (
    <motion.div
      className="learn-spotlight-wrap"
      {...motionProps}
      whileHover={{ y: -5, scale: 1.012, transition: SPRING.bouncy }}
      whileTap={{ scale: 0.975, transition: SPRING.snappy }}
    >
      <Link
        to={to}
        className={`learn-spotlight-card${className ? ` ${className}` : ''}`}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onClick={onClick}
        {...rest}
      >
        {children}
      </Link>
    </motion.div>
  );
}

/**
 * Gently bobbing icon badge with playful hover tilt.
 * Automatically becomes static under prefers-reduced-motion.
 */
export function FloatingIcon({ className = '', delay = 0, children }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.span
      className={className}
      animate={prefersReducedMotion ? undefined : { y: [0, -4, 0] }}
      transition={
        prefersReducedMotion
          ? undefined
          : {
            duration: 3.6,
            repeat: Infinity,
            ease: 'easeInOut',
            delay,
          }
      }
      whileHover={prefersReducedMotion ? undefined : { rotate: -6, scale: 1.1, transition: SPRING.bouncy }}
    >
      {children}
    </motion.span>
  );
}

/**
 * Scroll-linked gradient progress hairline pinned to the bottom of the topbar.
 */
export function TopbarScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.span
      className="learn-topbar-scroll-progress"
      style={{ scaleX }}
      aria-hidden="true"
    />
  );
}
