import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  FileText,
  List,
  LoaderCircle,
  MessageCircle,
  PanelRightOpen,
  Printer,
  RefreshCw,
  Rows3,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { generateStudyNotesQuiz, refineStudyNotes } from '../../../../api/public/lessons';
import useLearnerSpeech from '../../useLearnerSpeech';
import {
  adaptStudyNotes,
  buildBoardCopyData,
  buildLessonTimeline,
  buildWhatsAppText,
  isFinalizeIntent,
} from '../studyNotesAdapter';
import NoteText from './NoteText';
import NotesOutlineRail from './NotesOutlineRail';
import NotesStudioPanel from './NotesStudioPanel';
import NotesRefineBar from './NotesRefineBar';
import ConceptSectionCard from './blocks/ConceptSectionCard';
import WorkedExampleCard from './blocks/WorkedExampleCard';
import MisconceptionCompare from './blocks/MisconceptionCompare';
import ComparisonTableCard from './blocks/ComparisonTableCard';
import KeyTermsDeck from './blocks/KeyTermsDeck';
import SelfCheckCard from './blocks/SelfCheckCard';
import '../LearnerNotesStudio.css';

const LESSON_DURATIONS = [30, 40, 60];
const ACTION_REFINE_PRESETS = [
  {
    id: 'shorten',
    label: 'Shorten',
    instruction: 'Shorten these notes so pupils can copy them cleanly from the chalkboard in 15 minutes while keeping every core NaCCA concept.',
  },
  {
    id: 'simpler',
    label: 'Simpler',
    instruction: 'Rewrite these notes in simpler, clearer English appropriate for struggling readers at this grade level.',
  },
  {
    id: 'example',
    label: 'Ghanaian example',
    instruction: 'Add relatable everyday Ghanaian examples to make the explanations easier for learners to picture.',
  },
  {
    id: 'detailed',
    label: 'More detailed',
    instruction: 'Expand the core explanations with clearer step-by-step detail.',
  },
];

let turnCounter = 0;
function makeTurnId(prefix) {
  turnCounter += 1;
  return `${prefix}-${Date.now()}-${turnCounter}`;
}

export default function NotesStudyReader({
  planData,
  onBack,
  backLabel,
  onOpenCopilot,
  actionDockContent,
  actionPortalTarget = null,
  renderPrintSheet,
}) {
  const readerRef = useRef(null);
  const assistantNotesRef = useRef(null);
  const chatEndRef = useRef(null);
  const [viewMode, setViewMode] = useState('study'); // 'study' | 'board' | 'print'
  const [actionsOpen, setActionsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [lessonMinutes, setLessonMinutes] = useState(40);
  const [scanMode, setScanMode] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [copiedKey, setCopiedKey] = useState(''); // '' | 'plain' | 'board' | 'whatsapp'
  const [speakingKey, setSpeakingKey] = useState('');
  const [revealedMap, setRevealedMap] = useState({});
  const [statusMap, setStatusMap] = useState({});
  const [mobileDrawer, setMobileDrawer] = useState(null); // null | 'outline' | 'studio'
  const [isLearnShell] = useState(
    () => typeof document !== 'undefined' && Boolean(document.querySelector('.learn-app-root')),
  );

  // Version history & ChatGPT-style conversation stream
  const [versions, setVersions] = useState(() => [planData]);
  const [activeVersionIndex, setActiveVersionIndex] = useState(0);
  const [chatTurns, setChatTurns] = useState([]);
  const [isRefiningFull, setIsRefiningFull] = useState(false);
  const [refiningSectionIndex, setRefiningSectionIndex] = useState(null);
  const [refineError, setRefineError] = useState('');

  // Post-finalization quiz state
  const [isFinalized, setIsFinalized] = useState(false);
  const [quizCount, setQuizCount] = useState(5);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [quizError, setQuizError] = useState('');

  useEffect(() => {
    setVersions([planData]);
    setActiveVersionIndex(0);
    setChatTurns([]);
    setRefineError('');
    setIsFinalized(false);
    setQuizError('');
  }, [planData]);

  const activePlanData = versions[activeVersionIndex] || planData;
  const speech = useLearnerSpeech();

  const adapted = useMemo(() => adaptStudyNotes(activePlanData), [activePlanData]);
  const { meta, outline, sections, keyWords, examples, activity, summary, reviewQuestions } = adapted;
  const timeline = useMemo(
    () => buildLessonTimeline(outline, lessonMinutes),
    [outline, lessonMinutes],
  );
  const timeById = useMemo(() => {
    const map = new Map();
    timeline.forEach((item) => map.set(item.id, item.timeRange));
    return map;
  }, [timeline]);
  const boardCopy = useMemo(() => buildBoardCopyData(adapted), [adapted]);

  const resolvedActiveSectionId = activeSectionId || outline[0]?.id || '';
  const activeSpeakingKey = speech.speaking ? speakingKey : '';
  const isBusy = isRefiningFull || refiningSectionIndex !== null || isGeneratingQuiz;

  const userPromptText = useMemo(() => {
    const levelSubject = [meta.level, meta.subject].filter(Boolean).join(' · ');
    const topicPart = adapted.topic || meta.subStrandName || '';
    const codePart = meta.indicatorCode ? ` (${meta.indicatorCode})` : '';
    if (levelSubject && topicPart) return `Prepare study notes for ${levelSubject} — ${topicPart}${codePart}`;
    if (levelSubject) return `Prepare study notes for ${levelSubject}${codePart}`;
    if (topicPart) return `Prepare study notes on ${topicPart}${codePart}`;
    return 'Prepare NaCCA-aligned study notes for this indicator.';
  }, [meta.level, meta.subject, meta.subStrandName, meta.indicatorCode, adapted.topic]);

  const latestQuizTurnId = useMemo(() => {
    for (let i = chatTurns.length - 1; i >= 0; i -= 1) {
      if (chatTurns[i].kind === 'quiz') return chatTurns[i].id;
    }
    return null;
  }, [chatTurns]);

  // Stop speech when leaving study view
  useEffect(() => {
    if (viewMode !== 'study') speech.stop();
  }, [viewMode, speech]);

  // Auto-scroll smoothly when new follow-up chat turns or typing indicator appear
  useEffect(() => {
    if (viewMode !== 'study' || (chatTurns.length === 0 && !isBusy)) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    chatEndRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
  }, [chatTurns.length, isBusy, viewMode]);

  // Scroll-spy for outline rail
  useEffect(() => {
    if (viewMode !== 'study' || !outline.length || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }

    const elements = outline
      .map((item) => document.getElementById(item.id))
      .filter(Boolean);
    if (!elements.length) return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: '-96px 0px -55% 0px', threshold: [0.05, 0.25] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [viewMode, outline]);

  // Reading progress bar (supports both full-page scroll and SavedPlanViewerDialog scroll)
  useEffect(() => {
    if (viewMode !== 'study') return undefined;
    const scrollContainer = readerRef.current?.closest('.saved-plan-viewer-content') || null;
    const onScroll = () => {
      if (scrollContainer) {
        const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
        setScrollProgress(maxScroll <= 0 ? 1 : Math.min(1, Math.max(0, scrollContainer.scrollTop / maxScroll)));
        return;
      }
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setScrollProgress(1);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / docHeight)));
    };
    onScroll();
    const target = scrollContainer || window;
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [viewMode]);

  const scrollToId = useCallback((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    setActiveSectionId(id);
    setMobileDrawer(null);
  }, []);

  const scrollToNotesTop = useCallback(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    assistantNotesRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, []);

  const handleJumpToQuestion = useCallback((questionId) => {
    const el = document.getElementById(`selfcheck-${questionId}`);
    if (el) {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      setMobileDrawer(null);
    } else {
      scrollToId('self-check');
    }
  }, [scrollToId]);

  const copyWithFeedback = useCallback(async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? '' : current)), 2200);
    } catch (error) {
      console.error('Failed to copy study notes:', error);
    }
  }, []);

  const handleCopyPlain = useCallback(
    () => copyWithFeedback('plain', adapted.buildPlainText()),
    [adapted, copyWithFeedback],
  );
  const handleCopyBoard = useCallback(
    () => copyWithFeedback('board', boardCopy.plainText),
    [boardCopy, copyWithFeedback],
  );
  const handleCopyWhatsApp = useCallback(
    () => copyWithFeedback('whatsapp', buildWhatsAppText(adapted)),
    [adapted, copyWithFeedback],
  );
  const handleCopySection = useCallback(
    (text) => {
      navigator.clipboard?.writeText(text).catch((err) => {
        console.error('Failed to copy section:', err);
      });
    },
    [],
  );

  const handleToggleSpeak = useCallback((key, text) => {
    if (speech.speaking && speakingKey === key) {
      speech.stop();
      setSpeakingKey('');
      return;
    }
    setSpeakingKey(key);
    speech.speak(text);
  }, [speech, speakingKey]);

  const handleToggleReveal = useCallback((questionId) => {
    setRevealedMap((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }, []);

  const handleRevealAll = useCallback(() => {
    const next = {};
    reviewQuestions.forEach((q) => {
      if (q.answer) next[q.id] = true;
    });
    setRevealedMap(next);
  }, [reviewQuestions]);

  const handleHideAll = useCallback(() => {
    setRevealedMap({});
  }, []);

  const handleSetStatus = useCallback((questionId, status) => {
    setStatusMap((prev) => ({ ...prev, [questionId]: status }));
  }, []);

  // Build normalized study_notes snapshot to send to the refine endpoint
  const buildCurrentStudyNotesSnapshot = useCallback(() => ({
    topic: adapted.topic,
    introduction: adapted.introduction,
    sections: sections.map((sec) => ({
      heading: sec.heading,
      points: Array.isArray(sec.rawPoints)
        ? sec.rawPoints
        : (sec.points || []).map((p) => (typeof p === 'string' ? p : p?.text || '')),
    })),
    key_words: keyWords.map((kw) => ({
      term: kw.term,
      meaning: kw.meaning,
      ...(kw.l1 ? { l1: kw.l1 } : {}),
    })),
    examples: examples.map((ex) => ex.raw),
    activity,
    summary,
    review_questions: reviewQuestions.map((rq) => (
      rq.answer ? `${rq.question} (Answer: ${rq.answer})` : rq.question
    )),
  }), [adapted.topic, adapted.introduction, sections, keyWords, examples, activity, summary, reviewQuestions]);

  const pushNextVersion = useCallback((nextPlanData) => {
    const nextIndex = activeVersionIndex + 1;
    setVersions((prev) => {
      const base = prev.slice(0, activeVersionIndex + 1);
      return [...base, nextPlanData];
    });
    setActiveVersionIndex(nextIndex);
    setRefineError('');
    return nextIndex;
  }, [activeVersionIndex]);

  const appendTurns = useCallback((...newTurns) => {
    setChatTurns((prev) => [...prev, ...newTurns.filter(Boolean)]);
  }, []);

  const handleFinalizeNotes = useCallback((userMessage = '') => {
    setIsFinalized(true);
    setRefineError('');
    setQuizError('');
    if (viewMode !== 'study') setViewMode('study');
    const cleanUser = typeof userMessage === 'string' ? userMessage.trim() : '';
    appendTurns(
      cleanUser ? { id: makeTurnId('user'), role: 'user', text: cleanUser } : null,
      {
        id: makeTurnId('finalize'),
        role: 'assistant',
        kind: 'finalize_prompt',
        text: 'Your notes are finalized! Would you like me to create a short understanding quiz grounded in these notes?',
      },
    );
  }, [appendTurns, viewMode]);

  const handleGenerateQuiz = useCallback(async () => {
    if (isGeneratingQuiz || isRefiningFull || refiningSectionIndex !== null) return;
    setIsGeneratingQuiz(true);
    setQuizError('');
    try {
      const snapshot = buildCurrentStudyNotesSnapshot();
      const res = await generateStudyNotesQuiz({
        question_count: quizCount,
        study_notes: snapshot,
        curriculum_metadata: {
          subject: meta.subject,
          level: meta.level,
          indicator_code: meta.indicatorCode,
          indicator_description: meta.indicatorDescription,
        },
      });
      if (!res?.success || !Array.isArray(res?.review_questions) || !res.review_questions.length) {
        throw new Error(res?.detail || 'Could not generate a quiz from these notes right now.');
      }
      const nextPlanData = {
        ...activePlanData,
        study_notes: {
          ...snapshot,
          review_questions: res.review_questions,
          structured_blocks: undefined,
        },
        edits: {},
      };
      const nextVersionIndex = pushNextVersion(nextPlanData);
      setRevealedMap({});
      setStatusMap({});
      if (viewMode !== 'study') setViewMode('study');
      appendTurns({
        id: makeTurnId('quiz'),
        role: 'assistant',
        kind: 'quiz',
        versionIndex: nextVersionIndex,
        text: res.reply || `Here is a ${res.review_questions.length}-question check-for-understanding quiz from your finalized notes.`,
      });
    } catch (error) {
      const message = error?.data?.detail || error?.message || 'Could not generate a quiz right now. Please try again.';
      setQuizError(message);
      appendTurns({
        id: makeTurnId('error'),
        role: 'assistant',
        kind: 'error',
        text: message,
      });
    } finally {
      setIsGeneratingQuiz(false);
    }
  }, [
    isGeneratingQuiz,
    isRefiningFull,
    refiningSectionIndex,
    buildCurrentStudyNotesSnapshot,
    quizCount,
    meta,
    activePlanData,
    pushNextVersion,
    viewMode,
    appendTurns,
  ]);

  const handleRefineFull = useCallback(async (instruction) => {
    if (isRefiningFull || refiningSectionIndex !== null) return;
    if (isFinalizeIntent(instruction)) {
      handleFinalizeNotes(instruction);
      return;
    }
    if (viewMode !== 'study') setViewMode('study');
    setIsRefiningFull(true);
    setRefineError('');
    appendTurns({ id: makeTurnId('user'), role: 'user', text: instruction });
    try {
      const res = await refineStudyNotes({
        instruction,
        study_notes: buildCurrentStudyNotesSnapshot(),
        curriculum_metadata: {
          subject: meta.subject,
          level: meta.level,
          indicator_code: meta.indicatorCode,
          indicator_description: meta.indicatorDescription,
        },
      });
      if (!res?.success || !res?.study_notes) {
        throw new Error(res?.detail || 'Could not refine these notes right now.');
      }
      const nextPlanData = {
        ...activePlanData,
        study_notes: {
          ...res.study_notes,
          structured_blocks: undefined,
        },
        edits: {},
      };
      const nextVersionIndex = pushNextVersion(nextPlanData);
      appendTurns({
        id: makeTurnId('reply'),
        role: 'assistant',
        kind: 'reply',
        versionIndex: nextVersionIndex,
        text: res.reply || 'Updated your study notes above.',
      });
    } catch (error) {
      const message = error?.data?.detail || error?.message || 'Could not refine these notes right now. Please try again.';
      setRefineError(message);
      appendTurns({
        id: makeTurnId('error'),
        role: 'assistant',
        kind: 'error',
        text: message,
      });
    } finally {
      setIsRefiningFull(false);
    }
  }, [
    isRefiningFull,
    refiningSectionIndex,
    handleFinalizeNotes,
    viewMode,
    appendTurns,
    buildCurrentStudyNotesSnapshot,
    meta,
    activePlanData,
    pushNextVersion,
  ]);

  const handleRefineSection = useCallback(async (sectionIndex, instruction) => {
    if (isRefiningFull || refiningSectionIndex !== null) return;
    const targetSection = sections[sectionIndex];
    if (!targetSection) return;
    setRefiningSectionIndex(sectionIndex);
    setRefineError('');
    appendTurns({
      id: makeTurnId('user'),
      role: 'user',
      text: `Update “${targetSection.heading}”: ${instruction}`,
    });
    try {
      const res = await refineStudyNotes({
        instruction,
        section_index: sectionIndex,
        section: {
          heading: targetSection.heading,
          points: Array.isArray(targetSection.rawPoints)
            ? targetSection.rawPoints
            : (targetSection.points || []).map((p) => (typeof p === 'string' ? p : p?.text || '')),
        },
        curriculum_metadata: {
          subject: meta.subject,
          level: meta.level,
          indicator_code: meta.indicatorCode,
          indicator_description: meta.indicatorDescription,
        },
      });
      if (!res?.success || !res?.section) {
        throw new Error(res?.detail || 'Could not refine this section right now.');
      }
      const snapshot = buildCurrentStudyNotesSnapshot();
      const nextSections = snapshot.sections.map((sec, idx) => (
        idx === sectionIndex ? res.section : sec
      ));
      const nextPlanData = {
        ...activePlanData,
        study_notes: {
          ...snapshot,
          sections: nextSections,
          structured_blocks: undefined,
        },
        edits: {},
      };
      const nextVersionIndex = pushNextVersion(nextPlanData);
      appendTurns({
        id: makeTurnId('reply'),
        role: 'assistant',
        kind: 'reply',
        versionIndex: nextVersionIndex,
        text: res.reply || `Updated “${res.section.heading}”.`,
      });
    } catch (error) {
      const message = error?.data?.detail || error?.message || 'Could not refine this section right now. Please try again.';
      setRefineError(message);
      appendTurns({
        id: makeTurnId('error'),
        role: 'assistant',
        kind: 'error',
        text: message,
      });
    } finally {
      setRefiningSectionIndex(null);
    }
  }, [
    isRefiningFull,
    refiningSectionIndex,
    sections,
    meta,
    appendTurns,
    buildCurrentStudyNotesSnapshot,
    activePlanData,
    pushNextVersion,
  ]);

  const conceptNumbers = useMemo(() => (
    sections.map((section, idx) => (
      section.kind === 'concept'
        ? String(sections.slice(0, idx + 1).filter((s) => s.kind === 'concept').length).padStart(2, '0')
        : ''
    ))
  ), [sections]);

  if (viewMode === 'print') {
    return (
      <div className="lns-print-mode-wrap">
        <div className="lns-print-return-bar no-print">
          <button
            type="button"
            className="lns-mode-back-btn"
            onClick={() => setViewMode('study')}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Study View</span>
          </button>
          <span className="lns-print-hint">
            Edit inline, export Word (.docx) / PDF, or launch Smartboard mode below.
          </span>
        </div>
        {renderPrintSheet?.(activePlanData)}
      </div>
    );
  }

  const mobileOverlayContent = (
    <div className="lns-portal-layer">
      {/* Mobile Floating Controls */}
      <div className="lns-mobile-fab-bar" role="group" aria-label="Study note panels">
        <button
          type="button"
          className="lns-fab-btn"
          onClick={() => setMobileDrawer('outline')}
        >
          <List size={17} aria-hidden="true" />
          <span>Timeline</span>
        </button>
        <button
          type="button"
          className="lns-fab-btn is-primary"
          onClick={() => setMobileDrawer('studio')}
        >
          <PanelRightOpen size={17} aria-hidden="true" />
          <span>Tools</span>
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileDrawer && (
        <div
          className="lns-drawer-backdrop"
          role="presentation"
          onClick={() => setMobileDrawer(null)}
        >
          <div
            className="lns-drawer-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={mobileDrawer === 'outline' ? 'Sources and timeline' : 'Study tools'}
            onClick={(event) => event.stopPropagation()}
          >
            {mobileDrawer === 'outline' ? (
              <NotesOutlineRail
                meta={meta}
                outline={outline}
                timeline={timeline}
                lessonMinutes={lessonMinutes}
                activeSectionId={resolvedActiveSectionId}
                scrollProgress={scrollProgress}
                onSelectSection={scrollToId}
                onClose={() => setMobileDrawer(null)}
              />
            ) : (
              <NotesStudioPanel
                keyWords={keyWords}
                reviewQuestions={reviewQuestions}
                statusMap={statusMap}
                isFinalized={isFinalized}
                onFinalize={() => {
                  setMobileDrawer(null);
                  handleFinalizeNotes();
                }}
                onJumpToQuestion={handleJumpToQuestion}
                speechSupported={speech.supported}
                isSpeakingFull={activeSpeakingKey === 'full'}
                onToggleSpeakFull={() => handleToggleSpeak('full', adapted.buildPlainText())}
                onOpenCopilot={() => {
                  setMobileDrawer(null);
                  onOpenCopilot?.();
                }}
                onCopyText={handleCopyPlain}
                copied={copiedKey === 'plain'}
                hasContent={adapted.hasContent}
                onSwitchToPrint={() => {
                  setMobileDrawer(null);
                  setViewMode('print');
                }}
                onClose={() => setMobileDrawer(null)}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );

  const metaSummaryText = [meta.level, meta.subject, meta.indicatorCode].filter(Boolean).join(' · ');

  return (
    <div ref={readerRef} className="lns-reader">
      {/* Minimal Top Bar */}
      <header className="lns-reader-topbar">
        <div className="lns-reader-topbar-left">
          <button type="button" className="lns-ghost-btn" onClick={onBack}>
            <ArrowLeft size={17} aria-hidden="true" />
            <span>{backLabel || 'New Notes'}</span>
          </button>
          <span className="lns-reader-title-text">
            {adapted.topic || 'Study Notes'}
          </span>
        </div>

        <div className="lns-reader-topbar-right">
          <button
            type="button"
            className={`lns-actions-toggle-btn${actionsOpen ? ' is-open' : ''}`}
            aria-expanded={actionsOpen}
            aria-controls="lns-actions-bar"
            onClick={() => setActionsOpen((open) => !open)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Actions</span>
            <ChevronDown size={14} className={`lns-actions-chevron${actionsOpen ? ' is-rotated' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Collapsible Actions Bar (Closed by Default) */}
      {actionsOpen && (
        <section id="lns-actions-bar" className="lns-actions-bar" aria-label="Study note actions">
          <div className="lns-actions-group">
            <span className="lns-actions-group-label">View &amp; Layout</span>
            <div className="lns-actions-row">
              <div className="lns-mode-switch" role="tablist" aria-label="Note viewing mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'study'}
                  className={`lns-mode-tab${viewMode === 'study' ? ' is-active' : ''}`}
                  onClick={() => setViewMode('study')}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>Study</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === 'board'}
                  className={`lns-mode-tab${viewMode === 'board' ? ' is-active' : ''}`}
                  onClick={() => setViewMode('board')}
                >
                  <Rows3 size={14} aria-hidden="true" />
                  <span>Board Copy</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  className="lns-mode-tab"
                  onClick={() => setViewMode('print')}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>Print &amp; Edit</span>
                </button>
              </div>

              <button
                type="button"
                className={`lns-action-pill${scanMode ? ' is-active' : ''}`}
                aria-pressed={scanMode}
                onClick={() => setScanMode((prev) => !prev)}
              >
                <Rows3 size={14} aria-hidden="true" />
                <span>{scanMode ? 'Expand all' : 'Scan (compact)'}</span>
              </button>

              <button
                type="button"
                className={`lns-action-pill lns-hide-sm${studioOpen ? ' is-active' : ''}`}
                aria-pressed={studioOpen}
                onClick={() => setStudioOpen((open) => !open)}
              >
                <PanelRightOpen size={14} aria-hidden="true" />
                <span>Study Tools</span>
              </button>

              <div className="lns-duration-switch" role="group" aria-label="Lesson pacing duration">
                {LESSON_DURATIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className={`lns-duration-btn${lessonMinutes === mins ? ' is-active' : ''}`}
                    aria-pressed={lessonMinutes === mins}
                    onClick={() => setLessonMinutes(mins)}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {adapted.hasContent && (
            <div className="lns-actions-group">
              <span className="lns-actions-group-label">Refine &amp; Finalize</span>
              <div className="lns-actions-row">
                {ACTION_REFINE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="lns-action-pill"
                    disabled={isBusy}
                    onClick={() => handleRefineFull(preset.instruction)}
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    <span>{preset.label}</span>
                  </button>
                ))}
                {isFinalized ? (
                  <span className="lns-action-status-pill">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{reviewQuestions.length > 0 ? 'Quiz ready' : 'Finalized'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="lns-action-pill is-success"
                    disabled={isBusy}
                    onClick={() => handleFinalizeNotes()}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Finalize notes</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {adapted.hasContent && (
            <div className="lns-actions-group">
              <span className="lns-actions-group-label">Export &amp; Next</span>
              <div className="lns-actions-row">
                <button type="button" className="lns-action-pill" onClick={handleCopyPlain}>
                  {copiedKey === 'plain' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  <span>{copiedKey === 'plain' ? 'Copied' : 'Copy'}</span>
                </button>
                <button type="button" className="lns-action-pill" onClick={handleCopyWhatsApp}>
                  {copiedKey === 'whatsapp' ? <Check size={14} aria-hidden="true" /> : <MessageCircle size={14} aria-hidden="true" />}
                  <span>{copiedKey === 'whatsapp' ? 'Copied!' : 'WhatsApp'}</span>
                </button>
                <button type="button" className="lns-action-pill" onClick={() => setViewMode('print')}>
                  <Printer size={14} aria-hidden="true" />
                  <span>Export / Print</span>
                </button>
                {isLearnShell && (
                  <Link to="/create?type=lesson_plan" className="lns-action-pill">
                    <CalendarDays size={14} aria-hidden="true" />
                    <span>Build Lesson Plan</span>
                  </Link>
                )}
                {isLearnShell && isFinalized && (
                  <Link to="/ai-coach?mode=single" className="lns-action-pill">
                    <ClipboardCheck size={14} aria-hidden="true" />
                    <span>Full Class Quiz</span>
                  </Link>
                )}
              </div>
            </div>
          )}

          {versions.length > 1 && (
            <div className="lns-actions-group">
              <span className="lns-actions-group-label">Versions</span>
              <div className="lns-actions-row">
                <div className="lns-version-bar" role="group" aria-label="Note versions">
                  {versions.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`lns-version-pill${idx === activeVersionIndex ? ' is-active' : ''}`}
                      aria-pressed={idx === activeVersionIndex}
                      onClick={() => setActiveVersionIndex(idx)}
                    >
                      v{idx + 1}
                    </button>
                  ))}
                </div>
                {activeVersionIndex > 0 && (
                  <button
                    type="button"
                    className="lns-action-pill"
                    onClick={() => setActiveVersionIndex((idx) => Math.max(0, idx - 1))}
                  >
                    <Undo2 size={14} aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Mobile Jump Bar */}
      {viewMode === 'study' && timeline.length > 0 && (
        <div className="lns-mobile-jump-bar" aria-label="Quick section jump">
          <div className="lns-mobile-jump-scroll">
            {timeline.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`lns-mobile-jump-pill${resolvedActiveSectionId === item.id ? ' is-active' : ''}`}
                onClick={() => scrollToId(item.id)}
              >
                <span className="lns-mobile-jump-time">{item.timeRange}</span> {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Calm 2-Column Default Layout (3 Columns Only When Study Tools Is Opened) */}
      <div className={`lns-reader-grid${studioOpen ? ' has-studio-open' : ''}`}>
        {/* Left Rail */}
        <div className="lns-desktop-rail">
          <NotesOutlineRail
            meta={meta}
            outline={outline}
            timeline={timeline}
            lessonMinutes={lessonMinutes}
            activeSectionId={resolvedActiveSectionId}
            scrollProgress={scrollProgress}
            onSelectSection={scrollToId}
          />
        </div>

        {/* Center Canvas */}
        <main className={`lns-study-canvas${!studioOpen ? ' is-centered' : ''}`}>
          {!adapted.hasContent ? (
            <section className="lns-card lns-empty-notes-card" role="status">
              <AlertCircle size={24} aria-hidden="true" />
              <div>
                <h2>These notes are currently blank</h2>
                <p>
                  {meta.fallbackReason || 'No study content was returned for this template yet. You can write your notes manually in Print & Edit view or go back to regenerate.'}
                </p>
                <div className="lns-empty-actions">
                  <button type="button" className="lns-primary-btn" onClick={() => setViewMode('print')}>
                    <FileText size={16} aria-hidden="true" />
                    <span>Open Print &amp; Edit</span>
                  </button>
                  <button type="button" className="lns-ghost-btn" onClick={onBack}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>{backLabel || 'Go back'}</span>
                  </button>
                </div>
              </div>
            </section>
          ) : viewMode === 'board' ? (
            <section className="lns-card lns-board-sheet" aria-label="Chalkboard and pupil copy view">
              <div className="lns-board-back-row">
                <button
                  type="button"
                  className="lns-mode-back-btn"
                  onClick={() => setViewMode('study')}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Back to Chat View</span>
                </button>
              </div>
              <header className="lns-board-header">
                <div>
                  <span className="lns-eyebrow">Chalkboard / Exercise Book Copy</span>
                  <h2>{boardCopy.topic}</h2>
                  <p className="lns-board-stats">
                    <span>{boardCopy.wordCount} words</span>
                    <span>·</span>
                    <span>~{boardCopy.copyMinutes} min for pupils to copy</span>
                  </p>
                </div>
                <div className="lns-board-actions">
                  <button type="button" className="lns-primary-btn" onClick={handleCopyBoard}>
                    {copiedKey === 'board' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    <span>{copiedKey === 'board' ? 'Copied board notes' : 'Copy for Board'}</span>
                  </button>
                  <button type="button" className="lns-ghost-btn" onClick={handleCopyWhatsApp}>
                    {copiedKey === 'whatsapp' ? <Check size={15} aria-hidden="true" /> : <MessageCircle size={15} aria-hidden="true" />}
                    <span>{copiedKey === 'whatsapp' ? 'Copied!' : 'Copy for WhatsApp'}</span>
                  </button>
                </div>
              </header>

              {boardCopy.intro && (
                <p className="lns-board-intro">{boardCopy.intro}</p>
              )}

              {boardCopy.sections.map((sec, idx) => (
                <div key={sec.id} className="lns-board-section">
                  <h3>{idx + 1}. {sec.heading}</h3>
                  {sec.kind === 'table' && sec.table ? (
                    <div className="lns-table-scroll">
                      <table className="lns-compare-table">
                        <thead>
                          <tr>
                            {sec.table.columns.map((col, cIdx) => (
                              <th key={cIdx}>{col}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sec.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <ul>
                      {sec.points.map((point, pIdx) => (
                        <li key={pIdx}>{point}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}

              {boardCopy.examples.length > 0 && (
                <div className="lns-board-section">
                  <h3>Examples</h3>
                  <ol>
                    {boardCopy.examples.map((ex, idx) => (
                      <li key={idx}>{ex.raw}</li>
                    ))}
                  </ol>
                </div>
              )}

              {boardCopy.keyWords.length > 0 && (
                <div className="lns-board-section">
                  <h3>Key Words</h3>
                  <ul>
                    {boardCopy.keyWords.map((kw, idx) => (
                      <li key={idx}><strong>{kw.term}:</strong> {kw.meaning}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ) : (
            <div className="lns-chat-thread" role="log" aria-label="Study notes conversation">
              {/* Initial User Prompt Bubble */}
              <div className="lns-chat-msg lns-chat-msg--user">
                <div className="lns-chat-bubble--user">
                  {userPromptText}
                </div>
              </div>

              {/* Primary Assistant Message: Study Notes */}
              <div ref={assistantNotesRef} className="lns-chat-msg lns-chat-msg--assistant">
                <span className="lns-chat-avatar" aria-hidden="true">
                  <Sparkles size={15} />
                </span>

                <div className="lns-chat-assistant-body">
                  {/* Quiet Header Inside Assistant Message */}
                  <div className="lns-chat-assistant-header">
                    <div className="lns-chat-meta-line">
                      {metaSummaryText && <span className="lns-chat-meta-text">{metaSummaryText}</span>}
                      {versions.length > 1 && (
                        <span className="lns-chat-version-tag">v{activeVersionIndex + 1}</span>
                      )}
                    </div>
                    <h1 className="lns-chat-topic-title">
                      <NoteText value={adapted.topic || meta.subStrandName || 'Study Notes'} />
                    </h1>
                    {meta.indicatorDescription && (
                      <p className="lns-chat-focus-line">
                        <strong>Learning focus:</strong> {meta.indicatorDescription}
                      </p>
                    )}

                    {/* Clickable Time-Stamp Strip Only */}
                    {timeline.length > 0 && (
                      <div className="lns-timeline-chips lns-chat-timeline-strip" aria-label="At-a-glance lesson timeline">
                        {timeline.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`lns-timeline-chip${resolvedActiveSectionId === item.id ? ' is-active' : ''}`}
                            onClick={() => scrollToId(item.id)}
                          >
                            <span className="lns-timeline-chip-time">{item.timeRange}</span>
                            <span className="lns-timeline-chip-label">{item.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Open Editorial Notes Content */}
                  <div className="lns-chat-notes-stream">
                    {adapted.introduction && (
                      <article id="overview" className="lns-card lns-overview-card" tabIndex={-1}>
                        <header className="lns-section-header">
                          <div>
                            <div className="lns-section-meta-row">
                              {timeById.get('overview') && (
                                <span className="lns-time-stamp">{timeById.get('overview')}</span>
                              )}
                              <span className="lns-eyebrow">Overview</span>
                            </div>
                            <h2>Big picture</h2>
                          </div>
                        </header>
                        <div className="lns-prose">
                          <p><NoteText value={adapted.introduction} /></p>
                        </div>
                      </article>
                    )}

                    {sections.map((section, sectionIdx) => {
                      if (section.kind === 'misconceptions') {
                        return <MisconceptionCompare key={section.id} section={section} />;
                      }
                      if (section.kind === 'table') {
                        return <ComparisonTableCard key={section.id} section={section} />;
                      }
                      if (section.kind === 'worked_example') {
                        return (
                          <WorkedExampleCard
                            key={section.id}
                            id={section.id}
                            heading={section.heading}
                            indexLabel={timeById.get(section.id) || 'Step-by-step walkthrough'}
                            example={section.workedExample}
                          />
                        );
                      }
                      const isRule = section.kind === 'rule';
                      const numberLabel = conceptNumbers[sectionIdx] || '';
                      const sectionText = `${section.heading}. ${(section.rawPoints || []).join(' ')}`;
                      return (
                        <ConceptSectionCard
                          key={section.id}
                          section={section}
                          numberLabel={numberLabel}
                          timeRange={timeById.get(section.id) || ''}
                          isRule={isRule}
                          compact={scanMode}
                          sectionIndex={sectionIdx}
                          isRefining={refiningSectionIndex === sectionIdx}
                          onQuickRefine={handleRefineSection}
                          onCopySection={handleCopySection}
                          speechSupported={speech.supported}
                          isSpeakingThis={activeSpeakingKey === section.id}
                          onToggleSpeak={() => handleToggleSpeak(section.id, sectionText)}
                        />
                      );
                    })}

                    {examples.length > 0 && (
                      <section id="examples" className="lns-examples-group" tabIndex={-1}>
                        <header className="lns-group-heading">
                          <div className="lns-section-meta-row">
                            {timeById.get('examples') && (
                              <span className="lns-time-stamp">{timeById.get('examples')}</span>
                            )}
                            <span className="lns-eyebrow">Putting it into practice</span>
                          </div>
                          <h2>Worked Examples ({examples.length})</h2>
                        </header>
                        <div className="lns-examples-stack">
                          {examples.map((ex, idx) => (
                            <WorkedExampleCard
                              key={idx}
                              heading={`Example ${idx + 1}`}
                              indexLabel={ex.steps.length ? `${ex.steps.length} steps` : 'Example'}
                              example={ex}
                              defaultExpanded={!scanMode && !ex.steps.length}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {activity && (
                      <article id="activity" className="lns-card lns-activity-card" tabIndex={-1}>
                        <header className="lns-section-header">
                          <div>
                            <div className="lns-section-meta-row">
                              {timeById.get('activity') && (
                                <span className="lns-time-stamp">{timeById.get('activity')}</span>
                              )}
                              <span className="lns-eyebrow">Hands-on check</span>
                            </div>
                            <h2>Try this activity</h2>
                          </div>
                        </header>
                        <div className="lns-prose">
                          <p><NoteText value={activity} /></p>
                        </div>
                      </article>
                    )}

                    {keyWords.length > 0 && (
                      <KeyTermsDeck keyWords={keyWords} mode="grid" id="key-words" />
                    )}

                    {summary && (
                      <article id="summary" className="lns-card lns-summary-card" tabIndex={-1}>
                        <header className="lns-section-header">
                          <div>
                            <div className="lns-section-meta-row">
                              {timeById.get('summary') && (
                                <span className="lns-time-stamp">{timeById.get('summary')}</span>
                              )}
                              <span className="lns-eyebrow">Key takeaways</span>
                            </div>
                            <h2>Summary</h2>
                          </div>
                        </header>
                        <div className="lns-prose">
                          <p><NoteText value={summary} /></p>
                        </div>
                      </article>
                    )}

                    {/* Preserve pre-existing saved quiz when no quiz chat turn exists */}
                    {reviewQuestions.length > 0 && !latestQuizTurnId && (
                      <SelfCheckCard
                        id="self-check"
                        questions={reviewQuestions}
                        revealedMap={revealedMap}
                        statusMap={statusMap}
                        onToggleReveal={handleToggleReveal}
                        onRevealAll={handleRevealAll}
                        onHideAll={handleHideAll}
                        onSetStatus={handleSetStatus}
                      />
                    )}
                  </div>

                  {/* Quiet 2-Item Message Footer */}
                  <div className="lns-chat-msg-footer">
                    <button
                      type="button"
                      className="lns-chat-footer-btn"
                      onClick={handleCopyPlain}
                      aria-label="Copy study notes"
                    >
                      {copiedKey === 'plain' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      <span>{copiedKey === 'plain' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      className="lns-chat-footer-btn"
                      onClick={() => setActionsOpen((open) => !open)}
                      aria-expanded={actionsOpen}
                    >
                      <SlidersHorizontal size={14} aria-hidden="true" />
                      <span>{actionsOpen ? 'Hide actions' : 'Toggle actions'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Follow-Up Chat Turns */}
              {chatTurns.map((turn) => {
                if (turn.role === 'user') {
                  return (
                    <div key={turn.id} className="lns-chat-msg lns-chat-msg--user">
                      <div className="lns-chat-bubble--user">
                        {turn.text}
                      </div>
                    </div>
                  );
                }

                if (turn.kind === 'error') {
                  return (
                    <div key={turn.id} className="lns-chat-msg lns-chat-msg--assistant">
                      <span className="lns-chat-avatar is-error" aria-hidden="true">
                        <AlertCircle size={15} />
                      </span>
                      <div className="lns-chat-assistant-body">
                        <div className="lns-chat-bubble--error" role="alert">
                          {turn.text}
                        </div>
                      </div>
                    </div>
                  );
                }

                if (turn.kind === 'finalize_prompt') {
                  return (
                    <div key={turn.id} className="lns-chat-msg lns-chat-msg--assistant">
                      <span className="lns-chat-avatar is-success" aria-hidden="true">
                        <CheckCircle2 size={15} />
                      </span>
                      <div className="lns-chat-assistant-body">
                        <p className="lns-chat-reply-text">{turn.text}</p>
                        <div className="lns-chat-finalize-controls">
                          <div className="lns-quiz-count-switch" role="group" aria-label="Number of quiz questions">
                            {[3, 5, 8].map((count) => (
                              <button
                                key={count}
                                type="button"
                                className={`lns-duration-btn${quizCount === count ? ' is-active' : ''}`}
                                aria-pressed={quizCount === count}
                                disabled={isGeneratingQuiz}
                                onClick={() => setQuizCount(count)}
                              >
                                {count} Qs
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            className="lns-primary-btn"
                            disabled={isBusy}
                            onClick={handleGenerateQuiz}
                          >
                            {isGeneratingQuiz ? (
                              <>
                                <LoaderCircle size={15} className="lns-spin" aria-hidden="true" />
                                <span>Generating quiz…</span>
                              </>
                            ) : reviewQuestions.length > 0 ? (
                              <>
                                <RefreshCw size={15} aria-hidden="true" />
                                <span>Regenerate quiz</span>
                              </>
                            ) : (
                              <>
                                <ClipboardCheck size={15} aria-hidden="true" />
                                <span>Generate short quiz</span>
                              </>
                            )}
                          </button>
                        </div>
                        {quizError && (
                          <p className="lns-refine-error" role="alert">
                            <AlertCircle size={14} aria-hidden="true" />
                            <span>{quizError}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  );
                }

                if (turn.kind === 'quiz') {
                  const isLatestQuiz = turn.id === latestQuizTurnId;
                  return (
                    <div key={turn.id} className="lns-chat-msg lns-chat-msg--assistant">
                      <span className="lns-chat-avatar is-success" aria-hidden="true">
                        <ClipboardCheck size={15} />
                      </span>
                      <div className="lns-chat-assistant-body">
                        <p className="lns-chat-reply-text">{turn.text}</p>
                        {isLatestQuiz && reviewQuestions.length > 0 && (
                          <div className="lns-chat-inline-quiz">
                            <SelfCheckCard
                              id="self-check"
                              questions={reviewQuestions}
                              revealedMap={revealedMap}
                              statusMap={statusMap}
                              onToggleReveal={handleToggleReveal}
                              onRevealAll={handleRevealAll}
                              onHideAll={handleHideAll}
                              onSetStatus={handleSetStatus}
                            />
                            <div className="lns-chat-turn-links">
                              <button
                                type="button"
                                className="lns-chat-inline-link"
                                disabled={isBusy}
                                onClick={handleGenerateQuiz}
                              >
                                <RefreshCw size={13} aria-hidden="true" />
                                <span>Regenerate quiz</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                // Default 'reply' turn
                const hasVersion = Number.isInteger(turn.versionIndex) && versions[turn.versionIndex];
                const isViewingThisVersion = hasVersion && activeVersionIndex === turn.versionIndex;
                return (
                  <div key={turn.id} className="lns-chat-msg lns-chat-msg--assistant">
                    <span className="lns-chat-avatar" aria-hidden="true">
                      <Sparkles size={15} />
                    </span>
                    <div className="lns-chat-assistant-body">
                      <p className="lns-chat-reply-text">{turn.text}</p>
                      <div className="lns-chat-turn-links">
                        {hasVersion && (
                          <button
                            type="button"
                            className={`lns-chat-inline-link${isViewingThisVersion ? ' is-current' : ''}`}
                            onClick={() => setActiveVersionIndex(turn.versionIndex)}
                          >
                            {isViewingThisVersion
                              ? `Viewing v${turn.versionIndex + 1}`
                              : `Switch to v${turn.versionIndex + 1}`}
                          </button>
                        )}
                        <button
                          type="button"
                          className="lns-chat-inline-link"
                          onClick={scrollToNotesTop}
                        >
                          <ArrowUp size={13} aria-hidden="true" />
                          <span>View updated notes</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Live Typing Indicator */}
              {isBusy && (
                <div className="lns-chat-msg lns-chat-msg--assistant" aria-live="polite">
                  <span className="lns-chat-avatar" aria-hidden="true">
                    <Sparkles size={15} />
                  </span>
                  <div className="lns-chat-typing">
                    <LoaderCircle size={14} className="lns-spin" aria-hidden="true" />
                    <span>{isGeneratingQuiz ? 'Creating short quiz…' : 'Refining your notes…'}</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} className="lns-chat-scroll-anchor" aria-hidden="true" />
            </div>
          )}

          {/* Sleek ChatGPT-Style Single-Pill Composer */}
          {adapted.hasContent && (
            <NotesRefineBar
              isRefining={isBusy}
              isFinalized={isFinalized}
              errorMessage={refineError}
              onFinalize={() => handleFinalizeNotes()}
              onSubmitInstruction={handleRefineFull}
            />
          )}

          {/* Feedback / Public action dock slot */}
          {adapted.hasContent && actionDockContent && (
            <div className="lns-action-dock-slot">
              {actionDockContent}
            </div>
          )}
        </main>

        {/* Right Studio Panel (hidden by default for calm reading) */}
        {studioOpen && (
          <div className="lns-desktop-studio">
            <NotesStudioPanel
              keyWords={keyWords}
              reviewQuestions={reviewQuestions}
              statusMap={statusMap}
              isFinalized={isFinalized}
              onFinalize={() => handleFinalizeNotes()}
              onJumpToQuestion={handleJumpToQuestion}
              speechSupported={speech.supported}
              isSpeakingFull={activeSpeakingKey === 'full'}
              onToggleSpeakFull={() => handleToggleSpeak('full', adapted.buildPlainText())}
              onOpenCopilot={onOpenCopilot}
              onCopyText={handleCopyPlain}
              copied={copiedKey === 'plain'}
              hasContent={adapted.hasContent}
              onSwitchToPrint={() => setViewMode('print')}
              onClose={() => setStudioOpen(false)}
            />
          </div>
        )}
      </div>

      {actionPortalTarget ? createPortal(mobileOverlayContent, actionPortalTarget) : mobileOverlayContent}
    </div>
  );
}
