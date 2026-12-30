import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  LoaderCircle,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { isStudyNotesChatEnabled } from '../../../api/config';
import { streamStudyNotesChat, syncStudyNotesChatState } from '../../../api/lessonsStream';
import { useAuthStore } from '../../../store/authStore';
import { useThemeStore } from '../../../store/themeStore';
import { getPublicSavedPlans, savePublicPlan } from '../../../utils/publicLessonStorage';
import useLearnerSpeech from '../useLearnerSpeech';
import {
  adaptStudyNotes,
  buildBoardCopyData,
  buildLessonTimeline,
  buildWhatsAppText,
} from '../NotesStudio/studyNotesAdapter';
import NotesChatSidebar from './NotesChatSidebar';
import NotesChatHeader from './NotesChatHeader';
import NotesChatMessageStream from './NotesChatMessageStream';
import NotesChatComposer from './NotesChatComposer';
import StreamingNoteText from './StreamingNoteText';
import { liveBlocksToAdapted } from './liveBlocksToAdapted';
import {
  MAX_STORED_CHAT_TURNS,
  MAX_STORED_UNDO_ENTRIES,
  applySlotPatchToNotes,
  applyUndoEntryToNotes,
  createUndoRecordForSlot,
  insertAnswerIntoSlot,
  normalizeStudyChatState,
  serializeStudyChatState,
  slotIdToDomId,
} from './notesSlots';
import { countAdaptedChars, sliceAdaptedByBudget } from './notesStreamSlicer';
import OrientationNextTaskBar from '../TeacherOrientation/OrientationNextTaskBar';
import { readOrientationFromSearchParams } from '../TeacherOrientation/orientationTracker';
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
  planId = '',
  activePlanKey,
  recentNotes,
  onSelectRecentNote,
  onPlanUpdated = null,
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
  onStopGeneration = null,
  onContinueGeneration = null,
  liveStreamBlocks = null,
  liveStreamStatus = 'idle',
  liveThinkingLabel = '',
  streamedLive = false,
  chatEnabled = false,
  onRetryGeneration = null,
}) {
  const { theme, toggleTheme } = useThemeStore();
  const [searchParams] = useSearchParams();
  const { isFromOrientation, orientationStep } = readOrientationFromSearchParams(
    searchParams,
    'study_note',
  );
  const scrollRef = useRef(null);
  const notesTopRef = useRef(null);
  const chatEndRef = useRef(null);
  const userScrolledUpRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const wasGeneratingRef = useRef(isGenerating);
  const thinkingStartedAtRef = useRef(null);
  const chatAbortRef = useRef(null);
  const chatStoppedRef = useRef(false);
  const liveStreamTurnTextRef = useRef('');
  const highlightTimerRef = useRef(null);
  const speech = useLearnerSpeech();

  const initialChatState = useMemo(
    () => normalizeStudyChatState(initialPlanData?._study_chat),
    // Hydrate once per mounted session key
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [sidebarOpen, setSidebarOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth > 1024 : true),
  );
  const [viewMode, setViewMode] = useState('chat'); // 'chat' | 'board' | 'print'
  const [boardVariant, setBoardVariant] = useState(() => (initialChatState.boardSummary ? 'chalkboard15' : 'full'));
  const [actionsOpen, setActionsOpen] = useState(false);
  const [lessonMinutes, setLessonMinutes] = useState(40);
  const [scanMode, setScanMode] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState('');
  const [highlightedSectionId, setHighlightedSectionId] = useState('');
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [speakingKey, setSpeakingKey] = useState('');
  const [revealedMap, setRevealedMap] = useState({});
  const [statusMap, setStatusMap] = useState({});
  const [isLearnShell] = useState(
    () => typeof document !== 'undefined' && Boolean(document.querySelector('.learn-app-root')),
  );

  // Dual-Mode Copilot & lightweight persisted state
  const [currentPlan, setCurrentPlan] = useState(() => initialPlanData || null);
  const [chatTurns, setChatTurns] = useState(() => initialChatState.turns);
  const [undoStack, setUndoStack] = useState(() => initialChatState.undoStack);
  const [boardSummary, setBoardSummary] = useState(() => initialChatState.boardSummary);
  const [notesLocked, setNotesLocked] = useState(() => Boolean(initialChatState.notesLocked));
  const [chatMode, setChatMode] = useState('ask'); // 'ask' (read-only default) | 'edit' (propose diffs)
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [chatBusyLabel, setChatBusyLabel] = useState('');
  const [refiningSectionIndex, setRefiningSectionIndex] = useState(null);
  const [refineError, setRefineError] = useState('');
  const [quizCount, setQuizCount] = useState(5);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isGeneratingBoard, setIsGeneratingBoard] = useState(false);

  // Simulated thinking & high-speed character streaming state
  const [thoughtSeconds, setThoughtSeconds] = useState(0);
  const [thinkingExpanded, setThinkingExpanded] = useState(isGenerating);
  const [streamChars, setStreamChars] = useState(null);
  const [isPostHocPaused, setIsPostHocPaused] = useState(false);
  const [hasStreamed, setHasStreamed] = useState(false);

  const isLiveStreaming = Boolean(isGenerating && liveStreamStatus === 'streaming');
  const isLiveStopped = Boolean(!isGenerating && liveStreamStatus === 'stopped');
  const isLiveStoppedEmpty = Boolean(!isGenerating && liveStreamStatus === 'stopped_empty');
  const isLiveInterrupted = Boolean(!isGenerating && liveStreamStatus === 'interrupted');
  const isLivePausedOrInterrupted = isLiveStopped || isLiveStoppedEmpty || isLiveInterrupted;
  const isThinking = Boolean(isGenerating && !isLiveStreaming);

  // Cleanup active chat abort controller & highlight timer on unmount
  useEffect(() => () => {
    chatAbortRef.current?.abort();
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
  }, []);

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
      setCurrentPlan(initialPlanData);
      const hydrated = normalizeStudyChatState(initialPlanData?._study_chat);
      setChatTurns(hydrated.turns);
      setUndoStack(hydrated.undoStack);
      setBoardSummary(hydrated.boardSummary);
      setNotesLocked(Boolean(hydrated.notesLocked));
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
        setIsPostHocPaused(false);
      } else {
        setHasStreamed(true);
        setIsPostHocPaused(false);
        setStreamChars(0);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isGenerating, initialPlanData, streamedLive]);

  const activePlanData = currentPlan || initialPlanData;
  const adapted = useMemo(() => adaptStudyNotes(activePlanData), [activePlanData]);
  const totalStreamChars = useMemo(
    () => (!isGenerating && !isLivePausedOrInterrupted && adapted.hasContent ? countAdaptedChars(adapted) : 0),
    [isGenerating, isLivePausedOrInterrupted, adapted],
  );
  const isPostHocStreaming = Boolean(
    !isGenerating
    && !isLivePausedOrInterrupted
    && streamChars !== null
    && totalStreamChars > 0
    && streamChars < totalStreamChars,
  );
  const isPostHocRunning = isPostHocStreaming && !isPostHocPaused;
  const isStreaming = isLiveStreaming || isPostHocRunning;

  // Adaptive high-speed character streaming loop (~260–620 chars/sec) for non-SSE fallback
  useEffect(() => {
    if (!isPostHocRunning || totalStreamChars <= 0) return undefined;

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
        setIsPostHocPaused(false);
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
  }, [isPostHocRunning, totalStreamChars]);

  const displayMeta = useMemo(
    () => (isGenerating || isLivePausedOrInterrupted ? {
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
    [isGenerating, isLivePausedOrInterrupted, pendingMeta, adapted.meta],
  );

  const liveAdaptedResult = useMemo(
    () => ((isLiveStreaming || isLiveStopped || isLiveInterrupted) && Array.isArray(liveStreamBlocks)
      ? liveBlocksToAdapted(liveStreamBlocks, displayMeta, { isStreaming: isLiveStreaming })
      : null),
    [isLiveStreaming, isLiveStopped, isLiveInterrupted, liveStreamBlocks, displayMeta],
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
  const activeBoardData = boardVariant === 'chalkboard15' && boardSummary ? boardSummary : boardCopy;

  const resolvedActiveSectionId = activeSectionId || outline[0]?.id || '';
  const activeSpeakingKey = speech.speaking ? speakingKey : '';
  const isBusy = isChatStreaming || refiningSectionIndex !== null || isGeneratingQuiz || isGeneratingBoard;

  const resolvedPlanId = planId || activePlanData?.plan_id || '';
  const isLocalPlan = !resolvedPlanId || String(resolvedPlanId).startsWith('local_');
  const numericPlanId = !isLocalPlan && Number.isInteger(Number(resolvedPlanId)) ? Number(resolvedPlanId) : null;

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

  // Track scroll position for floating scroll-to-bottom button.
  // Only mark userScrolledUpRef when the user actively scrolls upward; never flip
  // it on layout growth from newly appended chat turns or streaming tokens.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller) return undefined;
    lastScrollTopRef.current = scroller.scrollTop;
    const handleScroll = () => {
      const currentTop = scroller.scrollTop;
      const distanceFromBottom = scroller.scrollHeight - currentTop - scroller.clientHeight;
      setShowScrollDown(distanceFromBottom > 180);
      if (currentTop < lastScrollTopRef.current - 4 && distanceFromBottom > 72) {
        userScrolledUpRef.current = true;
      } else if (distanceFromBottom <= 48) {
        userScrolledUpRef.current = false;
      }
      lastScrollTopRef.current = currentTop;
    };
    const initialDist = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    setShowScrollDown(initialDist > 180);
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, [viewMode]);

  // Auto-follow streaming / thinking / chat output unless the user scrolled up manually
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller) return;
    if ((isGenerating || isStreaming || isChatStreaming) && !userScrolledUpRef.current) {
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      lastScrollTopRef.current = scroller.scrollTop;
      setShowScrollDown(false);
    }
  }, [streamChars, liveStreamBlocks, chatTurns, isGenerating, isStreaming, isChatStreaming, viewMode]);

  // Settle cleanly at the bottom when initial generation completes or a new chat turn lands
  useEffect(() => {
    const scroller = scrollRef.current;
    if (viewMode !== 'chat' || !scroller || userScrolledUpRef.current) return undefined;
    if (chatTurns.length === 0 && !isBusy && !hasStreamed) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      if (userScrolledUpRef.current) return;
      scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight;
      lastScrollTopRef.current = scroller.scrollTop;
      setShowScrollDown(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [chatTurns.length, isBusy, isStreaming, hasStreamed, viewMode]);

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

  const pulseSectionHighlight = useCallback((domId) => {
    if (!domId) return;
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    setHighlightedSectionId(domId);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSectionId('');
      highlightTimerRef.current = null;
    }, 2400);
  }, []);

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

  const handleJumpToSlot = useCallback((slotId) => {
    const domId = slotIdToDomId(slotId, adapted);
    if (!domId) {
      notesTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    scrollToSection(domId);
    pulseSectionHighlight(domId);
  }, [adapted, scrollToSection, pulseSectionHighlight]);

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
    if (isChatStreaming) {
      chatStoppedRef.current = true;
      chatAbortRef.current?.abort();
      return;
    }
    if (isGenerating) {
      if (onStopGeneration) {
        onStopGeneration();
      } else {
        onCancelGeneration?.();
      }
      return;
    }
    if (isPostHocRunning) {
      setIsPostHocPaused(true);
    }
  }, [isChatStreaming, isGenerating, isPostHocRunning, onStopGeneration, onCancelGeneration]);

  const handleContinueInitialNotes = useCallback(() => {
    userScrolledUpRef.current = false;
    if (isPostHocPaused) {
      setIsPostHocPaused(false);
      return;
    }
    onContinueGeneration?.();
  }, [isPostHocPaused, onContinueGeneration]);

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
    () => copyWithFeedback('board', activeBoardData.plainText),
    [activeBoardData, copyWithFeedback],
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

  const buildCurrentStudyNotesSnapshot = useCallback(() => {
    if (activePlanData?.study_notes && typeof activePlanData.study_notes === 'object') {
      return activePlanData.study_notes;
    }
    return {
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
    };
  }, [activePlanData?.study_notes, adapted.topic, adapted.introduction, sections, keyWords, examples, activity, summary, reviewQuestions]);

  const persistNextPlan = useCallback((nextPlan) => {
    setCurrentPlan(nextPlan);
    onPlanUpdated?.(nextPlan);
    if (isLocalPlan && nextPlan) {
      try {
        savePublicPlan(nextPlan);
      } catch (err) {
        console.warn('Could not persist updated study notes to localStorage:', err);
      }
    }
  }, [isLocalPlan, onPlanUpdated]);

  const runCopilotStream = useCallback(async ({
    message = '',
    explicitIntent = '',
    targetSlotId = '',
    chatModeOverride = null,
    questionCount = quizCount,
    displayUserText = null,
    stayInBoardView = false,
    continueFromTurn = null,
  }) => {
    if (isBusy || isGenerating || isStreaming) return;
    if (!stayInBoardView && viewMode !== 'chat') setViewMode('chat');

    const isContinuingTurn = Boolean(continueFromTurn && continueFromTurn.id);
    const resolvedMode = notesLocked ? 'ask' : (chatModeOverride || chatMode || 'ask');
    const snapshot = buildCurrentStudyNotesSnapshot();
    const isAuthenticated = Boolean(useAuthStore.getState().accessToken);
    const usePublicEndpoint = !isAuthenticated || !numericPlanId;

    const controller = new AbortController();
    chatAbortRef.current = controller;
    chatStoppedRef.current = false;
    userScrolledUpRef.current = false;
    setRefineError('');
    setIsChatStreaming(true);
    if (explicitIntent === 'generate_quiz') setIsGeneratingQuiz(true);
    if (explicitIntent === 'board_summary') setIsGeneratingBoard(true);
    setChatBusyLabel(
      isContinuingTurn
        ? 'Continuing response…'
        : explicitIntent === 'generate_quiz'
          ? `Creating ${questionCount}-question class exercise…`
          : explicitIntent === 'board_summary'
            ? 'Distilling 15-minute chalkboard summary…'
            : explicitIntent === 'patch_slot' || explicitIntent === 'append_example' || resolvedMode === 'edit'
              ? 'Drafting proposed revision…'
              : 'Thinking…',
    );

    const existingPartialText = isContinuingTurn ? String(continueFromTurn.text || '') : '';
    const retryPayload = {
      message,
      explicitIntent,
      targetSlotId,
      chatModeOverride,
      questionCount,
      displayUserText,
      stayInBoardView,
    };

    const userBubbleText = isContinuingTurn ? '' : (displayUserText !== null ? displayUserText : message);
    const optimisticUserTurn = userBubbleText
      ? { id: makeTurnId('user'), role: 'user', text: userBubbleText, created_at: Date.now() }
      : null;
    const streamTurnId = isContinuingTurn ? continueFromTurn.id : makeTurnId('stream');
    liveStreamTurnTextRef.current = existingPartialText;

    const baseTurnsBefore = chatTurns;
    if (isContinuingTurn) {
      setChatTurns((prev) => prev.map((t) => (
        t.id === streamTurnId
          ? { ...t, kind: 'streaming', isStreaming: true, stopped: false, hasPartialContent: false }
          : t
      )));
    } else {
      const streamingPlaceholder = {
        id: streamTurnId,
        role: 'assistant',
        kind: 'streaming',
        text: '',
        preview: '',
        slot_label: '',
        isStreaming: true,
        retryPayload,
      };
      setChatTurns((prev) => [
        ...prev,
        ...(optimisticUserTurn ? [optimisticUserTurn] : []),
        streamingPlaceholder,
      ]);
    }

    try {
      const complete = await streamStudyNotesChat(
        {
          plan_id: numericPlanId || undefined,
          chat_mode: isContinuingTurn ? 'ask' : resolvedMode,
          chat_session_token: usePublicEndpoint ? (activePlanData?._chat_token || undefined) : undefined,
          message,
          explicit_intent: isContinuingTurn ? 'ask' : (explicitIntent || undefined),
          target_slot_id: targetSlotId || undefined,
          question_count: questionCount,
          ...(isContinuingTurn && existingPartialText
            ? { continue_partial_reply: existingPartialText }
            : {}),
          study_notes: snapshot,
          recent_turns: baseTurnsBefore
            .filter((t) => !isContinuingTurn || t.id !== streamTurnId)
            .slice(-6)
            .map((t) => ({
              role: t.role,
              intent: t.intent,
              slot_id: t.slot_id,
              text: t.text,
            })),
          curriculum_metadata: {
            subject: meta.subject,
            level: meta.level,
            indicator_id: activePlanData?.curriculum_metadata?.indicator_id,
            indicator_code: meta.indicatorCode,
            indicator_description: meta.indicatorDescription,
            language_variant: meta.languageVariant || activePlanData?.curriculum_metadata?.language_variant || '',
          },
        },
        {
          isPublic: usePublicEndpoint,
          signal: controller.signal,
          onEvent: ({ event, data }) => {
            if (event === 'meta') {
              const intent = data?.intent || '';
              if (intent === 'ask') {
                setChatBusyLabel(isContinuingTurn ? 'Continuing response…' : 'Answering…');
              } else if (intent === 'patch_slot' || intent === 'append_example') {
                setChatBusyLabel(`Drafting proposal for ${data?.slot_label || 'section'}…`);
                setChatTurns((prev) => prev.map((t) => (
                  t.id === streamTurnId ? { ...t, slot_label: data?.slot_label || '' } : t
                )));
              } else if (intent === 'generate_quiz') {
                setChatBusyLabel(`Creating ${data?.question_count || questionCount}-question class exercise…`);
              } else if (intent === 'board_summary') {
                setChatBusyLabel('Distilling 15-minute chalkboard summary…');
              }
              return;
            }
            if (event === 'reply_delta' && data?.text) {
              liveStreamTurnTextRef.current = `${liveStreamTurnTextRef.current}${data.text}`;
              const nextText = liveStreamTurnTextRef.current;
              setChatTurns((prev) => prev.map((t) => (
                t.id === streamTurnId ? { ...t, text: nextText } : t
              )));
              return;
            }
            if (event === 'patch_delta' && data?.text && data?.slot_id !== 'board_summary') {
              setChatTurns((prev) => prev.map((t) => (
                t.id === streamTurnId ? { ...t, preview: `${t.preview || ''}${data.text}` } : t
              )));
            }
          },
        },
      );

      const finalTurn = complete?.turn || {
        id: isContinuingTurn ? streamTurnId : makeTurnId(complete?.intent || 'reply'),
        role: 'assistant',
        kind: complete?.intent === 'refuse_off_topic' ? 'refused' : complete?.intent === 'ask' ? 'ask' : 'reply',
        intent: complete?.intent || 'ask',
        text: complete?.reply || liveStreamTurnTextRef.current || 'Done.',
        created_at: Date.now(),
      };

      const nextTurns = isContinuingTurn
        ? baseTurnsBefore.map((t) => (t.id === streamTurnId ? { ...finalTurn, id: streamTurnId } : t)).slice(-MAX_STORED_CHAT_TURNS)
        : [
            ...baseTurnsBefore,
            ...(optimisticUserTurn ? [optimisticUserTurn] : []),
            finalTurn,
          ].slice(-MAX_STORED_CHAT_TURNS);

      // CRITICAL: Never auto-mutate study_notes on patch_proposal, ask, refuse_off_topic, or board_summary!
      let nextStudyNotes = snapshot;
      let nextUndoStack = undoStack;
      let nextBoardSummary = boardSummary;

      if (
        (complete?.intent === 'patch_slot' || complete?.intent === 'append_example')
        && !complete?.requires_confirmation
        && finalTurn.kind !== 'patch_proposal'
        && complete?.slot_id
      ) {
        nextStudyNotes = applySlotPatchToNotes(snapshot, complete.slot_id, complete.patched_value);
        if (complete.undo_entry) {
          nextUndoStack = [...undoStack, complete.undo_entry].slice(-MAX_STORED_UNDO_ENTRIES);
        }
        const domId = slotIdToDomId(complete.slot_id, adapted);
        if (domId) pulseSectionHighlight(domId);
      } else if (complete?.intent === 'generate_quiz' && Array.isArray(complete?.review_questions)) {
        nextStudyNotes = applySlotPatchToNotes(snapshot, 'review_questions', complete.review_questions);
        if (complete.undo_entry) {
          nextUndoStack = [...undoStack, complete.undo_entry].slice(-MAX_STORED_UNDO_ENTRIES);
        }
        setRevealedMap({});
        setStatusMap({});
      } else if (complete?.intent === 'board_summary' && complete?.board_summary) {
        nextBoardSummary = complete.board_summary;
        setBoardSummary(nextBoardSummary);
        setBoardVariant('chalkboard15');
        if (!stayInBoardView) {
          setViewMode('board');
        }
      }

      setChatTurns(nextTurns);
      setUndoStack(nextUndoStack);

      const nextChatToken = complete?.chat_session_token || activePlanData?._chat_token;
      const nextPlanData = {
        ...activePlanData,
        ...(complete?.version ? { version: complete.version } : {}),
        ...(nextChatToken ? { _chat_token: nextChatToken } : {}),
        study_notes: nextStudyNotes,
        edits: {},
        _study_chat: serializeStudyChatState({
          turns: nextTurns,
          undoStack: nextUndoStack,
          boardSummary: nextBoardSummary,
          notesLocked,
        }),
      };
      persistNextPlan(nextPlanData);
    } catch (error) {
      if (error?.name === 'AbortError') {
        const partialText = liveStreamTurnTextRef.current || '';
        const hasPartialContent = Boolean(partialText.trim());
        chatStoppedRef.current = false;
        setChatTurns((prev) => prev.map((t) => (
          t.id === streamTurnId
            ? {
                ...t,
                kind: 'stopped',
                text: partialText,
                stopped: true,
                isStreaming: false,
                hasPartialContent,
                retryPayload,
              }
            : t
        )));
        return;
      }
      const errMsg = error?.data?.detail || error?.data?.error || error?.message || 'Could not complete your request right now. Please try again.';
      setRefineError(errMsg);
      setChatTurns([
        ...baseTurnsBefore,
        ...(optimisticUserTurn ? [optimisticUserTurn] : []),
        { id: makeTurnId('error'), role: 'assistant', kind: 'error', text: errMsg },
      ].slice(-MAX_STORED_CHAT_TURNS));
    } finally {
      chatAbortRef.current = null;
      chatStoppedRef.current = false;
      liveStreamTurnTextRef.current = '';
      setIsChatStreaming(false);
      setIsGeneratingQuiz(false);
      setIsGeneratingBoard(false);
      setRefiningSectionIndex(null);
      setChatBusyLabel('');
    }
  }, [
    isBusy,
    isGenerating,
    isStreaming,
    viewMode,
    notesLocked,
    chatMode,
    quizCount,
    buildCurrentStudyNotesSnapshot,
    numericPlanId,
    chatTurns,
    meta,
    activePlanData,
    undoStack,
    boardSummary,
    adapted,
    pulseSectionHighlight,
    persistNextPlan,
  ]);

  const handleContinueChatTurn = useCallback((turn) => {
    if (!turn?.retryPayload || isBusy || isGenerating || isStreaming) return;
    void runCopilotStream({
      ...turn.retryPayload,
      continueFromTurn: turn,
    });
  }, [runCopilotStream, isBusy, isGenerating, isStreaming]);

  const handleRetryChatTurn = useCallback((turn) => {
    if (!turn?.retryPayload || isBusy || isGenerating || isStreaming) return;
    setChatTurns((prev) => prev.filter((t) => t.id !== turn.id));
    void runCopilotStream({
      ...turn.retryPayload,
      displayUserText: '',
    });
  }, [runCopilotStream, isBusy, isGenerating, isStreaming]);

  const handleSubmitChatMessage = useCallback((instruction) => {
    void runCopilotStream({ message: instruction });
  }, [runCopilotStream]);

  const handleSubmitEditPreset = useCallback((instruction) => {
    if (notesLocked) return;
    void runCopilotStream({ message: instruction, chatModeOverride: 'edit' });
  }, [notesLocked, runCopilotStream]);

  const handleQuickAction = useCallback((item) => {
    if (!item) return;
    if (item.kind === 'generate_quiz') {
      const count = item.questionCount || quizCount;
      setQuizCount(count);
      void runCopilotStream({
        explicitIntent: 'generate_quiz',
        questionCount: count,
        message: '',
        displayUserText: `Create a ${count}-question class exercise`,
      });
      return;
    }
    if (item.kind === 'board_summary') {
      if (boardSummary) {
        setBoardVariant('chalkboard15');
        setViewMode('board');
        return;
      }
      void runCopilotStream({
        explicitIntent: 'board_summary',
        message: '',
        displayUserText: 'Create a 15-minute chalkboard summary',
      });
      return;
    }
    if (item.kind === 'append_example') {
      if (notesLocked) return;
      void runCopilotStream({
        explicitIntent: 'append_example',
        targetSlotId: 'examples:append',
        chatModeOverride: 'edit',
        message: item.instruction,
        displayUserText: item.label,
      });
      return;
    }
    if (item.kind === 'edit_message') {
      if (notesLocked) return;
      void runCopilotStream({
        chatModeOverride: 'edit',
        message: item.instruction,
        displayUserText: item.label,
      });
    }
  }, [quizCount, boardSummary, notesLocked, runCopilotStream]);

  const handleGenerateQuiz = useCallback((countOverride) => {
    const count = Number.isInteger(countOverride) ? countOverride : quizCount;
    setQuizCount(count);
    void runCopilotStream({
      explicitIntent: 'generate_quiz',
      questionCount: count,
      message: '',
      displayUserText: `Create a ${count}-question class exercise`,
    });
  }, [quizCount, runCopilotStream]);

  const handleOpenOrGenerateBoardSummary = useCallback((stayInBoardView = false) => {
    if (boardSummary) {
      setBoardVariant('chalkboard15');
      setViewMode('board');
      return;
    }
    void runCopilotStream({
      explicitIntent: 'board_summary',
      message: '',
      displayUserText: stayInBoardView ? '' : 'Create a 15-minute chalkboard summary',
      stayInBoardView,
    });
  }, [boardSummary, runCopilotStream]);

  const handleRefineSection = useCallback((sectionIndex, instruction) => {
    const targetSection = sections[sectionIndex];
    if (!targetSection || isBusy || notesLocked) return;
    setRefiningSectionIndex(sectionIndex);
    void runCopilotStream({
      explicitIntent: 'patch_slot',
      targetSlotId: `section:${sectionIndex}`,
      chatModeOverride: 'edit',
      message: instruction,
      displayUserText: `Propose edit for “${targetSection.heading}”: ${instruction}`,
    });
  }, [sections, isBusy, notesLocked, runCopilotStream]);

  const handleApplyPatchProposal = useCallback(async (turn) => {
    if (isBusy || notesLocked || !turn?.slot_id || turn.proposal_status !== 'pending') return;
    const snapshot = buildCurrentStudyNotesSnapshot();
    const undoEntry = createUndoRecordForSlot(snapshot, turn.slot_id, turn.slot_label || '', {
      ...(turn.undo_chat_token ? { undo_chat_token: turn.undo_chat_token } : {}),
    });
    const nextStudyNotes = applySlotPatchToNotes(snapshot, turn.slot_id, turn.patched_value);
    const nextUndoStack = [...undoStack, undoEntry].slice(-MAX_STORED_UNDO_ENTRIES);
    const nextTurns = chatTurns.map((item) => (
      item.id === turn.id
        ? { ...item, kind: 'patch', proposal_status: 'applied', undo_id: undoEntry.id, undone: false }
        : item
    ));

    setUndoStack(nextUndoStack);
    setChatTurns(nextTurns);

    const nextChatToken = turn.applied_chat_token || activePlanData?._chat_token;
    const nextPlanData = {
      ...activePlanData,
      ...(nextChatToken ? { _chat_token: nextChatToken } : {}),
      study_notes: nextStudyNotes,
      edits: {},
      _study_chat: serializeStudyChatState({
        turns: nextTurns,
        undoStack: nextUndoStack,
        boardSummary,
        notesLocked,
      }),
    };
    persistNextPlan(nextPlanData);

    const domId = slotIdToDomId(turn.slot_id, adapted);
    if (domId) pulseSectionHighlight(domId);

    const isAuthenticated = Boolean(useAuthStore.getState().accessToken);
    if (numericPlanId && isAuthenticated) {
      syncStudyNotesChatState(numericPlanId, {
        action: 'apply_patch',
        slot_id: turn.slot_id,
        slot_label: turn.slot_label,
        patched_value: turn.patched_value,
        turn_id: turn.id,
      }).catch((err) => {
        console.warn('Could not sync applied patch proposal to server:', err);
      });
    }
  }, [
    isBusy,
    notesLocked,
    buildCurrentStudyNotesSnapshot,
    undoStack,
    chatTurns,
    activePlanData,
    boardSummary,
    persistNextPlan,
    adapted,
    pulseSectionHighlight,
    numericPlanId,
  ]);

  const handleDismissPatchProposal = useCallback((turn) => {
    if (isBusy || !turn?.id || turn.proposal_status !== 'pending') return;
    const nextTurns = chatTurns.map((item) => (
      item.id === turn.id ? { ...item, proposal_status: 'dismissed' } : item
    ));
    setChatTurns(nextTurns);

    const nextPlanData = {
      ...activePlanData,
      _study_chat: serializeStudyChatState({
        turns: nextTurns,
        undoStack,
        boardSummary,
        notesLocked,
      }),
    };
    persistNextPlan(nextPlanData);

    const isAuthenticated = Boolean(useAuthStore.getState().accessToken);
    if (numericPlanId && isAuthenticated) {
      syncStudyNotesChatState(numericPlanId, {
        action: 'dismiss_patch',
        turn_id: turn.id,
      }).catch((err) => {
        console.warn('Could not sync dismissed patch proposal to server:', err);
      });
    }
  }, [
    isBusy,
    chatTurns,
    activePlanData,
    undoStack,
    boardSummary,
    notesLocked,
    persistNextPlan,
    numericPlanId,
  ]);

  const handleToggleNotesLocked = useCallback(() => {
    setNotesLocked((prev) => {
      const next = !prev;
      if (next) setChatMode('ask');
      const nextPlanData = {
        ...activePlanData,
        _study_chat: serializeStudyChatState({
          turns: chatTurns,
          undoStack,
          boardSummary,
          notesLocked: next,
        }),
      };
      persistNextPlan(nextPlanData);
      return next;
    });
  }, [activePlanData, chatTurns, undoStack, boardSummary, persistNextPlan]);

  const handleUndo = useCallback(async (undoId) => {
    if (isBusy || !undoStack.length) return;
    const targetIdx = undoId
      ? undoStack.findIndex((entry) => String(entry.id) === String(undoId))
      : undoStack.length - 1;
    if (targetIdx < 0) return;

    const entry = undoStack[targetIdx];
    const snapshot = buildCurrentStudyNotesSnapshot();
    const revertedNotes = applyUndoEntryToNotes(snapshot, entry);
    const nextUndoStack = undoStack.filter((_, idx) => idx !== targetIdx);
    const nextTurns = chatTurns.map((turn) => (
      String(turn.undo_id || '') === String(entry.id) ? { ...turn, undone: true } : turn
    ));

    setUndoStack(nextUndoStack);
    setChatTurns(nextTurns);

    const nextChatToken = entry.undo_chat_token || activePlanData?._chat_token;
    const nextPlanData = {
      ...activePlanData,
      ...(nextChatToken ? { _chat_token: nextChatToken } : {}),
      study_notes: revertedNotes,
      edits: {},
      _study_chat: serializeStudyChatState({
        turns: nextTurns,
        undoStack: nextUndoStack,
        boardSummary,
        notesLocked,
      }),
    };
    persistNextPlan(nextPlanData);

    const domId = slotIdToDomId(entry.slot_id, adapted);
    if (domId) pulseSectionHighlight(domId);

    const isAuthenticated = Boolean(useAuthStore.getState().accessToken);
    if (numericPlanId && isAuthenticated) {
      syncStudyNotesChatState(numericPlanId, { action: 'undo', undo_id: entry.id }).catch((err) => {
        console.warn('Could not sync study chat undo to server:', err);
      });
    }
  }, [
    isBusy,
    undoStack,
    buildCurrentStudyNotesSnapshot,
    chatTurns,
    activePlanData,
    boardSummary,
    notesLocked,
    persistNextPlan,
    adapted,
    pulseSectionHighlight,
    numericPlanId,
  ]);

  const handleInsertAnswerToNotes = useCallback(async (turn) => {
    if (isBusy || notesLocked || !turn?.text || turn.inserted) return;
    const snapshot = buildCurrentStudyNotesSnapshot();
    const slotId = turn.suggested_slot_id || (sections.length ? 'section:0' : 'overview');
    const slotLabel = turn.suggested_slot_label || '';
    const { studyNotes: nextStudyNotes, undoEntry } = insertAnswerIntoSlot(snapshot, slotId, turn.text, slotLabel);
    if (!undoEntry) return;

    const enrichedUndo = turn.undo_chat_token
      ? { ...undoEntry, undo_chat_token: turn.undo_chat_token }
      : undoEntry;
    const nextUndoStack = [...undoStack, enrichedUndo].slice(-MAX_STORED_UNDO_ENTRIES);
    const nextTurns = chatTurns.map((item) => (
      item.id === turn.id ? { ...item, inserted: true, undo_id: enrichedUndo.id } : item
    ));

    setUndoStack(nextUndoStack);
    setChatTurns(nextTurns);

    const nextChatToken = turn.inserted_chat_token || activePlanData?._chat_token;
    const nextPlanData = {
      ...activePlanData,
      ...(nextChatToken ? { _chat_token: nextChatToken } : {}),
      study_notes: nextStudyNotes,
      edits: {},
      _study_chat: serializeStudyChatState({
        turns: nextTurns,
        undoStack: nextUndoStack,
        boardSummary,
        notesLocked,
      }),
    };
    persistNextPlan(nextPlanData);

    const domId = slotIdToDomId(enrichedUndo.slot_id, adapted);
    if (domId) pulseSectionHighlight(domId);

    const isAuthenticated = Boolean(useAuthStore.getState().accessToken);
    if (numericPlanId && isAuthenticated) {
      syncStudyNotesChatState(numericPlanId, {
        action: 'insert_note',
        turn_id: turn.id,
        slot_id: enrichedUndo.slot_id,
        text: turn.text,
      }).catch((err) => {
        console.warn('Could not sync inserted answer to server:', err);
      });
    }
  }, [
    isBusy,
    notesLocked,
    buildCurrentStudyNotesSnapshot,
    sections.length,
    undoStack,
    chatTurns,
    activePlanData,
    boardSummary,
    persistNextPlan,
    adapted,
    pulseSectionHighlight,
    numericPlanId,
  ]);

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
          hasContent={!isGenerating && !isLivePausedOrInterrupted && adapted.hasContent}
          chatEnabled={chatEnabled}
          notesLocked={notesLocked}
          onToggleNotesLocked={handleToggleNotesLocked}
          copiedKey={copiedKey}
          isLearnShell={isLearnShell}
          onRefinePreset={handleSubmitEditPreset}
          onGenerateQuiz={handleGenerateQuiz}
          onGenerateBoardSummary={() => handleOpenOrGenerateBoardSummary(false)}
          onCopyPlain={handleCopyPlain}
          onCopyWhatsApp={handleCopyWhatsApp}
          onSwitchToClassic={onSwitchToClassic}
        />

        {isFromOrientation && (
          <OrientationNextTaskBar
            stepId={orientationStep || 'study_note'}
            artifactRef={planId ? String(planId) : ''}
            isGenerating={isGenerating || isStreaming}
            isReady={!isGenerating && !isStreaming && adapted.hasContent}
            compact
          />
        )}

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
        ) : !isGenerating && !isLivePausedOrInterrupted && !adapted.hasContent ? (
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

              <div className="gptn-board-mode-bar">
                <div className="gptn-board-meta">
                  <span>
                    {boardVariant === 'chalkboard15' && boardSummary
                      ? '15-Min Chalkboard Summary'
                      : 'Chalkboard / Exercise Book Copy'}
                  </span>
                  <span>·</span>
                  <span>{activeBoardData.wordCount} words</span>
                  <span>·</span>
                  <span>~{activeBoardData.copyMinutes} min to copy</span>
                </div>

                {chatEnabled && (
                  <div className="gptn-board-mode-seg" role="group" aria-label="Board copy length">
                    <button
                      type="button"
                      className={`gptn-board-mode-btn${boardVariant === 'full' ? ' is-active' : ''}`}
                      aria-pressed={boardVariant === 'full'}
                      onClick={() => setBoardVariant('full')}
                    >
                      <span>Full Notes</span>
                    </button>
                    <button
                      type="button"
                      className={`gptn-board-mode-btn${boardVariant === 'chalkboard15' && boardSummary ? ' is-active' : ''}`}
                      aria-pressed={boardVariant === 'chalkboard15' && Boolean(boardSummary)}
                      disabled={isGeneratingBoard || isChatStreaming}
                      onClick={() => {
                        if (boardSummary) {
                          setBoardVariant('chalkboard15');
                        } else {
                          handleOpenOrGenerateBoardSummary(true);
                        }
                      }}
                    >
                      {isGeneratingBoard ? (
                        <>
                          <LoaderCircle size={13} className="gptn-spin" aria-hidden="true" />
                          <span>Distilling…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={13} aria-hidden="true" />
                          <span>15-Min Chalkboard</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <h1 className="gptn-topic-title">
                <StreamingNoteText value={activeBoardData.topic} />
              </h1>
              {activeBoardData.intro && (
                <p className="gptn-paragraph">
                  <StreamingNoteText value={activeBoardData.intro} />
                </p>
              )}

              {(activeBoardData.sections || []).map((sec, idx) => (
                <section key={sec.id || idx} className="gptn-section">
                  <h2 className="gptn-heading">{idx + 1}. {sec.heading}</h2>
                  {sec.kind === 'table' && sec.table ? (
                    <div className="gptn-table-wrap">
                      <table className="gptn-md-table">
                        <thead>
                          <tr>
                            {sec.table.columns.map((col, cIdx) => (
                              <th key={cIdx}><StreamingNoteText value={col} /></th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sec.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td key={cIdx}><StreamingNoteText value={cell} /></td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <ul className="gptn-bullet-list">
                      {(sec.points || []).map((point, pIdx) => (
                        <li key={pIdx}><StreamingNoteText value={point} /></li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              {(activeBoardData.examples || []).length > 0 && (
                <section className="gptn-section">
                  <h2 className="gptn-heading">Examples</h2>
                  <ol className="gptn-ordered-list">
                    {activeBoardData.examples.map((ex, idx) => (
                      <li key={idx}><StreamingNoteText value={ex.raw} /></li>
                    ))}
                  </ol>
                </section>
              )}

              {(activeBoardData.keyWords || []).length > 0 && (
                <section className="gptn-section">
                  <h2 className="gptn-heading">Key Words</h2>
                  <dl className="gptn-glossary-list">
                    {activeBoardData.keyWords.map((kw, idx) => (
                      <div key={idx} className="gptn-glossary-row">
                        <dt><StreamingNoteText value={kw.term} /></dt>
                        <dd><StreamingNoteText value={kw.meaning} /></dd>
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
              highlightedSectionId={highlightedSectionId}
              scanMode={scanMode}
              undoStack={undoStack}
              chatTurns={chatTurns}
              latestQuizTurnId={latestQuizTurnId}
              isBusy={isBusy}
              isChatStreaming={isChatStreaming}
              chatBusyLabel={chatBusyLabel}
              isGenerating={isGenerating}
              isThinking={isThinking}
              isStreaming={isStreaming}
              isPostHocPaused={isPostHocPaused}
              hasStreamed={hasStreamed}
              chatEnabled={chatEnabled}
              liveStreamStatus={liveStreamStatus}
              liveThinkingLabel={liveThinkingLabel}
              onRetryGeneration={onRetryGeneration}
              onContinueGeneration={handleContinueInitialNotes}
              onContinueChatTurn={handleContinueChatTurn}
              onRetryChatTurn={handleRetryChatTurn}
              activeFieldId={streamSlice.activeFieldId}
              thoughtSeconds={thoughtSeconds}
              thinkingExpanded={thinkingExpanded}
              onToggleThinkingExpanded={() => setThinkingExpanded((prev) => !prev)}
              thinkingMeta={displayMeta}
              autoRetryState={autoRetryState}
              isGeneratingQuiz={isGeneratingQuiz}
              refiningSectionIndex={refiningSectionIndex}
              quizCount={quizCount}
              copiedKey={copiedKey}
              speechSupported={speech.supported}
              activeSpeakingKey={activeSpeakingKey}
              revealedMap={revealedMap}
              statusMap={statusMap}
              actionDockContent={actionDockContent}
              onSelectSection={scrollToSection}
              onJumpToSlot={handleJumpToSlot}
              onJumpToNotesTop={scrollToNotesTop}
              onCopyPlain={handleCopyPlain}
              onCopySection={handleCopySection}
              onToggleSpeak={handleToggleSpeak}
              onUndo={handleUndo}
              notesLocked={notesLocked}
              onApplyPatchProposal={handleApplyPatchProposal}
              onDismissPatchProposal={handleDismissPatchProposal}
              onInsertAnswerToNotes={handleInsertAnswerToNotes}
              onOpenBoardSummary={() => handleOpenOrGenerateBoardSummary(false)}
              onToggleActions={() => setActionsOpen((prev) => !prev)}
              onRefineSection={notesLocked ? null : handleRefineSection}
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
              isChatStreaming={isChatStreaming}
              chatEnabled={chatEnabled && !isLivePausedOrInterrupted}
              chatMode={chatMode}
              onChangeChatMode={setChatMode}
              notesLocked={notesLocked}
              chatTurnsCount={chatTurns.length}
              errorMessage={refineError}
              showScrollDown={showScrollDown}
              onScrollDown={scrollToBottom}
              onStop={handleStop}
              onSubmitInstruction={handleSubmitChatMessage}
              onQuickAction={handleQuickAction}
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
  onPlanUpdated = null,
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
  onStopGeneration = null,
  onContinueGeneration = null,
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
      planId={selectedRecent && selectedRecent.baseKey === propPlanKey ? selectedRecent.key : planId}
      activePlanKey={activePlanKey}
      recentNotes={recentNotes}
      onSelectRecentNote={handleSelectRecentNote}
      onPlanUpdated={onPlanUpdated}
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
      onStopGeneration={onStopGeneration}
      onContinueGeneration={onContinueGeneration}
      liveStreamBlocks={liveStreamBlocks}
      liveStreamStatus={liveStreamStatus}
      liveThinkingLabel={liveThinkingLabel}
      streamedLive={streamedLive}
      chatEnabled={chatEnabled}
      onRetryGeneration={onRetryGeneration}
    />
  );
}
