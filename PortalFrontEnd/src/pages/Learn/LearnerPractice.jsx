import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, Check, FilePenLine, Lightbulb, PencilLine, Route, Settings2, Sparkles, TrendingUp, X } from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import practiceKeepGoing from '../../assets/learn/practice-keep-going.svg';
import practiceMakingProgress from '../../assets/learn/practice-making-progress.svg';
import practiceWellDone from '../../assets/learn/practice-well-done.svg';
import { getPublicQuestionVisitorId, sendQuestionFeedback } from '../../utils/publicQuestionAnalytics';
import { focusWithScroll } from '../../utils/scrollUtils';
import CurriculumSearchEngine from './CurriculumSearchEngine';
import MathContent from './MathContent';
import QuestionVisual from './QuestionVisual';
import { questionVisualUnavailable } from './questionVisual';
import LearnerLessons from './LearnerLessons';
import LearnerNotice from './LearnerNotice';
import LearnerPreparing from './LearnerPreparing';
import LearnerPath, { LearnerProgress } from './LearnerPath';
import LearnerPracticeReview from './LearnerPracticeReview';
import { clearLessonDraft, readLessonDraft, saveLesson, saveLessonDraft } from './learnerLessonStorage';
import { LEARNER_FAMILIARITY as FAMILIARITY, LEARNER_GOALS as GOALS, lessonPayload, requestObjectiveLesson } from './learnerLessonApi';
import { LEARN_PATHS } from './learnRoutes';
import { isValidPracticeQuestion, readPracticeQuestions, saveFirstPracticeQuestions } from './learnerPracticeCache';
import { practiceIllustrationTier, summarizePractice } from './learnerPracticeResults';
import { LearnerRequestError, learnerErrorMessage, readLearnerResponse } from './learnerRequest';
import useLearnerRequest from './useLearnerRequest';
import './LearnerPractice.css';

const STORAGE_KEY = 'genesis_learner_practice_v1';
const LEVELS = [
  ...Array.from({ length: 6 }, (_, index) => `Basic ${index + 1}`),
  ...Array.from({ length: 3 }, (_, index) => `JHS ${index + 1}`),
];
const DIFFICULTIES = { new: 'foundation', some: 'core', comfortable: 'extended', unsure: 'foundation' };
const PRACTICE_ILLUSTRATIONS = {
  'keep-going': practiceKeepGoing,
  'making-progress': practiceMakingProgress,
  'well-done': practiceWellDone,
};
const GOAL_PRESENTATION = {
  understand: { Icon: Lightbulb, description: 'Explore a new idea' },
  practice: { Icon: PencilLine, description: 'Build my confidence' },
  exam: { Icon: FilePenLine, description: 'Get ready for an exam' },
  improve: { Icon: TrendingUp, description: 'Grow in a subject' },
};
const SETUP_STEPS = ['goal', 'source', 'topic', 'familiarity', 'ready'];
const SETUP_LABELS = {
  goal: 'Choose your goal',
  source: 'Choose how to find a topic',
  topic: 'Choose your topic',
  familiarity: 'Choose how familiar you are',
  ready: 'Ready to learn',
};
const FAMILIARITY_SUMMARY = {
  new: 'New to this',
  some: 'A little',
  comfortable: 'Comfortable',
  unsure: 'Not sure yet',
};

function LearnerPathDrawer() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 769px)');
    const closeOnDesktop = (event) => {
      if (event.matches) dialogRef.current?.close();
    };
    desktop.addEventListener('change', closeOnDesktop);
    if (desktop.matches) dialogRef.current?.close();
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener('change', closeOnDesktop);
    };
  }, [open]);

  return <>
    <button type="button" className="learner-path-trigger" aria-label="Open your learning path"
      aria-haspopup="dialog" aria-controls="learner-path-drawer" aria-expanded={open}
      onClick={() => { dialogRef.current.showModal(); setOpen(true); }}>
      <Route size={17} aria-hidden="true" />
    </button>
    <dialog id="learner-path-drawer" ref={dialogRef} className="learner-path-drawer" aria-label="Your learning path"
      onClose={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = event.currentTarget.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex="0"]');
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.target === event.currentTarget
          && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) {
          event.currentTarget.close();
        }
      }}>
      <button type="button" className="learner-path-drawer-close" aria-label="Close learning path"
        onClick={() => dialogRef.current.close()} autoFocus><X size={20} aria-hidden="true" /></button>
      <LearnerPath current="topic" />
    </dialog>
  </>;
}

function SetupPanel({ step, reduceMotion, onEntered, children }) {
  const isPresent = useIsPresent();
  const ref = useRef(null);
  return (
    <motion.div ref={ref} className="learner-setup-panel" role="group" aria-label={SETUP_LABELS[step]}
      tabIndex={-1} inert={!isPresent ? true : undefined}
      initial={{ opacity: 0 }} animate="visible" exit="hidden"
      variants={{ visible: { opacity: 1 }, hidden: { opacity: 0 } }}
      transition={{ duration: reduceMotion ? 0 : 0.18 }}
      onAnimationComplete={(state) => { if (state === 'visible') onEntered(ref.current); }}>
      {children}
    </motion.div>
  );
}

function PracticeReadyDialog({ onClose }) {
  const dialogRef = useRef(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    const timer = window.setTimeout(() => dialog.close(), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <dialog ref={dialogRef} className="learner-ready-dialog" aria-labelledby="learner-ready-dialog-title"
      aria-describedby="learner-ready-dialog-description" onClose={onClose}>
      <span className="learner-ready-dialog-icon"><Check size={28} aria-hidden="true" /></span>
      <h2 id="learner-ready-dialog-title">Your questions are ready!</h2>
      <p id="learner-ready-dialog-description">Let’s see what you can do, one question at a time.</p>
      <button type="button" onClick={() => dialogRef.current.close()} autoFocus>Let’s go <ArrowRight size={18} aria-hidden="true" /></button>
    </dialog>
  );
}

function ObjectiveInput({ value, ...props }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const resize = () => {
      if (!ref.current) return;
      ref.current.style.height = 'auto';
      ref.current.style.height = `${ref.current.scrollHeight + 2}px`;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [value]);
  return <textarea {...props} ref={ref} value={value} rows={2} />;
}

function LearnerHeroArt() {
  return (
    <svg className="learner-hero-art" viewBox="0 0 280 210" aria-hidden="true">
      <circle cx="142" cy="99" r="77" fill="#ffffff" opacity=".1" />
      <circle cx="142" cy="99" r="62" fill="none" stroke="#ffffff" opacity=".2" />
      <ellipse cx="142" cy="118" rx="120" ry="48" fill="none" stroke="#cbb5f7" strokeDasharray="2 5" />
      <path d="M66 159 168 135 229 149 126 176Z" fill="#bba5f7" stroke="#382a53" strokeWidth="3" strokeLinejoin="round" />
      <path d="M66 159v13l60 18 103-27v-14L126 176Z" fill="#8c75d5" stroke="#382a53" strokeWidth="3" strokeLinejoin="round" />
      <path d="m81 178 101-26 48 13-101 28Z" fill="#faabd7" stroke="#382a53" strokeWidth="3" strokeLinejoin="round" />
      <path d="M81 178v13l48 13 101-28v-11l-101 28Z" fill="#f3dbe9" stroke="#382a53" strokeWidth="3" strokeLinejoin="round" />
      <path d="m143 32 15 29 32 5c7 1 9 7 4 12l-23 23 5 31c1 7-4 10-10 7l-28-15-28 15c-6 3-11 0-10-7l5-31-23-23c-5-5-3-11 4-12l32-5 15-29c3-6 7-6 10 0Z" fill="#ffdb67" stroke="#382a53" strokeWidth="3" strokeLinejoin="round" />
      <path d="M125 95v4m24-4v4m-18 7c4 5 9 5 13 0" fill="none" stroke="#382a53" strokeWidth="3" strokeLinecap="round" />
      <circle cx="119" cy="105" r="3" fill="#ef91a7" /><circle cx="155" cy="105" r="3" fill="#ef91a7" />
      <path d="m112 120-9 10m61-10 10 10M98 101c-8 2-13 0-17-4m95 4c8 2 13 0 17-4" fill="none" stroke="#382a53" strokeWidth="3" strokeLinecap="round" />
      <path d="m220 39 4 9 9 4-9 4-4 9-4-9-9-4 9-4Zm-144 25 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="#ffdb67" />
      <circle cx="225" cy="110" r="3" fill="#ffaddc" /><circle cx="52" cy="131" r="3" fill="#ffaddc" />
    </svg>
  );
}

function readSavedSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { session: null, error: '' };
    const session = JSON.parse(raw);
    if (!Array.isArray(session.questions) || !session.questions.length
      || !Array.isArray(session.answers) || !Number.isInteger(session.index)
      || session.index < 0 || session.index > session.questions.length) {
      throw new Error('Invalid saved practice.');
    }
    return { session, error: '' };
  } catch (error) {
    console.error('Could not load saved learner practice.', error);
    return { session: null, error: 'Could not load saved practice on this browser. You can clear it and start again.' };
  }
}

function readSavedDraft() {
  try {
    return { draft: readLessonDraft(window.localStorage), error: '' };
  } catch (error) {
    console.error('Could not load the saved objective draft.', error);
    return { draft: null, error: 'Your saved objective draft could not be read. It has not been deleted.' };
  }
}

export default function LearnerPractice({ onUnsavedStateChange }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [saved] = useState(readSavedSession);
  const [savedDraft] = useState(readSavedDraft);
  const [session, setSession] = useState(saved.session);
  const [storageError, setStorageError] = useState(saved.error);
  const [cacheError, setCacheError] = useState('');
  const [goal, setGoal] = useState('');
  const [source, setSource] = useState('');
  const [topic, setTopic] = useState('');
  const [indicator, setIndicator] = useState(null);
  const [level, setLevel] = useState('');
  const [familiarity, setFamiliarity] = useState('');
  const [setupStep, setSetupStep] = useState('goal');
  const [setupErrors, setSetupErrors] = useState({});
  const reduceMotion = useReducedMotion();
  const [error, setError] = useState('');
  const [topicError, setTopicError] = useState(false);
  const [topicFocusAttempt, setTopicFocusAttempt] = useState(0);
  const [objectiveErrors, setObjectiveErrors] = useState({});
  const [errorKind, setErrorKind] = useState('error');
  const [hasRetryDelay, setHasRetryDelay] = useState(false);
  const [requestNotice, setRequestNotice] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [practiceReady, setPracticeReady] = useState(false);
  const [reportStatus, setReportStatus] = useState('');
  const [lessonView, setLessonView] = useState(null);
  const [lessonFocus, setLessonFocus] = useState('');
  const [objectiveReview, setObjectiveReview] = useState(savedDraft.draft);
  const [draftError, setDraftError] = useState(savedDraft.error);
  const [lessonStorageWarning, setLessonStorageWarning] = useState(false);
  const request = useLearnerRequest();
  const { pending, cooldown, cancel } = request;
  const loading = Boolean(pending);
  const reportToken = useRef(0);
  const focusAfterAction = useRef('');
  const nextQuestionRef = useRef(null);
  const questionHeadingRef = useRef(null);
  const resultHeadingRef = useRef(null);
  const objectivesHeadingRef = useRef(null);
  const topicSearchRef = useRef(null);
  const objectiveFocusRef = useRef(null);
  const requestFeedbackRef = useRef(null);
  const focusRequestFeedback = useRef(false);
  const setupFocusPending = useRef(false);
  const setupFocusTarget = useRef('');
  const topicInputRef = useRef(null);
  const levelInputRef = useRef(null);

  useLayoutEffect(() => {
    if (searchParams.get('view') === 'lessons') cancel();
  }, [searchParams, cancel]);

  useLayoutEffect(() => {
    if (!topicFocusAttempt) return;
    const buttons = topicSearchRef.current?.querySelectorAll('button[aria-haspopup="dialog"]') || [];
    focusWithScroll(Array.from(buttons).find((button) => button.getClientRects().length));
  }, [topicFocusAttempt]);

  useLayoutEffect(() => {
    if (objectiveFocusRef.current === null) return;
    focusWithScroll(document.getElementById(`learner-objective-${objectiveFocusRef.current}`));
    objectiveFocusRef.current = null;
  }, [objectiveErrors, objectiveReview?.objectives.length]);

  useLayoutEffect(() => {
    if (!pending && focusRequestFeedback.current && requestFeedbackRef.current) {
      focusWithScroll(requestFeedbackRef.current);
      focusRequestFeedback.current = false;
    }
  }, [pending, requestNotice, error]);

  useEffect(() => {
    onUnsavedStateChange(Boolean(storageError || draftError || lessonStorageWarning));
    return () => onUnsavedStateChange(false);
  }, [storageError, draftError, lessonStorageWarning, onUnsavedStateChange]);

  function saveSession(next) {
    setSession(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageError('');
    } catch (saveError) {
      console.error('Could not save learner practice.', saveError);
      setStorageError('Your practice is open, but could not be saved on this browser. Keep this page open.');
    }
  }

  function clearSession() {
    if (!window.confirm('Clear saved practice and its answers from this browser?')) return false;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setSession(null);
      setGoal('');
      setSource('');
      setTopic('');
      setIndicator(null);
      setLevel('');
      setFamiliarity('');
      setSetupStep('goal');
      setSetupErrors({});
      reportToken.current += 1;
      setStorageError('');
      setSavedMessage('');
      setReportStatus('');
      setLessonFocus('');
      return true;
    } catch (clearError) {
      console.error('Could not clear learner practice.', clearError);
      setStorageError('Could not clear the saved practice. Check your browser settings and try again.');
      return false;
    }
  }

  async function generatePractice(choices, { fresh = false } = {}) {
    const controller = request.begin('practice', { choices });
    if (!controller) return;
    setError('');
    setErrorKind('error');
    setHasRetryDelay(false);
    setRequestNotice('');
    setCacheError('');
    const isCustom = choices.source === 'student';
    const url = `${API_BASE_URL}/ai-coach/question-generator/public/${isCustom ? 'learner-topic' : 'generate'}/`;
    const payload = isCustom
      ? { topic: choices.topic, class_level: choices.level, goal: choices.goal, familiarity: choices.familiarity, visitor_id: getPublicQuestionVisitorId() }
      : { indicator: choices.indicatorId, quantity: 5, bloom_levels: [3], difficulty_level: DIFFICULTIES[choices.familiarity], visitor_id: getPublicQuestionVisitorId(), learner_visuals: true };
    try {
      if (import.meta.env.DEV && !fresh) {
        try {
          const cached = readPracticeQuestions(window.localStorage, choices);
          if (cached) {
            focusAfterAction.current = '';
            saveSession({ ...choices, ...cached, answers: [], index: 0 });
            setPracticeReady(true);
            reportToken.current += 1;
            setReportStatus('');
            setLessonFocus('');
            return;
          }
        } catch (storageFailure) {
          console.error('Could not read development practice questions.', storageFailure);
          setCacheError('Saved development questions could not be read. New questions will not replace them.');
        }
      }
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal,
      });
      const data = await readLearnerResponse(response, 'Could not prepare your practice. Please try again.');
      if (!request.isCurrent(controller)) return;
      if (!data.generation_id || !Array.isArray(data.questions) || !data.questions.length
        || !data.questions.every(isValidPracticeQuestion)) {
        throw new LearnerRequestError('The questions were incomplete. Please try again.');
      }
      const questionSet = {
        generationId: data.generation_id, questions: data.questions, answers: [],
        requestedCount: data.requested_count || 5,
      };
      focusAfterAction.current = '';
      saveSession({ ...choices, ...questionSet, index: 0 });
      setPracticeReady(true);
      if (import.meta.env.DEV) {
        try {
          const { generationId, questions, requestedCount } = questionSet;
          saveFirstPracticeQuestions(window.localStorage, choices, { generationId, questions, requestedCount });
        } catch (storageFailure) {
          console.error('Could not save development practice questions.', storageFailure);
          setCacheError('These questions could not be saved for reuse in this browser.');
        }
      }
      setReportStatus('');
      reportToken.current += 1;
      setLessonFocus('');
    } catch (requestError) {
      if (!request.isCurrent(controller)) return;
      console.error('Could not prepare learner practice.', requestError);
      focusRequestFeedback.current = true;
      request.applyCooldown(requestError);
      setErrorKind(requestError instanceof LearnerRequestError && requestError.code === 'rate_limit' ? 'warning' : 'error');
      setHasRetryDelay(Boolean(requestError?.retryAfterMs));
      setError(learnerErrorMessage(requestError, 'Could not reach the question service. Please check your connection and try again.'));
    } finally {
      request.finish(controller);
    }
  }

  function goToSetupStep(step, focusTarget = '') {
    setupFocusPending.current = true;
    setupFocusTarget.current = focusTarget;
    setSetupStep(step);
    setError('');
    setTopicError(false);
    setSetupErrors({});
  }

  function continueTopic() {
    if (source === 'curriculum' && !indicator) {
      setTopicError(true);
      setTopicFocusAttempt((attempt) => attempt + 1);
      return;
    }
    if (source === 'student') {
      const errors = {};
      if (topic.trim().length < 3) errors.topic = 'Enter a topic with at least 3 characters.';
      if (!level) errors.level = 'Choose your class.';
      if (Object.keys(errors).length) {
        setSetupErrors(errors);
        focusWithScroll(errors.topic ? topicInputRef.current : levelInputRef.current);
        return;
      }
    }
    goToSetupStep('familiarity');
  }

  function startPractice(event) {
    event.preventDefault();
    if (setupStep === 'topic') {
      continueTopic();
      return;
    }
    if (setupStep !== 'ready') return;
    const choices = {
      goal, source, topic: source === 'student' ? topic.trim() : indicator.description,
      level: source === 'student' ? level : indicator.level, familiarity,
      indicatorId: source === 'curriculum' ? indicator.id : null,
    };
    if (event.nativeEvent.submitter?.value === 'lesson') generateObjectives(choices);
    else generatePractice(choices);
  }

  function persistDraft(draft) {
    setObjectiveReview(draft);
    try {
      saveLessonDraft(window.localStorage, draft);
      setDraftError('');
      setSavedMessage('Objectives saved on this device.');
    } catch (storageFailure) {
      console.error('Could not save objective draft.', storageFailure);
      setDraftError('Your objectives could not be saved in this browser. Keep this page open.');
    }
  }

  function discardDraft() {
    if (!window.confirm('Discard these objectives and return to learning?')) return;
    try {
      clearLessonDraft(window.localStorage);
      setObjectiveReview(null);
      setObjectiveErrors({});
      setDraftError('');
      setSavedMessage('');
      setError('');
    } catch (storageFailure) {
      console.error('Could not discard objective draft.', storageFailure);
      setDraftError('The saved objective draft could not be removed. Please try again.');
    }
  }

  async function generateObjectives(choices, focusQuestion = '') {
    const controller = request.begin('objectives', { choices, focusQuestion });
    if (!controller) return;
    setError('');
    setRequestNotice('');
    setErrorKind('error');
    setHasRetryDelay(false);
    try {
      const response = await fetch(`${API_BASE_URL}/ai-coach/question-generator/public/learner-objectives/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lessonPayload(choices, focusQuestion)), signal: controller.signal,
      });
      const data = await readLearnerResponse(response, 'Could not prepare objectives. Please try again.');
      if (!request.isCurrent(controller)) return;
      if (!Array.isArray(data.objectives) || data.objectives.length < 1 || data.objectives.length > 5
        || data.objectives.some((item) => typeof item !== 'string' || !item.trim() || item.length > 240)) {
        throw new LearnerRequestError('The objectives were incomplete. Please try again.');
      }
      focusAfterAction.current = 'objectives';
      persistDraft({ choices, focusQuestion, objectives: data.objectives });
    } catch (requestError) {
      if (!request.isCurrent(controller)) return;
      console.error('Could not prepare lesson objectives.', requestError);
      focusRequestFeedback.current = true;
      request.applyCooldown(requestError);
      setErrorKind(requestError instanceof LearnerRequestError && requestError.code === 'rate_limit' ? 'warning' : 'error');
      setHasRetryDelay(Boolean(requestError?.retryAfterMs));
      setError(learnerErrorMessage(requestError, 'Could not reach the lesson service. Please check your connection and try again.'));
    } finally {
      request.finish(controller);
    }
  }

  async function generateLesson(event) {
    event.preventDefault();
    const { choices, focusQuestion } = objectiveReview;
    const objectives = objectiveReview.objectives.map((item) => item.trim());
    if (objectives.some((item) => !item)) {
      const errors = {};
      objectives.forEach((item, index) => {
        if (!item) errors[index] = 'Write an objective here or remove this field.';
      });
      objectiveFocusRef.current = Number(Object.keys(errors)[0]);
      setObjectiveErrors(errors);
      setError('');
      return;
    }
    setObjectiveErrors({});
    const controller = request.begin('lesson', { choices, focusQuestion, objectives: [objectives[0]] });
    if (!controller) return;
    setError('');
    setRequestNotice('');
    setErrorKind('error');
    setHasRetryDelay(false);
    try {
      const entry = await requestObjectiveLesson(choices, focusQuestion, objectives, 0, undefined, controller.signal);
      if (!request.isCurrent(controller)) return;
      let saveError = '';
      try {
        saveLesson(window.localStorage, entry);
        try {
          clearLessonDraft(window.localStorage);
          setDraftError('');
        } catch (storageFailure) {
          console.error('Could not clear the completed objective draft.', storageFailure);
          saveError = 'Your lesson was saved, but the old objective draft could not be cleared.';
        }
      } catch (storageFailure) {
        console.error('Could not save new lesson.', storageFailure);
        saveError = 'This lesson could not be saved. Keep this page open and check browser storage.';
      }
      setObjectiveReview(null);
      setLessonView({ entry, saveError });
    } catch (requestError) {
      if (!request.isCurrent(controller)) return;
      console.error('Could not prepare learner lesson.', requestError);
      if (requestError instanceof LearnerRequestError && requestError.code === 'objective_validation') {
        objectiveFocusRef.current = 0;
        setObjectiveErrors({ 0: requestError.message });
        return;
      }
      focusRequestFeedback.current = true;
      request.applyCooldown(requestError);
      setErrorKind(requestError instanceof LearnerRequestError && requestError.code === 'rate_limit' ? 'warning' : 'error');
      setHasRetryDelay(Boolean(requestError?.retryAfterMs));
      setError(learnerErrorMessage(requestError, 'Could not reach the lesson service. Please check your connection and try again.'));
    } finally {
      request.finish(controller);
    }
  }

  function chooseAnotherTopic() {
    if (!clearSession()) return false;
    setGoal(session.goal);
    setSource(session.source);
    setTopic('');
    setIndicator(null);
    setLevel(session.source === 'student' ? session.level : '');
    setFamiliarity(session.familiarity);
    goToSetupStep('topic');
    setError('');
    return true;
  }

  async function reportQuestions() {
    const token = ++reportToken.current;
    setReportStatus('Sending report...');
    const comment = [
      `Question: ${question.question_text.slice(0, 250)}`,
      ...Object.entries(question.options).map(([key, text]) => `${key}: ${text.slice(0, 100)}`),
      `Correct answer: ${question.correct_answer}`,
      ...(question.visual ? [`Figure: ${JSON.stringify(question.visual).slice(0, 200)}`] : []),
      `Explanation: ${question.explanation.slice(0, 180)}`,
    ].join('\n').slice(0, 1000);
    const sent = await sendQuestionFeedback(session.generationId, { helpful: false, reason: 'accuracy', comment });
    if (token !== reportToken.current) return;
    setReportStatus(sent ? 'Thank you. This question was reported for review.' : 'The report could not be sent. Please try again.');
  }

  const complete = session && session.index >= session.questions.length;
  const question = !complete && session ? session.questions[session.index] : null;
  const answer = question ? session.answers[session.index] : null;
  const visualUnavailable = question && questionVisualUnavailable(question);
  const results = complete ? summarizePractice(session) : null;
  const retryReady = errorKind === 'warning' && hasRetryDelay && !cooldown;
  const visibleError = retryReady ? 'You can try again now.' : error;

  useEffect(() => {
    if (!focusAfterAction.current) return;
    const target = focusAfterAction.current === 'objectives' ? objectivesHeadingRef.current
      : focusAfterAction.current === 'feedback' ? nextQuestionRef.current
        : complete ? resultHeadingRef.current : questionHeadingRef.current;
    if (target) {
      focusAfterAction.current = '';
      focusWithScroll(target);
    }
  }, [session?.index, answer?.revealed, complete, objectiveReview, pending]);

  if (searchParams.get('view') === 'lessons') {
    return <LearnerLessons key={location.key} initialLesson={null} initialError="" hasPractice={Boolean(session)} onStorageWarningChange={setLessonStorageWarning}
      onClose={() => {
        const next = new URLSearchParams(searchParams);
        next.delete('view');
        setSearchParams(next);
        setLessonView(null);
      }}
      onChooseTopic={() => {
        if (session) {
          if (!chooseAnotherTopic()) return;
        } else { setTopic(''); setIndicator(null); goToSetupStep(goal && source ? 'topic' : 'goal'); }
        const next = new URLSearchParams(searchParams);
        next.delete('view');
        setSearchParams(next);
        setLessonView(null);
      }}
      onPractice={(choices) => {
        if (session && !window.confirm('Starting new practice will replace your saved practice and answers. Continue?')) return;
        const next = new URLSearchParams(searchParams);
        next.delete('view');
        setSearchParams(next);
        setLessonView(null);
        generatePractice(choices);
      }} />;
  }

  if (pending) {
    const { choices, focusQuestion, objectives } = pending.choices;
    return <LearnerPreparing kind={pending.kind} choices={choices} slow={pending.slow}
      focusQuestion={focusQuestion} objective={objectives?.[0]} onStop={() => {
        focusRequestFeedback.current = true;
        cancel();
        setRequestNotice('Stopped waiting. The request may still finish on the server; no result from it will be saved here.');
      }} />;
  }

  if (objectiveReview) {
    return (
      <section className="learner-practice" aria-labelledby="lesson-objectives-title">
        <div className="learner-layout"><div className="learner-main">
          <header className="learner-practice-header">
            <p className="learner-practice-kicker"><BookOpen size={16} aria-hidden="true" /> Your learning</p>
            <h1 id="lesson-objectives-title" ref={objectivesHeadingRef} tabIndex={-1}>What would you like to learn?</h1>
            <p>Review these objectives for {objectiveReview.choices.topic}. Edit them or add your own. We’ll prepare the first one now and work through the others one at a time.</p>
          </header>
          <LearnerNotice type="info">Your objectives are saved only in this browser. Others using this device may be able to see them.</LearnerNotice>
          {draftError && <LearnerNotice type="warning" role="alert">{draftError}</LearnerNotice>}
          {requestNotice && <LearnerNotice type="info" role="status" focusRef={requestFeedbackRef}>{requestNotice}</LearnerNotice>}
          {savedMessage && !draftError && <LearnerNotice type="success">{savedMessage}</LearnerNotice>}
          <form className="learner-practice-card learner-objectives-form" onSubmit={generateLesson} noValidate>
            <div className="learner-objectives-intro">
              <h2>Your learning steps</h2>
              <p>Make these your own. You can edit each step before you begin.</p>
            </div>
            <ol className="learner-objective-list">
              {objectiveReview.objectives.map((item, index) => (
                <li className="learner-objective-step" key={index}>
                  <span className="learner-objective-number" aria-hidden="true">{index + 1}</span>
                  <div className="learner-objective-field">
                    <div className="learner-objective-heading">
                      <label htmlFor={`learner-objective-${index}`}>Objective {index + 1}</label>
                      <span>{index === 0 ? 'Start here' : 'Coming up'}</span>
                    </div>
                    <ObjectiveInput id={`learner-objective-${index}`} value={item} maxLength={240} required
                      aria-invalid={Boolean(objectiveErrors[index])}
                      aria-describedby={objectiveErrors[index] ? `learner-objective-error-${index}` : undefined}
                      onChange={(event) => {
                        const input = event.target;
                        const normalized = input.value.replace(/[\r\n]/g, ' ');
                        if (normalized !== input.value) {
                          const { selectionStart, selectionEnd } = input;
                          input.value = normalized;
                          input.setSelectionRange(selectionStart, selectionEnd);
                        }
                        const objectives = [...objectiveReview.objectives];
                        objectives[index] = normalized;
                        if (objectiveErrors[index] && normalized.trim()) {
                          setObjectiveErrors((current) => {
                            const next = { ...current };
                            delete next[index];
                            return next;
                          });
                        }
                        persistDraft({ ...objectiveReview, objectives });
                      }} />
                    {objectiveErrors[index] && <LearnerNotice id={`learner-objective-error-${index}`} type="error" role="alert">{objectiveErrors[index]}</LearnerNotice>}
                    {objectiveReview.objectives.length > 1 && <button type="button" className="learner-practice-secondary"
                      aria-label={`Remove objective ${index + 1}`}
                      onClick={() => {
                        objectiveFocusRef.current = Math.max(0, index - 1);
                        setObjectiveErrors((current) => Object.fromEntries(Object.entries(current)
                          .filter(([key]) => Number(key) !== index)
                          .map(([key, value]) => [Number(key) > index ? Number(key) - 1 : Number(key), value])));
                        persistDraft({ ...objectiveReview, objectives: objectiveReview.objectives.filter((_, itemIndex) => itemIndex !== index) });
                      }}>Remove</button>}
                  </div>
                </li>
              ))}
            </ol>
            {objectiveReview.objectives.length < 5 && <button type="button" className="learner-practice-secondary"
              onClick={() => {
                objectiveFocusRef.current = objectiveReview.objectives.length;
                persistDraft({ ...objectiveReview, objectives: [...objectiveReview.objectives, ''] });
              }}>+ Add an objective</button>}
            <small>Each objective is sent to the AI provider when its lesson is prepared. Do not include names, contact details or links.</small>
            {error && <LearnerNotice type={retryReady ? 'info' : errorKind} role={retryReady ? 'status' : 'alert'} focusRef={requestFeedbackRef}>{visibleError}</LearnerNotice>}
            <button type="submit" className="learner-practice-primary" disabled={loading || cooldown}>Prepare my lesson <ArrowRight size={18} aria-hidden="true" /></button>
            <button type="button" className="learner-practice-secondary" onClick={discardDraft}>Discard objectives and go back</button>
          </form>
        </div><LearnerPath current="objectives" /></div>
      </section>
    );
  }

  if (lessonView) {
    return <LearnerLessons initialLesson={lessonView.entry} initialError={lessonView.saveError} hasPractice={Boolean(session)} onStorageWarningChange={setLessonStorageWarning}
      onClose={() => setLessonView(null)}
      onChooseTopic={() => {
        if (session) {
          if (!chooseAnotherTopic()) return;
        } else { setTopic(''); setIndicator(null); goToSetupStep(goal && source ? 'topic' : 'goal'); }
        setLessonView(null);
      }}
      onPractice={(choices) => {
        if (session && !window.confirm('Starting new practice will replace your saved practice and answers. Continue?')) return;
        setLessonView(null);
        generatePractice(choices);
      }} />;
  }

  const setupPosition = SETUP_STEPS.indexOf(setupStep);

  return (
    <section className="learner-practice" aria-labelledby="learner-practice-title">
      {!session && <div className="learner-hero">
        <div>
          <span className="learner-hero-eyebrow"><Sparkles size={14} aria-hidden="true" /> Your learning space</span>
          <h1 id="learner-practice-title">Small steps.<br /><span>Big discoveries.</span></h1>
          <p>Pick a topic and let’s learn it together. One little lesson at a time.</p>
        </div>
        <LearnerHeroArt />
      </div>}
      <div className={`learner-layout${complete ? ' learner-results-layout' : ''}`}><div className="learner-main">
        {storageError && <LearnerNotice type="warning" role="alert">{storageError}</LearnerNotice>}
        {cacheError && <LearnerNotice type="warning" role="alert">{cacheError}</LearnerNotice>}
        {draftError && <><LearnerNotice type="warning" role="alert">{draftError}</LearnerNotice>
          <button type="button" className="learner-practice-secondary" onClick={discardDraft}>Discard saved objective draft</button></>}
        {requestNotice && <LearnerNotice type="info" role="status" focusRef={requestFeedbackRef}>{requestNotice}</LearnerNotice>}
        {!session && (
          <form className="learner-practice-card" onSubmit={startPractice} noValidate>
            <div className="learner-card-title learner-setup-heading"><span><Settings2 size={20} aria-hidden="true" /></span><div><h2>Set up your practice</h2><p>Make it yours in a few quick steps.</p></div><LearnerPathDrawer /></div>
            {setupPosition > 0 && <button type="button" className="learner-back-link learner-setup-back"
              aria-label={`Back to ${SETUP_LABELS[SETUP_STEPS[setupPosition - 1]].toLowerCase()}`}
              onClick={() => goToSetupStep(SETUP_STEPS[setupPosition - 1])}>
              <ArrowLeft size={17} aria-hidden="true" /> Back
            </button>}
            <AnimatePresence mode="wait" initial={false}>
              <SetupPanel key={setupStep} step={setupStep} reduceMotion={reduceMotion} onEntered={(element) => {
                if (setupFocusPending.current) {
                  setupFocusPending.current = false;
                  const target = setupFocusTarget.current;
                  setupFocusTarget.current = '';
                  const curriculumButtons = topicSearchRef.current?.querySelectorAll('button[aria-haspopup="dialog"]') || [];
                  const input = source === 'curriculum'
                    ? Array.from(curriculumButtons).find((button) => button.getClientRects().length)
                    : target === 'class' ? levelInputRef.current : topicInputRef.current;
                  focusWithScroll((target && input) || element);
                }
              }}>
                {setupStep === 'goal' && <fieldset>
                  <legend>What’s your goal?</legend>
                  <div className="learner-goal-options">
                    {GOALS.map(([value, label], index) => {
                      const { Icon, description } = GOAL_PRESENTATION[value];
                      return <button type="button" key={value} aria-pressed={goal === value}
                        onClick={() => { setGoal(value); goToSetupStep('source'); }}>
                        <span className="learner-goal-copy"><Icon size={16} aria-hidden="true" /><strong>{label}</strong><small>{description}</small></span>
                        <span className="learner-goal-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      </button>;
                    })}
                  </div>
                </fieldset>}
                {setupStep === 'source' && <fieldset>
                  <legend>Choose a topic</legend>
                  <div className="learner-setup-choices">
                    {[['curriculum', 'Search the curriculum'], ['student', 'Type my own topic']].map(([value, label]) =>
                      <button type="button" key={value} aria-pressed={source === value}
                        onClick={() => { setSource(value); goToSetupStep('topic'); }}>{label}<ArrowRight size={18} aria-hidden="true" /></button>)}
                  </div>
                </fieldset>}
                {setupStep === 'topic' && <>
                  <h3>Choose your topic</h3>
                  {source === 'curriculum' ? (
                    <div className="learner-curriculum-field" ref={topicSearchRef}>
                      <CurriculumSearchEngine mode="single" showResultsOnQuery compact
                        validationDescriptionId={topicError ? 'learner-curriculum-error' : undefined}
                        onSelectIndicator={(value) => { setIndicator(value); setError(''); setTopicError(false); }} />
                      {topicError && <LearnerNotice id="learner-curriculum-error" type="error" role="alert">Choose a curriculum topic from the search results.</LearnerNotice>}
                      {indicator && <p className="learner-practice-selection">Selected: {indicator.description} ({indicator.level})</p>}
                    </div>
                  ) : <>
                    <label htmlFor="learner-topic">Your topic</label>
                    <input id="learner-topic" ref={topicInputRef} value={topic} maxLength={120} required
                      aria-invalid={Boolean(setupErrors.topic)} aria-describedby={`learner-topic-help${setupErrors.topic ? ' learner-topic-error' : ''}`}
                      onChange={(event) => { setTopic(event.target.value); setSetupErrors((current) => ({ ...current, topic: '' })); }} />
                    <small id="learner-topic-help">Enter a learning topic, not your name or other personal information. Your topic is sent to an AI provider.</small>
                    {setupErrors.topic && <LearnerNotice id="learner-topic-error" type="error" role="alert">{setupErrors.topic}</LearnerNotice>}
                    <label htmlFor="learner-level">Your class</label>
                    <select id="learner-level" ref={levelInputRef} value={level} required
                      aria-invalid={Boolean(setupErrors.level)} aria-describedby={setupErrors.level ? 'learner-level-error' : undefined}
                      onChange={(event) => { setLevel(event.target.value); setSetupErrors((current) => ({ ...current, level: '' })); }}>
                      <option value="">Choose a class</option>
                      {LEVELS.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                    {setupErrors.level && <LearnerNotice id="learner-level-error" type="error" role="alert">{setupErrors.level}</LearnerNotice>}
                    <small>Student-chosen topics are not necessarily aligned with the curriculum.</small>
                  </>}
                  <button type="button" className="learner-practice-primary" onClick={continueTopic}>Continue <ArrowRight size={18} aria-hidden="true" /></button>
                </>}
                {setupStep === 'familiarity' && <fieldset>
                  <legend>How familiar are you with this topic?</legend>
                  <div className="learner-setup-choices">
                    {FAMILIARITY.map(([value, label]) => <button type="button" key={value} aria-pressed={familiarity === value}
                      onClick={() => { setFamiliarity(value); goToSetupStep('ready'); }}>{label}<ArrowRight size={18} aria-hidden="true" /></button>)}
                  </div>
                </fieldset>}
                {setupStep === 'ready' && <>
                  <h3 className="learner-ready-heading">{source === 'student' ? `Ready to learn about ${topic.trim()}?` : 'Ready to learn?'}</h3>
                  <dl className="learner-ready-summary">
                    <div><dt>Topic</dt><dd><span>{source === 'student' ? topic.trim() : indicator.description}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit topic"
                        onClick={() => goToSetupStep('topic', 'topic')}><PencilLine size={16} aria-hidden="true" /> Edit</button></dd></div>
                    <div><dt>Your class</dt><dd><span>{source === 'student' ? level : indicator.level}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit class"
                        onClick={() => goToSetupStep('topic', 'class')}><PencilLine size={16} aria-hidden="true" /> Edit</button></dd></div>
                    <div><dt>You know</dt><dd><span>{FAMILIARITY_SUMMARY[familiarity]}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit how familiar you are"
                        onClick={() => goToSetupStep('familiarity')}><PencilLine size={16} aria-hidden="true" /> Edit</button></dd></div>
                  </dl>
                  {error && <LearnerNotice type={retryReady ? 'info' : errorKind} role={retryReady ? 'status' : 'alert'} focusRef={requestFeedbackRef}>{visibleError}</LearnerNotice>}
                  {goal === 'understand' && <div className="learner-ready-action">
                    <button className="learner-practice-primary" type="submit" value="lesson" disabled={loading || cooldown} aria-describedby="learner-ready-lesson-help">
                      {loading ? 'Preparing...' : 'Plan my lesson'} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <p id="learner-ready-lesson-help">Choose what you’d like to learn first.</p>
                  </div>}
                  {goal !== 'understand' && <div className="learner-ready-action">
                    <button className="learner-practice-primary" type="submit" value="practice" disabled={loading || cooldown} aria-describedby="learner-ready-practice-help">
                      {loading ? 'Preparing...' : 'Start'} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <p id="learner-ready-practice-help">Try questions about this topic.</p>
                  </div>}
                </>}
              </SetupPanel>
            </AnimatePresence>
            {setupStep !== 'ready' && <Link className="learner-setup-alternative" to={`${LEARN_PATHS.AI_COACH}?mode=single&stage=subject`}>Browse questions by school topic</Link>}
          </form>
        )}

        {question && (
          <div className="learner-practice-card learner-question-card">
            {practiceReady && <PracticeReadyDialog onClose={() => {
              setPracticeReady(false);
              focusWithScroll(questionHeadingRef.current);
            }} />}
            <h1 id="learner-practice-title" className="learner-topic-badge">{session.topic} · {session.level}</h1>
            <LearnerProgress label={`Question ${session.index + 1} of ${session.questions.length}`} value={session.index + 1} max={session.questions.length} />
            {session.questions.length < session.requestedCount && <p>Only {session.questions.length} of {session.requestedCount} requested questions were available.</p>}
            <fieldset className="learner-practice-answers">
              <legend ref={questionHeadingRef} tabIndex={-1}><MathContent>{question.question_text}</MathContent></legend>
              {!visualUnavailable && question.visual && <QuestionVisual visual={question.visual} />}
              {!visualUnavailable && Object.entries(question.options).map(([key, text]) => (
                <label key={key} className={answer?.revealed && key === question.correct_answer ? 'is-correct' : answer?.revealed && key === answer.choice ? 'is-incorrect' : undefined}>
                  <input type="radio" name={`answer-${session.index}`} value={key} checked={answer?.choice === key}
                    disabled={Boolean(answer?.revealed)}
                    onChange={() => {
                      const answers = [...session.answers];
                      answers[session.index] = { choice: key, revealed: false };
                      saveSession({ ...session, answers });
                    }} />
                  <span className="learner-answer-content"><strong className="learner-answer-letter">{key}</strong> <MathContent>{text}</MathContent></span>
                  {answer?.revealed && key === question.correct_answer && <Check size={21} aria-label="Correct answer" />}
                  {answer?.revealed && key === answer.choice && key !== question.correct_answer && <X size={21} aria-label="Your incorrect answer" />}
                </label>
              ))}
            </fieldset>
            {visualUnavailable ? (
              <>
                <LearnerNotice type="warning">This question refers to a figure that is unavailable. Skip it or start a new practice set.</LearnerNotice>
                <button type="button" className="learner-practice-primary" onClick={() => {
                  focusAfterAction.current = 'question';
                  reportToken.current += 1;
                  setReportStatus('');
                  saveSession({ ...session, index: session.index + 1 });
                }}>{session.index === session.questions.length - 1 ? 'Finish practice' : 'Skip question'}</button>
              </>
            ) : answer?.revealed ? (
              <>
                <div className={`learner-practice-explanation ${answer.choice === question.correct_answer ? 'is-correct' : 'is-incorrect'}`} role="status">
                  <strong>{answer.choice === question.correct_answer ? 'Correct!' : 'Not quite — here’s why.'}</strong>
                  <p>Answer: <MathContent>{question.options[question.correct_answer]}</MathContent></p>
                  <MathContent>{question.explanation}</MathContent>
                </div>
                <button ref={nextQuestionRef} className="learner-practice-primary" type="button" onClick={() => {
                  focusAfterAction.current = 'question';
                  reportToken.current += 1;
                  setReportStatus('');
                  saveSession({ ...session, index: session.index + 1 });
                }}>
                  {session.index === session.questions.length - 1 ? 'Finish practice' : 'Next question'} <ArrowRight size={18} aria-hidden="true" />
                </button>
              </>
            ) : (
              <button className="learner-practice-primary" type="button" disabled={!answer?.choice}
                onClick={() => {
                  const answers = [...session.answers];
                  answers[session.index] = { ...answer, revealed: true };
                  focusAfterAction.current = 'feedback';
                  saveSession({ ...session, answers });
                }}>Check answer</button>
            )}
            <details className="learner-more-options"><summary>More options</summary>
              <button className="learner-practice-secondary" type="button" disabled={reportStatus === 'Sending report...' || reportStatus === 'Thank you. This question was reported for review.'} onClick={reportQuestions}>
                {reportStatus === 'Sending report...' ? 'Sending report...' : reportStatus === 'Thank you. This question was reported for review.' ? 'Question reported' : 'Report this question'}
              </button>
              <small>Reporting sends this question, any figure and its suggested answer, not your selected answer. Long text may be shortened.</small>
              {reportStatus && <LearnerNotice type={reportStatus === 'Sending report...' ? 'info' : reportStatus.startsWith('Thank you') ? 'success' : 'error'} role="status">{reportStatus}</LearnerNotice>}
              <button className="learner-practice-secondary" type="button" onClick={clearSession}>Clear saved practice and start over</button>
            </details>
          </div>
        )}

        {complete && (
          <div className="learner-practice-card learner-results-card">
            <Link className="learner-back-link" to={LEARN_PATHS.HOME} onClick={(event) => {
              if ((storageError || draftError) && !window.confirm('Some learning progress could not be saved in this browser. Leave anyway?')) event.preventDefault();
            }}><ArrowLeft size={17} aria-hidden="true" /> Learning home</Link>
            <div className="learner-results-heading">
              <div>
                <h1 id="learner-practice-title" ref={resultHeadingRef} tabIndex={-1}>Practice complete!</h1>
                <p>You gave it a go! Every question is a chance to learn.</p>
              </div>
              {results.answers.length > 0 && <img className="learner-results-illustration"
                src={PRACTICE_ILLUSTRATIONS[practiceIllustrationTier(results.correctCount, results.answers.length)]}
                alt="" width="220" height="160" />}
            </div>
            <p className="learner-practice-kicker">{session.topic} · {session.level}</p>
            {results.answers.length > 0
              ? <>
                <div className="learner-result-progress">
                  <div><strong>{Math.round((results.correctCount / results.answers.length) * 100)}%</strong><span>of answered questions correct</span></div>
                  <progress aria-label={`${results.correctCount} of ${results.answers.length} answered questions correct`}
                    value={results.correctCount} max={results.answers.length} />
                </div>
                <LearnerPracticeReview results={results} lessonFocus={lessonFocus}
                  onLessonFocusChange={setLessonFocus} canFocus={session.source === 'student' || session.indicatorId != null} />
              </>
              : <p className="learner-practice-score">Your result is unavailable.</p>}
            {results.hasMissingAnswers && <LearnerNotice className="learner-results-warning" type="warning" role="alert">Some saved answers are unavailable, so they are not included in this result.</LearnerNotice>}
            {(session.source === 'student' || session.indicatorId != null) && <>
              <button type="button" className="learner-practice-primary learner-results-primary" disabled={loading || cooldown} onClick={() => generateObjectives({
                goal: session.goal, source: session.source, topic: session.topic, level: session.level,
                familiarity: session.familiarity, indicatorId: session.indicatorId,
              }, lessonFocus === '' ? '' : session.questions[Number(lessonFocus)].question_text)}>
                {loading ? 'Preparing...' : 'Start a guided lesson'} <ArrowRight size={18} aria-hidden="true" />
              </button>
              {lessonFocus !== '' && <small>Question {Number(lessonFocus) + 1} is selected for your lesson and will be sent to the AI provider with your topic. <button className="learner-link-button" type="button" onClick={() => setLessonFocus('')}>Clear focus</button></small>}
            </>}
            {error && <LearnerNotice type={retryReady ? 'info' : errorKind} role={retryReady ? 'status' : 'alert'} focusRef={requestFeedbackRef}>{visibleError}</LearnerNotice>}
            <p className="learner-results-recommendation">{results.recommendation}</p>
            <small className="learner-results-disclaimer">AI answers can make mistakes. Ask your teacher if something doesn’t seem right.</small>
            {(session.source === 'student' || session.indicatorId != null) ? (
              <button className="learner-practice-secondary learner-results-more" type="button" disabled={loading || cooldown} onClick={() => generatePractice({
                goal: session.goal, source: session.source, topic: session.topic, level: session.level,
                familiarity: session.familiarity, indicatorId: session.indicatorId,
              }, { fresh: true })}>
                {loading ? 'Preparing...' : 'Practise more'}
              </button>
            ) : (
              <button className="learner-practice-secondary learner-results-more" type="button" onClick={() => {
                saveSession({ ...session, answers: [], index: 0 });
              }}>
                Practise again
              </button>
            )}
            <button className="learner-link-button learner-results-another-topic" type="button" disabled={loading} onClick={chooseAnotherTopic}>Choose another topic</button>
          </div>
        )}
    

        {!session && storageError && <button className="learner-practice-secondary" type="button" onClick={clearSession}>Clear saved practice</button>}
      </div><div className={`learner-aside${complete ? ' learner-results-aside' : ''}`}>
          {session ? <LearnerPath current={complete ? 'review' : 'practice'} /> : <div className="learner-setup-desktop-path"><LearnerPath current="topic" /></div>}
          {!session && <div className="learner-library-card"><span><BookOpen size={20} aria-hidden="true" /></span><div><strong>Your learning library</strong><small>Saved lessons</small></div>
            <button type="button" className="learner-practice-secondary" disabled={loading} onClick={() => setLessonView({ entry: null, saveError: '' })}>Open library <ArrowRight size={16} aria-hidden="true" /></button>
          </div>}
        </div></div>
    </section>
  );
}
