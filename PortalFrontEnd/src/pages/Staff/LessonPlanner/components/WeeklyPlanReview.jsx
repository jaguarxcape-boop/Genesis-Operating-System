import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  MessageSquare,
  RotateCcw,
  Save,
  User,
  Users,
} from 'lucide-react';
import { toList, toTextList } from '../planViewUtils';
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

function evaluatePhaseStatus(lesson, isPending, isRetrying) {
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

  if (isRetrying) {
    return {
      starter: 'retrying',
      main: 'retrying',
      reflection: 'retrying',
      overall: 'retrying',
      reason: 'Regenerating this lesson…',
    };
  }

  // When a lesson is marked pending by the backend, attribute the error to the
  // first missing phase (defaulting to Main Activities when content is sparse).
  const starterStatus = starterReady ? 'ready' : isPending ? 'error' : 'warning';
  const mainStatus = mainReady ? 'ready' : 'error';
  const reflectionStatus = reflectionReady ? 'ready' : isPending ? 'error' : 'warning';

  let overall = 'ready';
  if (isPending || (!starterReady && !mainReady && !reflectionReady) || !mainReady) {
    overall = 'error';
  } else if (starterStatus === 'warning' || reflectionStatus === 'warning') {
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

function renderParagraphs(text) {
  if (!hasText(text)) return null;
  return String(text)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => (
      <p key={i} className="wpr-body-text">
        {line}
      </p>
    ));
}

function StatusBadge({ status }) {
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
            : 'Retrying regenerates this lesson so all three phases stay aligned.'}
        </p>
        <div className="wpr-inline-error-actions">
          <button
            type="button"
            className="wpr-btn wpr-btn--danger-outline"
            disabled={!canRetry || isBusy || rateLimitBlocked}
            onClick={onRetry}
            title={
              canRetry
                ? 'Regenerate this lesson and merge it into the weekly plan'
                : 'Save this plan first before retrying this lesson'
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
                Retry this lesson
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
  backLabel = 'Back to Plans',
  onSaveDraft,
  isSavingDraft = false,
  hasUnsavedChanges = false,
  saveStatusLabel = '',
  onExport,
  onFinalize,
  exportsBlocked = false,
  formatSwitcher = null,
}) {
  const [activeIndex, setActiveIndex] = useState(0);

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
        return {
          keyIndex,
          ...evaluatePhaseStatus(lesson, isPending, isRetrying),
        };
      }),
    [lessons, pendingSet, isRegenerating, regeneratingIndex],
  );

  const totalLessons = lessons.length;
  const readyCount = lessonStates.filter((s) => s.overall === 'ready').length;
  const errorCount = lessonStates.filter((s) => s.overall === 'error').length;
  const warningCount = lessonStates.filter((s) => s.overall === 'warning').length;
  const firstIssueIndex = lessonStates.findIndex((s) => s.overall === 'error');
  const progressPct = totalLessons > 0 ? Math.round((readyCount / totalLessons) * 100) : 0;

  const overallStatus = isRegenerating
    ? 'retrying'
    : errorCount > 0
      ? 'error'
      : warningCount > 0
        ? 'warning'
        : totalLessons > 0
          ? 'ready'
          : 'warning';

  const canFinalize = totalLessons > 0 && errorCount === 0 && !isRegenerating && !exportsBlocked;

  const safeIndex = Math.min(activeIndex, Math.max(0, totalLessons - 1));
  const activeLesson = lessons[safeIndex] || null;
  const activeState = lessonStates[safeIndex] || null;

  const metaParts = [
    metadata.subject,
    metadata.level ? `${metadata.level}${metadata.class_stream ? ` (${metadata.class_stream})` : ''}` : null,
    overview.week ? `Week ${overview.week}` : null,
    metadata.term || null,
    metadata.strand_name || null,
  ].filter(Boolean);

  const handleTabKeyDown = (event, idx) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setActiveIndex((idx + 1) % totalLessons);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setActiveIndex((idx - 1 + totalLessons) % totalLessons);
    }
  };

  return (
    <div className="wpr-root no-print" data-testid="weekly-plan-review">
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

        {/* Weekly Plan Header & Actionable Progress */}
        <header className="wpr-header-card">
          <div className="wpr-header-top">
            <div style={{ minWidth: 0 }}>
              <p className="wpr-eyebrow">Weekly Lesson Plan</p>
              <h1 className="wpr-title">{title || 'Weekly Lesson Plan'}</h1>
              {metaParts.length > 0 && (
                <p className="wpr-meta-line">
                  {metaParts.map((part, i) => (
                    <React.Fragment key={`${part}-${i}`}>
                      {i > 0 && <span className="wpr-meta-sep" aria-hidden="true">·</span>}
                      <span>{part}</span>
                    </React.Fragment>
                  ))}
                </p>
              )}
            </div>
            <StatusBadge status={overallStatus} />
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
                  aria-selected={safeIndex === idx}
                  className={`wpr-tab${st.overall === 'error' ? ' wpr-tab--error' : ''}`}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {st.overall === 'retrying' ? (
                    <Loader2 size={14} className="spin-icon wpr-tab-icon--retrying" aria-hidden="true" />
                  ) : st.overall === 'error' ? (
                    <AlertCircle size={14} className="wpr-tab-icon--error" aria-hidden="true" />
                  ) : st.overall === 'warning' ? (
                    <AlertTriangle size={14} className="wpr-tab-icon--warning" aria-hidden="true" />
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
          const questions = toList(reflection.formative_assessment_questions).map((item, idx) =>
            normalizeQuestionItem(item, idx, reflection),
          );
          const homework = toTextList(reflection.homework_or_project);
          const duration = getLessonDuration(activeLesson);
          const handleRetry = () =>
            onRegenerateLesson && onRegenerateLesson(activeState.keyIndex);

          return (
            <article
              className="wpr-lesson-card"
              role="tabpanel"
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
                  <p className="wpr-meta-value" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {duration}
                  </p>
                </div>

                <div className="wpr-meta-item--full">
                  <p className="wpr-meta-label">Teaching and Learning Materials</p>
                  <p className="wpr-meta-value">
                    {tlms.length > 0 ? tlms.join('; ') : 'None listed'}
                  </p>
                </div>
              </div>

              {/* 6–8. Instructional Phases */}
              <div className="wpr-phases">
                {/* Phase 1: Starter */}
                <section className={`wpr-phase-card${activeState.starter === 'error' ? ' wpr-phase-card--error' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">1</span>
                      <h3 className="wpr-phase-title">Starter</h3>
                      {hasText(starter.duration) && (
                        <span className="wpr-phase-duration">· {starter.duration}</span>
                      )}
                    </div>
                    <StatusBadge status={activeState.starter} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.starter === 'error' ? (
                      <PhaseErrorInline
                        message="The starter phase could not be generated."
                        onRetry={handleRetry}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating}
                        isRetrying={activeState.starter === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                      />
                    ) : (
                      <div className="wpr-split">
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <User size={15} aria-hidden="true" />
                            Teacher&apos;s Activity
                          </h4>
                          {renderParagraphs(starter.teacher_activities) || (
                            <p className="wpr-muted-empty">No teacher activity provided.</p>
                          )}
                        </div>
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <Users size={15} aria-hidden="true" />
                            Learners&apos; Activity
                          </h4>
                          {renderParagraphs(starter.learner_activities) || (
                            <p className="wpr-muted-empty">No learner activity provided.</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Phase 2: Main Activities */}
                <section className={`wpr-phase-card${activeState.main === 'error' ? ' wpr-phase-card--error' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">2</span>
                      <h3 className="wpr-phase-title">Main Activities</h3>
                      {mainActivities.length > 0 && (() => {
                        const mins = mainActivities.reduce((s, a) => s + parseMinutes(a?.duration), 0);
                        return mins > 0 ? <span className="wpr-phase-duration">· {mins} min</span> : null;
                      })()}
                    </div>
                    <StatusBadge status={activeState.main} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.main === 'error' ? (
                      <PhaseErrorInline
                        message="Main activities could not be generated. Please try again."
                        onRetry={handleRetry}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating}
                        isRetrying={activeState.overall === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                      />
                    ) : (
                      mainActivities.map((step, sIdx) => (
                        <div key={sIdx} className="wpr-subactivity">
                          {(hasText(step.title) || hasText(step.duration)) && (
                            <div className="wpr-subactivity-head">
                              <h4 className="wpr-subactivity-title">
                                {step.title || `Activity ${sIdx + 1}`}
                              </h4>
                              {hasText(step.duration) && (
                                <span className="wpr-phase-duration">{step.duration}</span>
                              )}
                            </div>
                          )}
                          <div className="wpr-split">
                            <div className="wpr-split-col">
                              <h4 className="wpr-col-heading">
                                <User size={15} aria-hidden="true" />
                                Teacher&apos;s Activity
                              </h4>
                              {renderParagraphs(step.teacher_activities) || (
                                <p className="wpr-muted-empty">No teacher activity provided.</p>
                              )}
                            </div>
                            <div className="wpr-split-col">
                              <h4 className="wpr-col-heading">
                                <Users size={15} aria-hidden="true" />
                                Learners&apos; Activity
                              </h4>
                              {renderParagraphs(step.learner_activities) || (
                                <p className="wpr-muted-empty">No learner activity provided.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                {/* Phase 3: Reflection and Assessment */}
                <section className={`wpr-phase-card${activeState.reflection === 'error' ? ' wpr-phase-card--error' : ''}`}>
                  <div className="wpr-phase-header">
                    <div className="wpr-phase-heading">
                      <span className="wpr-phase-num" aria-hidden="true">3</span>
                      <h3 className="wpr-phase-title">Reflection and Assessment</h3>
                      {hasText(reflection.duration) && (
                        <span className="wpr-phase-duration">· {reflection.duration}</span>
                      )}
                    </div>
                    <StatusBadge status={activeState.reflection} />
                  </div>
                  <div className="wpr-phase-body">
                    {activeState.reflection === 'error' ? (
                      <PhaseErrorInline
                        message="Reflection and assessment could not be generated."
                        onRetry={handleRetry}
                        canRetry={canRegenerate}
                        isBusy={isRegenerating}
                        isRetrying={activeState.overall === 'retrying'}
                        rateLimitBlocked={rateLimitBlocked}
                      />
                    ) : (
                      <div className="wpr-split">
                        <div className="wpr-split-col">
                          <h4 className="wpr-col-heading">
                            <MessageSquare size={15} aria-hidden="true" />
                            Reflection (Plenary)
                          </h4>
                          {renderParagraphs(reflection.summary_plenary) || (
                            <p className="wpr-muted-empty">No reflection prompt provided.</p>
                          )}
                          {homework.length > 0 && (
                            <div className="wpr-subsection">
                              <p className="wpr-meta-label">Homework / Follow-up</p>
                              <ol className="wpr-question-list">
                                {homework.map((item, hIdx) => (
                                  <li key={hIdx} className="wpr-question-item">{item}</li>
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
                                  <span>{q.question}</span>
                                  {hasText(q.expectedAnswer) && (
                                    <div className="wpr-expected-answer">
                                      <strong>Expected answer:</strong> {q.expectedAnswer}
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <p className="wpr-muted-empty">No assessment questions provided.</p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </article>
          );
        })()}
      </div>

      {/* Sticky Validation Footer — single primary Finalize Weekly Plan CTA */}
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
            ) : overallStatus === 'error' ? (
              <>
                <AlertCircle size={16} aria-hidden="true" />
                <span>
                  {errorCount} {errorCount === 1 ? 'lesson needs' : 'lessons need'} attention before finalizing.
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

          <button
            type="button"
            className="wpr-btn wpr-btn--primary"
            disabled={!canFinalize}
            onClick={onFinalize}
          >
            <CheckCircle2 size={16} aria-hidden="true" />
            Finalize Weekly Plan
          </button>
        </div>
      </footer>
    </div>
  );
}
