import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Award, BookOpen, Check, ChevronDown, Compass, Map, PencilLine, Rocket, Search, Sparkles, Target, Volume2, VolumeX, X } from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import { fetchCurriculumSearchIndex } from '../../api/staff/lessons';
import practiceKeepGoing from '../../assets/learn/practice-keep-going.svg';
import practiceMakingProgress from '../../assets/learn/practice-making-progress.svg';
import practiceWellDone from '../../assets/learn/practice-well-done.svg';
import { getPublicQuestionVisitorId, sendQuestionFeedback } from '../../utils/publicQuestionAnalytics';
import { focusWithScroll, getScrollBehavior, scrollComponentIntoView } from '../../utils/scrollUtils';
import MathContent from './MathContent';
import QuestionVisual from './QuestionVisual';
import { questionVisualUnavailable } from './questionVisual';
import LearnerLessons from './LearnerLessons';
import LearnerNotice from './LearnerNotice';
import LearnerPreparing from './LearnerPreparing';
import LearnerPath, { LearnerProgress } from './LearnerPath';
import LearnerPracticeReview from './LearnerPracticeReview';
import LearnerGoalHistory from './LearnerGoalHistory';
import { clearLessonDraft, readLessonDraft, saveLesson, saveLessonDraft } from './learnerLessonStorage';
import { LEARNER_FAMILIARITY as FAMILIARITY, LEARNER_GOALS as GOALS, lessonPayload, requestObjectiveLesson } from './learnerLessonApi';
import { createGoalAttemptId, saveGoalAttempt, updateQuizAttempt } from './learnerGoalHistory';
import { FAMILIARITY_EMOJIS, getSubjectMeta, LEARNER_STRINGS, LEVEL_OPTIONS, LEVELS } from './learnerStrings';
import { formatTopicDescription, getKidTopicTitle } from './kidTopicTitles';
import { LEARN_PATHS } from './learnRoutes';
import { isValidPracticeQuestion, readPracticeQuestions, saveFirstPracticeQuestions } from './learnerPracticeCache';
import { practiceIllustrationTier, summarizePractice } from './learnerPracticeResults';
import { LearnerRequestError, readLearnerResponse } from './learnerRequest';
import { getTopicSuggestions } from './topicSuggestions';
import useLearnerRequest from './useLearnerRequest';
import useLearnerSpeech from './useLearnerSpeech';
import './LearnerPractice.css';

const INITIAL_TOPIC_LIMIT = 6;
const STORAGE_KEY = 'genesis_learner_practice_v1';
const LEVEL_STORAGE_KEY = 'genesis_learner_level_v1';
const DIFFICULTIES = { new: 'foundation', some: 'core', comfortable: 'extended', unsure: 'foundation' };
const PRACTICE_ILLUSTRATIONS = {
  'keep-going': practiceKeepGoing,
  'making-progress': practiceMakingProgress,
  'well-done': practiceWellDone,
};
const GOAL_PRESENTATION = {
  understand: { Icon: BookOpen, description: LEARNER_STRINGS.setup.goalDescriptions.understand },
  practice: { Icon: Target, description: LEARNER_STRINGS.setup.goalDescriptions.practice },
  exam: { Icon: Award, description: LEARNER_STRINGS.setup.goalDescriptions.exam },
  improve: { Icon: Rocket, description: LEARNER_STRINGS.setup.goalDescriptions.improve },
};
const SETUP_STEPS = ['goal', 'class', 'subject', 'topic', 'familiarity', 'ready'];
const SETUP_LABELS = {
  goal: 'What do you want to do?',
  class: 'What class are you in?',
  subject: 'Which subject do you want?',
  topic: 'Pick a topic',
  familiarity: 'How familiar are you with this topic?',
  ready: 'Ready to learn',
};
const FAMILIARITY_SUMMARY = {
  new: 'New to this',
  some: 'A little',
  comfortable: 'I know a lot',
  unsure: 'Not sure yet',
};

function readSavedLevel() {
  try {
    const saved = window.localStorage.getItem(LEVEL_STORAGE_KEY);
    return saved && LEVELS.includes(saved) ? saved : '';
  } catch {
    return '';
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTopicQuery(item, query) {
  const fields = [
    getKidTopicTitle(item),
    formatTopicDescription(item.description),
    item.subject,
  ].filter(Boolean);
  if (query.length <= 3) {
    const wordStart = new RegExp(`(?:^|[\\s/(-])${escapeRegExp(query)}`, 'i');
    return fields.some((field) => wordStart.test(String(field)));
  }
  const lowerQuery = query.toLowerCase();
  return fields.some((field) => String(field).toLowerCase().includes(lowerQuery));
}

function waitMinimumPending(startedAt, signal, minMs = 600) {
  const remaining = minMs - (Date.now() - startedAt);
  if (remaining <= 0 || signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, remaining);
    function onAbort() {
      window.clearTimeout(timer);
      resolve();
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function LearnerPathDrawer({ stepPosition = 0, totalSteps = SETUP_STEPS.length, compact = false }) {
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
    <button type="button" className={`learner-path-trigger${compact ? ' is-step-pill' : ''}`}
      aria-label={compact
        ? `${LEARNER_STRINGS.setup.stepCounter(stepPosition + 1, totalSteps)}. Open your learning path`
        : 'Open your learning path'}
      aria-haspopup="dialog" aria-controls="learner-path-drawer" aria-expanded={open}
      onClick={() => { dialogRef.current.showModal(); setOpen(true); }}>
      {compact ? (
        <>
          <span className="learner-step-pill-label">{LEARNER_STRINGS.setup.stepCounter(stepPosition + 1, totalSteps)}</span>
          <span className="learner-step-dots" aria-hidden="true">
            {Array.from({ length: totalSteps }, (_, index) => (
              <span key={index} className={index <= stepPosition ? 'is-filled' : undefined} />
            ))}
          </span>
        </>
      ) : (
        <>
          <Map size={18} aria-hidden="true" />
          <span>{LEARNER_STRINGS.setup.stepsButton}</span>
        </>
      )}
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
  const [historyError, setHistoryError] = useState('');
  const [goal, setGoal] = useState('');
  const [source, setSource] = useState('curriculum');
  const [topic, setTopic] = useState('');
  const [indicator, setIndicator] = useState(null);
  const [level, setLevel] = useState(readSavedLevel);
  const [classPickerOpen, setClassPickerOpen] = useState(() => !readSavedLevel());
  const [familiarity, setFamiliarity] = useState('');
  const [setupStep, setSetupStep] = useState('goal');
  const [setupErrors, setSetupErrors] = useState({});
  const [curriculumItems, setCurriculumItems] = useState([]);
  const [curriculumLoading, setCurriculumLoading] = useState(false);
  const [curriculumError, setCurriculumError] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [visibleTopicLimit, setVisibleTopicLimit] = useState(INITIAL_TOPIC_LIMIT);
  const [expandedTopicIds, setExpandedTopicIds] = useState({});
  const [showSyllabusNote, setShowSyllabusNote] = useState(false);
  const reduceMotion = useReducedMotion();
  const [error, setError] = useState('');
  const [topicError, setTopicError] = useState(false);
  const [topicFocusAttempt, setTopicFocusAttempt] = useState(0);
  const [objectiveErrors, setObjectiveErrors] = useState({});
  const [errorKind, setErrorKind] = useState('calm');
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
  const historyReturnRef = useRef(false);
  const request = useLearnerRequest();
  const { pending, cooldown, cancel } = request;
  const loading = Boolean(pending);
  const speech = useLearnerSpeech();
  const stopSpeech = speech.stop;
  const reportToken = useRef(0);
  const focusAfterAction = useRef('');
  const nextQuestionRef = useRef(null);
  const questionHeadingRef = useRef(null);
  const resultHeadingRef = useRef(null);
  const objectivesHeadingRef = useRef(null);
  const topicListRef = useRef(null);
  const objectiveFocusRef = useRef(null);
  const requestFeedbackRef = useRef(null);
  const focusRequestFeedback = useRef(false);
  const setupFocusPending = useRef(false);
  const setupFocusTarget = useRef('');
  const topicInputRef = useRef(null);
  const levelGroupRef = useRef(null);
  const subjectStepRef = useRef(null);
  const topicStepRef = useRef(null);
  const topicCustomRef = useRef(null);
  const subjectScrollPendingRef = useRef(false);
  const topicScrollPendingRef = useRef(false);
  const lastRequestArgs = useRef(null);

  // Derived topic data. Keep this block above every effect that reads it.
  const classTopics = useMemo(() => {
    if (!level) return [];
    return curriculumItems.filter((item) => item.level === level);
  }, [curriculumItems, level]);

  const classSubjects = useMemo(() => (
    [...new Set(classTopics.map((item) => item.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  ), [classTopics]);

  const filteredClassTopics = useMemo(() => {
    const query = topicFilter.trim();
    return classTopics.filter((item) => {
      if (selectedSubject && selectedSubject !== 'ALL' && item.subject !== selectedSubject) return false;
      if (!query) return true;
      return matchesTopicQuery(item, query);
    });
  }, [classTopics, selectedSubject, topicFilter]);

  const showTopicList = Boolean(
    level
    && !curriculumLoading
    && !curriculumError
    && classTopics.length > 0,
  );

  const visibleClassTopics = useMemo(
    () => (showTopicList ? filteredClassTopics.slice(0, visibleTopicLimit) : []),
    [showTopicList, filteredClassTopics, visibleTopicLimit],
  );

  useLayoutEffect(() => {
    if (searchParams.get('view') === 'lessons') cancel();
  }, [searchParams, cancel]);

  useEffect(() => {
    if (session) return undefined;
    let active = true;
    setCurriculumLoading(true);
    setCurriculumError(false);
    fetchCurriculumSearchIndex()
      .then((data) => {
        if (!active) return;
        setCurriculumItems(Array.isArray(data) ? data : []);
        setCurriculumLoading(false);
      })
      .catch((fetchError) => {
        if (!active) return;
        console.error('Could not load curriculum topics.', fetchError);
        setCurriculumError(true);
        setCurriculumLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    stopSpeech();
  }, [setupStep, source, pending, session?.index, objectiveReview, lessonView, stopSpeech]);

  useLayoutEffect(() => {
    if (!topicFocusAttempt) return;
    const target = level
      ? topicListRef.current?.querySelector('button, input') || topicInputRef.current
      : levelGroupRef.current?.querySelector('button');
    focusWithScroll(target);
  }, [topicFocusAttempt, level]);

  useLayoutEffect(() => {
    if (objectiveFocusRef.current === null) return;
    focusWithScroll(document.getElementById(`learner-objective-${objectiveFocusRef.current}`));
    objectiveFocusRef.current = null;
  }, [objectiveErrors, objectiveReview?.objectives.length]);

  useLayoutEffect(() => {
    if (!pending && focusRequestFeedback.current && requestFeedbackRef.current) {
      focusWithScroll(requestFeedbackRef.current, { block: 'center' });
      focusRequestFeedback.current = false;
    }
  }, [pending, requestNotice, error, setupStep, objectiveReview]);

  useEffect(() => {
    onUnsavedStateChange(Boolean(storageError || draftError || lessonStorageWarning));
    return () => onUnsavedStateChange(false);
  }, [storageError, draftError, lessonStorageWarning, onUnsavedStateChange]);

  useEffect(() => {
    if (setupStep !== 'subject' || curriculumLoading || curriculumError || classTopics.length === 0) return undefined;
    if (!subjectScrollPendingRef.current) return undefined;
    subjectScrollPendingRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      scrollComponentIntoView(subjectStepRef.current);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [setupStep, curriculumLoading, curriculumError, classTopics.length]);

  useEffect(() => {
    if (setupStep !== 'topic' || source !== 'curriculum' || curriculumLoading || curriculumError || classTopics.length === 0) {
      return undefined;
    }
    if (!topicScrollPendingRef.current) return undefined;
    topicScrollPendingRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      scrollComponentIntoView(topicStepRef.current || topicListRef.current);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [setupStep, source, curriculumLoading, curriculumError, classTopics.length]);

  const topicSuggestions = useMemo(
    () => (setupStep === 'topic' && source === 'student'
      ? getTopicSuggestions(topic, { level, indicators: curriculumItems })
      : { didYouMean: null, suggestions: [] }),
    [setupStep, source, topic, level, curriculumItems],
  );

  function persistLevel(nextLevel) {
    setLevel(nextLevel);
    setSetupErrors((current) => ({ ...current, level: '' }));
    setTopicError(false);
    setSelectedSubject('');
    setVisibleTopicLimit(INITIAL_TOPIC_LIMIT);
    setExpandedTopicIds({});
    if (indicator && indicator.level !== nextLevel) {
      setIndicator(null);
    }
    try {
      window.localStorage.setItem(LEVEL_STORAGE_KEY, nextLevel);
    } catch {
      // Ignore storage errors for class preference.
    }
  }

  function handleFieldFocus(element) {
    if (!element || typeof window === 'undefined') return;
    const scrollTarget = () => {
      element.scrollIntoView({ behavior: getScrollBehavior(), block: 'center', inline: 'nearest' });
    };
    const timer = window.setTimeout(scrollTarget, 260);
    const viewport = window.visualViewport;
    if (viewport) {
      const onResize = () => {
        if (document.activeElement === element) scrollTarget();
      };
      viewport.addEventListener('resize', onResize);
      window.setTimeout(() => viewport.removeEventListener('resize', onResize), 700);
    }
    return () => window.clearTimeout(timer);
  }

  function handleRequestFailure(kind, requestError, { choices, focusQuestion = '', objectiveRetry = false } = {}) {
    console.error(`Could not prepare learner ${kind}.`, requestError);
    Sentry.captureException(requestError);
    lastRequestArgs.current = { kind, choices, focusQuestion, objectiveRetry };
    focusRequestFeedback.current = true;
    request.applyCooldown(requestError);
    const isRateLimit = requestError instanceof LearnerRequestError && requestError.code === 'rate_limit';
    const seconds = requestError?.retryAfterMs ? Math.ceil(requestError.retryAfterMs / 1000) : 0;
    setErrorKind('calm');
    setHasRetryDelay(Boolean(requestError?.retryAfterMs));
    setError(isRateLimit ? LEARNER_STRINGS.recovery.rateLimitBody(seconds) : LEARNER_STRINGS.recovery.body);
  }

  function retryLastRequest() {
    const last = lastRequestArgs.current;
    if (!last) return;
    if (last.kind === 'practice') generatePractice(last.choices);
    else if (last.kind === 'objectives') generateObjectives(last.choices, last.focusQuestion);
    else if (last.kind === 'lesson' && objectiveReview) generateLesson();
  }

  function pickAnotherTopicAfterError() {
    setError('');
    setHasRetryDelay(false);
    setRequestNotice('');
    if (objectiveReview) {
      try {
        clearLessonDraft(window.localStorage);
        setDraftError('');
      } catch (storageFailure) {
        console.error('Could not clear objective draft.', storageFailure);
      }
      setObjectiveReview(null);
      setObjectiveErrors({});
      setSource('curriculum');
      setTopic('');
      setIndicator(null);
      goToSetupStep('topic');
      return;
    }
    if (session) {
      chooseAnotherTopic();
      return;
    }
    setSource('curriculum');
    setTopic('');
    setIndicator(null);
    goToSetupStep('topic');
  }

  function saveSession(next) {
    setSession(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setStorageError('');
    } catch (saveError) {
      console.error('Could not save learner practice.', saveError);
      setStorageError('Your practice is open, but could not be saved on this browser. Keep this page open.');
    }
    if (next.attemptId) {
      try {
        updateQuizAttempt(window.localStorage, next);
        setHistoryError('');
      } catch (historySaveError) {
        console.error('Could not save learner goal history.', historySaveError);
        setHistoryError('Your goal history could not be updated in this browser. Your current practice may still be available while this page stays open.');
      }
    }
  }

  function ensureGoalAttempt(choices, forceNew = false, activity = choices.goal === 'understand' ? 'lesson' : 'practice') {
    const attemptChoices = !forceNew && choices.attemptId ? choices : { ...choices, attemptId: createGoalAttemptId() };
    try {
      saveGoalAttempt(window.localStorage, {
        id: attemptChoices.attemptId,
        goal: attemptChoices.goal,
        subject: attemptChoices.subject,
        topic: attemptChoices.topic,
        level: attemptChoices.level,
        source: attemptChoices.source,
        choices: attemptChoices,
        activity,
        progress: 0,
      });
      setHistoryError('');
    } catch (historySaveError) {
      console.error('Could not save learner goal history.', historySaveError);
      setHistoryError('This goal could not be saved to history in this browser. You can continue while this page stays open.');
    }
    return attemptChoices;
  }

  function clearSession() {
    if (!window.confirm('Clear saved practice and its answers from this browser?')) return false;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      setSession(null);
      setGoal('');
      setSource('curriculum');
      setTopic('');
      setIndicator(null);
      setLevel(readSavedLevel());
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
    const attemptChoices = ensureGoalAttempt(choices, fresh, 'practice');
    const controller = request.begin('practice', { choices: attemptChoices }, {
      onTimeout: () => handleRequestFailure('practice', new Error('Learner practice request timed out after 30s.'), { choices: attemptChoices }),
    });
    if (!controller) return;
    const startedAt = Date.now();
    setError('');
    setErrorKind('calm');
    setHasRetryDelay(false);
    setRequestNotice('');
    setCacheError('');
    const isCustom = attemptChoices.source === 'student';
    const url = `${API_BASE_URL}/ai-coach/question-generator/public/${isCustom ? 'learner-topic' : 'generate'}/`;
    const payload = isCustom
      ? { topic: attemptChoices.topic, class_level: attemptChoices.level, goal: attemptChoices.goal, familiarity: attemptChoices.familiarity, visitor_id: getPublicQuestionVisitorId() }
      : { indicator: attemptChoices.indicatorId, quantity: 5, bloom_levels: [3], difficulty_level: DIFFICULTIES[attemptChoices.familiarity], visitor_id: getPublicQuestionVisitorId(), learner_visuals: true };
    try {
      if (import.meta.env.DEV && !fresh) {
        try {
          const cached = readPracticeQuestions(window.localStorage, attemptChoices);
          if (cached) {
            focusAfterAction.current = '';
            saveSession({ ...attemptChoices, ...cached, answers: [], index: 0 });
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
      await waitMinimumPending(startedAt, controller.signal);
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
      saveSession({ ...attemptChoices, ...questionSet, index: 0 });
      setPracticeReady(true);
      if (import.meta.env.DEV) {
        try {
          const { generationId, questions, requestedCount } = questionSet;
          saveFirstPracticeQuestions(window.localStorage, attemptChoices, { generationId, questions, requestedCount });
        } catch (storageFailure) {
          console.error('Could not save development practice questions.', storageFailure);
          setCacheError('These questions could not be saved for reuse in this browser.');
        }
      }
      setReportStatus('');
      reportToken.current += 1;
      setLessonFocus('');
    } catch (requestError) {
      await waitMinimumPending(startedAt, controller.signal);
      if (!request.isCurrent(controller)) return;
      handleRequestFailure('practice', requestError, { choices: attemptChoices });
    } finally {
      request.finish(controller);
    }
  }

  function goToSetupStep(step, focusTarget = '') {
    setupFocusPending.current = true;
    setupFocusTarget.current = focusTarget;
    subjectScrollPendingRef.current = step === 'subject';
    topicScrollPendingRef.current = step === 'topic';
    if (step === 'class' && focusTarget === 'class') {
      setClassPickerOpen(true);
    }
    setSetupStep(step);
    setError('');
    setTopicError(false);
    setSetupErrors({});
  }

  function chooseClassAndAdvance(nextLevel) {
    persistLevel(nextLevel);
    setClassPickerOpen(false);
    const nextTopics = curriculumItems.filter((item) => item.level === nextLevel);
    const nextSubjects = [...new Set(nextTopics.map((item) => item.subject).filter(Boolean))];
    if (!curriculumLoading && !curriculumError && nextSubjects.length === 1) {
      setSelectedSubject(nextSubjects[0]);
      setSource('curriculum');
      goToSetupStep('topic');
      return;
    }
    setSource('curriculum');
    goToSetupStep('subject');
  }

  function continueTopic() {
    if (!level) {
      goToSetupStep('class', 'class');
      return;
    }
    if (source === 'curriculum' && !indicator) {
      setTopicError(true);
      setTopicFocusAttempt((attempt) => attempt + 1);
      return;
    }
    if (source === 'student') {
      const errors = {};
      if (topic.trim().length < 3) errors.topic = LEARNER_STRINGS.setup.customTopicError;
      if (Object.keys(errors).length) {
        setSetupErrors(errors);
        focusWithScroll(topicInputRef.current);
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
    const resolvedGoal = goal || 'practice';
    const choices = {
      goal: resolvedGoal, source, topic: source === 'student' ? topic.trim() : indicator.description,
      subject: source === 'student' ? 'My topics' : indicator.subject,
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
    const attemptChoices = ensureGoalAttempt(choices, false, 'lesson');
    const controller = request.begin('objectives', { choices: attemptChoices, focusQuestion }, {
      onTimeout: () => handleRequestFailure('objectives', new Error('Learner objectives request timed out after 30s.'), { choices: attemptChoices, focusQuestion }),
    });
    if (!controller) return;
    const startedAt = Date.now();
    setError('');
    setRequestNotice('');
    setErrorKind('calm');
    setHasRetryDelay(false);
    try {
      const response = await fetch(`${API_BASE_URL}/ai-coach/question-generator/public/learner-objectives/`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lessonPayload(attemptChoices, focusQuestion)), signal: controller.signal,
      });
      const data = await readLearnerResponse(response, 'Could not prepare objectives. Please try again.');
      await waitMinimumPending(startedAt, controller.signal);
      if (!request.isCurrent(controller)) return;
      if (!Array.isArray(data.objectives) || data.objectives.length < 1 || data.objectives.length > 5
        || data.objectives.some((item) => typeof item !== 'string' || !item.trim() || item.length > 240)) {
        throw new LearnerRequestError('The objectives were incomplete. Please try again.');
      }
      focusAfterAction.current = 'objectives';
      persistDraft({ choices: attemptChoices, focusQuestion, objectives: data.objectives });
    } catch (requestError) {
      await waitMinimumPending(startedAt, controller.signal);
      if (!request.isCurrent(controller)) return;
      handleRequestFailure('objectives', requestError, { choices: attemptChoices, focusQuestion });
    } finally {
      request.finish(controller);
    }
  }

  async function generateLesson(event) {
    event?.preventDefault();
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
    const controller = request.begin('lesson', { choices, focusQuestion, objectives: [objectives[0]] }, {
      onTimeout: () => handleRequestFailure('lesson', new Error('Learner lesson request timed out after 30s.'), { choices, focusQuestion, objectiveRetry: true }),
    });
    if (!controller) return;
    const startedAt = Date.now();
    setError('');
    setRequestNotice('');
    setErrorKind('calm');
    setHasRetryDelay(false);
    try {
      const entry = await requestObjectiveLesson(choices, focusQuestion, objectives, 0, undefined, controller.signal);
      await waitMinimumPending(startedAt, controller.signal);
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
      await waitMinimumPending(startedAt, controller.signal);
      if (!request.isCurrent(controller)) return;
      if (requestError instanceof LearnerRequestError && requestError.code === 'objective_validation') {
        console.error('Could not prepare learner lesson (objective validation).', requestError);
        objectiveFocusRef.current = 0;
        setObjectiveErrors({ 0: requestError.message });
        return;
      }
      handleRequestFailure('lesson', requestError, { choices, focusQuestion, objectiveRetry: true });
    } finally {
      request.finish(controller);
    }
  }

  function chooseAnotherTopic() {
    if (!clearSession()) return false;
    setGoal(session.goal);
    setSource('curriculum');
    setTopic('');
    setIndicator(null);
    persistLevel(session.level || readSavedLevel());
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
  const retryReady = hasRetryDelay && !cooldown;
  const visibleError = retryReady ? 'You can try again now, or pick another topic.' : error;

  function renderRecoveryNotice() {
    if (!error) return null;
    return (
      <LearnerNotice
        type={errorKind === 'calm' ? 'calm' : retryReady ? 'info' : errorKind}
        title={LEARNER_STRINGS.recovery.title}
        role="status"
        ariaLive="polite"
        focusRef={requestFeedbackRef}
        actions={<>
          <button type="button" className="learner-practice-primary" onClick={pickAnotherTopicAfterError}>
            {LEARNER_STRINGS.recovery.pickAnotherTopic}
          </button>
          <button type="button" className="learner-practice-secondary" disabled={loading || cooldown} onClick={retryLastRequest}>
            {LEARNER_STRINGS.recovery.tryAgain}
          </button>
        </>}
      >
        {visibleError}
      </LearnerNotice>
    );
  }

  function getSetupSpeechText() {
    if (setupStep === 'goal') {
      const goalsText = GOALS.map(([value, label]) => `${label}: ${GOAL_PRESENTATION[value].description}`).join('. ');
      return `${LEARNER_STRINGS.setup.title}. ${LEARNER_STRINGS.setup.subtitle} ${LEARNER_STRINGS.setup.goalLegend} ${goalsText}.`;
    }
    if (setupStep === 'class') {
      return `${LEARNER_STRINGS.setup.classHeading} ${level ? `Your saved class is ${level}.` : LEARNER_STRINGS.setup.classHint}`;
    }
    if (setupStep === 'subject') {
      const subjectsPart = classSubjects.length ? ` ${classSubjects.join('. ')}.` : '';
      return `${LEARNER_STRINGS.setup.subjectHeading}${subjectsPart} Or tap ${LEARNER_STRINGS.setup.cantFindTypeOwn}`;
    }
    if (setupStep === 'topic') {
      const subjectName = selectedSubject && selectedSubject !== 'ALL' ? selectedSubject : 'All subjects';
      const base = `${LEARNER_STRINGS.setup.topicHeading} ${level}. ${subjectName}.`;
      if (source === 'student') {
        return `${base} ${LEARNER_STRINGS.setup.customTopicHelp}`;
      }
      const visibleTitles = visibleClassTopics.map((item) => getKidTopicTitle(item)).filter(Boolean);
      const topicsPart = visibleTitles.length
        ? ` ${visibleTitles.join('. ')}.`
        : '';
      return `${base}${topicsPart} Or tap ${LEARNER_STRINGS.setup.cantFindTypeOwn}`;
    }
    if (setupStep === 'familiarity') {
      return `${LEARNER_STRINGS.setup.familiarityLegend} ${FAMILIARITY.map(([, label]) => label).join('. ')}.`;
    }
    const chosenTopic = source === 'student' ? topic.trim() : formatTopicDescription(indicator?.description || '');
    const chosenLevel = source === 'student' ? level : indicator?.level || '';
    return `${chosenTopic ? LEARNER_STRINGS.setup.readyHeading(chosenTopic) : LEARNER_STRINGS.setup.readyHeadingFallback} Class: ${chosenLevel}. You know: ${FAMILIARITY_SUMMARY[familiarity] || ''}.`;
  }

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

  function setGoalHistoryOpen(open) {
    const next = new URLSearchParams(searchParams);
    if (open) next.set('view', 'goals');
    else next.delete('view');
    setSearchParams(next);
  }

  if (searchParams.get('view') === 'goals') {
    return <LearnerGoalHistory onClose={() => {
      historyReturnRef.current = false;
      setGoalHistoryOpen(false);
    }} onOpen={(record, lessonEntry) => {
      setGoalHistoryOpen(false);
      if (record.activity === 'lesson' && lessonEntry) {
        historyReturnRef.current = true;
        setLessonView({ entry: lessonEntry, saveError: '' });
      } else if (record.session) {
        saveSession(record.session);
        setLessonView(null);
      } else if (record.activity === 'lesson' || record.choices?.goal === 'understand') {
        let draft = null;
        try {
          draft = readLessonDraft(window.localStorage);
        } catch (draftReadError) {
          console.error('Could not read the saved objective draft while reopening a goal.', draftReadError);
        }
        if (draft?.choices?.attemptId === record.id) {
          setObjectiveReview(draft);
          setLessonView(null);
        } else {
          generateObjectives(record.choices);
        }
      } else if (record.choices) {
        generatePractice(record.choices);
      }
    }} />;
  }

  if (searchParams.get('view') === 'lessons') {
    return <LearnerLessons key={location.key} initialLesson={null} initialError="" onStorageWarningChange={setLessonStorageWarning}
      onGoalHistory={() => setGoalHistoryOpen(true)}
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
      focusQuestion={focusQuestion} objective={objectives?.[0]} onGoalHistory={() => {
        focusRequestFeedback.current = true;
        cancel();
        setGoalHistoryOpen(true);
      }} onStop={() => {
        focusRequestFeedback.current = true;
        cancel();
        setRequestNotice('Stopped waiting. You can change your choices or try again.');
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
            <button type="button" className="learner-practice-secondary" onClick={() => setGoalHistoryOpen(true)}>My learning progress <ArrowRight size={18} aria-hidden="true" /></button>
          </header>
          {historyError && <LearnerNotice type="warning" role="alert">{historyError}</LearnerNotice>}
          <LearnerNotice type="info">Your objectives are saved only in this browser. Others using this device may be able to see them.</LearnerNotice>
          {draftError && <LearnerNotice type="warning" role="alert">{draftError}</LearnerNotice>}
          {requestNotice && <LearnerNotice type="info" role="status" focusRef={requestFeedbackRef}>{requestNotice}</LearnerNotice>}
          {savedMessage && !draftError && <LearnerNotice type="success">{savedMessage}</LearnerNotice>}
          <form className="learner-practice-card learner-objectives-form" onSubmit={generateLesson} noValidate>
            {renderRecoveryNotice()}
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
            <button type="submit" className="learner-practice-primary" disabled={loading || cooldown}>Prepare my lesson <ArrowRight size={18} aria-hidden="true" /></button>
            <button type="button" className="learner-practice-secondary" onClick={discardDraft}>Discard objectives and go back</button>
          </form>
        </div><LearnerPath current="objectives" /></div>
      </section>
    );
  }

  if (lessonView) {
    return <LearnerLessons initialLesson={lessonView.entry} initialError={lessonView.saveError} onStorageWarningChange={setLessonStorageWarning}
      onGoalHistory={() => setGoalHistoryOpen(true)}
      onClose={() => {
        setLessonView(null);
        if (historyReturnRef.current) setGoalHistoryOpen(true);
      }}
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
          <span className="learner-hero-eyebrow"><Sparkles size={14} aria-hidden="true" /> {LEARNER_STRINGS.hero.eyebrow}</span>
          <h1 id="learner-practice-title">{LEARNER_STRINGS.hero.titleLine1}<br /><span>{LEARNER_STRINGS.hero.titleLine2}</span></h1>
          <p>{LEARNER_STRINGS.hero.subtitle}</p>
        </div>
        <LearnerHeroArt />
      </div>}
      <div className={`learner-layout${complete ? ' learner-results-layout' : ''}`}><div className="learner-main">
        {storageError && <LearnerNotice type="warning" role="alert">{storageError}</LearnerNotice>}
        {historyError && <LearnerNotice type="warning" role="alert">{historyError}</LearnerNotice>}
        {cacheError && <LearnerNotice type="warning" role="alert">{cacheError}</LearnerNotice>}
        {draftError && <><LearnerNotice type="warning" role="alert">{draftError}</LearnerNotice>
          <button type="button" className="learner-practice-secondary" onClick={discardDraft}>Discard saved objective draft</button></>}
        {requestNotice && <LearnerNotice type="info" role="status" focusRef={requestFeedbackRef}>{requestNotice}</LearnerNotice>}
        {!session && (
          <form className="learner-practice-card" onSubmit={startPractice} noValidate>
            <div className={`learner-card-title learner-setup-heading${setupPosition > 0 ? ' is-compact' : ''}`}>
              {setupPosition === 0 && <span><Compass size={20} aria-hidden="true" /></span>}
              <div>
                <h2>{LEARNER_STRINGS.setup.title}</h2>
                {setupPosition === 0 && <p>{LEARNER_STRINGS.setup.subtitle}</p>}
              </div>
              <LearnerPathDrawer
                stepPosition={setupPosition}
                totalSteps={SETUP_STEPS.length}
                compact={setupPosition > 0}
              />
            </div>
            <div className="learner-setup-toolbar">
              <button type="button" className="learner-practice-secondary" onClick={() => setGoalHistoryOpen(true)}>My learning progress <ArrowRight size={18} aria-hidden="true" /></button>
              {setupPosition > 0 && <button type="button" className="learner-back-link learner-setup-back"
                aria-label={`Back to ${SETUP_LABELS[SETUP_STEPS[setupPosition - 1]].toLowerCase()}`}
                onClick={() => goToSetupStep(SETUP_STEPS[setupPosition - 1])}>
                <ArrowLeft size={18} aria-hidden="true" /> {LEARNER_STRINGS.setup.back}
              </button>}
              {speech.supported && setupStep !== 'topic' && (
                <>
                  <button
                    type="button"
                    className="learner-read-aloud-btn"
                    aria-pressed={speech.speaking}
                    onClick={() => (speech.speaking ? speech.stop() : speech.speak(getSetupSpeechText()))}
                  >
                    {speech.speaking ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                    {speech.speaking ? LEARNER_STRINGS.setup.stopReading : LEARNER_STRINGS.setup.readItToMe}
                  </button>
                  <span className="learner-sr-only" aria-live="polite">
                    {speech.speaking ? 'Reading aloud' : ''}
                  </span>
                </>
              )}
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <SetupPanel key={setupStep} step={setupStep} reduceMotion={reduceMotion} onEntered={(element) => {
                if (setupFocusPending.current) {
                  setupFocusPending.current = false;
                  const target = setupFocusTarget.current;
                  setupFocusTarget.current = '';
                  if (setupStep === 'class') {
                    const input = target === 'class'
                      ? levelGroupRef.current?.querySelector('button[aria-pressed="true"], button')
                      : null;
                    scrollComponentIntoView(levelGroupRef.current || element, {
                      focusElement: input || levelGroupRef.current || element,
                    });
                    return;
                  }
                  if (setupStep === 'subject') {
                    if (!curriculumLoading) subjectScrollPendingRef.current = false;
                    scrollComponentIntoView(subjectStepRef.current || element);
                    return;
                  }
                  if (setupStep === 'topic') {
                    if (!curriculumLoading || source === 'student') topicScrollPendingRef.current = false;
                    const topicContainer = source === 'student'
                      ? (topicCustomRef.current || topicStepRef.current || element)
                      : (topicStepRef.current || topicListRef.current || element);
                    const topicFocus = target === 'topic'
                      ? (source === 'student' ? topicInputRef.current : topicListRef.current?.querySelector('button, input'))
                      : topicContainer;
                    scrollComponentIntoView(topicContainer, {
                      focusElement: topicFocus || topicContainer,
                    });
                    return;
                  }
                  scrollComponentIntoView(element);
                }
              }}>
                {setupStep === 'goal' && <fieldset>
                  <legend>{LEARNER_STRINGS.setup.goalLegend}</legend>
                  <div className="learner-goal-options">
                    {GOALS.map(([value, label]) => {
                      const { Icon, description } = GOAL_PRESENTATION[value];
                      return <button type="button" key={value} aria-pressed={goal === value}
                        onClick={() => { setGoal(value); goToSetupStep('class'); }}>
                        <span className="learner-goal-icon" aria-hidden="true"><Icon size={24} /></span>
                        <span className="learner-goal-copy"><strong>{label}</strong><small>{description}</small></span>
                      </button>;
                    })}
                  </div>
                </fieldset>}

                {setupStep === 'class' && <fieldset className="learner-level-fieldset" ref={levelGroupRef} tabIndex={-1}>
                  <legend>{LEARNER_STRINGS.setup.classHeading}</legend>
                  {level && !classPickerOpen ? (
                    <div className="learner-saved-class-step">
                      <div className="learner-class-summary">
                        <span>
                          {LEARNER_STRINGS.setup.classSelectedSummary(
                            LEVEL_OPTIONS.find((item) => item.value === level)?.shortLabel || level,
                          )}
                        </span>
                        <button
                          type="button"
                          className="learner-class-change-btn"
                          onClick={() => {
                            setClassPickerOpen(true);
                            window.requestAnimationFrame(() => scrollComponentIntoView(levelGroupRef.current));
                          }}
                        >
                          {LEARNER_STRINGS.setup.changeClass}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="learner-practice-primary learner-setup-full-btn"
                        onClick={() => chooseClassAndAdvance(level)}
                      >
                        {LEARNER_STRINGS.setup.continueWithClass(
                          LEVEL_OPTIONS.find((item) => item.value === level)?.shortLabel || level,
                        )} <ArrowRight size={18} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="learner-helper-text">{LEARNER_STRINGS.setup.classHint}</p>
                      <div className="learner-level-chips" role="group" aria-label={LEARNER_STRINGS.setup.classLabel}>
                        {LEVEL_OPTIONS.map((item) => {
                          const selected = level === item.value;
                          return (
                            <button
                              type="button"
                              key={item.value}
                              className="learner-level-chip"
                              aria-pressed={selected}
                              aria-label={item.value}
                              onClick={() => chooseClassAndAdvance(item.value)}
                            >
                              {selected && <Check size={16} aria-hidden="true" />}
                              <span>{item.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {setupErrors.level && <LearnerNotice id="learner-level-error" type="calm" title="" role="status">{setupErrors.level}</LearnerNotice>}
                </fieldset>}

                {setupStep === 'subject' && <div className="learner-subject-step" ref={subjectStepRef} tabIndex={-1}>
                  <h3>{LEARNER_STRINGS.setup.subjectHeading}</h3>
                  {curriculumLoading ? (
                    <p className="learner-helper-text" role="status">{LEARNER_STRINGS.setup.curriculumLoading}</p>
                  ) : curriculumError ? (
                    <LearnerNotice type="calm" title="" role="status">{LEARNER_STRINGS.setup.curriculumUnavailable}</LearnerNotice>
                  ) : classTopics.length === 0 ? (
                    <p className="learner-helper-text">{LEARNER_STRINGS.setup.curriculumEmptyForClass(level)}</p>
                  ) : (
                    <div className="learner-subject-section">
                      <div className="learner-subject-grid" role="group" aria-label={LEARNER_STRINGS.setup.subjectHeading}>
                        {classSubjects.map((subject) => {
                          const { fullLabel, shortLabel, emoji } = getSubjectMeta(subject);
                          const isSelected = selectedSubject === subject;
                          return (
                            <button
                              type="button"
                              key={subject}
                              className="learner-subject-tile"
                              aria-pressed={isSelected}
                              aria-label={fullLabel}
                              onClick={() => {
                                setSource('curriculum');
                                setSelectedSubject(subject);
                                setTopicFilter('');
                                setVisibleTopicLimit(INITIAL_TOPIC_LIMIT);
                                setExpandedTopicIds({});
                                goToSetupStep('topic');
                              }}
                            >
                              <span className="learner-subject-emoji" aria-hidden="true">{emoji}</span>
                              <span className="learner-subject-name">{shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="learner-subject-all-btn"
                        aria-pressed={selectedSubject === 'ALL'}
                        onClick={() => {
                          setSource('curriculum');
                          setSelectedSubject('ALL');
                          setTopicFilter('');
                          setVisibleTopicLimit(INITIAL_TOPIC_LIMIT);
                          setExpandedTopicIds({});
                          goToSetupStep('topic');
                        }}
                      >
                        {LEARNER_STRINGS.setup.subjectAll}
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    className="learner-practice-secondary learner-type-own-btn"
                    onClick={() => {
                      setSource('student');
                      setTopicError(false);
                      goToSetupStep('topic', 'topic');
                    }}
                  >
                    {LEARNER_STRINGS.setup.cantFindTypeOwn}
                  </button>
                </div>}

                {setupStep === 'topic' && <div className="learner-topic-step" ref={topicStepRef} tabIndex={-1}>
                  <div className="learner-topic-step-header">
                    <div>
                      <h3>{LEARNER_STRINGS.setup.topicHeading}</h3>
                      {level && (
                        <p className="learner-helper-text">
                          {LEVEL_OPTIONS.find((item) => item.value === level)?.shortLabel || level}
                          {source === 'curriculum' && selectedSubject && selectedSubject !== 'ALL'
                            ? ` · ${getSubjectMeta(selectedSubject).shortLabel}`
                            : ''}
                        </p>
                      )}
                    </div>
                    {speech.supported && (
                      <>
                        <button
                          type="button"
                          className="learner-read-aloud-btn learner-topic-read-btn"
                          aria-pressed={speech.speaking}
                          onClick={() => (speech.speaking ? speech.stop() : speech.speak(getSetupSpeechText()))}
                        >
                          {speech.speaking ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                          {speech.speaking ? LEARNER_STRINGS.setup.stopReading : LEARNER_STRINGS.setup.readItToMe}
                        </button>
                        <span className="learner-sr-only" aria-live="polite">
                          {speech.speaking ? 'Reading aloud' : ''}
                        </span>
                      </>
                    )}
                  </div>

                  {source === 'curriculum' ? (
                    <div className="learner-curriculum-field" ref={topicListRef}>
                      {!level ? (
                        <p className="learner-helper-text">{LEARNER_STRINGS.setup.classHint}</p>
                      ) : curriculumLoading ? (
                        <p className="learner-helper-text" role="status">{LEARNER_STRINGS.setup.curriculumLoading}</p>
                      ) : curriculumError ? (
                        <LearnerNotice type="calm" title="" role="status">{LEARNER_STRINGS.setup.curriculumUnavailable}</LearnerNotice>
                      ) : classTopics.length === 0 ? (
                        <p className="learner-helper-text">{LEARNER_STRINGS.setup.curriculumEmptyForClass(level)}</p>
                      ) : (
                        <>
                          <div className="learner-topic-filter-box">
                            <Search size={18} aria-hidden="true" />
                            <input
                              id="learner-curriculum-filter"
                              type="search"
                              value={topicFilter}
                              aria-label={LEARNER_STRINGS.setup.topicFilterLabel}
                              placeholder={LEARNER_STRINGS.setup.topicFilterPlaceholder}
                              onFocus={(event) => handleFieldFocus(event.target)}
                              onChange={(event) => {
                                setTopicFilter(event.target.value);
                                setVisibleTopicLimit(INITIAL_TOPIC_LIMIT);
                              }}
                            />
                            {topicFilter && (
                              <button type="button" className="learner-filter-clear" aria-label="Clear filter" onClick={() => setTopicFilter('')}>
                                <X size={18} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          {showTopicList && (
                            <div className="learner-topic-list-region" aria-live="polite">
                              {filteredClassTopics.length === 0 ? (
                                <p className="learner-helper-text">{LEARNER_STRINGS.setup.curriculumEmptySearch}</p>
                              ) : (
                                <>
                                  <div className="learner-topic-cards">
                                    {visibleClassTopics.map((item) => {
                                      const fullTitle = getKidTopicTitle(item);
                                      const subjectShort = getSubjectMeta(item.subject).shortLabel;
                                      const extraParts = [item.strand, item.sub_strand].filter(Boolean);
                                      const hasMore = extraParts.length > 0;
                                      const isExpanded = Boolean(expandedTopicIds[item.id]);
                                      return (
                                        <div key={item.id} className="learner-topic-row">
                                          <button
                                            type="button"
                                            className="learner-topic-card"
                                            aria-pressed={indicator?.id === item.id}
                                            onClick={() => {
                                              setSource('curriculum');
                                              setIndicator(item);
                                              setTopic(item.description);
                                              setError('');
                                              setTopicError(false);
                                              goToSetupStep('familiarity');
                                            }}
                                          >
                                            <span className="learner-topic-card-copy">
                                              <span className="learner-topic-subject">{subjectShort}</span>
                                              <strong className="learner-topic-title">{fullTitle}</strong>
                                            </span>
                                            <ArrowRight size={18} aria-hidden="true" />
                                          </button>
                                          {hasMore && (
                                            <div className="learner-topic-more-wrap">
                                              <button
                                                type="button"
                                                className="learner-topic-more-btn"
                                                aria-expanded={isExpanded}
                                                onClick={() => setExpandedTopicIds((current) => ({
                                                  ...current,
                                                  [item.id]: !current[item.id],
                                                }))}
                                              >
                                                {isExpanded ? LEARNER_STRINGS.setup.topicLessDetails : LEARNER_STRINGS.setup.topicMoreDetails}
                                              </button>
                                              {isExpanded && (
                                                <p className="learner-topic-full-desc">{extraParts.join(' · ')}</p>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  {filteredClassTopics.length > visibleTopicLimit && (
                                    <button
                                      type="button"
                                      className="learner-practice-secondary learner-see-more-btn"
                                      onClick={() => setVisibleTopicLimit((count) => count + INITIAL_TOPIC_LIMIT)}
                                    >
                                      {LEARNER_STRINGS.setup.showMoreTopics}
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </>
                      )}
                      {topicError && <LearnerNotice id="learner-curriculum-error" type="calm" title="" role="status">{LEARNER_STRINGS.setup.selectTopicError}</LearnerNotice>}
                      {indicator && <p className="learner-practice-selection">{LEARNER_STRINGS.setup.selectedTopicPrefix} {getKidTopicTitle(indicator)} ({indicator.level})</p>}
                      <button
                        type="button"
                        className="learner-practice-secondary learner-type-own-btn"
                        onClick={() => {
                          setSource('student');
                          setTopicError(false);
                          window.requestAnimationFrame(() => {
                            scrollComponentIntoView(topicCustomRef.current || topicInputRef.current, {
                              focusElement: topicInputRef.current,
                            });
                          });
                        }}
                      >
                        {LEARNER_STRINGS.setup.cantFindTypeOwn}
                      </button>
                    </div>
                  ) : (
                    <div className="learner-custom-topic" ref={topicCustomRef} tabIndex={-1}>
                      <button
                        type="button"
                        className="learner-practice-secondary learner-type-own-btn"
                        onClick={() => {
                          setSource('curriculum');
                          setSetupErrors({});
                          window.requestAnimationFrame(() => {
                            scrollComponentIntoView(topicStepRef.current || topicListRef.current);
                          });
                        }}
                      >
                        <ArrowLeft size={18} aria-hidden="true" /> {LEARNER_STRINGS.setup.backToClassTopics}
                      </button>
                      <label htmlFor="learner-topic">{LEARNER_STRINGS.setup.customTopicLabel}</label>
                      <input
                        id="learner-topic"
                        ref={topicInputRef}
                        value={topic}
                        maxLength={120}
                        placeholder={LEARNER_STRINGS.setup.customTopicPlaceholder}
                        required
                        aria-invalid={Boolean(setupErrors.topic)}
                        aria-describedby={`learner-topic-help${setupErrors.topic ? ' learner-topic-error' : ''}`}
                        onFocus={(event) => handleFieldFocus(event.target)}
                        onChange={(event) => {
                          setTopic(event.target.value);
                          setSetupErrors((current) => ({ ...current, topic: '' }));
                        }}
                      />
                      <small id="learner-topic-help">{LEARNER_STRINGS.setup.customTopicHelp}</small>
                      {setupErrors.topic && <LearnerNotice id="learner-topic-error" type="calm" title="" role="status">{setupErrors.topic}</LearnerNotice>}

                      {topicSuggestions.didYouMean && (
                        <div className="learner-did-you-mean" role="status" aria-live="polite">
                          <span>{LEARNER_STRINGS.setup.didYouMean}</span>
                          <button
                            type="button"
                            className="learner-suggestion-chip is-primary"
                            onClick={() => {
                              const match = topicSuggestions.didYouMean;
                              if (match.indicator) {
                                setSource('curriculum');
                                setIndicator(match.indicator);
                                if (match.indicator.level) persistLevel(match.indicator.level);
                                setTopic(match.label);
                              } else {
                                setTopic(match.label);
                              }
                              setSetupErrors((current) => ({ ...current, topic: '' }));
                            }}
                          >
                            {topicSuggestions.didYouMean.label}
                          </button>
                        </div>
                      )}

                      {topicSuggestions.suggestions.length > 0 && (
                        <div className="learner-suggestions-wrap">
                          <span className="learner-helper-text">{LEARNER_STRINGS.setup.suggestionsLabel}</span>
                          <div className="learner-suggestion-chips">
                            {topicSuggestions.suggestions.map((item) => (
                              <button
                                type="button"
                                key={item.label}
                                className="learner-suggestion-chip"
                                onClick={() => {
                                  if (item.indicator) {
                                    setSource('curriculum');
                                    setIndicator(item.indicator);
                                    if (item.indicator.level) persistLevel(item.indicator.level);
                                    setTopic(item.label);
                                    goToSetupStep('familiarity');
                                  } else {
                                    setTopic(item.label);
                                  }
                                  setSetupErrors((current) => ({ ...current, topic: '' }));
                                }}
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        className="learner-syllabus-link"
                        aria-expanded={showSyllabusNote}
                        onClick={() => setShowSyllabusNote((open) => !open)}
                      >
                        {LEARNER_STRINGS.setup.syllabusLink}
                      </button>
                      {showSyllabusNote && (
                        <p className="learner-syllabus-note">{LEARNER_STRINGS.setup.syllabusNote}</p>
                      )}

                      <details className="learner-privacy-disclosure">
                        <summary>{LEARNER_STRINGS.setup.privacyDisclosureSummary} <ChevronDown size={18} aria-hidden="true" /></summary>
                        <p>{LEARNER_STRINGS.setup.privacyDisclosureBody}</p>
                      </details>

                      <button type="button" className="learner-practice-primary" onClick={continueTopic}>
                        {LEARNER_STRINGS.setup.continueButton} <ArrowRight size={18} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  {source === 'curriculum' && indicator && (
                    <button type="button" className="learner-practice-primary" onClick={continueTopic}>
                      {LEARNER_STRINGS.setup.continueButton} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                  )}
                </div>}
                {setupStep === 'familiarity' && <fieldset>
                  <legend>{LEARNER_STRINGS.setup.familiarityLegend}</legend>
                  <div className="learner-setup-choices">
                    {FAMILIARITY.map(([value, label]) => <button type="button" key={value} aria-pressed={familiarity === value}
                      onClick={() => { setFamiliarity(value); goToSetupStep('ready'); }}>
                      <span className="learner-choice-with-emoji">
                        <span className="learner-choice-emoji" aria-hidden="true">{FAMILIARITY_EMOJIS[value]}</span>
                        <span>{label}</span>
                      </span>
                      <ArrowRight size={18} aria-hidden="true" />
                    </button>)}
                  </div>
                </fieldset>}
                {setupStep === 'ready' && <>
                  <h3 className="learner-ready-heading">
                    {(source === 'student' ? topic.trim() : indicator?.description)
                      ? LEARNER_STRINGS.setup.readyHeading(source === 'student' ? topic.trim() : formatTopicDescription(indicator.description))
                      : LEARNER_STRINGS.setup.readyHeadingFallback}
                  </h3>
                  <dl className="learner-ready-summary">
                    <div className="learner-ready-row--topic"><dt>{LEARNER_STRINGS.setup.summaryTopic}</dt><dd><span>{source === 'student' ? topic.trim() : formatTopicDescription(indicator?.description)}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit topic"
                        onClick={() => goToSetupStep('topic', 'topic')}><PencilLine size={16} aria-hidden="true" /> {LEARNER_STRINGS.setup.editButton}</button></dd></div>
                    <div><dt>{LEARNER_STRINGS.setup.summaryClass}</dt><dd><span>{source === 'student' ? level : indicator?.level}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit class"
                        onClick={() => goToSetupStep('class', 'class')}><PencilLine size={16} aria-hidden="true" /> {LEARNER_STRINGS.setup.editButton}</button></dd></div>
                    <div><dt>{LEARNER_STRINGS.setup.summaryKnow}</dt><dd><span>{FAMILIARITY_SUMMARY[familiarity]}</span>
                      <button type="button" className="learner-ready-edit" aria-label="Edit how familiar you are"
                        onClick={() => goToSetupStep('familiarity')}><PencilLine size={16} aria-hidden="true" /> {LEARNER_STRINGS.setup.editButton}</button></dd></div>
                  </dl>
                  {renderRecoveryNotice()}
                  {(goal || 'practice') === 'understand' && <div className="learner-ready-action">
                    <button className="learner-practice-primary" type="submit" value="lesson" disabled={loading || cooldown} aria-describedby="learner-ready-lesson-help">
                      {loading ? LEARNER_STRINGS.preparing.titles.lesson : LEARNER_STRINGS.setup.startLesson} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <p id="learner-ready-lesson-help">{LEARNER_STRINGS.setup.startLessonHelp}</p>
                  </div>}
                  {(goal || 'practice') !== 'understand' && <div className="learner-ready-action">
                    <button className="learner-practice-primary" type="submit" value="practice" disabled={loading || cooldown} aria-describedby="learner-ready-practice-help">
                      {loading ? LEARNER_STRINGS.preparing.titles.practice : LEARNER_STRINGS.setup.startPractice} <ArrowRight size={18} aria-hidden="true" />
                    </button>
                    <p id="learner-ready-practice-help">{LEARNER_STRINGS.setup.startPracticeHelp}</p>
                  </div>}
                  <details className="learner-privacy-disclosure">
                    <summary>{LEARNER_STRINGS.setup.privacyDisclosureSummary} <ChevronDown size={18} aria-hidden="true" /></summary>
                    <p>{LEARNER_STRINGS.setup.privacyDisclosureBody}</p>
                    {source === 'student' && <p>{LEARNER_STRINGS.setup.syllabusNote}</p>}
                  </details>
                </>}
              </SetupPanel>
            </AnimatePresence>
            {setupStep === 'goal' && (
              <button
                type="button"
                className="learner-practice-secondary learner-setup-full-btn"
                onClick={() => {
                  setSource('curriculum');
                  goToSetupStep('class');
                }}
              >
                {LEARNER_STRINGS.setup.seeTopicsForMyClass} <ArrowRight size={18} aria-hidden="true" />
              </button>
            )}
          </form>
        )}

        {question && (
          <div className="learner-practice-card learner-question-card">
            {practiceReady && <PracticeReadyDialog onClose={() => {
              setPracticeReady(false);
              focusWithScroll(questionHeadingRef.current);
            }} />}
            <div className="learner-question-topbar">
              <h1 id="learner-practice-title" className="learner-topic-badge">{session.topic} · {session.level}</h1>
              <button type="button" className="learner-practice-secondary learner-question-history-link" onClick={() => setGoalHistoryOpen(true)}>My learning progress <ArrowRight size={17} aria-hidden="true" /></button>
              {speech.supported && (
                <button
                  type="button"
                  className="learner-read-aloud-btn"
                  aria-pressed={speech.speaking}
                  onClick={() => {
                    if (speech.speaking) speech.stop();
                    else {
                      const opts = Object.entries(question.options).map(([k, v]) => `${k}: ${v}`).join('. ');
                      speech.speak(`${question.question_text}. ${opts}`);
                    }
                  }}
                >
                  {speech.speaking ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                  {speech.speaking ? LEARNER_STRINGS.setup.stopReading : LEARNER_STRINGS.setup.readItToMe}
                </button>
              )}
            </div>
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
            {renderRecoveryNotice()}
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
                goal: session.goal, source: session.source, topic: session.topic, subject: session.subject, level: session.level,
                familiarity: session.familiarity, indicatorId: session.indicatorId,
              }, lessonFocus === '' ? '' : session.questions[Number(lessonFocus)].question_text)}>
                {loading ? 'Preparing...' : 'Start a guided lesson'} <ArrowRight size={18} aria-hidden="true" />
              </button>
              {lessonFocus !== '' && <small>Question {Number(lessonFocus) + 1} is selected for your lesson and will be sent to the AI provider with your topic. <button className="learner-link-button" type="button" onClick={() => setLessonFocus('')}>Clear focus</button></small>}
            </>}
            <p className="learner-results-recommendation">{results.recommendation}</p>
            <small className="learner-results-disclaimer">AI answers can make mistakes. Ask your teacher if something doesn’t seem right.</small>
            {(session.source === 'student' || session.indicatorId != null) ? (
              <button className="learner-practice-secondary learner-results-more" type="button" disabled={loading || cooldown} onClick={() => generatePractice({
                goal: session.goal, source: session.source, topic: session.topic, subject: session.subject, level: session.level,
                familiarity: session.familiarity, indicatorId: session.indicatorId, attemptId: session.attemptId,
              }, { fresh: true })}>
                {loading ? 'Preparing...' : 'Practise more'}
              </button>
            ) : (
              <button className="learner-practice-secondary learner-results-more" type="button" onClick={() => {
                const attemptChoices = ensureGoalAttempt(session, true);
                saveSession({ ...session, ...attemptChoices, answers: [], index: 0 });
              }}>
                Practise again
              </button>
            )}
            <button type="button" className="learner-practice-secondary learner-results-more" onClick={() => setGoalHistoryOpen(true)}>My learning progress <ArrowRight size={18} aria-hidden="true" /></button>
            <button className="learner-link-button learner-results-another-topic" type="button" disabled={loading} onClick={chooseAnotherTopic}>Choose another topic</button>
          </div>
        )}


        {!session && storageError && <button className="learner-practice-secondary" type="button" onClick={clearSession}>Clear saved practice</button>}
      </div><div className={`learner-aside${complete ? ' learner-results-aside' : ''}`}>
          {session ? <LearnerPath current={complete ? 'review' : 'practice'} /> : <div className="learner-setup-desktop-path"><LearnerPath current="topic" /></div>}
          {session && <div className="learner-library-card">
            <div className="learner-library-header">
              <span><BookOpen size={20} aria-hidden="true" /></span>
              <div>
                <strong>{LEARNER_STRINGS.library.title}</strong>
                <small>{LEARNER_STRINGS.library.subtitle}</small>
              </div>
            </div>
            <button type="button" className="learner-practice-secondary" disabled={loading} onClick={() => setLessonView({ entry: null, saveError: '' })}>
              {LEARNER_STRINGS.library.openButton} <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>}
        </div></div>
    </section>
  );
}
