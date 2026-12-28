import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowLeft, Check, Copy, FileText, MessageCircle } from 'lucide-react';
import { isStudyNotesChatEnabled } from '../../../api/config';
import { generateStudyNotesQuiz, refineStudyNotes } from '../../../api/public/lessons';
import { useThemeStore } from '../../../store/themeStore';
import { getPublicSavedPlans } from '../../../utils/publicLessonStorage';
import useLearnerSpeech from '../useLearnerSpeech';
import {
  adaptStudyNotes,
  buildBoardCopyData,
  buildLessonTimeline,
  buildWhatsAppText,
  isFinalizeIntent,
} from '../NotesStudio/studyNotesAdapter';
import NotesChatSidebar from './NotesChatSidebar';
import NotesChatHeader from './NotesChatHeader';
import NotesChatMessageStream from './NotesChatMessageStream';
import NotesChatComposer from './NotesChatComposer';
import { liveBlocksToAdapted } from './liveBlocksToAdapted';
import { countAdaptedChars, sliceAdaptedByBudget } from './notesStreamSlicer';
import './NotesChatReader.css';

let gptnTurnCounter = 0;
function makeTurnId(prefix) {
  gptnTurnCounter += 1;
  return `gptn-${prefix}-${Date.now()}-${gptnTurnCounter}`;
}

function getPlanKey(planData, fallbackId = '') {
  if (fallbackId) return String(fallbackId);
  if (planData?.plan_id) return String(planData.plan_id);
  const code = planData?.curriculum_metadata?.indicator_code || '';
  const topic = planData?.study_notes?.topic || '';
  return (code || topic) ? `${code}::${topic}` : 'active-note';
}

function readRecentLearnerNotes() {
  try {
    const items = getPublicSavedPlans();
    if (!Array.isArray(items)) return [];
    const results = [];
    for (const item of items) {
      const candidate = item?.doc_type === 'learner_notes'
        ? (item.plan_data || item)
        : item?.data?.doc_type === 'learner_notes'
          ? item.data
          : item?.plan_data?.doc_type === 'learner_notes'
            ? item.plan_data
            : null;
      if (!candidate) continue;
      const key = getPlanKey(candidate, item.id || item.plan_id || '');
      const title = (
        candidate?.study_notes?.topic
        || candidate?.curriculum_metadata?.sub_strand_name
        || candidate?.curriculum_metadata?.indicator_code
        || 'Study Notes'
      );
      results.push({ key, title, planData: candidate });
      if (results.length >= 8) break;
    }
    return results;
  } catch {
    return [];
  }
}

function NotesChatSession({
  initialPlanData,
  activePlanKey,
  recentNotes,
  onSelectRecentNote,
  onBack,
  backLabel,
  actionDockContent,
  actionPortalTarget,
  renderPrintSheet,
  onSwitchToClassic,
  isGenerating = false,
  pendingMeta = null,
  autoRetryState = null,
  onCancelGeneration = null,
  liveStreamBlocks = null,
  liveStreamStatus = 'idle',
  liveThinkingLabel = '',
  streamedLive = false,
  chatEnabled = false,
  onRetryGeneration = null,
}) {
  const { theme, toggleTheme } = useThemeStore();
  const scrollRef = useRef(null);
  const notesTopRef = useRef(null);
  const chatEndRef = useRef(null);
  const userScrolledUpRef = useRef(false);
  const wasGeneratingRef = useRef(isGenerating);
  const thinkingStartedAtRef = useRef(null);
  const speech = useLearnerSpeech();

  const [sidebarOpen, setSidebarOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth > 1024 : true),
  );
  const [viewMode, setViewMode] = useState('chat'); // 'chat' | 'board' | 'print'
  const [actionsOpen, setActionsOpen] = useState(false);
  const [lessonMinutes, setLessonMinutes] = useState(40);
  const [scanMode, setScanMode] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [speakingKey, setSpeakingKey] = useState('');
  const [revealedMap, setRevealedMap] = useState({});
  const [statusMap, setStatusMap] = useState({});
  const [isLearnShell] = useState(
    () => typeof document !== 'undefined' && Boolean(document.querySelector('.learn-app-root')),
  );

  // Version history & conversation state (reset naturally by session key)
  const [versions, setVersions] = useState(() => (initialPlanData ? [initialPlanData] : []));
  const [activeVersionIndex, setActiveVersionIndex] = useState(0);
  const [chatTurns, setChatTurns] = useState([]);
  const [isRefiningFull, setIsRefiningFull] = useState(false);
  const [refiningSectionIndex, setRefiningSectionIndex] = useState(null);
  const [refineError, setRefineError] = useState('');

  // Simulated thinking & high-speed character streaming state
  const [thoughtSeconds, setThoughtSeconds] = useState(0);
  const [thinkingExpanded, setThinkingExpanded] = useState(isGenerating);
  const [streamChars, setStreamChars] = useState(null);
  const [hasStreamed, setHasStreamed] = useState(false);

  // Post-finalization quiz state
  const [isFinalized, setIsFinalized] = useState(false);
  const [quizCount, setQuizCount] = useState(5);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [quizError, setQuizError] = useState('');

  const isLiveStreaming = Boolean(isGenerating && liveStreamStatus === 'streaming');
  const isLiveInterrupted = Boolean(!isGenerating && liveStreamStatus === 'interrupted');
  const isThinking = Boolean(isGenerating && !isLiveStreaming);

  // Track thinking start time and collapse cleanly when the first live block arrives
  useEffect(() => {
    if (isThinking) {
      wasGeneratingRef.current = true;
      if (thinkingStartedAtRef.current === null) {
        thinkingStartedAtRef.current = Date.now();
      }
      return undefined;
    }

    if (isLiveStreaming) {
      const startedAt = thinkingStartedAtRef.current || Date.now();
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      thinkingStartedAtRef.current = null;
      const rafId = window.requestAnimationFrame(() => {
        setThoughtSeconds(elapsed);
        setThinkingExpanded(false);
        setHasStreamed(true);
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    return undefined;
  }, [isThinking, isLiveStreaming]);

  // Hand off seamlessly when `planData` arrives; skip post-hoc replay when already streamed live
  useEffect(() => {
    if (isGenerating || !wasGeneratingRef.current || !initialPlanData) {
      return undefined;
    }

    const hadThinkingStart = thinkingStartedAtRef.current !== null;
    const startedAt = thinkingStartedAtRef.current || Date.now();
    const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    wasGeneratingRef.current = false;
    thinkingStartedAtRef.current = null;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    const rafId = window.requestAnimationFrame(() => {
      setVersions([initialPlanData]);
      setActiveVersionIndex(0);
      if (hadThinkingStart) {
        setThoughtSeconds(elapsed);
      }
      setThinkingExpanded(false);
      userScrolledUpRef.current = false;
      if (streamedLive || reduceMotion) {
        if (streamedLive) {
          setHasStreamed(true);
        }
        setStreamChars(null);
      } else {
        setHasStreamed(true);
        setStreamChars(0);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isGenerating, initialPlanData, streamedLive]);

  const activePlanData = versions[activeVersionIndex] || initialPlanData;
  const adapted = useMemo(() => adaptStudyNotes(activePlanData), [activePlanData]);
  const totalStreamChars = useMemo(
    () => (!isGenerating && !isLiveInterrupted && adapted.hasContent ? countAdaptedChars(adapted) : 0),
    [isGenerating, isLiveInterrupted, adapted],
  );
  const isPostHocStreaming = Boolean(
    !isGenerating
    && !isLiveInterrupted
    && streamChars !== null
    && totalStreamChars > 0
    && streamChars < totalStreamChars,
  );
  const isStreaming = isLiveStreaming || isPostHocStreaming;

  // Adaptive high-speed character streaming loop (~260–620 chars/sec) for non-SSE fallback
  useEffect(() => {
    if (!isPostHocStreaming || totalStreamChars <= 0) return undefined;

    const baseCharsPerSec = Math.max(260, Math.min(620, Math.round(totalStreamChars / 9.5)));
    let rafId = null;
    let lastTime = 0;
    let acc = streamChars ?? 0;

    const tick = (now) => {
      if (!lastTime) {
        lastTime = now;
      }
      const deltaMs = Math.min(64, now - lastTime);
      lastTime = now;

      const cadence = 0.88 + 0.24 * Math.sin(now / 140);
      acc += (baseCharsPerSec * cadence * deltaMs) / 1000;
      const next = Math.min(totalStreamChars, Math.floor(acc));

      if (next >= totalStreamChars) {
        setStreamChars(null);
        return;
      }

      setStreamChars((prev) => (prev === next ? prev : next));
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPostHocStreaming, totalStreamChars]);

  const displayMeta = useMemo(
    () => (isGenerating || isLiveInterrupted ? {
      level: pendingMeta?.level || '',
      subject: pendingMeta?.subject || '',
      indicatorCode: pendingMeta?.indicatorCode || pendingMeta?.indicator_code || '',
      indicatorDescription: pendingMeta?.indicatorDescription || pendingMeta?.indicator_description || '',
      strandName: pendingMeta?.strandName || pendingMeta?.strand || '',
      subStrandName: pendingMeta?.subStrandName || pendingMeta?.sub_strand || '',
      topic: pendingMeta?.topic || '',
      languageVariant: pendingMeta?.languageVariant || pendingMeta?.language_variant || '',
      hasSourceMaterial: Boolean(pendingMeta?.hasSourceMaterial || pendingMeta?.has_source_material),
    } : adapted.meta),
    [isGenerating, isLiveInterrupted, pendingMeta, adapted.meta],
  );

  const liveAdaptedResult = useMemo(
    () => ((isLiveStreaming || isLiveInterrupted) && Array.isArray(liveStreamBlocks)
      ? liveBlocksToAdapted(liveStreamBlocks, displayMeta, { isStreaming: isLiveStreaming })
      : null),
    [isLiveStreaming, isLiveInterrupted, liveStreamBlocks, displayMeta],
  );

  const streamSlice = useMemo(
    () => (liveAdaptedResult
      ? { adapted: liveAdaptedResult.adapted, activeFieldId: liveAdaptedResult.activeFieldId, totalChars: 0, isComplete: !isLiveStreaming }
      : isPostHocStreaming
        ? sliceAdaptedByBudget(adapted, streamChars)
        : { adapted, activeFieldId: '', totalChars: totalStreamChars, isComplete: true }),
    [liveAdaptedResult, isLiveStreaming, isPostHocStreaming, adapted, streamChars, totalStreamChars],
  );

  const visibleAdapted = streamSlice.adapted;
  const { meta, outline, sections, keyWords, examples, activity, summary, reviewQuestions } = visibleAdapted;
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
    const levelSubject = [displayMeta.level, displayMeta.subject].filter(Boolean).join(' ');
    const code = displayMeta.indicatorCode || '';
    const topicPart = (isGenerating ? displayMeta.topic : adapted.topic) || displayMeta.subStrandName || '';
    if (levelSubject && code && topicPart) {
      return `Prepare ${levelSubject} study notes for ${code} — ${topicPart}`;
    }
    if (levelSubject && topicPart) {
      return `Prepare ${levelSubject} study notes on ${topicPart}`;
    }
    if (levelSubject && code) {
      return `Prepare ${levelSubject} study notes for ${code}`;
    }
    if (topicPart) {
      return `Prepare study notes on ${topicPart}${code ? ` (${code})` : ''}`;
    }
    return 'Prepare NaCCA-aligned study notes for this indicator.';
  }, [displayMeta, isGenerating, adapted.topic]);

  const latestQuizTurnId = useMemo(() => {
    for (let i = chatTurns.length - 1; i >= 0; i -= 1) {
      if (chatTurns[i].kind === 'quiz') return chatTurns[i].id;
    }
    return null;
  }, [chatTurns]);

  // Stop speech when leaving chat mode
  useEffect(() => {
    if (viewMode !== 'chat') speech.stop();
  }, [viewMode, speech]);

  // Auto-collapse sidebar when resizing into tablet/mobile width
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 900px)');
    const handleMediaChange = (event) => {
      if (event.matches) {
        setSidebarOpen(false);
      }
    };
    mq.addEventListener('change', handleMediaChange);
    return () => mq.removeEventListener('change', handleMediaChange);
  }, []);

  // Close mobile sidebar drawer on Escape without bubbling into parent <dialog>
  useEffect(() => {
    if (!sidebarOpen) return undefined;
    const handleKey = (event) => {
      if (event.key !== 'Escape') return;
      if (typeof window !== 'undefined' && window.innerWidth <= 900) {
        event.preventDefault();
        event.stopPropagation();
        setSidebarOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey, true);
    return () => document.removeEventListener('keydown', handleKey, true);
  }, [sidebarOpen]);

  // Track scroll position for floating scroll-to-bottom button
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller) return undefined;
    const handleScroll = () => {
      const distanceFromBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      setShowScrollDown(distanceFromBottom > 180);
      if (distanceFromBottom > 90) {
        userScrolledUpRef.current = true;
      } else if (distanceFromBottom <= 36) {
        userScrolledUpRef.current = false;
      }
    };
    handleScroll();
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, [viewMode, chatTurns.length]);

  // Auto-follow streaming / thinking output unless the user scrolled up manually
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller) return;
    if ((isGenerating || isStreaming) && !userScrolledUpRef.current) {
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
    }
  }, [streamChars, liveStreamBlocks, isGenerating, isStreaming, viewMode]);

  // Scroll-spy for sidebar timeline & timestamp strip
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller || !outline.length || typeof IntersectionObserver === 'undefined') {
      return undefined;
    }
    const elements = outline.map((item) => document.getElementById(item.id)).filter(Boolean);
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
      { root: scroller, rootMargin: '-40px 0px -60% 0px', threshold: [0.05, 0.25] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [viewMode, outline]);

  // Scroll smoothly to bottom when new follow-up turns or thinking indicator appear
  useEffect(() => {
    if (viewMode !== 'chat' || (chatTurns.length === 0 && !isBusy)) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    chatEndRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
  }, [chatTurns.length, isBusy, viewMode]);

  const scrollToSection = useCallback((id) => {
    if (viewMode !== 'chat') setViewMode('chat');
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (!el) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      setActiveSectionId(id);
    });
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setSidebarOpen(false);
    }
  }, [viewMode]);

  const scrollToNotesTop = useCallback(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    notesTopRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }, []);

  const scrollToBottom = useCallback(() => {
    userScrolledUpRef.current = false;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    chatEndRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'end' });
  }, []);

  const handleStop = useCallback(() => {
    if (isGenerating) {
      onCancelGeneration?.();
      return;
    }
    if (isStreaming) {
      setStreamChars(null);
    }
  }, [isGenerating, isStreaming, onCancelGeneration]);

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
  const handleCopySection = useCallback((text) => {
    navigator.clipboard?.writeText(text).catch((err) => {
      console.error('Failed to copy section:', err);
    });
  }, []);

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
    setVersions((prev) => [...prev.slice(0, activeVersionIndex + 1), nextPlanData]);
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
    if (viewMode !== 'chat') setViewMode('chat');
    const cleanUser = typeof userMessage === 'string' ? userMessage.trim() : '';
    appendTurns(
      cleanUser ? { id: makeTurnId('user'), role: 'user', text: cleanUser } : null,
      {
        id: makeTurnId('finalize'),
        role: 'assistant',
        kind: 'finalize_prompt',
        text: 'Your notes are finalized. Ready for a short understanding quiz grounded in these notes?',
      },
    );
  }, [appendTurns, viewMode]);

  const handleGenerateQuiz = useCallback(async () => {
    if (isBusy) return;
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
      if (viewMode !== 'chat') setViewMode('chat');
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
      appendTurns({ id: makeTurnId('error'), role: 'assistant', kind: 'error', text: message });
    } finally {
      setIsGeneratingQuiz(false);
    }
  }, [isBusy, buildCurrentStudyNotesSnapshot, quizCount, meta, activePlanData, pushNextVersion, viewMode, appendTurns]);

  const handleRefineFull = useCallback(async (instruction) => {
    if (isBusy) return;
    if (isFinalizeIntent(instruction)) {
      handleFinalizeNotes(instruction);
      return;
    }
    if (viewMode !== 'chat') setViewMode('chat');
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
      appendTurns({ id: makeTurnId('error'), role: 'assistant', kind: 'error', text: message });
    } finally {
      setIsRefiningFull(false);
    }
  }, [isBusy, handleFinalizeNotes, viewMode, appendTurns, buildCurrentStudyNotesSnapshot, meta, activePlanData, pushNextVersion]);

  const handleRefineSection = useCallback(async (sectionIndex, instruction) => {
    if (isBusy) return;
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
      const nextSections = snapshot.sections.map((sec, idx) => (idx === sectionIndex ? res.section : sec));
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
      appendTurns({ id: makeTurnId('error'), role: 'assistant', kind: 'error', text: message });
    } finally {
      setRefiningSectionIndex(null);
    }
  }, [isBusy, sections, appendTurns, meta, buildCurrentStudyNotesSnapshot, activePlanData, pushNextVersion]);

  const handleSelectRecentFromSidebar = useCallback((entry) => {
    onSelectRecentNote?.(entry);
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setSidebarOpen(false);
    }
  }, [onSelectRecentNote]);

  const handleChangeViewMode = useCallback((nextMode) => {
    setViewMode(nextMode);
    if (nextMode === 'print') {
      setActionsOpen(false);
    }
  }, []);

  const handleNewNotesClick = useCallback(() => {
    if (isGenerating) {
      onCancelGeneration?.();
      return;
    }
    onBack?.();
  }, [isGenerating, onCancelGeneration, onBack]);

  const shellContent = (
    <div className={`gptn-shell${theme === 'light' ? ' is-light' : ''}`}>
      <NotesChatSidebar
        isOpen={sidebarOpen}
        meta={displayMeta}
        timeline={timeline}
        lessonMinutes={lessonMinutes}
        activeSectionId={resolvedActiveSectionId}
        recentNotes={recentNotes}
        activePlanKey={activePlanKey}
        theme={theme}
        onToggleTheme={toggleTheme}
        onClose={() => setSidebarOpen(false)}
        onNewNotes={onBack || onCancelGeneration ? handleNewNotesClick : undefined}
        onSelectSection={scrollToSection}
        onSelectRecentNote={handleSelectRecentFromSidebar}
        onSwitchToClassic={onSwitchToClassic}
      />

      <div className="gptn-main">
        <NotesChatHeader
          sidebarOpen={sidebarOpen}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNewNotes={onBack || onCancelGeneration ? handleNewNotesClick : undefined}
          meta={displayMeta}
          lessonMinutes={lessonMinutes}
          onChangeLessonMinutes={setLessonMinutes}
          viewMode={viewMode}
          onChangeViewMode={handleChangeViewMode}
          scanMode={scanMode}
          onToggleScanMode={() => setScanMode((prev) => !prev)}
          actionsOpen={actionsOpen}
          onToggleActions={() => setActionsOpen((prev) => !prev)}
          onCloseActions={() => setActionsOpen(false)}
          isBusy={isBusy || isGenerating || isStreaming}
          isFinalized={isFinalized}
          hasContent={!isGenerating && !isLiveInterrupted && adapted.hasContent}
          chatEnabled={chatEnabled}
          copiedKey={copiedKey}
          isLearnShell={isLearnShell}
          onRefinePreset={handleRefineFull}
          onFinalize={() => handleFinalizeNotes()}
          onCopyPlain={handleCopyPlain}
          onCopyWhatsApp={handleCopyWhatsApp}
          onSwitchToClassic={onSwitchToClassic}
        />

        {viewMode === 'print' && !isGenerating ? (
          <div className="gptn-print-pane">
            <div className="gptn-print-bar no-print">
              <button
                type="button"
                className="gptn-back-link-btn"
                onClick={() => setViewMode('chat')}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back to Chat</span>
              </button>
              <span className="gptn-print-hint">
                Edit inline, export Word (.docx) / PDF, or launch Smartboard mode below.
              </span>
            </div>
            <div className="gptn-print-content">
              {renderPrintSheet?.(activePlanData)}
            </div>
          </div>
        ) : !isGenerating && !isLiveInterrupted && !adapted.hasContent ? (
          <div className="gptn-stream-scroll">
            <div className="gptn-thread">
              <div className="gptn-empty-card" role="status">
                <AlertCircle size={22} aria-hidden="true" />
                <div>
                  <h2>These notes are currently blank</h2>
                  <p>
                    {meta.fallbackReason || 'No study content was returned for this template yet. You can write your notes manually in Print & Edit view or go back to regenerate.'}
                  </p>
                  <div className="gptn-empty-actions">
                    <button
                      type="button"
                      className="gptn-primary-pill-btn"
                      onClick={() => setViewMode('print')}
                    >
                      <FileText size={15} aria-hidden="true" />
                      <span>Open Print &amp; Edit</span>
                    </button>
                    {onBack && (
                      <button type="button" className="gptn-ghost-pill-btn" onClick={onBack}>
                        <ArrowLeft size={15} aria-hidden="true" />
                        <span>{backLabel || 'Go back'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : viewMode === 'board' && !isGenerating ? (
          <div className="gptn-stream-scroll">
            <div className="gptn-thread gptn-board-view" aria-label="Chalkboard copy view">
              <div className="gptn-board-top">
                <button
                  type="button"
                  className="gptn-back-link-btn"
                  onClick={() => setViewMode('chat')}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  <span>Back to Chat</span>
                </button>
                <div className="gptn-board-actions">
                  <button type="button" className="gptn-primary-pill-btn" onClick={handleCopyBoard}>
                    {copiedKey === 'board' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                    <span>{copiedKey === 'board' ? 'Copied board notes' : 'Copy for Board'}</span>
                  </button>
                  <button type="button" className="gptn-ghost-pill-btn" onClick={handleCopyWhatsApp}>
                    {copiedKey === 'whatsapp' ? <Check size={14} aria-hidden="true" /> : <MessageCircle size={14} aria-hidden="true" />}
                    <span>{copiedKey === 'whatsapp' ? 'Copied!' : 'WhatsApp'}</span>
                  </button>
                </div>
              </div>

              <div className="gptn-board-meta">
                <span>Chalkboard / Exercise Book Copy</span>
                <span>·</span>
                <span>{boardCopy.wordCount} words</span>
                <span>·</span>
                <span>~{boardCopy.copyMinutes} min to copy</span>
              </div>

              <h1 className="gptn-topic-title">{boardCopy.topic}</h1>
              {boardCopy.intro && <p className="gptn-paragraph">{boardCopy.intro}</p>}

              {boardCopy.sections.map((sec, idx) => (
                <section key={sec.id} className="gptn-section">
                  <h2 className="gptn-heading">{idx + 1}. {sec.heading}</h2>
                  {sec.kind === 'table' && sec.table ? (
                    <div className="gptn-table-wrap">
                      <table className="gptn-md-table">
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
                    <ul className="gptn-bullet-list">
                      {sec.points.map((point, pIdx) => (
                        <li key={pIdx}>{point}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              {boardCopy.examples.length > 0 && (
                <section className="gptn-section">
                  <h2 className="gptn-heading">Examples</h2>
                  <ol className="gptn-ordered-list">
                    {boardCopy.examples.map((ex, idx) => (
                      <li key={idx}>{ex.raw}</li>
                    ))}
                  </ol>
                </section>
              )}

              {boardCopy.keyWords.length > 0 && (
                <section className="gptn-section">
                  <h2 className="gptn-heading">Key Words</h2>
                  <dl className="gptn-glossary-list">
                    {boardCopy.keyWords.map((kw, idx) => (
                      <div key={idx} className="gptn-glossary-row">
                        <dt>{kw.term}</dt>
                        <dd>{kw.meaning}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </div>
          </div>
        ) : (
          <>
            <NotesChatMessageStream
              scrollRef={scrollRef}
              notesTopRef={notesTopRef}
              chatEndRef={chatEndRef}
              sidebarOpen={sidebarOpen}
              userPromptText={userPromptText}
              adapted={visibleAdapted}
              timeline={timeline}
              timeById={timeById}
              activeSectionId={resolvedActiveSectionId}
              scanMode={scanMode}
              versionsCount={versions.length}
              activeVersionIndex={activeVersionIndex}
              chatTurns={chatTurns}
              latestQuizTurnId={latestQuizTurnId}
              isBusy={isBusy}
              isGenerating={isGenerating}
              isThinking={isThinking}
              isStreaming={isStreaming}
              hasStreamed={hasStreamed}
              chatEnabled={chatEnabled}
              liveStreamStatus={liveStreamStatus}
              liveThinkingLabel={liveThinkingLabel}
              onRetryGeneration={onRetryGeneration}
              activeFieldId={streamSlice.activeFieldId}
              thoughtSeconds={thoughtSeconds}
              thinkingExpanded={thinkingExpanded}
              onToggleThinkingExpanded={() => setThinkingExpanded((prev) => !prev)}
              thinkingMeta={displayMeta}
              autoRetryState={autoRetryState}
              isGeneratingQuiz={isGeneratingQuiz}
              refiningSectionIndex={refiningSectionIndex}
              quizCount={quizCount}
              quizError={quizError}
              copiedKey={copiedKey}
              speechSupported={speech.supported}
              activeSpeakingKey={activeSpeakingKey}
              revealedMap={revealedMap}
              statusMap={statusMap}
              actionDockContent={actionDockContent}
              onSelectSection={scrollToSection}
              onJumpToNotesTop={scrollToNotesTop}
              onCopyPlain={handleCopyPlain}
              onCopySection={handleCopySection}
              onToggleSpeak={handleToggleSpeak}
              onSelectVersion={setActiveVersionIndex}
              onToggleActions={() => setActionsOpen((prev) => !prev)}
              onRefineSection={handleRefineSection}
              onChangeQuizCount={setQuizCount}
              onGenerateQuiz={handleGenerateQuiz}
              onToggleReveal={handleToggleReveal}
              onRevealAll={handleRevealAll}
              onHideAll={handleHideAll}
              onSetStatus={handleSetStatus}
            />

            <NotesChatComposer
              isBusy={isBusy}
              isGenerating={isGenerating}
              isStreaming={isStreaming}
              isFinalized={isFinalized}
              chatEnabled={chatEnabled}
              errorMessage={refineError}
              showScrollDown={showScrollDown}
              onScrollDown={scrollToBottom}
              onStop={handleStop}
              onFinalize={() => handleFinalizeNotes()}
              onSubmitInstruction={handleRefineFull}
            />
          </>
        )}
      </div>
    </div>
  );

  const portalTarget = actionPortalTarget || (typeof document !== 'undefined' ? document.body : null);
  return portalTarget ? createPortal(shellContent, portalTarget) : shellContent;
}

export default function NotesChatReader({
  planData,
  planId = '',
  onBack,
  backLabel = 'New Notes',
  actionDockContent = null,
  actionPortalTarget = null,
  renderPrintSheet,
  onSwitchToClassic,
  isGenerating = false,
  pendingMeta = null,
  generationSessionKey = null,
  autoRetryState = null,
  onCancelGeneration = null,
  liveStreamBlocks = null,
  liveStreamStatus = 'idle',
  liveThinkingLabel = '',
  streamedLive = false,
  chatEnabled = isStudyNotesChatEnabled(),
  onRetryGeneration = null,
}) {
  const [selectedRecent, setSelectedRecent] = useState(null);
  const recentNotes = useMemo(() => readRecentLearnerNotes(), []);

  const propPlanKey = getPlanKey(planData, planId);
  const activePlan = selectedRecent && selectedRecent.baseKey === propPlanKey
    ? selectedRecent.planData
    : planData;
  const activePlanKey = selectedRecent && selectedRecent.baseKey === propPlanKey
    ? selectedRecent.key
    : propPlanKey;

  const handleSelectRecentNote = useCallback((entry) => {
    if (isGenerating || !entry?.planData) return;
    setSelectedRecent({ baseKey: propPlanKey, key: entry.key, planData: entry.planData });
  }, [isGenerating, propPlanKey]);

  return (
    <NotesChatSession
      key={generationSessionKey || activePlanKey}
      initialPlanData={activePlan}
      activePlanKey={activePlanKey}
      recentNotes={recentNotes}
      onSelectRecentNote={handleSelectRecentNote}
      onBack={onBack}
      backLabel={backLabel}
      actionDockContent={actionDockContent}
      actionPortalTarget={actionPortalTarget}
      renderPrintSheet={renderPrintSheet}
      onSwitchToClassic={onSwitchToClassic}
      isGenerating={isGenerating}
      pendingMeta={pendingMeta}
      autoRetryState={autoRetryState}
      onCancelGeneration={onCancelGeneration}
      liveStreamBlocks={liveStreamBlocks}
      liveStreamStatus={liveStreamStatus}
      liveThinkingLabel={liveThinkingLabel}
      streamedLive={streamedLive}
      chatEnabled={chatEnabled}
      onRetryGeneration={onRetryGeneration}
    />
  );
}
