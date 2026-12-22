import React from 'react';

/**
 * Animated SVG companion ("Kofi Star") for Genesis OS Learner Practice.
 * Supports 'idle', 'cheer', 'encourage', and 'thinking' moods while respecting reduced-motion.
 */
export default function KofiStar({ mood = 'idle', size = 56, reducedMotion = false }) {
  const isCheer = mood === 'cheer';
  const isEncourage = mood === 'encourage';
  const isThinking = mood === 'thinking';

  return (
    <div
      className={`relative inline-flex shrink-0 select-none items-center justify-center ${
        !reducedMotion && isCheer ? 'animate-bounce' : !reducedMotion ? 'kofi-float' : ''
      }`}
      style={{ width: size, height: size }}
      role="img"
      aria-label="Kofi Star mascot"
    >
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible drop-shadow-md" aria-hidden="true">
        {isCheer && (
          <circle cx="50" cy="52" r="40" fill="#fbbf24" opacity="0.28" />
        )}
        {isCheer ? (
          <>
            <path d="M26 52 Q12 34 18 22" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
            <path d="M74 52 Q88 34 82 22" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <path d="M26 58 Q16 62 14 54" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" fill="none" />
            <path d="M74 58 Q84 62 86 54" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          </>
        )}
        <path
          d="M50 8 L61.8 32.5 L89 36.2 L69.2 55.2 L74.1 82.2 L50 69.3 L25.9 82.2 L30.8 55.2 L11 36.2 L38.2 32.5 Z"
          fill="#fbbf24"
          stroke="#d97706"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M50 18 L57 33 L73 35.5"
          stroke="#fef3c7"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.8"
        />
        <ellipse cx="35" cy="55" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />
        <ellipse cx="65" cy="55" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />
        {isCheer ? (
          <>
            <path d="M36 47 Q40 42 44 47" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <path d="M56 47 Q60 42 64 47" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <g className={!reducedMotion ? 'kofi-blink' : undefined}>
            <circle cx="40" cy={isThinking ? 44 : 46} r="3.8" fill="#1e293b" />
            <circle cx="60" cy={isThinking ? 44 : 46} r="3.8" fill="#1e293b" />
            <circle cx="41.2" cy={isThinking ? 42.8 : 44.8} r="1.2" fill="#ffffff" />
            <circle cx="61.2" cy={isThinking ? 42.8 : 44.8} r="1.2" fill="#ffffff" />
          </g>
        )}
        {isCheer ? (
          <path d="M41 55 Q50 67 59 55 Z" fill="#9a3412" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
        ) : isEncourage ? (
          <path d="M43 58 Q50 63 57 58" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        ) : isThinking ? (
          <circle cx="50" cy="58" r="3.5" fill="#1e293b" />
        ) : (
          <path d="M42 56 Q50 63 58 56" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </div>
  );
}
