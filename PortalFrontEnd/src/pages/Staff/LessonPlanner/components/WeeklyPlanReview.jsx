import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  ClipboardCheck,
  Download,
  Loader2,
  Layers,
  MessageSquare,
  RotateCcw,
  Save,
  User,
  Users,
  X,
} from 'lucide-react';
import { toList, toTextList } from '../planViewUtils';
import { useSmartAutoScroll } from '../../../../hooks/useSmartAutoScroll';
import JumpToLatestButton from '../../../../components/Common/JumpToLatestButton';
import './WeeklyPlanReview.css';

/* ── Helpers ──────────────────────────────────────────────────────────────── */

function parseMinutes(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string') return 0;
  const match = value.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function hasText(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.some((item) => hasText(item));
  return Boolean(value);
}

function getLessonDuration(lesson) {
  const phases = lesson?.phases || {};
  const starter = parseMinutes(phases.phase_1_starter?.duration);
  const main = toList(phases.phase_2_main_activities).reduce(
    (sum, step) => sum + parseMinutes(step?.duration),
    0,
  );
  const reflection = parseMinutes(phases.phase_3_reflection?.duration);
  const totalFromPhases = starter + main + reflection;
  if (totalFromPhases > 0) return `${totalFromPhases} min`;
  if (typeof lesson?.planned_duration_minutes === 'number' && lesson.planned_duration_minutes > 0) {
    return `${lesson.planned_duration_minutes} min`;
  }
  if (hasText(lesson?.duration)) return String(lesson.duration);
  return '—';
}

function getDetailedStudentNotesText(notes) {
  if (typeof notes === 'string') return notes;
  if (!notes || typeof notes !== 'object') return '';
  if (Array.isArray(notes.sections)) {
    return notes.sections
      .flatMap((section) => [section?.heading, ...toTextList(section?.points)])
      .filter((line) => typeof line === 'string' && line.trim())
      .join('\n');
  }
  return toTextList(notes.text || notes.content || notes.points).join('\n');
}

function normalizeQuestionItem(item, index, reflection) {
  if (item && typeof item === 'object') {
    return {
      question: item.question || item.prompt || item.text || '',
      expectedAnswer:
        item.expected_answer ||
        item.answer ||
        item.model_answer ||
        item.expectedAnswer ||
        '',
    };
  }
  const parallelAnswers = Array.isArray(reflection?.expected_answers)
    ? reflection.expected_answers
    : Array.isArray(reflection?.answer_key)
      ? reflection.answer_key
      : [];
  return {
    question: String(item ?? ''),
    expectedAnswer: parallelAnswers[index] ? String(parallelAnswers[index]) : '',
  };
}

function evaluatePhaseStatus(lesson, isPending, isRetrying, isGenerating, retryingPhase, isStreamingLesson = false, streamingPhase = null) {
  const phases = lesson?.phases || {};
  const starter = phases.phase_1_starter || {};
  const mainActivities = toList(phases.phase_2_main_activities);
  const reflection = phases.phase_3_reflection || {};

  const starterReady = hasText(starter.teacher_activities) || hasText(starter.learner_activities);
  const mainReady =
    mainActivities.length > 0 &&
    mainActivities.some((step) => hasText(step?.teacher_activities) || hasText(step?.learner_activities));
  const reflectionReady =
    hasText(reflection.summary_plenary) ||
    toList(reflection.formative_assessment_questions).length > 0;

  const missing = new Set(Array.isArray(lesson?.missing_phases) ? lesson.missing_phases : []);
  const phaseStatus = (phase, ready) => {
    if (isStreamingLesson && streamingPhase === phase) return 'streaming';
    if (isRetrying && (!retryingPhase || retryingPhase === phase)) return 'retrying';
    if (missing.has(phase)) return 'error';
    if (ready) return 'ready';
    if (isStreamingLesson || isPending || isGenerating) return 'pending';
    return 'warning';
  };
  const starterStatus = phaseStatus('phase_1_starter', starterReady);
  const mainStatus = phaseStatus('phase_2_main_activities', mainReady);
  const reflectionStatus = phaseStatus('phase_3_reflection', reflectionReady);

  let overall = 'ready';
  if (isStreamingLesson) {
    overall = 'streaming';
  } else if (isRetrying) {
    overall = 'retrying';
  } else if ([starterStatus, mainStatus, reflectionStatus].includes('error')) {
    overall = 'error';
  } else if ([starterStatus, mainStatus, reflectionStatus].includes('pending')) {
    overall = 'pending';
  } else if ([starterStatus, mainStatus, reflectionStatus].includes('warning')) {
    overall = 'warning';
  }

  return {
    starter: starterStatus,
    main: mainStatus,
    reflection: reflectionStatus,
    overall,
    reason: isPending
      ? 'This lesson did not finish generating properly.'
      : !mainReady
        ? 'Main activities are missing or incomplete.'
        : overall === 'warning'
          ? 'Some optional details are missing.'
          : 'Ready',
  };
}

function renderParagraphs(text, { showCursor = false } = {}) {
  if (!hasText(text)) return null;
  const lines = String(text)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line, i) => (
    <p key={i} className="wpr-body-text">
      {line}
      {showCursor && i === lines.length - 1 && (
        <span className="wpr-typing-cursor" aria-hidden="true" />
      )}
    </p>
  ));
}

function StatusBadge({ status }) {
  if (status === 'streaming') {
    return (
      <span className="wpr-badge wpr-badge--streaming">
        <span className="wpr-live-dot" aria-hidden="true" />
        Writing…
      </span>
    );
  }
  if (status === 'generating') {
    return (
      <span className="wpr-badge wpr-badge--retrying">
        <Loader2 size={13} className="spin-icon" aria-hidden="true" />
        In progress
      </span>
    );
  }
  if (status === 'retrying') {
    return (
      <span className="wpr-badge wpr-badge--retrying">
        <Loader2 size={13} className="spin-icon" aria-hidden="true" />
        Retrying…
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="wpr-badge wpr-badge--error">
        <AlertCircle size={13} aria-hidden="true" />
        Needs attention
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="wpr-badge wpr-badge--warning">
        <AlertTriangle size={13} aria-hidden="true" />
        Needs review
      </span>
    );
  }
  if (status === 'pending') {
    return <span className="wpr-badge wpr-badge--pending">Waiting</span>;
  }
  return (
    <span className="wpr-badge wpr-badge--ready">
      <CheckCircle2 size={13} aria-hidden="true" />
      Ready
    </span>
  );
}

function PhaseErrorInline({
  message,
  onRetry,
  canRetry,
  isBusy,
  isRetrying,
  rateLimitBlocked,
  retryable = true,
  actionLabel = 'Retry this phase',
  retryDescription = 'Completed lesson content will be kept while this part is retried.',
}) {
  return (
    <div className="wpr-inline-error" role="alert">
      <AlertCircle size={18} className="wpr-inline-error-icon" aria-hidden="true" />
      <div className="wpr-inline-error-content">
        <p className="wpr-inline-error-title">
          {message || 'This section could not be generated.'}
        </p>
        <p className="wpr-inline-error-desc">
          {rateLimitBlocked
            ? 'Generation is temporarily paused due to too many requests. Please wait a moment and try again.'
            : retryDescription}
        </p>
        <div className="wpr-inline-error-actions">
          <button
            type="button"
            className="wpr-btn wpr-btn--danger-outline"
            disabled={!canRetry || !retryable || !onRetry || isBusy || rateLimitBlocked}
            onClick={onRetry}
            title={
              rateLimitBlocked
                ? 'Wait for the service limit to clear before retrying'
                : isBusy
                  ? 'Wait for the current generation request to finish'
                  : canRetry && retryable && onRetry
                    ? 'Retry the incomplete part of this weekly lesson plan'
                    : 'This phase is not available for an individual retry'
            }
          >
            {isRetrying ? (
              <>
                <Loader2 size={14} className="spin-icon" aria-hidden="true" />
                Retrying…
              </>
            ) : (
              <>
                <RotateCcw size={14} aria-hidden="true" />
                {actionLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ───────────────────────────────────────────────────────── */

export default function WeeklyPlanReview({
  title,
  planLabel = 'Weekly Lesson Plan',
  metadata = {},
  overview = {},
  lessons = [],
  pendingSet = new Set(),
  canRegenerate = false,
  isRegenerating = false,
  regeneratingIndex = null,
  rateLimitBlocked = false,
  onRegenerateLesson,
  onBack,
  onCancel,
  backLabel = 'Back to Plans',
  onSaveDraft,
  isSavingDraft = false,
  hasUnsavedChanges = false,
  saveStatusLabel = '',
  onExport,
  exportsBlocked = false,
  onFinalize,
  finalizeBlocked = false,
  formatSwitcher = null,
  isGenerating = false,
  retryingPhase = null,
  retryStatus = null,
  onRetryPhase,
  onRetryLesson,
  phaseErrorMessages = {},
  canFinalizeOverride,
  errorMessage = '',
  errorAction = null,
  noticeMessage = '',
  onDismissAlert,
  streamingLessonIndex = null,
  streamingPhase = null,
  streamingKind = null,
  streamingSlotId = null,
  streamingLabel = '',
  streamSignature = '',
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [retryingAttention, setRetryingAttention] = useState(false);
  const rootRef = useRef(null);
  const lessonFrontierRef = useRef(null);
  const tabRefs = useRef([]);
  const wasGeneratingRef = useRef(isGenerating);
  const lastStreamedIndexRef = useRef(null);
  const didInitialScrollRef = useRef(false);

  const isStreamingActive = Boolean(isGenerating && Number.isInteger(streamingLessonIndex));
  const { showJumpButton, jumpToLatest } = useSmartAutoScroll({
    enabled: isStreamingActive,
    anchorRef: lessonFrontierRef,
    deps: [streamSignature, activeIndex, streamingSlotId],
  });

  // Scroll cleanly to the top of WeeklyPlanReview when streaming begins
  useEffect(() => {
    if (!isStreamingActive) {
      didInitialScrollRef.current = false;
      return;
    }
    if (didInitialScrollRef.current) return;
    didInitialScrollRef.current = true;
    const node = rootRef.current;
    if (node && typeof node.scrollIntoView === 'function') {
      const reduceMotion = typeof window !== 'undefined'
        && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      node.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }, [isStreamingActive]);

  useEffect(() => {
    if (!isGenerating && !isRegenerating) setRetryingAttention(false);
  }, [isGenerating, isRegenerating]);

  useEffect(() => {
    if (
      Number.isInteger(streamingLessonIndex) &&
      streamingLessonIndex >= 0 &&
      streamingLessonIndex < lessons.length &&
      lastStreamedIndexRef.current !== streamingLessonIndex
    ) {
      lastStreamedIndexRef.current = streamingLessonIndex;
      setActiveIndex(streamingLessonIndex);
    } else if (!Number.isInteger(streamingLessonIndex)) {
      lastStreamedIndexRef.current = null;
    }
  }, [streamingLessonIndex, lessons.length]);

  const indicatorMap = useMemo(
    () => new Map((metadata.indicators || []).map((ind) => [ind.code, ind])),
    [metadata.indicators],
  );

  const lessonStates = useMemo(
    () =>
      lessons.map((lesson, idx) => {
        const keyIndex = lesson?.exemplar_index || idx + 1;
        const isPending = pendingSet.has(keyIndex);
        const isRetrying = isRegenerating && regeneratingIndex === keyIndex;
        const isStreamingLesson = Number.isInteger(streamingLessonIndex) && streamingLessonIndex === idx;
        return {
          keyIndex,
          ...evaluatePhaseStatus(
            lesson,
            isPending,
            isRetrying,
            isGenerating,
            retryingPhase,
            isStreamingLesson,
            isStreamingLesson ? streamingPhase : null,
          ),
        };
      }),
    [lessons, pendingSet, isRegenerating, regeneratingIndex, isGenerating, retryingPhase, streamingLessonIndex, streamingPhase],
  );

  const totalLessons = lessons.length;
  const readyCount = lessonStates.filter((s) => s.overall === 'ready').length;
  const errorCount = lessonStates.filter((s) => s.overall === 'error').length;
  const warningCount = lessonStates.filter((s) => s.overall === 'warning').length;
  const firstIssueIndex = lessonStates.findIndex((s) => s.overall === 'error');
  const firstIssueLesson = firstIssueIndex >= 0 ? lessons[firstIssueIndex] : null;
  const firstIssuePhase = firstIssueLesson?.missing_phases?.[0] || null;
  const progressPct = totalLessons > 0 ? Math.round((readyCount / totalLessons) * 100) : 0;

  // When generation finishes and another lesson needs attention while the active
  // lesson is already green/ready, jump straight to the failing lesson so the
  // user is never left looking at an all-green tab under a "Needs attention" badge.
  useEffect(() => {
    const justFinishedGenerating = wasGeneratingRef.current && !isGenerating;
    wasGeneratingRef.current = isGenerating;
    if (justFinishedGenerating && firstIssueIndex >= 0) {
      const currentState = lessonStates[activeIndex];
      if (!currentState || currentState.overall !== 'error') {
        setActiveIndex(firstIssueIndex);
      }
    }
  }, [isGenerating, firstIssueIndex, lessonStates, activeIndex]);

  const overallStatus = isRegenerating
    ? 'retrying'
    : isGenerating
      ? 'pending'
    : errorCount > 0
      ? 'error'
      : warningCount > 0
        ? 'warning'
        : totalLessons > 0
          ? 'ready'
          : 'warning';

  const canFinalize = Boolean(onFinalize) && totalLessons > 0 && errorCount === 0 && !isRegenerating && !isGenerating && !finalizeBlocked &&
    (canFinalizeOverride === undefined || canFinalizeOverride);
  const canRetryFirstIssue = errorCount > 0 && !isRegenerating && !isGenerating && !finalizeBlocked && (
    firstIssueLesson?.generation_failed
      ? Boolean(onRetryLesson || onRegenerateLesson)
      : Boolean(firstIssuePhase && onRetryPhase)
  );

  const retryFirstIssue = () => {
    if (firstIssueIndex < 0 || !firstIssueLesson) return;
    setRetryingAttention(true);
    if (firstIssueLesson.generation_failed) {
      if (onRetryLesson) onRetryLesson(firstIssueIndex);
      else onRegenerateLesson?.(lessonStates[firstIssueIndex]?.keyIndex);
      return;
    }
    if (firstIssuePhase) onRetryPhase?.(firstIssueIndex, firstIssuePhase);
  };

  const safeIndex = Math.min(activeIndex, Math.max(0, totalLessons - 1));
  const activeLesson = lessons[safeIndex] || {};
  const activeState = lessonStates[safeIndex] || null;

  const metaParts = [
    { label: 'Subject', value: metadata.subject },
    { label: 'Class', value: metadata.level ? `${metadata.level}${metadata.class_stream ? ` · ${metadata.class_stream}` : ''}` : null },
    { label: 'Week', value: overview.week ? String(overview.week) : null },
    { label: 'Term', value: metadata.term || null },
    { label: 'Strand', value: metadata.strand_name || null },
  ].filter((item) => item.value);

  const handleTabKeyDown = (event, idx) => {
    let nextIndex = null;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      nextIndex = (idx + 1) % totalLessons;
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      nextIndex = (idx - 1 + totalLessons) % totalLessons;
    } else if (event.key === 'Home') {
      event.preventDefault();
      nextIndex = 0;
    } else if (event.key === 'End') {
      event.preventDefault();
      nextIndex = totalLessons - 1;
    }
    if (nextIndex !== null) {
      setActiveIndex(nextIndex);
      requestAnimationFrame(() => tabRefs.current[nextIndex]?.focus());
    }
  };

  return (
    <div ref={rootRef} className="wpr-root no-print" data-testid="weekly-plan-review">
      <div className="wpr-container">
        {/* Top bar: Back, Format switcher (optional), Save Draft, Export */}
        <div className="wpr-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {onBack && (
              <button type="button" className="wpr-btn wpr-btn--ghost" onClick={onBack}>
                <ArrowLeft size={16} aria-hidden="true" />
                {backLabel}
              </button>
            )}
            {formatSwitcher}
          </div>

          <div className="wpr-topbar-actions">
            {isGenerating && onCancel && (
              <button type="button" className="wpr-btn wpr-btn--secondary" onClick={onCancel}>
                Cancel generation
              </button>
            )}
            {saveStatusLabel && (
              <span
                className={`wpr-save-hint${!hasUnsavedChanges ? ' wpr-save-hint--saved' : ''}`}
                role="status"
              >
                {!hasUnsavedChanges && <CheckCircle2 size={14} aria-hidden="true" />}
                {saveStatusLabel}
              </span>
            )}
            {onSaveDraft && (
              <button
                type="button"
                className="wpr-btn wpr-btn--secondary"
                disabled={isSavingDraft}
                onClick={onSaveDraft}
              >
                {isSavingDraft ? (
                  <Loader2 size={15} className="spin-icon" aria-hidden="true" />
                ) : (
                  <Save size={15} aria-hidden="true" />
                )}
                Save Draft
              </button>
            )}
            {onExport && (
              <button
                type="button"
                className="wpr-btn wpr-btn--secondary"
                disabled={exportsBlocked}
                onClick={onExport}
                title={exportsBlocked ? 'Resolve pending lessons before exporting' : 'Export weekly plan'}
              >
                <Download size={15} aria-hidden="true" />
                Export
              </button>
            )}
          </div>
        </div>

        {(errorMessage || noticeMessage) && (
          <div className={`wpr-alert${errorMessage ? ' wpr-alert--error' : ' wpr-alert--notice'}`} role={errorMessage ? 'alert' : 'status'}>
            {errorMessage ? <AlertCircle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
            <span>{errorMessage || noticeMessage}</span>
            {errorMessage && errorAction?.onClick && (
              <button
                type="button"
                className="wpr-btn wpr-btn--danger-outline"
                disabled={errorAction.disabled}
                onClick={errorAction.onClick}
              >
                {errorAction.label || 'Retry'}
              </button>
            )}
            {onDismissAlert && (
              <button type="button" className="wpr-alert-dismiss" onClick={onDismissAlert} aria-label="Dismiss message">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* Weekly Plan Header & Actionable Progress */}
        <header className="wpr-header-card">
          <div className="wpr-header-top">
            <div style={{ minWidth: 0 }}>
              <p className="wpr-eyebrow">{planLabel}</p>
              <h1 className="wpr-title">{title || planLabel}</h1>
              {metaParts.length > 0 && (
                <ul className="wpr-meta-tags" aria-label="Lesson plan details">
                  {metaParts.map((item) => (
                    <li className="wpr-meta-tag" key={item.label}>
                      <span>{item.label}</span>
                      <strong>{item.value}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <StatusBadge status={isGenerating && !isRegenerating ? 'generating' : overallStatus} />
          </div>

          <div className="wpr-progress-strip">
            <div className="wpr-progress-info">
              <span className="wpr-progress-label">
                {readyCount} of {totalLessons} {totalLessons === 1 ? 'lesson' : 'lessons'} ready
              </span>
              <div
                className="wpr-progress-track"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Weekly lesson plan completion"
              >
                <div
                  className={`wpr-progress-fill${readyCount === totalLessons && totalLessons > 0 ? ' wpr-progress-fill--complete' : ''}`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="wpr-progress-pct">{progressPct}%</span>
            </div>

            {firstIssueIndex >= 0 && (
              <button
                type="button"
                className="wpr-jump-link"
                onClick={() => setActiveIndex(firstIssueIndex)}
              >
                {errorCount} {errorCount === 1 ? 'lesson' : 'lessons'} need attention
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="wpr-summary-stats" aria-label="Weekly plan summary">
            <div className="wpr-summary-stat">
              <BookOpen size={23} aria-hidden="true" />
              <span><strong>{readyCount}/{totalLessons}</strong><small>Lessons ready</small></span>
            </div>
            <div className="wpr-summary-stat">
              <Layers size={23} aria-hidden="true" />
              <span><strong>3</strong><small>Phases per lesson</small></span>
            </div>
            <div className="wpr-summary-stat">
              <Clock size={23} aria-hidden="true" />
              <span><strong>{getLessonDuration(activeLesson)}</strong><small>Lesson duration</small></span>
            </div>
          </div>
        </header>

        {/* Lesson Switcher Tabs */}
        {totalLessons > 1 && (
          <div className="wpr-tabs" role="tablist" aria-label="Lessons in this weekly plan">
            {lessons.map((lesson, idx) => {
              const st = lessonStates[idx];
              const lessonNum = lesson?.day_number || idx + 1;
              return (
                <button
                  key={st.keyIndex}
                  type="button"
                  role="tab"
                  id={`wpr-lesson-tab-${idx}`}
                  aria-controls="wpr-active-lesson-panel"
                  aria-selected={safeIndex === idx}
                  aria-label={`Lesson ${lessonNum}: ${st.overall.replaceAll('-', ' ')}`}
                  tabIndex={safeIndex === idx ? 0 : -1}
                  ref={(element) => { tabRefs.current[idx] = element; }}
                  className={`wpr-tab${st.overall === 'error' ? ' wpr-tab--error' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {st.overall === 'streaming' ? (
                    <span className="wpr-live-dot" aria-hidden="true" />
                  ) : st.overall === 'retrying' ? (
                    <Loader2 size={14} className="spin-icon wpr-tab-icon--retrying" aria-hidden="true" />
                  ) : st.overall === 'error' ? (
                    <AlertCircle size={14} className="wpr-tab-icon--error" aria-hidden="true" />
                  ) : st.overall === 'warning' ? (
                    <AlertTriangle size={14} className="wpr-tab-icon--warning" aria-hidden="true" />
                  ) : st.overall === 'pending' ? (
                    <Clock size={14} className="wpr-tab-icon--pending" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={14} className="wpr-tab-icon--ready" aria-hidden="true" />
                  )}
                  <span>Lesson {lessonNum}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Lesson Sheet — 8 consistent sections */}
        {activeLesson && activeState && (() => {
          const phases = activeLesson.phases || {};
          const starter = phases.phase_1_starter || {};
          const mainActivities = toList(phases.phase_2_main_activities);
          const reflection = phases.phase_3_reflection || {};
          const lessonNum = activeLesson.day_number || safeIndex + 1;
          const indicators = (activeLesson.indicator_codes || [])
            .map((code) => indicatorMap.get(code) || { code, description: '' });
          const tlms = toTextList(activeLesson.teaching_learning_materials);
          const keyWordsList = toTextList(activeLesson.key_words);
          const competenciesList = toTextList(activeLesson.core_competencies);
          const differentiation = activeLesson.differentiation && typeof activeLesson.differentiation === 'object'
            ? activeLesson.differentiation
            : null;
          const hasDifferentiation = Boolean(hasText(differentiation?.support) || hasText(differentiation?.extension));
          const questions = toList(reflection.formative_assessment_questions).map((item, idx) =>
            normalizeQuestionItem(item, idx, reflection),
          );
          const homework = toTextList(reflection.homework_or_project);
          const duration = getLessonDuration(activeLesson);
          const detailedStudentNotes = getDetailedStudentNotesText(phases.detailed_student_notes);
          const isStreamingCurrentLesson = Number.isInteger(streamingLessonIndex) && streamingLessonIndex === safeIndex;
          const hasStarterContent = hasText(starter.teacher_activities) || hasText(starter.learner_activities);
          const hasMainContent = mainActivities.length > 0 || toList(phases.class_exercises).length > 0 || Boolean(detailedStudentNotes);
          const hasReflectionContent = hasText(reflection.summary_plenary) || questions.length > 0 || homework.length > 0;
          const showStarterCard = !isStreamingCurrentLesson || hasStarterContent || streamingPhase === 'phase_1_starter';
          const showMainCard = !isStreamingCurrentLesson || hasMainContent || streamingPhase === 'phase_2_main_activities';
          const showReflectionCard = !isStreamingCurrentLesson || hasReflectionContent || streamingPhase === 'phase_3_reflection';
          const showDifferentiationCard = hasDifferentiation || (isStreamingCurrentLesson && streamingPhase === 'differentiation');
          const handleRetry = () =>
            onRetryLesson
              ? onRetryLesson(safeIndex)
              : onRegenerateLesson && onRegenerateLesson(activeState.keyIndex);
          const handlePhaseRetry = (phaseName) => activeLesson.generation_failed
            ? handleRetry()
            : onRetryPhase?.(safeIndex, phaseName);
          const phaseRetryActionLabel = activeLesson.generation_failed ? 'Retry lesson' : 'Retry this phase';
          const isPhaseRetryable = (phaseName) => activeLesson.generation_failed
            ? Boolean(onRetryLesson || onRegenerateLesson)
            : Boolean(onRetryPhase && activeLesson.missing_phases?.includes(phaseName));
          const phaseErrorMessage = (phaseName, fallback) => activeLesson.generation_failed
            ? (phaseErrorMessages[`${safeIndex}:lesson`] || errorMessage || 'This lesson could not be generated.')
            : (
              phaseErrorMessages[`${safeIndex}:${phaseName}`] ||
              activeLesson.missing_phase_reasons?.[phaseName] ||
              fallback
            );

          return (
            <article
              className="wpr-lesson-card"
              role="tabpanel"
              id="wpr-active-lesson-panel"
              aria-labelledby={totalLessons > 1 ? `wpr-lesson-tab-${safeIndex}` : undefined}
              tabIndex={0}
              aria-label={`Lesson ${lessonNum}`}
            >
              {/* 1. Lesson number and title */}
              <div
                className={`wpr-lesson-header${
                  activeState.overall === 'error'
                    ? ' wpr-lesson-header--error'
                    : activeState.overall === 'ready'
                      ? ' wpr-lesson-header--ready'
                      : ''
                }`}
              >
                <div className="wpr-lesson-header-row">
                  <div className="wpr-lesson-eyebrow">
                    <span>Lesson {lessonNum} of {totalLessons}</span>
                    {indicators[0]?.code && (
                      <span className="wpr-code-badge">{indicators[0].code}</span>
                    )}
                  </div>
                  <StatusBadge status={activeState.overall} />
                </div>
                <h2 className="wpr-lesson-title">
                  {activeLesson.title || activeLesson.focus || `Lesson ${lessonNum}`}
                </h2>
                {Number.isInteger(streamingLessonIndex) && streamingLessonIndex === safeIndex && (
                  <div className="wpr-streaming-banner" role="status" aria-live="polite">
                    <span className="wpr-live-dot" aria-hidden="true" />
                    <span>{streamingLabel || `Writing Lesson ${lessonNum} live…`}</span>
                  </div>
                )}
              </div>

              {/* 2–5. Official indicator, focus, duration, TLMs */}
              <div className="wpr-lesson-meta-grid">
                {indicators.length > 0 && (
                  <div className="wpr-meta-item--full">
                    <p className="wpr-meta-label">Official NaCCA Learning Indicator</p>
                    {indicators.map((ind) => (
                      <div key={ind.code} className="wpr-indicator-row">
                        <span className="wpr-code-badge">{ind.code}</span>
                        <p className="wpr-meta-value">
                          {ind.description || 'See curriculum metadata'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <p className="wpr-meta-label">Lesson Focus</p>
                  <p className="wpr-meta-value">
                    {activeLesson.focus || activeLesson.title || '—'}
                  </p>
                </div>

                <div>
                  <p className="wpr-meta-label">Duration</p>
                  <span className="wpr-duration-tag">
                    <Clock size={13} aria-hidden="true" />
                    {duration}
                  </span>
                </div>

                <div className="wpr-meta-item--full">
                  <p className="wpr-meta-label">Teaching and Learning Materials</p>
                  <p className="wpr-meta-value">
                    {tlms.length > 0 ? tlms.join('; ') : (isStreamingCurrentLesson ? 'Preparing materials…' : 'None listed')}
                    {isStreamingCurrentLesson && streamingKind === 'materials' && (
                      <span className="wpr-typing-cursor" aria-hidden="true" />
                    )}
                  </p>
                </div>

                {(keyWordsList.length > 0 || (isStreamingCurrentLesson && streamingKind === 'keywords')) && (
                  <div className="wpr-meta-item--full">
                    <p className="wpr-meta-label">Key Vocabulary</p>
                    <p className="wpr-meta-value">
                      {keyWordsList.join(', ')}
                      {isStreamingCurrentLesson && streamingKind === 'keywords' && (
                        <span className="wpr-typing-cursor" aria-hidden="true" />
                      )}
                    </p>
                  </div>
                )}

                {(competenciesList.length > 0 || (isStreamingCurrentLesson && streamingKind === 'competencies')) && (
                  <div className="wpr-meta-item--full">
                    <p className="wpr-meta-label">Core Competencies</p>
                    <p className="wpr-meta-value">
                      {competenciesList.join(' · ')}
                      {isStreamingCurrentLesson && streamingKind === 'competencies' && (
                        <span className="wpr-typing-cursor" aria-hidden="true" />
                      )}
                    </p>
                  </div>
                )}
              </div>

              {activeLesson.performance_indicators?.length > 0 && (
                <section className="wpr-objectives" aria-label="Lesson performance indicators">
                  <h3>Lesson performance indicators</h3>
                  <ul>
                    {activeLesson.performance_indicators.map((objective, index) => (
                      <li key={`${index}-${objective}`}>{objective}</li>
                    ))}
                  </ul>
                </section>
              )}

              {activeLesson.indicator_coverage?.length > 0 && (
                <section className="wpr-coverage-map" aria-label="Performance indicator teaching and assessment coverage">
                  <h3>How each performance indicator is taught and checked</h3>
                  {activeLesson.indicator_coverage.map((item, index) => {
                    const activity = mainActivities[item.teaching_activity_index - 1];
                    return (
                      <article className="wpr-coverage-item" key={`${item.indicator_code}-${index}`}>
                        <strong>{item.performance_indicator}</strong>
                        <p><span>Teaching:</span> {activity?.title || `Main activity ${item.teaching_activity_index}`}</p>
                        <p><span>Assessment:</span> {item.assessment_evidence}</p>
                        {item.source_evidence?.length > 0 ? (
                          <div className="wpr-source-use">
                            <p><span>Source used:</span></p>
                            <ul>
                              {item.source_evidence.map((source, sourceIndex) => (
                                <li key={`${source.source_file}-${sourceIndex}`}>
                                  <strong>{source.source_file}</strong> ({source.planned_use})
                                </li>
                              ))}
                            </ul>
                            {item.source_application && <p>{item.source_application}</p>}
                          </div>
                        ) : item.source_note ? (
                          <p><span>Source review:</span> {item.source_note}</p>
                        ) : null}
                      </article>
                    );
                  })}
                </section>
              )}

              {activeLesson.generation_failed && (
                <div className="wpr-whole-lesson-error" role="status">
                  This lesson did not finish generating. Retry it to continue the weekly plan.
                </div>
              )}

              {/* 6–8. Instructional Phases — unfold progressively while streaming */}
              <div className="wpr-phases">
                {/* Phase 1: Starter */}
                {showStarterCard && (
                <section className={`wpr-phase-card${activeState.starter === 'error' ? ' wpr-phase-card--error' : activeState.starter === 'streaming' ? ' wpr-phase-card--streaming' : ''}${isStreamingCurrentLesson ? ' wpr-phase-card--unfold' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">1</span>
                      <h3 className="wpr-phase-title">Starter</h3>
                      {hasText(starter.duration) && (
                        <span className="wpr-phase-duration"><Clock size={12} aria-hidden="true" />{starter.duration}</span>
                      )}
                    </div>
                    <StatusBadge status={activeState.starter} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.starter === 'error' ? (
                      <PhaseErrorInline
                        message={phaseErrorMessage('phase_1_starter', 'The starter phase could not be generated.')}
                        onRetry={() => handlePhaseRetry('phase_1_starter')}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating || isGenerating}
                        isRetrying={activeState.starter === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                        retryable={isPhaseRetryable('phase_1_starter')}
                        actionLabel={phaseRetryActionLabel}
                        retryDescription={activeLesson.generation_failed ? 'Retry generation for this lesson.' : undefined}
                      />
                    ) : activeState.starter === 'pending' && !isStreamingCurrentLesson ? (
                      <p className="wpr-pending-note">This phase will appear when generation reaches this lesson.</p>
                    ) : (
                      <div className="wpr-split">
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <User size={15} aria-hidden="true" />
                            Teacher&apos;s Activity
                          </h4>
                          {renderParagraphs(starter.teacher_activities, {
                            showCursor: isStreamingCurrentLesson && streamingKind === 'starter_teacher',
                          }) || (
                            <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Writing…' : 'No teacher activity provided.'}</p>
                          )}
                        </div>
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <Users size={15} aria-hidden="true" />
                            Learners&apos; Activity
                          </h4>
                          {renderParagraphs(starter.learner_activities, {
                            showCursor: isStreamingCurrentLesson && streamingKind === 'starter_learner',
                          }) || (
                            <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Waiting for teacher step…' : 'No learner activity provided.'}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
                )}

                {/* Phase 2: Main Activities */}
                {showMainCard && (
                <section className={`wpr-phase-card${activeState.main === 'error' ? ' wpr-phase-card--error' : activeState.main === 'streaming' ? ' wpr-phase-card--streaming' : ''}${isStreamingCurrentLesson ? ' wpr-phase-card--unfold' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">2</span>
                      <h3 className="wpr-phase-title">Main Activities</h3>
                      {mainActivities.length > 0 && (() => {
                        const mins = mainActivities.reduce((s, a) => s + parseMinutes(a?.duration), 0);
                        return mins > 0 ? <span className="wpr-phase-duration"><Clock size={12} aria-hidden="true" />{mins} min</span> : null;
                      })()}
                    </div>
                    <StatusBadge status={activeState.main} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.main === 'error' ? (
                      <PhaseErrorInline
                        message={phaseErrorMessage('phase_2_main_activities', 'Main activities, learner board notes, or class exercises need completion.')}
                        onRetry={() => handlePhaseRetry('phase_2_main_activities')}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating || isGenerating}
                        isRetrying={activeState.main === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                        retryable={isPhaseRetryable('phase_2_main_activities')}
                        actionLabel={phaseRetryActionLabel}
                        retryDescription={activeLesson.generation_failed ? 'Retry generation for this lesson.' : undefined}
                      />
                    ) : activeState.main === 'pending' && !isStreamingCurrentLesson ? (
                      <p className="wpr-pending-note">Main activities will appear when they are ready.</p>
                    ) : (
                      <>
                        {mainActivities.map((step, sIdx) => {
                          const isLastActivity = sIdx === mainActivities.length - 1;
                          return (
                          <div key={sIdx} className="wpr-subactivity">
                          {(hasText(step.title) || hasText(step.duration)) && (
                            <div className="wpr-subactivity-head">
                              <h4 className="wpr-subactivity-title">
                                {step.title || `Activity ${sIdx + 1}`}
                              </h4>
                              {hasText(step.duration) && (
                                <span className="wpr-phase-duration"><Clock size={12} aria-hidden="true" />{step.duration}</span>
                              )}
                            </div>
                          )}
                          <div className="wpr-split">
                            <div className="wpr-split-col">
                              <h4 className="wpr-col-heading">
                                <User size={15} aria-hidden="true" />
                                Teacher&apos;s Activity
                              </h4>
                              {renderParagraphs(step.teacher_activities, {
                                showCursor: isStreamingCurrentLesson && isLastActivity && streamingKind === 'activity_teacher',
                              }) || (
                                <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Writing…' : 'No teacher activity provided.'}</p>
                              )}
                            </div>
                            <div className="wpr-split-col">
                              <h4 className="wpr-col-heading">
                                <Users size={15} aria-hidden="true" />
                                Learners&apos; Activity
                              </h4>
                              {renderParagraphs(step.learner_activities, {
                                showCursor: isStreamingCurrentLesson && isLastActivity && streamingKind === 'activity_learner',
                              }) || (
                                <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Waiting for teacher step…' : 'No learner activity provided.'}</p>
                              )}
                            </div>
                          </div>
                          </div>
                          );
                        })}
                        {detailedStudentNotes && (
                          <div className="wpr-subsection">
                            <h4 className="wpr-col-heading">Learner notes</h4>
                            {renderParagraphs(detailedStudentNotes, {
                              showCursor: isStreamingCurrentLesson && streamingKind === 'board_notes',
                            })}
                          </div>
                        )}
                        {toList(phases.class_exercises).length > 0 && (
                          <div className="wpr-subsection">
                            <h4 className="wpr-col-heading"><ClipboardCheck size={15} aria-hidden="true" />Class exercises</h4>
                            <ol className="wpr-question-list">
                              {toList(phases.class_exercises).map((exercise, index, arr) => (
                                <li key={index} className="wpr-question-item">
                                  {typeof exercise === 'string' ? exercise : exercise?.question || exercise?.text || ''}
                                  {isStreamingCurrentLesson && streamingKind === 'exercises' && index === arr.length - 1 && (
                                    <span className="wpr-typing-cursor" aria-hidden="true" />
                                  )}
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>
                )}

                {/* Phase 3: Reflection and Assessment */}
                {showReflectionCard && (
                <section className={`wpr-phase-card${activeState.reflection === 'error' ? ' wpr-phase-card--error' : activeState.reflection === 'streaming' ? ' wpr-phase-card--streaming' : ''}${isStreamingCurrentLesson ? ' wpr-phase-card--unfold' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">3</span>
                      <h3 className="wpr-phase-title">Reflection and Assessment</h3>
                      {hasText(reflection.duration) && (
                        <span className="wpr-phase-duration"><Clock size={12} aria-hidden="true" />{reflection.duration}</span>
                      )}
                    </div>
                    <StatusBadge status={activeState.reflection} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.reflection === 'error' ? (
                      <PhaseErrorInline
                        message={phaseErrorMessage('phase_3_reflection', 'Reflection and assessment could not be generated.')}
                        onRetry={() => handlePhaseRetry('phase_3_reflection')}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating || isGenerating}
                        isRetrying={activeState.reflection === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                        retryable={isPhaseRetryable('phase_3_reflection')}
                        actionLabel={phaseRetryActionLabel}
                        retryDescription={activeLesson.generation_failed ? 'Retry generation for this lesson.' : undefined}
                      />
                    ) : activeState.reflection === 'pending' && !isStreamingCurrentLesson ? (
                      <p className="wpr-pending-note">Reflection and assessment will appear when this phase is ready.</p>
                    ) : (
                      <div className="wpr-split">
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <MessageSquare size={15} aria-hidden="true" />
                            Reflection (Plenary)
                          </h4>
                          {renderParagraphs(reflection.summary_plenary, {
                            showCursor: isStreamingCurrentLesson && streamingKind === 'reflection_plenary',
                          }) || (
                            <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Writing…' : 'No reflection prompt provided.'}</p>
                          )}
                          {homework.length > 0 && (
                            <div className="wpr-subsection">
                              <p className="wpr-meta-label">Homework / Follow-up</p>
                              <ol className="wpr-question-list">
                                {homework.map((item, hIdx) => (
                                  <li key={hIdx} className="wpr-question-item">
                                    {item}
                                    {isStreamingCurrentLesson && streamingKind === 'reflection_homework' && hIdx === homework.length - 1 && (
                                      <span className="wpr-typing-cursor" aria-hidden="true" />
                                    )}
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}
                        </div>
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <ClipboardCheck size={15} aria-hidden="true" />
                            Assessment Questions
                          </h4>
                          {questions.length > 0 ? (
                            <ol className="wpr-question-list">
                              {questions.map((q, qIdx) => (
                                <li key={qIdx} className="wpr-question-item">
                                  <span>
                                    {q.question}
                                    {isStreamingCurrentLesson && streamingKind === 'reflection_questions' && qIdx === questions.length - 1 && (
                                      <span className="wpr-typing-cursor" aria-hidden="true" />
                                    )}
                                  </span>
                                  {hasText(q.expectedAnswer) && (
                                    <div className="wpr-expected-answer">
                                      <strong>Expected answer:</strong> {q.expectedAnswer}
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Writing…' : 'No assessment questions provided.'}</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
                )}

                {/* Differentiation (Support & Extension) */}
                {showDifferentiationCard && (
                  <section className={`wpr-phase-card${streamingPhase === 'differentiation' ? ' wpr-phase-card--streaming' : ''}${isStreamingCurrentLesson ? ' wpr-phase-card--unfold' : ''}`}>
                    <div className="wpr-phase-header">
                      <div className="wpr-phase-heading">
                        <span className="wpr-phase-num" aria-hidden="true">+</span>
                        <h3 className="wpr-phase-title">Differentiation</h3>
                      </div>
                      <StatusBadge status={isStreamingCurrentLesson && streamingPhase === 'differentiation' ? 'streaming' : 'ready'} />
                    </div>
                    <div className="wpr-phase-body">
                      <div className="wpr-split">
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">Support</h4>
                          {renderParagraphs(differentiation?.support, {
                            showCursor: isStreamingCurrentLesson && streamingKind === 'differentiation' && !hasText(differentiation?.extension),
                          }) || <p className="wpr-muted-empty">Writing…</p>}
                        </div>
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">Extension</h4>
                          {renderParagraphs(differentiation?.extension, {
                            showCursor: isStreamingCurrentLesson && streamingKind === 'differentiation' && hasText(differentiation?.extension),
                          }) || <p className="wpr-muted-empty">{isStreamingCurrentLesson ? 'Writing…' : 'None specified.'}</p>}
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* Live AI Frontier Bar */}
                {isStreamingCurrentLesson && (
                  <div
                    ref={lessonFrontierRef}
                    className="wpr-frontier-bar"
                    role="status"
                    aria-live="polite"
                  >
                    <span className="wpr-live-dot" aria-hidden="true" />
                    <span className="wpr-frontier-label">
                      {streamingLabel || `Writing Lesson ${lessonNum}…`}
                    </span>
                  </div>
                )}
              </div>
            </article>
          );
        })()}
      </div>

      <JumpToLatestButton
        visible={isStreamingActive && showJumpButton}
        onClick={() => jumpToLatest()}
        label="Jump to latest"
        bottomOffset={84}
      />

      {/* Sticky footer switches between retrying an issue and finalizing a ready plan. */}
      <footer className="wpr-footer-bar" aria-label="Weekly plan finalization">
        <div className="wpr-footer-inner">
          <div
            className={`wpr-footer-status${
              overallStatus === 'ready'
                ? ' wpr-footer-status--ready'
                : overallStatus === 'error'
                  ? ' wpr-footer-status--error'
                  : overallStatus === 'warning'
                    ? ' wpr-footer-status--warning'
                    : overallStatus === 'pending'
                      ? ' wpr-footer-status--pending'
                    : ''
            }`}
            role="status"
          >
            {overallStatus === 'ready' ? (
              <>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>All lesson phases are ready. You can now finalize the weekly plan.</span>
              </>
            ) : overallStatus === 'retrying' ? (
              <>
                <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                <span>Regenerating incomplete lesson…</span>
              </>
            ) : overallStatus === 'pending' || (isGenerating && Number.isInteger(streamingLessonIndex)) ? (
              <>
                {Number.isInteger(streamingLessonIndex) ? (
                  <span className="wpr-live-dot" aria-hidden="true" />
                ) : (
                  <Clock size={16} aria-hidden="true" />
                )}
                <span>
                  {retryStatus?.active
                    ? `${retryStatus.reason}. Retrying ${String(retryStatus.step || 'step').replaceAll('_', ' ')} in ${retryStatus.secondsRemaining}s (attempt ${retryStatus.attempt} of ${retryStatus.maxRetries}).`
                    : streamingLabel || 'Lesson generation is still in progress.'}
                </span>
              </>
            ) : overallStatus === 'error' ? (
              <>
                <AlertCircle size={16} aria-hidden="true" />
                <span>
                  {errorCount} {errorCount === 1 ? 'lesson needs' : 'lessons need'} attention. Retry the first incomplete lesson to continue.
                </span>
              </>
            ) : (
              <>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  {warningCount} {warningCount === 1 ? 'lesson has' : 'lessons have'} minor gaps; review before finalizing.
                </span>
              </>
            )}
          </div>

          {errorCount > 0 || isRegenerating || (retryingAttention && isGenerating) ? (
            <button
              type="button"
              className="wpr-btn wpr-btn--danger-outline"
              disabled={!canRetryFirstIssue}
              onClick={retryFirstIssue}
              title={canRetryFirstIssue ? 'Retry the first incomplete lesson or phase' : 'Wait for generation to finish before retrying'}
            >
              {isRegenerating || (retryingAttention && isGenerating) ? (
                <Loader2 size={16} className="spin-icon" aria-hidden="true" />
              ) : (
                <RotateCcw size={16} aria-hidden="true" />
              )}
              {isRegenerating || (retryingAttention && isGenerating) ? 'Retrying…' : 'Retry lesson'}
            </button>
          ) : (
            <button
              type="button"
              className="wpr-btn wpr-btn--primary"
              disabled={!canFinalize}
              onClick={onFinalize}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {planLabel === 'Indicator-Based Lesson Sequence' ? 'Finalize Lesson Sequence' : 'Finalize Weekly Plan'}
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
