import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Award,
  CalendarDays,
  Check,
  ClipboardCheck,
  Loader2,
  NotebookPen,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSound } from '../../../hooks/useSound';
import { triggerHaptic } from '../LearnMotion';
import QuestionVisual from '../QuestionVisual';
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
import './TeacherOrientation.css';

const STEP_ICONS = {
  lesson_plan: CalendarDays,
  study_note: NotebookPen,
  assessment: ClipboardCheck,
};

const CONFETTI_COLORS = ['#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];

function CelebrationConfetti() {
  const pieces = useMemo(
    () => Array.from({ length: 18 }, (_, idx) => ({
      id: idx,
      left: `${6 + ((idx * 17) % 88)}%`,
      delay: (idx % 6) * 0.08,
      duration: 1.4 + (idx % 4) * 0.2,
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      rotate: (idx % 2 === 0 ? 1 : -1) * (90 + (idx % 4) * 45),
    })),
    [],
  );

  return (
    <div className="teacher-orient-confetti" aria-hidden="true">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="teacher-orient-confetti-piece"
          style={{ left: p.left, backgroundColor: p.color }}
          initial={{ y: -12, opacity: 1, rotate: 0 }}
          animate={{ y: 360, opacity: 0, rotate: p.rotate }}
          transition={{ duration: p.duration, delay: p.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

export default function TeacherOrientationHub({
  session,
  mode = 'full',
  onClose,
  onResumed,
}) {
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const { playSuccess, playError, playSelect, playClick } = useSound();
  const patchPreferences = useLearnAuthStore((state) => state.patchPreferences);

  const profile = session?.profile;
  const orientationState = useMemo(() => getOrientationState(profile), [profile]);
  const pack = useMemo(() => getStarterPack(orientationState.pack_id), [orientationState.pack_id]);
  const metrics = useMemo(() => getProgressMetrics(orientationState), [orientationState]);
  const firstName = getFirstName(profile?.display_name);

  const [busyStepId, setBusyStepId] = useState(null);
  const [stageText, setStageText] = useState('');
  const [error, setError] = useState('');
  const [justCompletedAll, setJustCompletedAll] = useState(false);
  const [preview, setPreview] = useState(null);
  const [resetting, setResetting] = useState(false);
  const abortRef = useRef(null);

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
    setError('');
    setJustCompletedAll(false);
    setPreview(null);
    try {
      await saveOrientationPatch(buildResetPatch(orientationState));
      onResumed?.();
    } finally {
      setResetting(false);
    }
  };

  if (mode === 'pill') {
    return (
      <div className="teacher-orient-pill-row">
        <button
          type="button"
          className="teacher-orient-pill"
          onClick={async () => {
            playClick();
            await saveOrientationPatch(buildResumePatch(orientationState));
            onResumed?.();
          }}
        >
          <Sparkles size={15} aria-hidden="true" />
          <span>Starter Kit ({metrics.completedCount}/{metrics.totalCount})</span>
        </button>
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

  const handleDismiss = async () => {
    playClick();
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    await saveOrientationPatch(buildDismissPatch(orientationState));
    onClose?.();
  };

  const handleRunStep = (step) => {
    playSelect();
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

    // Assessment -> normal Question Generator route, jumps directly to Stage 4 with 5 Science diagram questions.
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

  const circumference = 2 * Math.PI * 22;
  const strokeOffset = circumference - (metrics.percent / 100) * circumference;

  return (
    <motion.section
      className="teacher-orient-shell"
      aria-labelledby="teacher-orient-title"
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
    >
      {justCompletedAll && !shouldReduceMotion && <CelebrationConfetti />}

      <div className="teacher-orient-header">
        <div className="teacher-orient-header-copy">
          <div className="teacher-orient-eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            <span>Quick Start Orientation</span>
          </div>
          <h2 id="teacher-orient-title" className="teacher-orient-title">
            {metrics.isAllDone
              ? `Awesome work, ${firstName}!`
              : `Akwaaba, ${firstName}! Try your first lesson kit in 3 clicks.`}
          </h2>
          <p className="teacher-orient-subtitle">
            {metrics.isAllDone
              ? 'You unlocked your Ready to Teach badge and saved all 3 Science resources to your Library.'
              : 'No setup needed. Test a Lesson Plan, Study Note, and 5 Science Diagram Questions right now.'}
          </p>
        </div>

        <div className="teacher-orient-header-actions">
          <div className="teacher-orient-ring" aria-label={`Progress ${metrics.completedCount} of ${metrics.totalCount}`}>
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
                transition={{ duration: 0.45, ease: 'easeOut' }}
              />
            </svg>
            <span className="teacher-orient-ring-label">{metrics.completedCount}/{metrics.totalCount}</span>
          </div>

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
            aria-label={metrics.isAllDone ? 'Close orientation' : 'Save for later'}
          >
            <X size={16} aria-hidden="true" />
            <span>{metrics.isAllDone ? 'Done' : 'Later'}</span>
          </button>
        </div>
      </div>

      <div className="teacher-orient-progress-bar">
        <div className="teacher-orient-track" role="progressbar" aria-valuenow={metrics.percent} aria-valuemin={0} aria-valuemax={100}>
          <motion.div
            className="teacher-orient-fill"
            initial={false}
            animate={{ width: `${metrics.percent}%` }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
          />
        </div>
        <div className="teacher-orient-badges">
          {pack.steps.map((step) => {
            const done = Boolean(orientationState.steps[step.id]?.done);
            return (
              <span
                key={step.id}
                className={`teacher-orient-badge${done ? ' is-earned' : ''}`}
              >
                {done ? <Check size={13} aria-hidden="true" /> : <Award size={13} aria-hidden="true" />}
                <span>{step.rewardLabel}</span>
              </span>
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

      <div className="teacher-orient-grid">
        {pack.steps.map((step) => {
          const Icon = STEP_ICONS[step.id] || Sparkles;
          const isDone = Boolean(orientationState.steps[step.id]?.done);
          const isBusy = busyStepId === step.id;
          const isNext = !isDone && metrics.nextStepId === step.id;

          return (
            <div
              key={step.id}
              className={`teacher-orient-card${isDone ? ' is-done' : ''}${isNext ? ' is-next' : ''}`}
            >
              <div className="teacher-orient-card-top">
                <span className="teacher-orient-icon">
                  {isDone ? <Check size={20} strokeWidth={2.2} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
                </span>
                <span className={`teacher-orient-badge${isDone ? ' is-earned' : ''}`}>
                  {isDone ? 'Unlocked' : step.rewardLabel}
                </span>
              </div>

              <h3>{step.title}</h3>
              <p>{step.description}</p>

              {isBusy && stageText && (
                <div className="teacher-orient-status-text">{stageText}</div>
              )}

              {isDone ? (
                <button
                  type="button"
                  className="teacher-orient-cta teacher-orient-cta--done"
                  onClick={() => handleViewStep(step)}
                >
                  <Check size={16} aria-hidden="true" />
                  <span>{step.doneCta}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="teacher-orient-cta"
                  disabled={Boolean(busyStepId)}
                  onClick={() => handleRunStep(step)}
                >
                  {isBusy ? (
                    <>
                      <Loader2 size={16} className="teacher-orient-spin" aria-hidden="true" />
                      <span>{step.loadingCta}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} aria-hidden="true" />
                      <span>{step.cta}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="teacher-orient-error">
          {error}
        </div>
      )}

      <AnimatePresence>
        {preview && (
          <motion.div
            className="teacher-orient-preview"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
          >
            <div className="teacher-orient-preview-head">
              <h4>{preview.title}</h4>
              <button
                type="button"
                className="teacher-orient-dismiss"
                onClick={() => setPreview(null)}
                aria-label="Close preview"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>

            {preview.kind === 'questions' ? (
              <div>
                {preview.questions.map((q, index) => (
                  <div key={q.id || index} className="teacher-orient-question-item">
                    <p className="teacher-orient-question-stem">
                      Q{index + 1}. {q.question_text || q.stem || q.question}
                    </p>
                    {q.visual && <QuestionVisual visual={q.visual} />}
                    {q.options && typeof q.options === 'object' && (
                      <ul className="teacher-orient-options">
                        {Object.entries(q.options).map(([key, val]) => (
                          <li key={key}>
                            <strong>{key}.</strong> {String(val)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.84rem', margin: 0 }}>
                {preview.text}
              </pre>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {metrics.isAllDone && (
        <motion.div
          className="teacher-orient-reward-banner"
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Trophy size={28} color="#d97706" aria-hidden="true" />
            <div>
              <p className="teacher-orient-reward-title">{pack.badgeTitle} Badge Unlocked!</p>
              <p className="teacher-orient-reward-sub">{pack.badgeSubtitle}. All items are saved in your Library.</p>
            </div>
          </div>
          <button
            type="button"
            className="teacher-orient-cta"
            style={{ width: 'auto' }}
            onClick={() => navigate(LEARN_PATHS.MATERIALS)}
          >
            <span>Open Saved Library</span>
          </button>
        </motion.div>
      )}
    </motion.section>
  );
}
