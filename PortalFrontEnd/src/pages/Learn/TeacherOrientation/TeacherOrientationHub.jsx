import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CalendarDays,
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
  getActiveOrientationStep,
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

const LIGHT_EASE = [0.22, 1, 0.36, 1];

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
  const activeStepInfo = useMemo(
    () => getActiveOrientationStep(orientationState, pack),
    [orientationState, pack],
  );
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

  // Soft entrance chime when Welcome screen mounts — explicitly waits for user to tap "Let's go".
  useEffect(() => {
    if (phase !== 'welcome') return;
    playPanelOpen();
  }, [phase, playPanelOpen]);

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
  const circumference = 2 * Math.PI * 20;
  const strokeOffset = circumference - (displayPercent / 100) * circumference;
  const activeStep = activeStepInfo.step;
  const ActiveIcon = activeStep ? (STEP_ICONS[activeStep.id] || Sparkles) : Sparkles;

  return (
    <LayoutGroup id="teacher-orientation">
      <AnimatePresence mode="wait">
        {phase === 'welcome' ? (
          <motion.section
            key="orient-welcome"
            className="teacher-orient-shell teacher-orient-shell--welcome"
            aria-labelledby="teacher-orient-title"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: LIGHT_EASE }}
          >
            <div className="teacher-orient-welcome-aura" aria-hidden="true" />
            <div className="teacher-orient-welcome-inner">
              <OnboardingEmblem mode="welcome" layoutId="orient-emblem" />

              <motion.div
                className="teacher-orient-eyebrow"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22, duration: 0.3, ease: LIGHT_EASE }}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Welcome to GenesisOs AI Coach</span>
              </motion.div>

              <motion.h2
                id="teacher-orient-title"
                layoutId={shouldReduceMotion ? undefined : 'orient-title'}
                className="teacher-orient-welcome-title"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4, duration: 0.34, ease: LIGHT_EASE }}
              >
                Akwaaba, {firstName}!
              </motion.h2>

              <motion.p
                className="teacher-orient-welcome-sub"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6, duration: 0.34, ease: LIGHT_EASE }}
              >
                Let&apos;s build your first  lesson kit in 3 quick clicks.
              </motion.p>

              <motion.div
                className="teacher-orient-welcome-cta-row"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.84, duration: 0.34, ease: LIGHT_EASE }}
              >
                <motion.button
                  type="button"
                  className="teacher-orient-welcome-cta"
                  whileHover={shouldReduceMotion ? undefined : { y: -2, scale: 1.02 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                  transition={{ duration: 0.16, ease: LIGHT_EASE }}
                  onClick={handleAdvanceFromWelcome}
                >
                  <span>Let&apos;s go</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </motion.button>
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
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: LIGHT_EASE }}
          >
            {/* Header: Message on left, Complete Progress Layout on top right */}
            <div className="teacher-orient-header">
              <div className="teacher-orient-header-lead">
                <OnboardingEmblem
                  mode={emblemCelebrateKey > 0 ? 'celebrate' : 'header'}
                  layoutId="orient-emblem"
                  celebrateKey={emblemCelebrateKey}
                />
                <div className="teacher-orient-header-copy">
                  <motion.div
                    className="teacher-orient-eyebrow"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.24, ease: LIGHT_EASE }}
                  >
                    <Sparkles size={14} aria-hidden="true" />
                    <span>
                      Task {activeStepInfo.stepNumber} of {activeStepInfo.totalSteps} · Quick Start
                    </span>
                  </motion.div>
                  <motion.h2
                    id="teacher-orient-title"
                    layoutId={shouldReduceMotion ? undefined : 'orient-title'}
                    className="teacher-orient-title"
                    transition={MORPH_SPRING}
                  >
                    {displayedCount === 0
                      ? `Let's start with your first Lesson Plan, ${firstName}.`
                      : displayedCount === 1
                        ? `Nice work, ${firstName}! Next up: Study Notes.`
                        : `Final step, ${firstName}! Try 5 Science Diagram Questions.`}
                  </motion.h2>
                  <motion.p
                    className="teacher-orient-subtitle"
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12, duration: 0.28, ease: LIGHT_EASE }}
                  >
                    {displayedCount === 0
                      ? 'One click to see a NaCCA lesson plan come to life — the next task unlocks right after.'
                      : displayedCount === 1
                        ? 'Your Lesson Plan is saved! Complete this step to unlock the final task.'
                        : 'Complete this last step to earn your Ready to Teach badge.'}
                  </motion.p>
                </div>
              </div>

              {/* Top-Right Progress Layout (Ring + Bar + Badges + Controls) */}
              <motion.div
                className="teacher-orient-header-right"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.28, ease: LIGHT_EASE }}
              >
                <div className="teacher-orient-top-controls">
                  <button
                    type="button"
                    className="teacher-orient-dismiss"
                    onClick={handleReset}
                    disabled={resetting}
                    aria-label="Reset orientation progress"
                    title="Reset orientation to 0/3 for testing"
                  >
                    <RotateCcw size={14} className={resetting ? 'teacher-orient-spin' : ''} aria-hidden="true" />
                    <span>{resetting ? 'Resetting…' : 'Reset'}</span>
                  </button>

                  <button
                    type="button"
                    className="teacher-orient-dismiss"
                    onClick={handleDismiss}
                    aria-label="Skip orientation and open workspace"
                  >
                    <X size={15} aria-hidden="true" />
                    <span>Skip to workspace</span>
                  </button>
                </div>

                <div className="teacher-orient-progress-cluster">
                  <div className="teacher-orient-progress-top">
                    <motion.div
                      className="teacher-orient-ring teacher-orient-ring--compact"
                      aria-label={`Progress ${displayedCount} of ${metrics.totalCount}`}
                      animate={
                        justUnlockedStepId && !shouldReduceMotion
                          ? { scale: [1, 1.14, 1] }
                          : { scale: 1 }
                      }
                      transition={BADGE_POP_SPRING}
                    >
                      <svg viewBox="0 0 48 48">
                        <circle cx="24" cy="24" r="20" fill="none" stroke="var(--learn-border, rgba(148,178,214,0.22))" strokeWidth="4.5" />
                        <motion.circle
                          cx="24"
                          cy="24"
                          r="20"
                          fill="none"
                          stroke="#10b981"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          initial={false}
                          animate={{ strokeDashoffset: strokeOffset }}
                          transition={{ duration: 0.65, ease: LIGHT_EASE }}
                        />
                      </svg>
                      <motion.span
                        key={`count-${displayedCount}`}
                        className="teacher-orient-ring-label"
                        initial={shouldReduceMotion ? false : { scale: 1.3, opacity: 0.6 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={BADGE_POP_SPRING}
                      >
                        {displayedCount}/{metrics.totalCount}
                      </motion.span>
                    </motion.div>

                    <div className="teacher-orient-progress-mini">
                      <span className="teacher-orient-progress-mini-label">
                        Starter Kit Progress · {displayPercent}%
                      </span>
                      <div
                        className="teacher-orient-track teacher-orient-track--compact"
                        role="progressbar"
                        aria-valuenow={displayPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <motion.div
                          className="teacher-orient-fill"
                          initial={false}
                          animate={{ width: `${displayPercent}%` }}
                          transition={{ duration: 0.65, ease: LIGHT_EASE }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="teacher-orient-badges teacher-orient-badges--compact">
                    {pack.steps.map((step) => {
                      const done = Boolean(orientationState.steps[step.id]?.done);
                      const isNewlyUnlocked = justUnlockedStepId === step.id;
                      const Tag = done ? motion.button : motion.span;
                      return (
                        <Tag
                          key={step.id}
                          {...(done ? { type: 'button', onClick: () => handleViewStep(step), title: step.doneCta } : {})}
                          className={`teacher-orient-badge${done ? ' is-earned is-clickable' : ''}${isNewlyUnlocked ? ' is-just-unlocked' : ''}`}
                          animate={
                            isNewlyUnlocked && !shouldReduceMotion
                              ? { scale: [0.75, 1.22, 0.96, 1], y: [4, -5, 0] }
                              : { scale: 1, y: 0 }
                          }
                          transition={BADGE_POP_SPRING}
                        >
                          <BadgeSparkleBurst active={isNewlyUnlocked} />
                          {done ? <AnimatedCheckIcon size={12} animateDraw={isNewlyUnlocked} /> : <Award size={12} aria-hidden="true" />}
                          <span>{step.rewardLabel}</span>
                        </Tag>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Single Focused Task Stage — reveals strictly one task at a time after completion */}
            {activeStep && (
              <div className="teacher-orient-single-stage">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStep.id}
                    initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.97 }}
                    transition={{ delay: 0.24, duration: 0.34, ease: LIGHT_EASE }}
                    whileHover={shouldReduceMotion ? undefined : { y: -4, scale: 1.01, transition: PLAYFUL_SPRING }}
                    whileTap={shouldReduceMotion ? undefined : { scale: 0.978, transition: SNAPPY_PRESS_SPRING }}
                    onPointerMove={(event) => updateCardSpotlight(event.currentTarget, event.clientX, event.clientY)}
                    onPointerDown={(event) => {
                      updateCardSpotlight(event.currentTarget, event.clientX, event.clientY);
                      triggerHaptic(8);
                    }}
                    className="teacher-orient-card teacher-orient-card--single is-next"
                  >
                    <span className="teacher-orient-beam" aria-hidden="true" />
                    <span className="teacher-orient-card-spotlight" aria-hidden="true" />

                    <div className="teacher-orient-card-top">
                      <motion.span
                        className="teacher-orient-icon teacher-orient-icon--lg"
                        whileHover={shouldReduceMotion ? undefined : { rotate: -8, scale: 1.1 }}
                        transition={PLAYFUL_SPRING}
                      >
                        <ActiveIcon size={24} aria-hidden="true" />
                      </motion.span>
                      <span className="teacher-orient-badge">
                        <Award size={13} aria-hidden="true" />
                        <span>Unlocks {activeStep.rewardLabel}</span>
                      </span>
                    </div>

                    <div className="teacher-orient-pack-meta teacher-orient-pack-meta--inline">
                      <span className="teacher-orient-chip">{pack.level}</span>
                      <span className="teacher-orient-chip">{pack.subject}</span>
                      <span className="teacher-orient-chip teacher-orient-chip--code">{pack.indicatorCode}</span>
                      <span>{pack.indicatorTitle}</span>
                    </div>

                    <h3 className="teacher-orient-single-title">{activeStep.title}</h3>
                    <p className="teacher-orient-single-desc">{activeStep.description}</p>

                    <motion.button
                      type="button"
                      className="teacher-orient-cta teacher-orient-cta--next teacher-orient-cta--single"
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      onClick={() => handleRunStep(activeStep)}
                    >
                      <Sparkles size={17} aria-hidden="true" />
                      <span>{activeStep.cta}</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </motion.button>
                  </motion.div>
                </AnimatePresence>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}
