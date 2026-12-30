import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  ClipboardCheck,
  ExternalLink,
  NotebookPen,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSound } from '../../../hooks/useSound';
import { triggerHaptic } from '../LearnMotion';
import { LEARN_PATHS } from '../learnRoutes';
import { useLearnAuthStore } from '../learnAuthStore';
import { getStarterPack } from './starterPacks';
import {
  buildDismissPatch,
  buildResetPatch,
  buildResumePatch,
  getFirstName,
  getOrientationState,
  getProgressMetrics,
  persistLocalOrientationState,
} from './orientationTracker';
import {
  clearOrientationHandoff,
  clearWelcomeIntroSeen,
  consumeOrientationHandoff,
  hasSeenWelcomeIntro,
  markWelcomeIntroSeen,
} from './orientationHandoff';
import {
  BADGE_POP_SPRING,
  MORPH_SPRING,
  PLAYFUL_SPRING,
  SNAPPY_PRESS_SPRING,
  cardGridVariants,
  taskCardVariants,
} from './orientationMotion';
import OnboardingEmblem from './OnboardingEmblem';
import {
  AnimatedCheckIcon,
  BadgeSparkleBurst,
  DualConfettiCannons,
} from './OrientationEffects';
import './TeacherOrientation.css';

const STEP_ICONS = {
  lesson_plan: CalendarDays,
  study_note: NotebookPen,
  assessment: ClipboardCheck,
};

function updateCardSpotlight(target, clientX, clientY) {
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = ((clientX - rect.left) / rect.width) * 100;
  const y = ((clientY - rect.top) / rect.height) * 100;
  target.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
  target.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
}

export default function TeacherOrientationHub({
  session,
  mode = 'full',
  onClose,
  onResumed,
  onFinishFinale,
}) {
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const {
    playClick,
    playSelect,
    playPanelOpen,
    playStepAdvance,
    playStreak,
    playDuoCorrect,
    playCelebration,
  } = useSound();
  const patchPreferences = useLearnAuthStore((state) => state.patchPreferences);

  const profile = session?.profile;
  const profileId = profile?.id || 'default';
  const orientationState = useMemo(() => getOrientationState(profile), [profile]);
  const pack = useMemo(() => getStarterPack(orientationState.pack_id), [orientationState.pack_id]);
  const metrics = useMemo(() => getProgressMetrics(orientationState), [orientationState]);
  const firstName = getFirstName(profile?.display_name);

  // Consume any transient return handoff once per mount.
  const [initialHandoff] = useState(() => (mode === 'full' ? consumeOrientationHandoff() : null));

  const shouldPlayWelcomeIntro = Boolean(
    mode === 'full'
    && !initialHandoff
    && metrics.completedCount === 0
    && !hasSeenWelcomeIntro(profileId),
  );

  const [phase, setPhase] = useState(() => {
    if (mode === 'finale') return 'finale';
    if (shouldPlayWelcomeIntro) return 'welcome';
    return 'kit';
  });
  const [resetting, setResetting] = useState(false);

  // Choreographed Just-Unlocked return state (0 -> 1 or 1 -> 2).
  const [displayedCount, setDisplayedCount] = useState(() => (
    initialHandoff && !shouldReduceMotion ? initialHandoff.prevCount : metrics.completedCount
  ));
  const [justUnlockedStepId, setJustUnlockedStepId] = useState(null);
  const [emblemCelebrateKey, setEmblemCelebrateKey] = useState(0);
  const finalePlayedRef = useRef(false);

  // Sync displayedCount when metrics change outside a handoff (e.g., Reset).
  useEffect(() => {
    if (!initialHandoff || phase === 'finale') {
      setDisplayedCount(metrics.completedCount);
    }
  }, [metrics.completedCount, initialHandoff, phase]);

  // Welcome Intro auto-advance (~2.2s) + entrance chime.
  useEffect(() => {
    if (phase !== 'welcome') return undefined;
    playPanelOpen();
    markWelcomeIntroSeen(profileId);
    const delay = shouldReduceMotion ? 900 : 2200;
    const timer = window.setTimeout(() => {
      setPhase('kit');
    }, delay);
    return () => window.clearTimeout(timer);
  }, [phase, profileId, shouldReduceMotion, playPanelOpen]);

  // Choreographed Just-Unlocked timeline when returning from a completed task (1/3 or 2/3).
  useEffect(() => {
    if (phase !== 'kit' || !initialHandoff || initialHandoff.isFinale) return undefined;
    if (shouldReduceMotion) {
      setDisplayedCount(metrics.completedCount);
      setJustUnlockedStepId(initialHandoff.stepId);
      return undefined;
    }

    const t1 = window.setTimeout(() => {
      setDisplayedCount(metrics.completedCount);
    }, 180);

    const t2 = window.setTimeout(() => {
      setJustUnlockedStepId(initialHandoff.stepId);
      setEmblemCelebrateKey((k) => k + 1);
      if (metrics.completedCount >= 1) {
        playStreak(metrics.completedCount);
      } else {
        playDuoCorrect();
      }
      triggerHaptic([12, 40, 18]);
    }, 420);

    const t3 = window.setTimeout(() => {
      setJustUnlockedStepId(null);
    }, 1800);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [phase, initialHandoff, metrics.completedCount, shouldReduceMotion, playStreak, playDuoCorrect]);

  // Finale Celebration fanfare + haptic on mount.
  useEffect(() => {
    if (phase !== 'finale' || finalePlayedRef.current) return;
    finalePlayedRef.current = true;
    playCelebration();
    triggerHaptic([16, 45, 22, 45, 32]);
  }, [phase, playCelebration]);

  const handleAdvanceFromWelcome = useCallback(() => {
    if (phase !== 'welcome') return;
    playStepAdvance();
    triggerHaptic(8);
    markWelcomeIntroSeen(profileId);
    setPhase('kit');
  }, [phase, profileId, playStepAdvance]);

  const saveOrientationPatch = async (patch) => {
    const merged = {
      ...orientationState,
      ...patch,
      steps: {
        ...orientationState.steps,
        ...(patch.steps || {}),
      },
    };
    persistLocalOrientationState(merged);
    try {
      await patchPreferences({ teacher_orientation: patch });
    } catch {
      // Local persistence already updated; backend sync retries on next online action.
    }
    return merged;
  };

  const handleReset = async () => {
    if (resetting) return;
    playClick();
    setResetting(true);
    setJustUnlockedStepId(null);
    clearOrientationHandoff();
    clearWelcomeIntroSeen(profileId);
    finalePlayedRef.current = false;
    try {
      await saveOrientationPatch(buildResetPatch(orientationState));
      setDisplayedCount(0);
      setPhase('welcome');
      onResumed?.();
    } finally {
      setResetting(false);
    }
  };

  const handleDismiss = async () => {
    playClick();
    clearOrientationHandoff();
    await saveOrientationPatch(buildDismissPatch(orientationState));
    onClose?.();
  };

  const handleFinishFinale = () => {
    playSelect();
    triggerHaptic(10);
    clearOrientationHandoff();
    onFinishFinale?.();
  };

  const handleRunStep = (step) => {
    playSelect();
    triggerHaptic(10);
    const params = new URLSearchParams({
      from: 'orientation',
      orientation_step: step.id,
      subject: pack.subject,
      level: pack.level,
      indicator: pack.indicatorCode,
    });

    if (step.id === 'lesson_plan') {
      params.set('type', 'lesson_plan');
      navigate(`${LEARN_PATHS.CREATE}?${params.toString()}`);
      return;
    }

    if (step.id === 'study_note') {
      params.set('type', 'learner_notes');
      navigate(`${LEARN_PATHS.CREATE}?${params.toString()}`);
      return;
    }

    params.set('mode', 'single');
    params.set('quantity', String(pack.assessmentQuantity || 5));
    params.set('visual_mode', pack.assessmentVisualMode || 'more');
    navigate(`${LEARN_PATHS.AI_COACH}?${params.toString()}`);
  };

  const handleViewStep = (step) => {
    playClick();
    if (step.id === 'assessment') {
      navigate(`${LEARN_PATHS.AI_COACH}?view=history`);
      return;
    }
    navigate(LEARN_PATHS.MATERIALS);
  };

  if (mode === 'pill') {
    return (
      <div className="teacher-orient-pill-row">
        <motion.button
          type="button"
          className="teacher-orient-pill"
          whileHover={shouldReduceMotion ? undefined : { y: -2, scale: 1.03 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
          transition={PLAYFUL_SPRING}
          onClick={async () => {
            playClick();
            await saveOrientationPatch(buildResumePatch(orientationState));
            onResumed?.();
          }}
        >
          <Sparkles size={15} aria-hidden="true" />
          <span>Starter Kit ({metrics.completedCount}/{metrics.totalCount})</span>
        </motion.button>
        <button
          type="button"
          className="teacher-orient-pill teacher-orient-pill--reset"
          onClick={handleReset}
          disabled={resetting}
          title="Reset orientation progress to 0/3 for testing"
        >
          <RotateCcw size={14} className={resetting ? 'teacher-orient-spin' : ''} aria-hidden="true" />
          <span>{resetting ? 'Resetting…' : 'Reset'}</span>
        </button>
      </div>
    );
  }

  if (mode === 'reset') {
    return (
      <div className="teacher-orient-pill-row">
        <button
          type="button"
          className="teacher-orient-pill teacher-orient-pill--reset"
          onClick={handleReset}
          disabled={resetting}
          title="Reset orientation progress to 0/3 to test again"
        >
          <RotateCcw size={14} className={resetting ? 'teacher-orient-spin' : ''} aria-hidden="true" />
          <span>{resetting ? 'Resetting…' : 'Reset orientation'}</span>
        </button>
      </div>
    );
  }

  const displayPercent = Math.round((displayedCount / metrics.totalCount) * 100);
  const circumference = 2 * Math.PI * 22;
  const strokeOffset = circumference - (displayPercent / 100) * circumference;

  return (
    <LayoutGroup id="teacher-orientation">
      <AnimatePresence mode="wait">
        {phase === 'welcome' ? (
          <motion.section
            key="orient-welcome"
            className="teacher-orient-shell teacher-orient-shell--welcome"
            aria-labelledby="teacher-orient-title"
            role="button"
            tabIndex={0}
            onClick={handleAdvanceFromWelcome}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                handleAdvanceFromWelcome();
              }
            }}
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={MORPH_SPRING}
          >
            <div className="teacher-orient-welcome-aura" aria-hidden="true" />
            <div className="teacher-orient-welcome-inner">
              <OnboardingEmblem mode="welcome" layoutId="orient-emblem" />

              <motion.div
                className="teacher-orient-eyebrow"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.14, duration: 0.28 }}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Welcome to GenesisOs AI Coach</span>
              </motion.div>

              <motion.h2
                id="teacher-orient-title"
                layoutId={shouldReduceMotion ? undefined : 'orient-title'}
                className="teacher-orient-welcome-title"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...PLAYFUL_SPRING, delay: 0.2 }}
              >
                Akwaaba, {firstName}!
              </motion.h2>

              <motion.p
                className="teacher-orient-welcome-sub"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.34, duration: 0.32 }}
              >
                Let&apos;s build your first <strong>Basic 5 Science</strong> lesson kit in 3 quick clicks.
              </motion.p>

              <motion.div
                className="teacher-orient-welcome-cta-row"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.3 }}
              >
                <span className="teacher-orient-welcome-cta">
                  <span>Let&apos;s go</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
                <span className="teacher-orient-welcome-hint">Tap anywhere to begin</span>
              </motion.div>
            </div>
          </motion.section>
        ) : phase === 'finale' ? (
          <motion.section
            key="orient-finale"
            className="teacher-orient-shell teacher-orient-shell--finale"
            aria-labelledby="teacher-orient-finale-title"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -10 }}
            transition={PLAYFUL_SPRING}
          >
            <DualConfettiCannons active />

            <div className="teacher-orient-finale-top">
              <button
                type="button"
                className="teacher-orient-dismiss"
                onClick={handleReset}
                disabled={resetting}
                title="Replay orientation from 0/3"
              >
                <RotateCcw size={15} className={resetting ? 'teacher-orient-spin' : ''} aria-hidden="true" />
                <span>{resetting ? 'Resetting…' : 'Reset'}</span>
              </button>
            </div>

            <div className="teacher-orient-finale-hero">
              <OnboardingEmblem mode="finale" layoutId="orient-emblem" />

              <motion.div
                className="teacher-orient-eyebrow teacher-orient-eyebrow--gold"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18 }}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>{pack.badgeTitle} Badge Unlocked</span>
              </motion.div>

              <motion.h2
                id="teacher-orient-finale-title"
                className="teacher-orient-finale-title"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ ...PLAYFUL_SPRING, delay: 0.24 }}
              >
                You&apos;re Ready to Teach, {firstName}!
              </motion.h2>

              <motion.p
                className="teacher-orient-finale-sub"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.34 }}
              >
                {pack.badgeSubtitle}. Every resource is saved and ready for your class.
              </motion.p>

              <motion.div
                className="teacher-orient-badges teacher-orient-badges--centered"
                variants={cardGridVariants}
                initial="initial"
                animate="animate"
              >
                {pack.steps.map((step) => (
                  <motion.span
                    key={step.id}
                    className="teacher-orient-badge is-earned"
                    variants={taskCardVariants}
                  >
                    <AnimatedCheckIcon size={13} />
                    <span>{step.rewardLabel}</span>
                  </motion.span>
                ))}
              </motion.div>
            </div>

            <motion.div
              className="teacher-orient-finale-summary"
              variants={cardGridVariants}
              initial="initial"
              animate="animate"
            >
              {pack.steps.map((step) => {
                const Icon = STEP_ICONS[step.id] || Sparkles;
                return (
                  <motion.button
                    key={step.id}
                    type="button"
                    className="teacher-orient-finale-item"
                    variants={taskCardVariants}
                    whileHover={shouldReduceMotion ? undefined : { y: -4, scale: 1.02 }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                    transition={PLAYFUL_SPRING}
                    onClick={() => handleViewStep(step)}
                  >
                    <span className="teacher-orient-icon teacher-orient-icon--done">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <span className="teacher-orient-finale-item-copy">
                      <strong>{step.title}</strong>
                      <span>{step.doneCta}</span>
                    </span>
                    <ExternalLink size={15} className="teacher-orient-finale-item-arrow" aria-hidden="true" />
                  </motion.button>
                );
              })}
            </motion.div>

            <motion.div
              className="teacher-orient-finale-actions"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.48, ...PLAYFUL_SPRING }}
            >
              <motion.button
                type="button"
                className="teacher-orient-finale-primary"
                whileHover={shouldReduceMotion ? undefined : { scale: 1.03, y: -2 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                transition={PLAYFUL_SPRING}
                onClick={handleFinishFinale}
              >
                <span>Enter my workspace</span>
                <ArrowRight size={18} aria-hidden="true" />
              </motion.button>
              <button
                type="button"
                className="teacher-orient-dismiss"
                onClick={() => {
                  clearOrientationHandoff();
                  navigate(LEARN_PATHS.MATERIALS);
                }}
              >
                <span>Open Saved Library</span>
              </button>
            </motion.div>
          </motion.section>
        ) : (
          <motion.section
            key="orient-kit"
            className="teacher-orient-shell"
            aria-labelledby="teacher-orient-title"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
            transition={MORPH_SPRING}
          >
            <div className="teacher-orient-header">
              <div className="teacher-orient-header-lead">
                <OnboardingEmblem
                  mode={emblemCelebrateKey > 0 ? 'celebrate' : 'header'}
                  layoutId="orient-emblem"
                  celebrateKey={emblemCelebrateKey}
                />
                <div className="teacher-orient-header-copy">
                  <div className="teacher-orient-eyebrow">
                    <Sparkles size={14} aria-hidden="true" />
                    <span>Quick Start Orientation</span>
                  </div>
                  <motion.h2
                    id="teacher-orient-title"
                    layoutId={shouldReduceMotion ? undefined : 'orient-title'}
                    className="teacher-orient-title"
                    transition={MORPH_SPRING}
                  >
                    {metrics.isAllDone
                      ? `Awesome work, ${firstName}!`
                      : displayedCount === 0
                        ? `Akwaaba, ${firstName}! Try your first lesson kit in 3 clicks.`
                        : displayedCount === 1
                          ? `Great start, ${firstName}! 2 quick clicks to finish your kit.`
                          : `Almost there, ${firstName}! 1 last click to unlock your badge.`}
                  </motion.h2>
                  <p className="teacher-orient-subtitle">
                    {metrics.isAllDone
                      ? 'You unlocked your Ready to Teach badge and saved all 3 Science resources to your Library.'
                      : 'No setup needed. Test a Lesson Plan, Study Note, and 5 Science Diagram Questions right now.'}
                  </p>
                </div>
              </div>

              <div className="teacher-orient-header-actions">
                <motion.div
                  className="teacher-orient-ring"
                  aria-label={`Progress ${displayedCount} of ${metrics.totalCount}`}
                  animate={
                    justUnlockedStepId && !shouldReduceMotion
                      ? { scale: [1, 1.14, 1] }
                      : { scale: 1 }
                  }
                  transition={BADGE_POP_SPRING}
                >
                  <svg viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="22" fill="none" stroke="var(--learn-border, rgba(148,178,214,0.22))" strokeWidth="5" />
                    <motion.circle
                      cx="28"
                      cy="28"
                      r="22"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      initial={false}
                      animate={{ strokeDashoffset: strokeOffset }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                  <motion.span
                    key={`count-${displayedCount}`}
                    className="teacher-orient-ring-label"
                    initial={shouldReduceMotion ? false : { scale: 1.35, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={BADGE_POP_SPRING}
                  >
                    {displayedCount}/{metrics.totalCount}
                  </motion.span>
                </motion.div>

                <button
                  type="button"
                  className="teacher-orient-dismiss"
                  onClick={handleReset}
                  disabled={resetting}
                  aria-label="Reset orientation progress"
                  title="Reset orientation to 0/3 for testing"
                >
                  <RotateCcw size={15} className={resetting ? 'teacher-orient-spin' : ''} aria-hidden="true" />
                  <span>{resetting ? 'Resetting…' : 'Reset'}</span>
                </button>

                <button
                  type="button"
                  className="teacher-orient-dismiss"
                  onClick={handleDismiss}
                  aria-label={metrics.isAllDone ? 'Open workspace' : 'Skip orientation and open workspace'}
                >
                  <X size={16} aria-hidden="true" />
                  <span>{metrics.isAllDone ? 'Open workspace' : 'Skip to workspace'}</span>
                </button>
              </div>
            </div>

            <div className="teacher-orient-progress-bar">
              <div
                className="teacher-orient-track"
                role="progressbar"
                aria-valuenow={displayPercent}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <motion.div
                  className="teacher-orient-fill"
                  initial={false}
                  animate={{ width: `${displayPercent}%` }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                />
              </div>
              <div className="teacher-orient-badges">
                {pack.steps.map((step) => {
                  const done = Boolean(orientationState.steps[step.id]?.done);
                  const isNewlyUnlocked = justUnlockedStepId === step.id;
                  return (
                    <motion.span
                      key={step.id}
                      className={`teacher-orient-badge${done ? ' is-earned' : ''}${isNewlyUnlocked ? ' is-just-unlocked' : ''}`}
                      animate={
                        isNewlyUnlocked && !shouldReduceMotion
                          ? { scale: [0.75, 1.22, 0.96, 1], y: [4, -6, 0] }
                          : { scale: 1, y: 0 }
                      }
                      transition={BADGE_POP_SPRING}
                    >
                      <BadgeSparkleBurst active={isNewlyUnlocked} />
                      {done ? <AnimatedCheckIcon size={13} animateDraw={isNewlyUnlocked} /> : <Award size={13} aria-hidden="true" />}
                      <span>{step.rewardLabel}</span>
                    </motion.span>
                  );
                })}
              </div>
            </div>

            <div className="teacher-orient-pack-meta">
              <span className="teacher-orient-chip">{pack.level}</span>
              <span className="teacher-orient-chip">{pack.subject}</span>
              <span className="teacher-orient-chip teacher-orient-chip--code">{pack.indicatorCode}</span>
              <span>{pack.indicatorTitle}</span>
            </div>

            <motion.div
              className="teacher-orient-grid"
              variants={cardGridVariants}
              initial={shouldReduceMotion ? false : 'initial'}
              animate="animate"
            >
              {pack.steps.map((step) => {
                const Icon = STEP_ICONS[step.id] || Sparkles;
                const isDone = Boolean(orientationState.steps[step.id]?.done);
                const isNext = !isDone && metrics.nextStepId === step.id;
                const isNewlyUnlocked = justUnlockedStepId === step.id;

                return (
                  <motion.div
                    key={step.id}
                    variants={taskCardVariants}
                    whileHover={shouldReduceMotion ? undefined : { y: -6, scale: 1.018, transition: PLAYFUL_SPRING }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.968, transition: SNAPPY_PRESS_SPRING }}
                    onPointerMove={(event) => updateCardSpotlight(event.currentTarget, event.clientX, event.clientY)}
                    onPointerDown={(event) => {
                      updateCardSpotlight(event.currentTarget, event.clientX, event.clientY);
                      triggerHaptic(8);
                    }}
                    className={`teacher-orient-card${isDone ? ' is-done' : ''}${isNext ? ' is-next' : ''}${isNewlyUnlocked ? ' is-just-unlocked' : ''}`}
                  >
                    {isNext && <span className="teacher-orient-beam" aria-hidden="true" />}
                    <span className="teacher-orient-card-spotlight" aria-hidden="true" />

                    <div className="teacher-orient-card-top">
                      <motion.span
                        className="teacher-orient-icon"
                        whileHover={shouldReduceMotion ? undefined : { rotate: -8, scale: 1.12 }}
                        transition={PLAYFUL_SPRING}
                      >
                        {isDone ? (
                          <AnimatedCheckIcon size={20} animateDraw={isNewlyUnlocked} />
                        ) : (
                          <Icon size={20} aria-hidden="true" />
                        )}
                      </motion.span>
                      <span className={`teacher-orient-badge${isDone ? ' is-earned' : ''}`}>
                        {isDone ? 'Unlocked' : isNext ? 'Recommended next' : step.rewardLabel}
                      </span>
                    </div>

                    <h3>{step.title}</h3>
                    <p>{step.description}</p>

                    {isDone ? (
                      <motion.button
                        type="button"
                        className="teacher-orient-cta teacher-orient-cta--done"
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                        onClick={() => handleViewStep(step)}
                      >
                        <Check size={16} aria-hidden="true" />
                        <span>{step.doneCta}</span>
                      </motion.button>
                    ) : (
                      <motion.button
                        type="button"
                        className={`teacher-orient-cta${isNext ? ' teacher-orient-cta--next' : ''}`}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
                        onClick={() => handleRunStep(step)}
                      >
                        <Sparkles size={16} aria-hidden="true" />
                        <span>{step.cta}</span>
                      </motion.button>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          </motion.section>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}
