import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as Sentry from '@sentry/react';
import { ArrowLeft, ArrowRight, Check, Trash2, X } from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import { focusWithScroll } from '../../utils/scrollUtils';
import { requestObjectiveLesson } from './learnerLessonApi';
import { LEARNER_STRINGS } from './learnerStrings';
import MathContent from './MathContent';
import LearnerPath, { LearnerProgress } from './LearnerPath';
import LearnerNotice from './LearnerNotice';
import LearnerPreparing from './LearnerPreparing';
import { deleteLesson, readLessons, saveLesson } from './learnerLessonStorage';
import { updateLessonAttempt } from './learnerGoalHistory';
import { useLearnAuthStore } from './learnAuthStore';
import { upsertLearnArtifact } from './learnAuthApi';
import { canSyncLearnArtifact } from './learnProfileMode';
import { LearnerRequestError } from './learnerRequest';
import useLearnerRequest from './useLearnerRequest';
import './LearnerPractice.css';

export default function LearnerLessons({ initialLesson, initialError, onClose, onChooseTopic, onPractice, onStorageWarningChange, onGoalHistory }) {
  const [initial] = useState(() => {
    try {
      return { lessons: readLessons(window.localStorage), error: initialError };
    } catch (error) {
      console.error('Could not read saved lessons.', error);
      return { lessons: [], error: 'Saved lessons could not be read. They have not been deleted.' };
    }
  });
  const [lessons, setLessons] = useState(initial.lessons);
  const learnArtifacts = useLearnAuthStore((state) => state.artifacts);
  useEffect(() => {
    const serverLessons = learnArtifacts
      .filter((artifact) => artifact.kind === 'lesson')
      .map((artifact) => artifact.payload)
      .filter((lesson) => lesson && typeof lesson === 'object');
    if (serverLessons.length) {
      setLessons((localLessons) => {
        const merged = new Map(localLessons.map((lesson) => [lesson.id, lesson]));
        serverLessons.forEach((lesson) => {
          if (!merged.has(lesson.id)) merged.set(lesson.id, lesson);
        });
        return Array.from(merged.values());
      });
    }
  }, [learnArtifacts]);
  const [active, setActive] = useState(() => (
    initial.error ? initialLesson : initial.lessons.find((entry) => entry.id === initialLesson?.id) || null
  ));
  const [storageError, setStorageError] = useState(initial.error);
  const [reportStatus, setReportStatus] = useState('');
  const [reporting, setReporting] = useState(false);
  const [nextError, setNextError] = useState('');
  const [nextHasRetryDelay, setNextHasRetryDelay] = useState(false);
  const [requestNotice, setRequestNotice] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const request = useLearnerRequest();
  const activeRef = useRef(active);
  const mounted = useRef(true);
  const focusAfterAction = useRef('');
  const lessonHeadingRef = useRef(null);
  const checkHeadingRef = useRef(null);
  const feedbackActionRef = useRef(null);
  const requestFeedbackRef = useRef(null);
  const focusRequestFeedback = useRef(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useLayoutEffect(() => {
    if (initialLesson) focusWithScroll(lessonHeadingRef.current);
  }, [initialLesson]);

  useLayoutEffect(() => {
    if (!request.pending && focusRequestFeedback.current && requestFeedbackRef.current) {
      focusWithScroll(requestFeedbackRef.current);
      focusRequestFeedback.current = false;
    }
  }, [request.pending, requestNotice, nextError]);

  useEffect(() => {
    onStorageWarningChange(Boolean(storageError));
    return () => onStorageWarningChange(false);
  }, [storageError, onStorageWarningChange]);

  function setCurrent(entry) {
    if (activeRef.current?.id !== entry?.id) {
      setNextError('');
      setRequestNotice('');
      setSavedMessage('');
    }
    activeRef.current = entry;
    setActive(entry);
  }

  function persist(entry) {
    setCurrent(entry);
    try {
      setLessons(saveLesson(window.localStorage, entry));
    } catch (error) {
      console.error('Could not save lesson.', error);
      setSavedMessage('');
      setStorageError('This lesson or its latest progress could not be saved. Keep this page open and check browser storage.');
      return;
    }
    try {
      updateLessonAttempt(window.localStorage, entry);
      setStorageError('');
      setSavedMessage('Lesson progress saved on this device.');
    } catch (error) {
      console.error('Could not update learner goal history.', error);
      setSavedMessage('Your lesson is saved, but its goal history could not be updated.');
      setStorageError('Goal history could not be updated in this browser. Your saved lesson is still available.');
    }
    const { session: learnSession, activeViewMode } = useLearnAuthStore.getState();
    if (canSyncLearnArtifact(learnSession, activeViewMode, 'lesson')) {
      upsertLearnArtifact({
        kind: 'lesson',
        externalId: entry.id,
        payload: entry,
      }).catch((syncError) => {
        console.warn('Lesson progress could not sync to Learn.', syncError);
      });
    }
  }

  function remove(id) {
    if (!window.confirm('Delete this saved lesson and its progress?')) return;
    try {
      setLessons(deleteLesson(window.localStorage, id));
      if (active?.id === id) setCurrent(null);
      setStorageError('');
    } catch (error) {
      console.error('Could not delete lesson.', error);
      setStorageError('The lesson could not be deleted. Please check browser storage and try again.');
    }
  }

  async function report() {
    if (reporting) return;
    setReporting(true);
    setReportStatus('');
    const lessonId = active.id;
    const section = active.lesson.sections[active.progress.step - 1];
    const comment = section
      ? `Lesson section: ${section.title}\nCheck: ${section.check.question}\nOptions: ${Object.entries(section.check.options).map(([key, value]) => `${key}: ${value}`).join('; ')}\nSuggested answer: ${section.check.correct_answer}\nExplanation: ${section.check.explanation}\nContent: ${section.content}\nExample: ${section.example}`.slice(0, 1000)
      : `Lesson: ${active.lesson.title}\nObjectives: ${(active.objectiveIndex == null ? active.objectives || [active.lesson.objective] : [active.objectives[active.objectiveIndex]]).join('; ')}\nSummary: ${active.lesson.summary}`.slice(0, 1000);
    try {
      const response = await fetch(`${API_BASE_URL}/lessons/public/feedback/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ generation_id: active.generationId, visitor_id: active.visitorId, helpful: false, reason: 'incorrect', comment }),
      });
      if (!response.ok) throw new Error(`Report request failed (${response.status}).`);
      if (!mounted.current || activeRef.current?.id !== lessonId) return;
      persist({ ...activeRef.current, reported: true });
      setReportStatus('Thank you. Your report was sent.');
    } catch (error) {
      console.error('Could not report lesson.', error);
      if (!mounted.current || activeRef.current?.id !== lessonId) return;
      setReportStatus('The report could not be sent. Please try again.');
    } finally {
      if (mounted.current) setReporting(false);
    }
  }

  const lesson = active?.lesson;
  const step = active?.progress.step;
  const section = lesson && step > 0 && step <= lesson.sections.length ? lesson.sections[step - 1] : null;
  const selected = section ? active.progress.answers[step - 1] : null;
  const hasNextObjective = Boolean(active && Number.isInteger(active.objectiveIndex)
    && active.objectiveIndex + 1 < active.objectives.length);
  const mayLeave = () => !storageError || window.confirm('A browser storage warning is still present. Leave anyway?');

  useEffect(() => {
    if (!focusAfterAction.current) return;
    const target = focusAfterAction.current === 'feedback' ? feedbackActionRef.current
      : focusAfterAction.current === 'check' ? checkHeadingRef.current : lessonHeadingRef.current;
    if (target) {
      focusAfterAction.current = '';
      focusWithScroll(target);
    }
  }, [active?.id, step, selected?.revealed, request.pending]);

  async function nextObjective() {
    if (!mayLeave()) return;
    const controller = request.begin('next-lesson', { choices: active.choices }, {
      onTimeout: () => {
        console.error('Timed out preparing the next objective after 30s.');
        Sentry.captureMessage('Learner next-lesson request timed out after 30s', 'warning');
        focusRequestFeedback.current = true;
        setNextHasRetryDelay(false);
        setNextError(LEARNER_STRINGS.recovery.body);
      },
    });
    if (!controller) return;
    const nextIndex = active.objectiveIndex + 1;
    setNextError('');
    setNextHasRetryDelay(false);
    setRequestNotice('');
    try {
      let currentLessons;
      try {
        currentLessons = readLessons(window.localStorage);
      } catch (error) {
        console.error('Could not read saved lessons.', error);
        Sentry.captureException(error);
        focusRequestFeedback.current = true;
        setNextError('Saved lessons could not be read. Check browser storage and try again.');
        return;
      }
      const existing = currentLessons.find((item) => item.seriesId === active.seriesId && item.objectiveIndex === nextIndex);
      setLessons(currentLessons);
      if (existing) {
        setCurrent(existing);
      } else {
        const entry = await requestObjectiveLesson(active.choices, active.focusQuestion, active.objectives, nextIndex, active.seriesId, controller.signal);
        if (!request.isCurrent(controller)) return;
        persist(entry);
      }
      focusAfterAction.current = 'heading';
      setReportStatus('');
    } catch (error) {
      if (!request.isCurrent(controller)) return;
      console.error('Could not prepare the next objective.', error);
      Sentry.captureException(error);
      focusRequestFeedback.current = true;
      request.applyCooldown(error);
      const isRateLimit = error instanceof LearnerRequestError && error.code === 'rate_limit';
      setNextHasRetryDelay(Boolean(error?.retryAfterMs));
      const seconds = error?.retryAfterMs ? Math.ceil(error.retryAfterMs / 1000) : 0;
      setNextError(isRateLimit ? LEARNER_STRINGS.recovery.rateLimitBody(seconds) : LEARNER_STRINGS.recovery.body);
    } finally {
      request.finish(controller);
    }
  }

  if (request.pending) {
    return <LearnerPreparing kind="next-lesson" choices={active.choices} slow={request.pending.slow}
      focusQuestion={active.focusQuestion} objective={active.objectives[active.objectiveIndex + 1]}
      objectiveLabel={`Objective ${active.objectiveIndex + 2} of ${active.objectives.length}`} onGoalHistory={onGoalHistory}
      onStop={() => {
          focusRequestFeedback.current = true;
          request.cancel();
          setRequestNotice('Stopped waiting. The request may still finish on the server; no result from it will be saved here.');
        }} />;
  }

  return (
    <section className="learner-practice" aria-labelledby="learner-lessons-title">
      <div className="learner-layout"><div className="learner-main">
      {!active && <header className="learner-practice-header">
        <h1 id="learner-lessons-title">Saved lessons</h1>
        <p>Pick up where you left off.</p>
      </header>}
      {!active && <LearnerNotice type="info">Lessons are saved only in this browser. Others using this device may be able to see them.</LearnerNotice>}
      {storageError && <LearnerNotice type="warning" role="alert">{storageError}</LearnerNotice>}
      {requestNotice && <LearnerNotice type="info" role="status" focusRef={requestFeedbackRef}>{requestNotice}</LearnerNotice>}
      {!active ? (
        <div className="learner-practice-card">
          {onGoalHistory && <button type="button" className="learner-practice-secondary" onClick={onGoalHistory}>My learning progress <ArrowRight size={18} aria-hidden="true" /></button>}
          {lessons.length === 0 && <p>No saved lessons yet.</p>}
          {lessons.map((entry) => (
            <article key={entry.id} className="learner-practice-review-item">
              <h2>{entry.lesson.title}</h2>
              <p>{entry.choices.level} · {new Date(entry.createdAt).toLocaleDateString()}</p>
              {entry.objectiveIndex != null && <p>Objective {entry.objectiveIndex + 1} of {entry.objectives.length}: {entry.objectives[entry.objectiveIndex]}</p>}
              <button type="button" className="learner-practice-primary" onClick={() => { setCurrent(entry); setReportStatus(''); }}>Open lesson</button>
              <button type="button" className="learner-practice-secondary" onClick={() => remove(entry.id)}><Trash2 size={18} aria-hidden="true" /> Delete lesson</button>
            </article>
          ))}
          <button type="button" className="learner-practice-secondary" onClick={onClose}><ArrowLeft size={18} aria-hidden="true" /> Back to learning</button>
        </div>
      ) : (
        <div className="learner-practice-card learner-active-lesson">
          <nav className="learner-lesson-utility-nav" aria-label="Learning navigation">
            <button type="button" className="learner-link-button learner-lesson-utility-link" onClick={() => { if (mayLeave()) onClose(); }}><ArrowLeft size={17} aria-hidden="true" /> Back to learning</button>
            {onGoalHistory && <button type="button" className="learner-link-button learner-lesson-utility-link" onClick={() => { if (mayLeave()) onGoalHistory(); }}>My learning progress <ArrowRight size={17} aria-hidden="true" /></button>}
          </nav>
          {savedMessage && !storageError && <p className="learner-saved-inline" role="status"><Check size={16} aria-hidden="true" /> {savedMessage}</p>}
          {active.objectiveIndex != null && <LearnerProgress className="learner-plan-progress" caption="Whole plan" label={`Objective ${active.objectiveIndex + 1} of ${active.objectives.length}`} value={active.objectiveIndex + (step + 1) / (lesson.sections.length + 2)} max={active.objectives.length} />}
          <LearnerProgress className="learner-objective-progress" caption="Current objective" label={`Step ${step + 1} of ${lesson.sections.length + 2}`} value={step + 1} max={lesson.sections.length + 2} />
          <header className="learner-lesson-content-heading">
            <h1 id="learner-lessons-title" ref={lessonHeadingRef} tabIndex={-1}>{section ? section.title : step === 0 ? lesson.title : hasNextObjective ? 'You finished this step!' : active.objectiveIndex != null ? 'You finished your learning plan!' : 'You finished this lesson!'}</h1>
            {active.objectiveIndex != null && <p className="learner-lesson-objective">{active.objectives[active.objectiveIndex]}</p>}
          </header>
          {step === 0 && <>
            <h2>What you will learn</h2>
            {active.objectiveIndex != null ? <p><MathContent>{active.objectives[active.objectiveIndex]}</MathContent></p>
              : active.objectives ? <ul>{active.objectives.map((item, index) => <li key={index}><MathContent>{item}</MathContent></li>)}</ul>
              : <p><MathContent>{lesson.objective}</MathContent></p>}
            <small>This lesson was generated with AI and may contain mistakes. Ask a teacher if something seems wrong.</small>
          </>}
          {section && <>
            <p><MathContent>{section.content}</MathContent></p>
            <div className="learner-practice-explanation"><strong>Worked example</strong><p><MathContent>{section.example}</MathContent></p></div>
            <fieldset className="learner-practice-answers">
              <legend ref={checkHeadingRef} tabIndex={-1}><MathContent>{section.check.question}</MathContent></legend>
              {Object.entries(section.check.options).map(([key, text]) => (
                <label key={key} className={selected?.revealed && key === section.check.correct_answer ? 'is-correct' : selected?.revealed && key === selected.choice ? 'is-incorrect' : undefined}>
                  <input type="radio" name={`lesson-check-${step}`} checked={selected?.choice === key} disabled={Boolean(selected?.revealed)}
                    onChange={() => persist({ ...active, progress: { ...active.progress, answers: { ...active.progress.answers, [step - 1]: { choice: key, revealed: false } } } })} />
                  <span className="learner-answer-content"><strong className="learner-answer-letter">{key}</strong> <MathContent>{text}</MathContent></span>
                  {selected?.revealed && key === section.check.correct_answer && <Check size={21} aria-label="Correct answer" />}
                  {selected?.revealed && key === selected.choice && key !== section.check.correct_answer && <X size={21} aria-label="Your incorrect answer" />}
                </label>
              ))}
            </fieldset>
            {selected?.revealed ? (
              <>
                <div className={`learner-practice-explanation ${selected.choice === section.check.correct_answer ? 'is-correct' : 'is-incorrect'}`} role="status">
                  <strong>{selected.choice === section.check.correct_answer ? 'Correct!' : 'Not quite — here’s why.'}</strong>
                  <p>Suggested answer: <MathContent>{section.check.options[section.check.correct_answer]}</MathContent></p>
                  <p><MathContent>{section.check.explanation}</MathContent></p>
                </div>
                {selected.choice !== section.check.correct_answer && <button ref={feedbackActionRef} type="button" className="learner-practice-secondary"
                  onClick={() => { focusAfterAction.current = 'check'; persist({ ...active, progress: { ...active.progress, answers: { ...active.progress.answers, [step - 1]: { choice: '', revealed: false } } } }); }}>Try again</button>}
              </>
            ) : <button type="button" className="learner-practice-secondary" disabled={!selected?.choice}
              onClick={() => { focusAfterAction.current = 'feedback'; persist({ ...active, progress: { ...active.progress, answers: { ...active.progress.answers, [step - 1]: { ...selected, revealed: true } } } }); }}>Check answer</button>}
          </>}
          {step === lesson.sections.length + 1 && <>
            <section className="learner-lesson-summary" aria-labelledby="learner-lesson-summary-title">
              <h2 id="learner-lesson-summary-title">Remember</h2>
              <p><MathContent>{lesson.summary}</MathContent></p>
            </section>
            {hasNextObjective && !nextError && <p className="learner-lesson-next-objective">Next up: {active.objectives[active.objectiveIndex + 1]}</p>}
            {hasNextObjective && !nextError && <button type="button" className="learner-practice-primary" disabled={request.cooldown} onClick={nextObjective}>Continue to objective {active.objectiveIndex + 2} <ArrowRight size={18} aria-hidden="true" /></button>}
            {nextError && <LearnerNotice
              type={nextHasRetryDelay && !request.cooldown ? 'info' : 'error'}
              title="Couldn’t prepare the next step."
              role="status"
              ariaLive="polite"
              focusRef={requestFeedbackRef}
              actions={<>
                <button type="button" className="learner-practice-primary" disabled={request.cooldown} onClick={nextObjective}>
                  {LEARNER_STRINGS.recovery.tryAgain}
                </button>
                <button type="button" className="learner-practice-secondary" onClick={() => { if (mayLeave()) onChooseTopic(); }}>Choose another topic</button>
              </>}>
              {nextHasRetryDelay && !request.cooldown ? 'You can try again now.' : nextError}
            </LearnerNotice>}
            {!nextError && <div className="learner-lesson-end-actions">
              <button type="button" className={hasNextObjective ? 'learner-practice-secondary' : 'learner-practice-primary'} onClick={() => { if (mayLeave()) onPractice(active.choices); }}>Practise questions <ArrowRight size={18} aria-hidden="true" /></button>
              <button type="button" className="learner-practice-secondary" onClick={() => { if (mayLeave()) onChooseTopic(); }}>Choose another topic</button>
            </div>}
          </>}
          <details className="learner-outline-disclosure"><summary>Lesson outline</summary><nav className="learner-lesson-outline" aria-label="Lesson outline">
            {['Start', ...lesson.sections.map((item) => item.title), 'Summary'].map((title, index) => (
              <button type="button" key={index} aria-current={step === index ? 'step' : undefined}
                onClick={() => { if (index !== step) focusAfterAction.current = 'heading'; persist({ ...active, progress: { ...active.progress, step: index } }); }}>{title}</button>
            ))}
          </nav></details>
          <div className="learner-lesson-navigation">
            {step > 0 && <button type="button" className="learner-practice-secondary" onClick={() => { focusAfterAction.current = 'heading'; persist({ ...active, progress: { ...active.progress, step: step - 1 } }); }}><ArrowLeft size={18} aria-hidden="true" /> Back</button>}
            {step < lesson.sections.length + 1 && <button ref={selected?.revealed && selected.choice === section?.check.correct_answer ? feedbackActionRef : undefined} type="button" className="learner-practice-primary" onClick={() => { focusAfterAction.current = 'heading'; persist({ ...active, progress: { ...active.progress, step: step + 1 } }); }}>{section && !selected?.revealed ? 'Continue without checking' : 'Continue'} <ArrowRight size={18} aria-hidden="true" /></button>}
          </div>
          <details className="learner-more-options learner-lesson-report-options">
            <summary>More options</summary>
            <button type="button" className="learner-practice-secondary" disabled={reporting || active.reported} onClick={report}>{reporting ? 'Sending report...' : active.reported ? 'Problem reported' : 'Report a problem'}</button>
            <small>Reporting sends the current section, or the lesson title and summary, for review. Long text may be shortened.</small>
            {reportStatus && <LearnerNotice type={reportStatus.startsWith('Thank you') ? 'success' : 'error'} role="status">{reportStatus}</LearnerNotice>}
          </details>
        </div>
      )}
      </div><LearnerPath key={active ? 'lesson' : 'library'} current={active ? 'lesson' : undefined} /></div>
    </section>
  );
}
