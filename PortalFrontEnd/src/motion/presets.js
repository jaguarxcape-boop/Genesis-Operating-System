import { DURATION, EASING, SPRING, VIEWPORT } from './tokens';

/**
 * Genesis OS — Reusable Motion Presets
 * Use with <motion.* variants={...} initial="initial" animate="animate" exit="exit" />
 */

export const fadeIn = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DURATION.ui, ease: EASING.standard } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const fadeSlideUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.ui, ease: EASING.expo } },
  exit: { opacity: 0, y: 6, transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const scaleFade = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: { duration: DURATION.fast, ease: EASING.expo } },
  exit: { opacity: 0, scale: 0.96, transition: { duration: DURATION.instant, ease: EASING.exit } },
};

export const blurFade = {
  initial: { opacity: 0, filter: 'blur(6px)' },
  animate: { opacity: 1, filter: 'blur(0px)', transition: { duration: DURATION.panel, ease: EASING.expo } },
  exit: { opacity: 0, filter: 'blur(4px)', transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const modalPanel = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0, transition: { duration: DURATION.ui, ease: EASING.expo } },
  exit: { opacity: 0, scale: 0.97, y: 6, transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const drawerSlide = {
  initial: { x: '100%' },
  animate: { x: 0, transition: SPRING.sheet },
  exit: { x: '100%', transition: { duration: DURATION.ui, ease: EASING.exit } },
};

export const bottomSheet = {
  initial: { y: '100%' },
  animate: { y: 0, transition: SPRING.sheet },
  exit: { y: '100%', transition: { duration: DURATION.ui, ease: EASING.exit } },
};

export const pageTransition = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.ui, ease: EASING.expo } },
  exit: { opacity: 0, y: -4, transition: { duration: DURATION.instant, ease: EASING.exit } },
};

export const expandCollapse = {
  initial: { height: 0, opacity: 0 },
  animate: { height: 'auto', opacity: 1, transition: { duration: DURATION.ui, ease: EASING.expo } },
  exit: { height: 0, opacity: 0, transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const staggerContainer = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DURATION.ui, ease: EASING.expo } },
};

export const tapScale = {
  whileTap: { scale: 0.97 },
};

export const hoverLift = {
  whileHover: { y: -2, transition: { duration: DURATION.fast, ease: EASING.standard } },
  whileTap: { scale: 0.98 },
};

export const scrollReveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0, transition: { duration: DURATION.panel, ease: EASING.expo } },
  viewport: VIEWPORT,
};

export const backdropFade = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: DURATION.fast, ease: EASING.standard } },
  exit: { opacity: 0, transition: { duration: DURATION.fast, ease: EASING.exit } },
};

export const navItemMotion = {
  whileHover: { x: 4 },
  whileTap: { scale: 0.97 },
  transition: SPRING.snappy,
};

export const iconTap = {
  whileTap: { scale: 0.92 },
  transition: SPRING.snappy,
};

export const playfulPageVariants = {
  initial: (direction = 1) => ({
    opacity: 0,
    y: direction >= 0 ? 18 : -14,
    scale: 0.985,
  }),
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.page,
  },
  exit: (direction = 1) => ({
    opacity: 0,
    y: direction >= 0 ? -10 : 12,
    scale: 0.992,
    transition: { duration: DURATION.fast, ease: EASING.exit },
  }),
};

export const playfulStaggerContainer = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.065,
      delayChildren: 0.04,
    },
  },
};

export const playfulCardItem = {
  initial: { opacity: 0, y: 24, scale: 0.95 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.bouncy,
  },
};

export const playfulHeroItem = {
  initial: { opacity: 0, y: 14, scale: 0.985 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRING.page,
  },
};

export const stepSlideVariants = {
  initial: (direction = 1) => ({
    opacity: 0,
    x: direction >= 0 ? 34 : -34,
  }),
  animate: {
    opacity: 1,
    x: 0,
    transition: SPRING.bouncy,
  },
  exit: (direction = 1) => ({
    opacity: 0,
    x: direction >= 0 ? -24 : 24,
    transition: { duration: 0.15, ease: EASING.exit },
  }),
};

export const checkmarkPop = {
  initial: { scale: 0, rotate: -25 },
  animate: {
    scale: 1,
    rotate: 0,
    transition: SPRING.bouncy,
  },
};
