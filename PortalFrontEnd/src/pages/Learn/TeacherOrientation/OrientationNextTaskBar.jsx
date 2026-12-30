import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Sparkles, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSound } from '../../../hooks/useSound';
import { triggerHaptic } from '../LearnMotion';
import { LEARN_PATHS } from '../learnRoutes';
import { useLearnAuthStore } from '../learnAuthStore';
import { getStarterPack } from './starterPacks';
import {
  buildStepDonePatch,
  getNextOrientationTask,
  getOrientationState,
  getProgressMetrics,
  persistLocalOrientationState,
} from './orientationTracker';
import { writeOrientationHandoff } from './orientationHandoff';
import { BADGE_POP_SPRING, PLAYFUL_SPRING } from './orientationMotion';
import { AnimatedCheckIcon } from './OrientationEffects';
import './TeacherOrientation.css';

export default function OrientationNextTaskBar({
  stepId,
  artifactRef = '',
  isGenerating = false,
  isReady = false,
  compact = false,
}) {
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const { playDuoCorrect, playClick } = useSound();
  const session = useLearnAuthStore((state) => state.session);
  const patchPreferences = useLearnAuthStore((state) => state.patchPreferences);
  const [saving, setSaving] = useState(false);
  const [justBecameReady, setJustBecameReady] = useState(false);
  const wasGeneratingRef = useRef(isGenerating);

  const orientationState = useMemo(() => getOrientationState(session?.profile), [session?.profile]);
  const pack = useMemo(() => getStarterPack(orientationState.pack_id), [orientationState.pack_id]);
  const metrics = useMemo(() => getProgressMetrics(orientationState), [orientationState]);
  const stepMeta = pack.steps.find((s) => s.id === stepId);

  const isAlreadyDone = Boolean(orientationState.steps?.[stepId]?.done);
  const nextTask = useMemo(
    () => getNextOrientationTask(orientationState, stepId, pack),
    [orientationState, stepId, pack],
  );

  // Fire synchronized audio + haptic + ready CTA pulse the exact frame generation finishes.
  useEffect(() => {
    const finishedNow = wasGeneratingRef.current && !isGenerating && isReady;
    wasGeneratingRef.current = isGenerating;
    if (!finishedNow) return undefined;

    setJustBecameReady(true);
    playDuoCorrect();
    triggerHaptic(14);
    const timer = window.setTimeout(() => setJustBecameReady(false), 2600);
    return () => window.clearTimeout(timer);
  }, [isGenerating, isReady, playDuoCorrect]);

  const handleContinue = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (stepId && !isAlreadyDone) {
        const prevCount = metrics.completedCount;
        const nextCount = Math.min(metrics.totalCount, prevCount + 1);
        const isFinale = nextCount >= metrics.totalCount;

        const patch = buildStepDonePatch(orientationState, stepId, artifactRef || stepId);
        const merged = {
          ...orientationState,
          ...patch,
          steps: {
            ...orientationState.steps,
            ...(patch.steps || {}),
          },
        };
        persistLocalOrientationState(merged);
        writeOrientationHandoff({
          stepId,
          prevCount,
          nextCount,
          isFinale,
        });
        try {
          await patchPreferences({ teacher_orientation: patch });
        } catch {
          // Local copy already persisted; backend sync retries later.
        }
        triggerHaptic(10);
      } else {
        playClick();
      }
    } finally {
      setSaving(false);
      navigate(LEARN_PATHS.CREATE);
    }
  };

  return (
    <motion.div
      className={`teacher-orient-return-bar${compact ? ' teacher-orient-return-bar--compact' : ''}${isGenerating ? ' is-generating' : ''}${isReady ? ' is-ready' : ''}`}
      role="region"
      aria-label="Orientation progress"
      initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={PLAYFUL_SPRING}
    >
      {isGenerating && !shouldReduceMotion && (
        <span className="teacher-orient-return-shimmer" aria-hidden="true" />
      )}

      <div className="teacher-orient-return-copy">
        <motion.span
          key={isReady || isAlreadyDone ? 'ready-icon' : 'active-icon'}
          className="teacher-orient-return-icon"
          initial={shouldReduceMotion ? false : { scale: 0.6 }}
          animate={{ scale: 1 }}
          transition={BADGE_POP_SPRING}
          aria-hidden="true"
        >
          {isReady || isAlreadyDone ? (
            <AnimatedCheckIcon size={18} animateDraw={justBecameReady} />
          ) : (
            <Sparkles size={18} />
          )}
        </motion.span>
        <div>
          <strong>
            {isGenerating
              ? `Creating your ${stepMeta?.title || 'resource'}…`
              : isReady || isAlreadyDone
                ? `${stepMeta?.rewardLabel || 'Step'} ready!`
                : `Quick Start: ${stepMeta?.title || 'Starter Task'}`}
          </strong>
          <span className="teacher-orient-return-meta">
            Starter Kit {metrics.completedCount}/{metrics.totalCount}
          </span>
        </div>
      </div>

      <motion.button
        type="button"
        className={`teacher-orient-return-btn${justBecameReady ? ' is-ready-pulse' : ''}`}
        whileHover={shouldReduceMotion ? undefined : { scale: 1.03, y: -1 }}
        whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
        transition={PLAYFUL_SPRING}
        onClick={handleContinue}
        disabled={saving}
      >
        {nextTask.kind === 'claim_badge' ? (
          <>
            <Trophy size={16} aria-hidden="true" />
            <span>{nextTask.label}</span>
          </>
        ) : (
          <>
            <span>{nextTask.label}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </>
        )}
      </motion.button>
    </motion.div>
  );
}
