import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MORPH_SPRING, PLAYFUL_SPRING } from './orientationMotion';

/**
 * Expressive geometric Trophy / Sparkle Emblem (no face).
 * Supports 'welcome', 'header', 'celebrate', and 'finale' modes with shared layoutId morphing.
 */
export default function OnboardingEmblem({
  mode = 'header',
  layoutId = 'orient-emblem',
  celebrateKey = 0,
}) {
  const shouldReduceMotion = useReducedMotion();
  const isWelcome = mode === 'welcome';
  const isFinale = mode === 'finale';
  const isCelebrate = mode === 'celebrate';

  const size = isFinale ? 96 : isWelcome ? 78 : 44;

  const palette = isFinale
    ? {
      outerStart: '#fbbf24',
      outerEnd: '#f59e0b',
      innerStart: '#fef3c7',
      innerEnd: '#fcd34d',
      stroke: '#d97706',
      halo: 'rgba(251, 191, 36, 0.34)',
      spark: '#fde68a',
    }
    : {
      outerStart: '#38bdf8',
      outerEnd: '#10b981',
      innerStart: '#e0f2fe',
      innerEnd: '#a7f3d0',
      stroke: '#0284c7',
      halo: 'rgba(56, 189, 248, 0.28)',
      spark: '#38bdf8',
    };

  const animateProps = shouldReduceMotion
    ? { scale: 1, y: 0, rotate: 0 }
    : isFinale
      ? { scale: [0.35, 1.14, 0.96, 1], rotate: [-18, 6, -3, 0], y: [14, -8, 0] }
      : isCelebrate
        ? { scale: [1, 1.2, 0.94, 1], y: [0, -10, 2, 0], rotate: [0, -8, 8, 0] }
        : isWelcome
          ? { scale: 1, y: 0, rotate: 0 }
          : { scale: 1, y: 0, rotate: 0 };

  const emblemTransition = isFinale || isCelebrate
    ? PLAYFUL_SPRING
    : isWelcome
      ? { duration: 0.36, ease: [0.22, 1, 0.36, 1] }
      : MORPH_SPRING;

  return (
    <motion.div
      key={isCelebrate ? `celebrate-${celebrateKey}` : mode}
      layoutId={shouldReduceMotion ? undefined : layoutId}
      className={`teacher-orient-emblem teacher-orient-emblem--${mode}`}
      style={{ width: size, height: size }}
      initial={shouldReduceMotion ? false : { opacity: 0, scale: isWelcome ? 0.92 : 0.85, y: isWelcome ? 6 : 0 }}
      animate={{ opacity: 1, ...animateProps }}
      transition={emblemTransition}
      aria-hidden="true"
    >
      {isFinale && !shouldReduceMotion && (
        <span className="teacher-orient-emblem-rays" />
      )}
      <span
        className="teacher-orient-emblem-halo"
        style={{ background: `radial-gradient(circle, ${palette.halo} 0%, transparent 72%)` }}
      />

      <motion.svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="teacher-orient-emblem-svg"
        animate={
          shouldReduceMotion || isCelebrate || isFinale
            ? undefined
            : { y: [0, -3.5, 0] }
        }
        transition={
          shouldReduceMotion
            ? undefined
            : { duration: 3.2, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <defs>
          <linearGradient id={`orient-shield-${mode}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.outerStart} />
            <stop offset="100%" stopColor={palette.outerEnd} />
          </linearGradient>
          <linearGradient id={`orient-star-${mode}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.innerStart} />
            <stop offset="100%" stopColor={palette.innerEnd} />
          </linearGradient>
        </defs>

        {/* Geometric hexagonal shield */}
        <path
          d="M50 8 L84 23 V53 C84 73 69 86 50 93 C31 86 16 73 16 53 V23 Z"
          fill={`url(#orient-shield-${mode})`}
          stroke={palette.stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Inner faceted highlight */}
        <path
          d="M50 15 L77 27 V52 C77 68 65 79 50 85 C35 79 23 68 23 52 V27 Z"
          fill="rgba(255,255,255,0.16)"
        />

        {/* Center 4-point sparkle / trophy emblem */}
        {isFinale ? (
          <g>
            {/* Geometric Trophy Cup */}
            <path
              d="M35 33 H65 V48 C65 57 58 63 50 63 C42 63 35 57 35 48 Z"
              fill={`url(#orient-star-${mode})`}
              stroke="#92400e"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M35 37 H27 C27 46 30 51 36 51 M65 37 H73 C73 46 70 51 64 51"
              fill="none"
              stroke="#fef3c7"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M50 63 V71 M40 72 H60"
              stroke="#fef3c7"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Crown spark */}
            <path
              d="M50 40 L53 46 L59 49 L53 52 L50 58 L47 52 L41 49 L47 46 Z"
              fill="#d97706"
            />
          </g>
        ) : (
          <path
            d="M50 26 L56 44 L74 50 L56 56 L50 74 L44 56 L26 50 L44 44 Z"
            fill={`url(#orient-star-${mode})`}
          />
        )}

        {/* Micro orbital sparkles */}
        {!shouldReduceMotion && (isWelcome || isFinale || isCelebrate) && (
          <>
            <motion.circle
              cx="16"
              cy="18"
              r="3.2"
              fill={palette.spark}
              animate={{ scale: [0.6, 1.25, 0.6], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="86"
              cy="20"
              r="2.6"
              fill="#fbbf24"
              animate={{ scale: [1.1, 0.5, 1.1], opacity: [0.9, 0.35, 0.9] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
            />
            <motion.circle
              cx="84"
              cy="78"
              r="2.8"
              fill="#34d399"
              animate={{ scale: [0.7, 1.2, 0.7], opacity: [0.45, 0.95, 0.45] }}
              transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
            />
          </>
        )}
      </motion.svg>
    </motion.div>
  );
}
