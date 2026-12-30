import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, Trophy } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSound } from '../../../hooks/useSound';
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
import './TeacherOrientation.css';

export default function OrientationNextTaskBar({
  stepId,
  artifactRef = '',
  isGenerating = false,
  isReady = false,
  compact = false,
}) {
  const navigate = useNavigate();
  const { playSuccess, playClick } = useSound();
  const session = useLearnAuthStore((state) => state.session);
  const patchPreferences = useLearnAuthStore((state) => state.patchPreferences);
  const [saving, setSaving] = useState(false);

  const orientationState = useMemo(() => getOrientationState(session?.profile), [session?.profile]);
  const pack = useMemo(() => getStarterPack(orientationState.pack_id), [orientationState.pack_id]);
  const metrics = useMemo(() => getProgressMetrics(orientationState), [orientationState]);
  const stepMeta = pack.steps.find((s) => s.id === stepId);

  const isAlreadyDone = Boolean(orientationState.steps?.[stepId]?.done);
  const nextTask = useMemo(
    () => getNextOrientationTask(orientationState, stepId, pack),
    [orientationState, stepId, pack],
  );

  const handleContinue = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (stepId && !isAlreadyDone) {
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
        try {
          await patchPreferences({ teacher_orientation: patch });
        } catch {
          // Local copy already persisted; backend sync retries later.
        }
        playSuccess();
      } else {
        playClick();
      }
    } finally {
      setSaving(false);
      navigate(LEARN_PATHS.CREATE);
    }
  };

  return (
    <div
      className={`teacher-orient-return-bar${compact ? ' teacher-orient-return-bar--compact' : ''}`}
      role="region"
      aria-label="Orientation progress"
    >
      <div className="teacher-orient-return-copy">
        <span className="teacher-orient-return-icon" aria-hidden="true">
          {isReady || isAlreadyDone ? (
            <CheckCircle2 size={18} />
          ) : (
            <Sparkles size={18} />
          )}
        </span>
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

      <button
        type="button"
        className="teacher-orient-return-btn"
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
      </button>
    </div>
  );
}
