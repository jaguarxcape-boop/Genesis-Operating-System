import React, { useState, useEffect, useRef, useCallback } from 'react';
import JSZip from 'jszip';
import { useSearchParams } from 'react-router-dom';
import { 
  ArrowLeft,
  Sparkles, 
  BookOpen, 
  History, 
  FileText, 
  Search,
  CheckCircle2, 
  Check,
  ChevronDown,
  Info,
  Clock,
  Printer,
  Loader2,
  Trash2,
  Download,
  RotateCcw,
} from 'lucide-react';
import CurriculumSelector from './CurriculumSelector';
import LessonPlanView from './LessonPlanView';
import NotesComposer from '../../Learn/NotesStudio/composer/NotesComposer';
import { generateLessonPlan, fetchSavedLessonPlans, fetchSavedLessonPlan, persistGeneratedLessonPlan, runCopilotAction } from '../../../api/staff/lessons';
import { generateLessonPlanPublic } from '../../../api/public/lessons';
import { isLessonPlanStreamingEnabled, isStudyNotesStreamingEnabled } from '../../../api/config';
import { streamStudyNotes, streamWeeklyLessonStep } from '../../../api/lessonsStream';
import {
  compileStreamBlocksToLessonPreview,
  compileStreamBlocksToOutlinePreview,
} from './lessonStreamAdapter';
import PublicPlanFeedback from './components/PublicPlanFeedback';
import StudyNotesGeneratingView from './components/StudyNotesGeneratingView';
import WeeklyPlanReview from './components/WeeklyPlanReview';
import OrientationNextTaskBar from '../../Learn/TeacherOrientation/OrientationNextTaskBar';
import { readOrientationFromSearchParams } from '../../Learn/TeacherOrientation/orientationTracker';
import { getStarterPack } from '../../Learn/TeacherOrientation/starterPacks';
import { useSmartAutoScroll } from '../../../hooks/useSmartAutoScroll';
import JumpToLatestButton from '../../../components/Common/JumpToLatestButton';
import {
  getPublicSavedPlans,
  getPublicPlan,
  savePublicPlan,
  deletePublicPlan,
  updatePublicPlanFeedbackStatus,
  recordPublicGenerationSettings,
  updatePublicGenerationStatus,
} from '../../../utils/publicLessonStorage';
import NetlifyErrorBar from './components/NetlifyErrorBar';
import MobileToast from './components/MobileToast';
import CopilotBottomSheet from './components/CopilotBottomSheet';
import UnitRoadmapDrawer from './components/UnitRoadmapDrawer';
import MobileBottomNav from './components/MobileBottomNav';
import { playSound } from '../../../utils/soundEngine';
import {
  ACTION_VERBS,
  getOutcomeLanguageConfig,
} from './CurriculumWizard/actionVerbs';
import { resolveLessonReviewError } from './CurriculumWizard/reviewErrorMapper';
import DraftLibrary from './CurriculumWizard/DraftLibrary';
import {
  createLessonPlanDraftId,
  deleteLessonPlanDraftImages,
  deleteLocalLessonPlanDraft,
  initializeLocalLessonPlanDraftState,
  loadLocalLessonPlanDraft,
  loadLocalLessonPlanDrafts,
  saveLocalLessonPlanDraft,
  setActiveLessonPlanDraftId,
  summarizeLessonPlanDraft,
} from '../../../utils/lessonPlanDraftStorage';
import {
  deleteLessonPlanDraft,
  fetchLessonPlanDraft,
  fetchLessonPlanDrafts,
  saveLessonPlanDraft,
} from '../../../api/staff/lessons';
import './LessonPlanner.css';
import { teacherCoverageOutcomesForRetry } from './coverageOutcomes';

const WEEKLY_PROGRESS_KEY = 'genesis_weekly_plan_progress';
const withPlannerInputs = (planData, payload) => {
  const selectedDays = Array.isArray(payload?.teaching_days) ? payload.teaching_days : [];
  const teachingDays = Array.isArray(planData.teaching_days) && selectedDays.length
    ? planData.teaching_days.map((lesson, index) => (
        lesson && typeof lesson === 'object'
          ? { ...lesson, weekday: selectedDays[index] || lesson.weekday || '' }
          : lesson
      ))
    : planData.teaching_days;

  return {
    ...planData,
    ...(Array.isArray(planData.teaching_days) ? { teaching_days: teachingDays } : {}),
    _teacher_source_material:
      payload?.teacher_source_material || planData._teacher_source_material || null,
    class_duration: Number(payload?.duration_minutes) || Number(planData.class_duration) || 60,
    class_size: Number(payload?.class_size) || planData.class_size,
  };
};
const formatRateLimitWait = (seconds) => {
  const totalSeconds = Math.max(0, Math.ceil(Number(seconds) || 0));
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  if (totalSeconds >= 300) {
    const roundedMinutes = Math.ceil(totalSeconds / 60);
    return `${roundedMinutes} min`;
  }
  if (minutes && remainder) {
    return `${minutes}:${String(remainder).padStart(2, '0')}`;
  }
  if (minutes) return `${minutes}:00`;
  return `0:${String(remainder).padStart(2, '0')}`;
};
const OBSERVABLE_ACTION_VERBS = new Set(ACTION_VERBS);
const ABSTRACT_ACTION_VERBS = new Set(['appreciate', 'comprehend', 'know', 'learn', 'understand']);
const ENGLISH_LEARNER_PREFIX_RE = /^(?:learners?|students?|pupils?)\s+(?:(?:will|should|must|can|may|are)\s+)*(?:be\s+able\s+to\s+|can\s+|will\s+|should\s+|must\s+)/i;
const ASCII_THREE_IN_WORD_RE = /\b(?:[A-Za-zɛɔƐƆ]+3[A-Za-zɛɔƐƆ]*|[A-Za-zɛɔƐƆ]*3[A-Za-zɛɔƐƆ]+)\b/g;
const getLessonPerformanceIndicatorError = (item, { subject = '', languageVariant = '' } = {}) => {
  const ghConfig = getOutcomeLanguageConfig(subject, languageVariant);
  if (typeof item !== 'string' || !item.trim()) {
    return ghConfig
      ? `Add a measurable ${ghConfig.variant} performance indicator (for example, “${ghConfig.starterFrame || 'Asuafo no betumi'} ...”).`
      : 'Add an objective with a Bloom action verb and specific lesson content.';
  }
  const text = item.trim();

  if (ghConfig) {
    if (!ENGLISH_LEARNER_PREFIX_RE.test(text)) {
      const cleaned = text.replace(/[.!?]+$/, '').trim();
      if (/^(?:n\/a|na|none|nil|tbd|todo|placeholder|\.\.\.|-)$/i.test(cleaned)) {
        return `Write a specific, measurable ${ghConfig.variant} performance indicator.`;
      }
      const threeHits = (text.match(ASCII_THREE_IN_WORD_RE) || []).filter(
        (token) => !/^[Bb][1-9]$/.test(token)
          && !/^\d+(?:cm|mm|km|kg|mg|ml|hr|hrs|min|mins|sec|secs|m|g|l|s)$/i.test(token),
      );
      if (threeHits.length > 0) {
        return `Use proper ${ghConfig.variant} BGL Unicode spelling (for example “ɛ” instead of “3”).`;
      }
      if (/[.!?]\s+\S/.test(cleaned)) {
        return 'Use one concise sentence for this performance indicator.';
      }
      const words = cleaned.match(/\p{L}+/gu) || [];
      if (words.length < 3 || cleaned.length < 12) {
        return `Add specific lesson content to this ${ghConfig.variant} performance indicator.`;
      }
      return '';
    }
    const hybridMatch = /^Learners can\s+([\p{L}]+)/iu.exec(text);
    if (hybridMatch) {
      const firstWord = hybridMatch[1];
      const lower = firstWord.toLowerCase();
      const isAsciiEnglishVerb = /^[A-Za-z]+$/.test(firstWord)
        && (OBSERVABLE_ACTION_VERBS.has(lower) || ABSTRACT_ACTION_VERBS.has(lower));
      if (!isAsciiEnglishVerb) {
        return `Do not mix “Learners can” with ${ghConfig.variant}. Write the complete outcome in ${ghConfig.variant} (for example, “${ghConfig.starterFrame || 'Asuafo no betumi'} ...”) or in complete English.`;
      }
    }
  }

  const match = /^Learners can ([a-z]+)\b(.+)\.$/i.exec(text);
  if (!match) {
    return 'Write one sentence in the form “Learners can [action verb] [specific lesson content].”';
  }
  const verb = match[1].toLowerCase();
  if (ABSTRACT_ACTION_VERBS.has(verb)) {
    return `“${verb}” is not an observable Bloom action. Choose an action such as explain, classify, compare, or design.`;
  }
  if (!OBSERVABLE_ACTION_VERBS.has(verb)) {
    return `“${verb}” is not an approved observable action verb. Start with a Bloom action such as list, explain, calculate, compare, or design.`;
  }
  if (!/[A-Za-z0-9]/.test(match[2]) || match[2].trim().length < 2) {
    return `Add specific lesson content after “${verb}” so the outcome can be assessed.`;
  }
  if (/[.!?]\s+\S/.test(text.slice(0, -1))) {
    return 'Use one concise sentence for this performance indicator.';
  }
  return '';
};

const readWeeklyProgress = () => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(WEEKLY_PROGRESS_KEY) || 'null');
    if (saved && typeof saved.payloadKey === 'string' &&
      saved.payload && Array.isArray(saved.lessons)
    ) {
      if (saved.outline && !Object.prototype.hasOwnProperty.call(saved, 'outlineApproved')) {
        saved.outlineApproved = true;
      }
      return saved;
    }
    return null;
  } catch (err) {
    console.warn('Failed to restore weekly lesson-plan progress:', err);
    return null;
  }
};

const getDraftGenerationCheckpoint = (draftData) => {
  const checkpoint = draftData?.generationCheckpoint;
  return checkpoint && typeof checkpoint === 'object' && !Array.isArray(checkpoint)
    ? checkpoint
    : null;
};

const getProgressFromWeeklyJob = (job) => {
  if (!job?.outline?.lessons?.length) {
    return { completed: 0, total: null, label: 'Resuming weekly lesson generation' };
  }
  const completed = (job.lessons || []).filter(
    (lesson) => lesson && !lesson.missing_phases?.length,
  ).length;
  return {
    completed,
    total: job.outline.lessons.length,
    label: completed === job.outline.lessons.length
      ? 'All lessons are ready; checking and saving the weekly plan'
      : 'Continuing weekly lesson generation',
  };
};

const getArtifactType = (plan) => (
  plan?.artifact_type ||
  plan?.plan_data?.artifact_type ||
  (plan?.doc_type === 'learner_notes' ? 'single_indicator_learner_notes' : 'lesson_plan')
);

const getArtifactLabel = (artifactType) => {
  if (artifactType === 'weekly_lesson_plan') return 'Weekly Teacher Lesson Plan';
  if (artifactType === 'single_indicator_learner_notes') return 'Study Notes';
  if (artifactType === 'coverage_plan') return 'Full Exemplar Coverage Plan';
  if (artifactType === 'indicator_based_lesson') return 'Indicator-Based Lesson';
  return 'Lesson Plan';
};

function SavedPlanViewerDialog({ onClose, children }) {
  const dialogRef = useRef(null);
  const [portalTarget, setPortalTarget] = useState(null);
  const setPortalHost = useCallback((element) => {
    if (element) setPortalTarget(element);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="saved-plan-viewer-dialog"
      aria-label="Saved lesson plan"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="saved-plan-viewer-shell">
        <div className="saved-plan-viewer-content">
          {portalTarget && children(portalTarget)}
        </div>
      </div>
      <div ref={setPortalHost} className="saved-plan-viewer-portal-host" />
    </dialog>
  );
}

export default function LessonPlanner({
  isPublic = false,
  standalone = false,
  initialView = 'selector',
  initialDocType = null,
  onWorkflowStateChange,
  onReviewStateChange,
}) {
  const [plannerSearchParams, setPlannerSearchParams] = useSearchParams();
  const {
    isFromOrientation: isOrientationMode,
    orientationStep: orientationStepId,
  } = readOrientationFromSearchParams(
    plannerSearchParams,
    initialDocType === 'learner_notes' ? 'study_note' : 'lesson_plan',
  );
  const orientationAutoStartedRef = useRef(false);
  const [initialDraftState] = useState(() => initializeLocalLessonPlanDraftState(initialDocType));
  const initialGenerationCheckpoint = getDraftGenerationCheckpoint(
    initialDraftState.activeDraftData,
  );
  const restoredWeeklyJob = initialGenerationCheckpoint?.weeklyJob || readWeeklyProgress();
  const allowCheckpointRestore = initialView !== 'saved' && !isOrientationMode;
  const hasRecoverableGeneration = allowCheckpointRestore && Boolean(
    initialGenerationCheckpoint?.payload &&
    ['running', 'interrupted'].includes(initialGenerationCheckpoint.status),
  );
  const hasRecoverableResult = allowCheckpointRestore && Boolean(
    initialGenerationCheckpoint?.status === 'result_ready' &&
    initialGenerationCheckpoint.planData,
  );
  const [activeView, setActiveView] = useState(
    initialView === 'saved'
      ? 'saved'
      : hasRecoverableResult
        ? 'viewer'
        : hasRecoverableGeneration
          ? 'generating'
          : initialView,
  ); // 'selector' | 'generating' | 'viewer' | 'saved'
  const [forceLegacySelector, setForceLegacySelector] = useState(false);
  const [pendingNotesMeta, setPendingNotesMeta] = useState(null);
  const [activeNotesStreamKey, setActiveNotesStreamKey] = useState(null);
  const [liveStreamBlocks, setLiveStreamBlocks] = useState(null);
  const [liveStreamStatus, setLiveStreamStatus] = useState('idle');
  const [liveThinkingLabel, setLiveThinkingLabel] = useState('');
  const [streamedLive, setStreamedLive] = useState(false);
  const [lessonStreamState, setLessonStreamState] = useState(null);
  const lastRawPayloadRef = useRef(null);
  const liveBlocksRef = useRef([]);
  const liveRafRef = useRef(null);
  const userStoppedNotesRef = useRef(false);
  const outlineFrontierRef = useRef(null);
  const lessonStreamBlocksRef = useRef([]);
  const lessonStreamRafRef = useRef(null);
  const lessonStreamMetaRef = useRef({ step: null, lessonIndex: null, thinkingLabel: '' });

  const resetLiveStreamState = useCallback(() => {
    if (liveRafRef.current !== null) {
      window.cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    liveBlocksRef.current = [];
    setLiveStreamBlocks(null);
    setLiveStreamStatus('idle');
    setLiveThinkingLabel('');
    setStreamedLive(false);
  }, []);

  const resetLessonStreamState = useCallback(() => {
    if (lessonStreamRafRef.current !== null) {
      window.cancelAnimationFrame(lessonStreamRafRef.current);
      lessonStreamRafRef.current = null;
    }
    lessonStreamBlocksRef.current = [];
    lessonStreamMetaRef.current = { step: null, lessonIndex: null, thinkingLabel: '' };
    setLessonStreamState(null);
  }, []);

  const runWeeklyStepWithStreaming = useCallback(async (
    stepPayload,
    { step, lessonIndex = null, signal, fallbackFn },
  ) => {
    if (!isLessonPlanStreamingEnabled()) {
      return await fallbackFn(stepPayload);
    }

    lessonStreamBlocksRef.current = [];
    lessonStreamMetaRef.current = {
      step,
      lessonIndex,
      thinkingLabel: step === 'outline'
        ? 'Planning your lesson sequence…'
        : `Drafting Lesson ${(lessonIndex ?? 0) + 1}…`,
    };
    setLessonStreamState({
      ...lessonStreamMetaRef.current,
      blocks: [],
    });

    const flushLessonBlocks = () => {
      lessonStreamRafRef.current = null;
      setLessonStreamState({
        ...lessonStreamMetaRef.current,
        blocks: lessonStreamBlocksRef.current.map((block) => ({ ...block })),
      });
    };
    const scheduleLessonFlush = () => {
      if (lessonStreamRafRef.current === null) {
        lessonStreamRafRef.current = window.requestAnimationFrame(flushLessonBlocks);
      }
    };

    try {
      const completePayload = await streamWeeklyLessonStep(stepPayload, {
        isPublic,
        signal,
        onEvent: ({ event, data }) => {
          if (event === 'thinking' && data?.label) {
            lessonStreamMetaRef.current = {
              ...lessonStreamMetaRef.current,
              thinkingLabel: data.label,
            };
            scheduleLessonFlush();
            return;
          }
          if (event === 'block_start' && data?.slot_id) {
            lessonStreamBlocksRef.current.push({
              slot_id: data.slot_id,
              kind: data.kind || '',
              title: data.title || '',
              attrs: data.attrs || {},
              text: '',
              closed: false,
            });
            scheduleLessonFlush();
            return;
          }
          if (event === 'delta' && data?.slot_id) {
            const blocks = lessonStreamBlocksRef.current;
            let target = blocks[blocks.length - 1];
            if (!target || target.slot_id !== data.slot_id) {
              target = blocks.find((b) => b.slot_id === data.slot_id);
            }
            if (target) {
              target.text += data.text || '';
              scheduleLessonFlush();
            }
            return;
          }
          if (event === 'block_end' && data?.slot_id) {
            const blocks = lessonStreamBlocksRef.current;
            let target = blocks[blocks.length - 1];
            if (!target || target.slot_id !== data.slot_id) {
              target = blocks.find((b) => b.slot_id === data.slot_id);
            }
            if (target) {
              target.closed = true;
              scheduleLessonFlush();
            }
          }
        },
      });
      return completePayload;
    } catch (streamErr) {
      if (streamErr?.name === 'AbortError' || signal?.aborted) {
        throw streamErr;
      }
      if (streamErr?.status === 429 || streamErr?.code === 'rate_limited') {
        throw streamErr;
      }
      console.warn(
        `Lesson plan stream (${step}) failed; falling back to standard JSON endpoint:`,
        streamErr,
      );
      resetLessonStreamState();
      return await fallbackFn(stepPayload);
    } finally {
      resetLessonStreamState();
    }
  }, [isPublic, resetLessonStreamState]);

  useEffect(() => () => {
    if (liveRafRef.current !== null) {
      window.cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    if (lessonStreamRafRef.current !== null) {
      window.cancelAnimationFrame(lessonStreamRafRef.current);
      lessonStreamRafRef.current = null;
    }
  }, []);
  useEffect(() => {
    setForceLegacySelector(false);
  }, [initialDocType]);
  const [activeDraftId, setActiveDraftId] = useState(initialDraftState.activeDraftId);
  const [activeDraftData, setActiveDraftData] = useState(initialDraftState.activeDraftData);
  const [localDrafts, setLocalDrafts] = useState(initialDraftState.drafts);
  const [serverDrafts, setServerDrafts] = useState([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [isDraftLibraryOpen, setIsDraftLibraryOpen] = useState(false);
  const [draftLibraryError, setDraftLibraryError] = useState(initialDraftState.error);
  const [draftLibraryErrorAction, setDraftLibraryErrorAction] = useState(null);
  const [draftSaveStatus, setDraftSaveStatus] = useState(
    initialDraftState.error ? 'error' : initialDraftState.activeDraftData ? 'saved' : 'ready',
  );
  const [draftSaveError, setDraftSaveError] = useState(initialDraftState.error);
  const [busyDraftId, setBusyDraftId] = useState(null);
  const [conflictedDraftIds, setConflictedDraftIds] = useState(() => new Set());
  const draftRevisionByIdRef = useRef(new Map(
    initialDraftState.drafts
      .filter((draft) => Number.isInteger(draft.revision))
      .map((draft) => [draft.id, draft.revision]),
  ));
  const draftSyncTimersRef = useRef(new Map());
  const draftSyncQueueRef = useRef(new Map());
  const draftSyncInFlightRef = useRef(new Set());
  const draftSyncWaitersRef = useRef(new Map());
  const draftSyncRunnerRef = useRef(null);
  const generationDraftIdRef = useRef(
    hasRecoverableResult || hasRecoverableGeneration
      ? initialDraftState.activeDraftId
      : null,
  );
  const [currentPlanData, setCurrentPlanData] = useState(
    hasRecoverableResult ? initialGenerationCheckpoint.planData : null,
  );
  const [currentPlanId, setCurrentPlanId] = useState(
    hasRecoverableResult ? initialGenerationCheckpoint.planId || null : null,
  );
  const [currentUsageId, setCurrentUsageId] = useState(null);
  const [feedbackStatus, setFeedbackStatus] = useState('pending');
  const [feedbackHelpful, setFeedbackHelpful] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [hasSelectorDraft, setHasSelectorDraft] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isSavingRecoveredPlan, setIsSavingRecoveredPlan] = useState(false);
  // Which single day a per-day regeneration is working on, so only that day's
  // button shows progress while every other day's button is merely disabled.
  const [regeneratingIndex, setRegeneratingIndex] = useState(null);
  const [generateError, setGenerateError] = useState(
    hasRecoverableGeneration
      ? initialGenerationCheckpoint.payload.weekly_plan
        ? 'Generation stopped when this page closed. Your weekly setup and completed lessons are saved; retry to continue.'
        : 'Generation stopped when this page closed. Your lesson setup is saved; retry to start generation again.'
      : null,
  );
  const [generateNotice, setGenerateNotice] = useState(null);
  const [rateLimitNotice, setRateLimitNotice] = useState(null);
  const [rateLimitUntil, setRateLimitUntil] = useState(null);
  const [rateLimitRemaining, setRateLimitRemaining] = useState(0);
  const [outlineValidationErrors, setOutlineValidationErrors] = useState([]);
  const [lastPayload, setLastPayload] = useState(
    hasRecoverableGeneration || hasRecoverableResult
      ? initialGenerationCheckpoint.payload || null
      : null,
  );
  const [weeklyJob, setWeeklyJob] = useState(restoredWeeklyJob);
  const [generationProgress, setGenerationProgress] = useState(
    initialGenerationCheckpoint?.progress ||
    (hasRecoverableGeneration ? getProgressFromWeeklyJob(restoredWeeklyJob) : null),
  );
  const [phaseRetryState, setPhaseRetryState] = useState(null);
  const [autoRetryState, setAutoRetryState] = useState(null);
  const [weeklyPhaseErrors, setWeeklyPhaseErrors] = useState({});
  const [editingOutcomeDetailsKey, setEditingOutcomeDetailsKey] = useState(null);
  const generationInFlightRef = useRef(false);
  const generationAbortRef = useRef(null);
  const [generateErrorAction, setGenerateErrorAction] = useState(null);
  const [reviewSetupTarget, setReviewSetupTarget] = useState(null);
  const [activeReviewError, setActiveReviewError] = useState(null);

  // Copilot Assistant State
  const [copilotLoadingAction, setCopilotLoadingAction] = useState(null);
  const [copilotMessage, setCopilotMessage] = useState(null);

  useEffect(() => {
    if (!rateLimitUntil) {
      setRateLimitRemaining(0);
      return undefined;
    }

    let timerId;
    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((rateLimitUntil - Date.now()) / 1000));
      setRateLimitRemaining(remaining);
      if (remaining === 0 && timerId) clearInterval(timerId);
    };
    updateCountdown();
    timerId = setInterval(updateCountdown, 1000);
    return () => clearInterval(timerId);
  }, [rateLimitUntil]);


  // 3-Pane Workspace Collapsible Rail States
  const [leftRailCollapsed, setLeftRailCollapsed] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1600px)').matches,
  );
  const [rightDrawerCollapsed, setRightDrawerCollapsed] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1600px)').matches,
  );

  useEffect(() => {
    const compactWorkspace = window.matchMedia('(max-width: 1600px)');
    const syncRailsToViewport = () => {
      setLeftRailCollapsed(compactWorkspace.matches);
      setRightDrawerCollapsed(compactWorkspace.matches);
    };
    compactWorkspace.addEventListener('change', syncRailsToViewport);
    return () => compactWorkspace.removeEventListener('change', syncRailsToViewport);
  }, []);

  useEffect(() => {
    if (activeView === 'viewer' && window.matchMedia('(max-width: 1600px)').matches) {
      setLeftRailCollapsed(true);
      setRightDrawerCollapsed(true);
    }
  }, [activeView, currentPlanId]);

  // Mobile Bottom Sheet & Toast States
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isRoadmapOpen, setIsRoadmapOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [plannerError, setPlannerError] = useState(null);

  useEffect(() => {
    onWorkflowStateChange?.(hasSelectorDraft || isGenerating);
  }, [hasSelectorDraft, isGenerating, onWorkflowStateChange]);

  // This hook runs before the render-time activeWeeklyJob selector is declared below.
  // Derive the same match from initialized state here to avoid a temporal-dead-zone crash.
  const isSequenceWorkflow = activeView === 'generating' && Boolean(
    weeklyJob?.outline && weeklyJob.payloadKey === JSON.stringify({ isPublic, payload: lastPayload }),
  );
  useEffect(() => {
    onReviewStateChange?.(isSequenceWorkflow);
  }, [isSequenceWorkflow, onReviewStateChange]);

  useEffect(() => () => onWorkflowStateChange?.(false), [onWorkflowStateChange]);
  useEffect(() => () => onReviewStateChange?.(false), [onReviewStateChange]);

  const showToast = (message, type = 'info', actionLabel = null, onAction = null) => {
    if (type === 'error') {
      setToast(null);
      setPlannerError({
        message,
        action: actionLabel && onAction
          ? { label: actionLabel, onClick: onAction }
          : { label: 'Dismiss', onClick: () => setPlannerError(null) },
      });
      playSound('error');
      return;
    }

    setToast({ message, type, actionLabel, onAction });
    if (type === 'success') {
      playSound('success');
    }
    setTimeout(() => setToast(null), 5000);
  };

  const refreshLocalDrafts = useCallback(() => {
    try {
      const records = loadLocalLessonPlanDrafts();
      records.forEach((record) => {
        if (Number.isInteger(record.revision)) {
          draftRevisionByIdRef.current.set(record.id, record.revision);
        }
      });
      setLocalDrafts(records.map(summarizeLessonPlanDraft));
      return true;
    } catch (error) {
      const message = error?.message || 'Could not refresh browser-saved lesson drafts.';
      setDraftLibraryError(message);
      setDraftSaveError(message);
      setDraftSaveStatus('error');
      return false;
    }
  }, []);

  useEffect(() => {
    if (isPublic) return undefined;
    let cancelled = false;
    setDraftsLoading(true);
    fetchLessonPlanDrafts()
      .then((response) => {
        if (cancelled) return;
        const drafts = Array.isArray(response?.drafts) ? response.drafts : [];
        drafts.forEach((draft) => {
          let localRecord = null;
          try {
            localRecord = loadLocalLessonPlanDraft(draft.id);
          } catch (error) {
            setDraftLibraryError(
              error?.message || 'Could not compare browser and account lesson drafts.',
            );
          }
          const localIsNewer = localRecord &&
            new Date(localRecord.updated_at).getTime() > new Date(draft.updated_at).getTime();
          if (Number.isInteger(draft.revision) && !localIsNewer) {
            draftRevisionByIdRef.current.set(draft.id, draft.revision);
          }
        });
        setServerDrafts(drafts);
        if (!initialDraftState.error) setDraftLibraryError('');
      })
      .catch((error) => {
        if (!cancelled) {
          const message = `Account drafts could not be loaded. Browser-saved drafts remain available. ${error?.message || ''}`.trim();
          setDraftLibraryError(message);
          setDraftSaveError(message);
          setDraftSaveStatus('error');
        }
      })
      .finally(() => {
        if (!cancelled) setDraftsLoading(false);
      });
    return () => { cancelled = true; };
  }, [initialDraftState, isPublic]);

  const saveDraftSnapshot = useCallback((draftId, draftData) => {
    try {
      const currentDraftData = loadLocalLessonPlanDraft(draftId)?.draft_data;
      const snapshot = draftData.generationCheckpoint === undefined &&
        currentDraftData?.generationCheckpoint
        ? { ...draftData, generationCheckpoint: currentDraftData.generationCheckpoint }
        : draftData;
      const serverSnapshot = { ...snapshot };
      delete serverSnapshot.generationCheckpoint;
      saveLocalLessonPlanDraft(
        draftId,
        snapshot,
        draftRevisionByIdRef.current.get(draftId) ?? null,
      );
      if (draftId === activeDraftId) setActiveDraftData(snapshot);
      refreshLocalDrafts();
      setActiveLessonPlanDraftId(draftId);
      setDraftSaveError('');

      if (isPublic) {
        setDraftSaveStatus('saved');
        return;
      }

      setDraftSaveStatus('saving');
      const previousTimer = draftSyncTimersRef.current.get(draftId);
      if (previousTimer) clearTimeout(previousTimer);
      const timer = setTimeout(() => {
        draftSyncTimersRef.current.delete(draftId);
        draftSyncQueueRef.current.set(draftId, serverSnapshot);
        void draftSyncRunnerRef.current?.(draftId);
      }, 700);
      draftSyncTimersRef.current.set(draftId, timer);
    } catch (error) {
      const message = error?.message || 'Could not save this lesson-plan draft in the browser.';
      setDraftSaveStatus('error');
      setDraftSaveError(message);
      setDraftLibraryError(message);
    }
  }, [activeDraftId, isPublic, refreshLocalDrafts]);

  const persistGenerationCheckpoint = useCallback((updates) => {
    if (!activeDraftId) return;
    try {
      const currentDraftData = loadLocalLessonPlanDraft(activeDraftId)?.draft_data ||
        activeDraftData ||
        {};
      const checkpoint = {
        ...(currentDraftData.generationCheckpoint || {}),
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      saveDraftSnapshot(activeDraftId, {
        ...currentDraftData,
        generationCheckpoint: checkpoint,
      });
    } catch (error) {
      const message = error?.message || 'Could not save generation progress to this draft.';
      setDraftSaveStatus('error');
      setDraftSaveError(message);
      setDraftLibraryError(message);
    }
  }, [activeDraftId, activeDraftData, saveDraftSnapshot]);

  draftSyncRunnerRef.current = async (draftId) => {
    if (draftSyncInFlightRef.current.has(draftId)) return;
    draftSyncInFlightRef.current.add(draftId);
    while (draftSyncQueueRef.current.has(draftId)) {
      const draftData = draftSyncQueueRef.current.get(draftId);
      draftSyncQueueRef.current.delete(draftId);
      try {
        const expectedRevision = draftRevisionByIdRef.current.get(draftId) ?? 0;
        const response = await saveLessonPlanDraft(draftId, draftData, expectedRevision);
        if (Number.isInteger(response?.revision)) {
          draftRevisionByIdRef.current.set(draftId, response.revision);
          saveLocalLessonPlanDraft(draftId, draftData, response.revision);
        }
        const summary = { ...response };
        delete summary.draft_data;
        setServerDrafts((current) => [
          summary,
          ...current.filter((draft) => draft.id !== draftId),
        ]);
        setDraftLibraryError('');
        refreshLocalDrafts();
        if (!draftSyncQueueRef.current.has(draftId) && draftId === activeDraftId) {
          setDraftSaveStatus('saved');
          setDraftSaveError('');
        }
        setConflictedDraftIds((current) => {
          const next = new Set(current);
          next.delete(draftId);
          return next;
        });
      } catch (error) {
        const message = error?.data?.error || error?.message ||
          'The draft is saved in this browser, but account sync failed.';
        draftSyncQueueRef.current.delete(draftId);
        if (draftId === activeDraftId) {
          setDraftSaveStatus('error');
          setDraftSaveError(`Saved in this browser, but account sync failed: ${message}`);
        }
        setDraftLibraryError(`Account sync failed; the browser copy is safe. ${message}`);
        if (error?.status === 409 || error?.data?.code === 'stale_draft') {
          setConflictedDraftIds((current) => new Set(current).add(draftId));
          if (Number.isInteger(error?.data?.current_revision)) {
            draftRevisionByIdRef.current.set(draftId, error.data.current_revision);
            setServerDrafts((current) => current.map((draft) => (
              draft.id === draftId
                ? { ...draft, revision: error.data.current_revision }
                : draft
            )));
          }
        }
        break;
      }
    }
    draftSyncInFlightRef.current.delete(draftId);
    const waiters = draftSyncWaitersRef.current.get(draftId) || [];
    draftSyncWaitersRef.current.delete(draftId);
    waiters.forEach((resolve) => resolve());
  };

  useEffect(() => () => {
    draftSyncTimersRef.current.forEach((timer) => clearTimeout(timer));
    draftSyncTimersRef.current.clear();
  }, []);

  const draftSummaries = (() => {
    const merged = new Map(serverDrafts.map((draft) => [draft.id, draft]));
    localDrafts.forEach((localDraft) => {
      const remoteDraft = merged.get(localDraft.id);
      if (!remoteDraft) {
        merged.set(localDraft.id, localDraft);
        return;
      }
      const localIsNewer = new Date(localDraft.updated_at) >= new Date(remoteDraft.updated_at);
      merged.set(localDraft.id, {
        ...remoteDraft,
        ...(localIsNewer ? localDraft : {}),
        revision: remoteDraft.revision ?? localDraft.revision,
        updated_at: localIsNewer ? localDraft.updated_at : remoteDraft.updated_at,
      });
    });
    return [...merged.values()].sort(
      (left, right) => new Date(right.updated_at) - new Date(left.updated_at),
    );
  })();

  const handleRefreshDrafts = async () => {
    const localRefreshed = refreshLocalDrafts();
    if (isPublic) {
      if (localRefreshed) setDraftLibraryError('');
      return;
    }
    setDraftsLoading(true);
    try {
      const response = await fetchLessonPlanDrafts();
      const drafts = Array.isArray(response?.drafts) ? response.drafts : [];
      drafts.forEach((draft) => {
        let localRecord = null;
        try {
          localRecord = loadLocalLessonPlanDraft(draft.id);
        } catch (error) {
          setDraftLibraryError(
            error?.message || 'Could not compare browser and account lesson drafts.',
          );
        }
        const localIsNewer = localRecord &&
          new Date(localRecord.updated_at).getTime() > new Date(draft.updated_at).getTime();
        if (Number.isInteger(draft.revision) && !localIsNewer) {
          draftRevisionByIdRef.current.set(draft.id, draft.revision);
        }
      });
      setServerDrafts(drafts);
      if (localRefreshed) setDraftLibraryError('');
    } catch (error) {
      const message = error?.message || 'Account drafts could not be refreshed.';
      setDraftLibraryError(message);
    } finally {
      setDraftsLoading(false);
    }
  };

  const restoreGenerationCheckpoint = (draftId, draftData) => {
    const checkpoint = getDraftGenerationCheckpoint(draftData);
    if (checkpoint?.status === 'result_ready' && checkpoint.planData) {
      generationDraftIdRef.current = draftId;
      setLastPayload(checkpoint.payload || null);
      setWeeklyJob(checkpoint.weeklyJob || null);
      setGenerationProgress(checkpoint.progress || null);
      setCurrentPlanData(checkpoint.planData);
      setCurrentPlanId(checkpoint.planId || null);
      setCurrentUsageId(null);
      setFeedbackStatus('pending');
      setFeedbackHelpful(null);
      setGenerateNotice(null);
      setGenerateError(null);
      setActiveView('viewer');
      return;
    }

    if (
      checkpoint?.payload &&
      ['running', 'interrupted'].includes(checkpoint.status)
    ) {
      generationDraftIdRef.current = draftId;
      const restoredJob = checkpoint.weeklyJob || readWeeklyProgress();
      setLastPayload(checkpoint.payload);
      setWeeklyJob(restoredJob);
      setGenerationProgress(
        checkpoint.progress || getProgressFromWeeklyJob(restoredJob),
      );
      setCurrentPlanData(null);
      setCurrentPlanId(null);
      setGenerateNotice(null);
      setGenerateError(checkpoint.payload.weekly_plan
        ? 'Generation stopped when this page closed. Your weekly setup and completed lessons are saved; retry to continue.'
        : 'Generation stopped when this page closed. Your lesson setup is saved; retry to start generation again.');
      setActiveView('generating');
      return;
    }

    generationDraftIdRef.current = null;
    setLastPayload(null);
    setWeeklyJob(null);
    setGenerationProgress(null);
    setGenerateError(null);
    setGenerateNotice(null);
    setActiveView('selector');
  };

  const startNewDraft = () => {
    const draftId = createLessonPlanDraftId();
    setPlannerSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('step');
      next.delete('material');
      return next;
    });
    setActiveLessonPlanDraftId(draftId);
    setActiveDraftId(draftId);
    setActiveDraftData(null);
    setDraftSaveStatus('ready');
    setDraftSaveError('');
    setIsDraftLibraryOpen(false);
    setLastPayload(null);
    setGenerationProgress(null);
    setWeeklyJob(null);
    generationDraftIdRef.current = null;
    try {
      sessionStorage.removeItem(WEEKLY_PROGRESS_KEY);
    } catch (storageError) {
      console.warn('Could not clear previous weekly progress:', storageError);
    }
    setActiveView('selector');
    playSound('navigate');
  };

  const resumeDraft = async (draftId) => {
    setBusyDraftId(draftId);
    setDraftLibraryError('');
    try {
      let record = loadLocalLessonPlanDraft(draftId);
      const remoteSummary = serverDrafts.find((draft) => draft.id === draftId);
      if (!isPublic && remoteSummary) {
        const forceRemote = conflictedDraftIds.has(draftId);
        const remoteTime = new Date(remoteSummary.updated_at).getTime() || 0;
        const localTime = new Date(record?.updated_at || 0).getTime() || 0;
        let remoteIsNewer = forceRemote || !record ||
          remoteTime > localTime ||
          (
            remoteTime === localTime &&
            Number.isInteger(remoteSummary.revision) &&
            Number.isInteger(record.revision) &&
            remoteSummary.revision > record.revision
          );
        if (
          remoteIsNewer &&
          record?.draft_data &&
          !window.confirm(
            'A newer account copy exists. Select OK to replace this browser draft, or Cancel to keep this browser draft and sync it to the account.',
          )
        ) {
          const currentRevision = draftRevisionByIdRef.current.get(draftId) ??
            remoteSummary.revision;
          record = saveLocalLessonPlanDraft(
            draftId,
            record.draft_data,
            currentRevision,
          );
          if (Number.isInteger(currentRevision)) {
            draftRevisionByIdRef.current.set(draftId, currentRevision);
          }
          setConflictedDraftIds((current) => {
            const next = new Set(current);
            next.delete(draftId);
            return next;
          });
          refreshLocalDrafts();
          remoteIsNewer = false;
        }
        if (remoteIsNewer) {
          const localCheckpoint = getDraftGenerationCheckpoint(record?.draft_data);
          const checkpointIsNewer = localCheckpoint &&
            new Date(localCheckpoint.updatedAt).getTime() > remoteTime;
          const remoteDraft = await fetchLessonPlanDraft(draftId);
          record = {
            ...remoteDraft,
            draft_data: checkpointIsNewer
              ? { ...remoteDraft.draft_data, generationCheckpoint: localCheckpoint }
              : remoteDraft.draft_data,
          };
          saveLocalLessonPlanDraft(draftId, record.draft_data, record.revision);
          if (Number.isInteger(record.revision)) {
            draftRevisionByIdRef.current.set(draftId, record.revision);
          }
          setConflictedDraftIds((current) => {
            const next = new Set(current);
            next.delete(draftId);
            return next;
          });
          refreshLocalDrafts();
        }
      }

      if (!record?.draft_data) {
        throw new Error('This draft has no saved lesson-plan content yet.');
      }
      setPlannerSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        const step = record.draft_data.activeStep;
        if (Number.isInteger(step)) next.set('step', String(step));
        else next.delete('step');
        next.delete('material');
        return next;
      });
      setActiveLessonPlanDraftId(draftId);
      setActiveDraftId(draftId);
      setActiveDraftData(record.draft_data);
      setDraftSaveStatus('saved');
      setDraftSaveError('');
      restoreGenerationCheckpoint(draftId, record.draft_data);
      playSound('navigate');
      setIsDraftLibraryOpen(false);
      return true;
    } catch (error) {
      const message = error?.message || 'Could not open this lesson-plan draft.';
      setDraftLibraryError(message);
      setDraftLibraryErrorAction({
        label: 'Retry opening draft',
        onClick: () => resumeDraft(draftId),
      });
      return false;
    } finally {
      setBusyDraftId(null);
    }
  };

  const removeDraft = async (draftId) => {
    const timer = draftSyncTimersRef.current.get(draftId);
    if (timer) clearTimeout(timer);
    draftSyncTimersRef.current.delete(draftId);
    draftSyncQueueRef.current.delete(draftId);
    if (draftSyncInFlightRef.current.has(draftId)) {
      await new Promise((resolve) => {
        const waiters = draftSyncWaitersRef.current.get(draftId) || [];
        draftSyncWaitersRef.current.set(draftId, [...waiters, resolve]);
      });
    }

    if (!isPublic) {
      try {
        await deleteLessonPlanDraft(draftId);
      } catch (error) {
        if (error?.status !== 404) throw error;
      }
    }
    deleteLocalLessonPlanDraft(draftId);
    setServerDrafts((current) => current.filter((draft) => draft.id !== draftId));
    refreshLocalDrafts();
    try {
      await deleteLessonPlanDraftImages(draftId);
    } catch (error) {
      console.error('Could not remove images for the deleted lesson-plan draft:', error);
      setDraftLibraryError(
        'The draft was deleted, but some browser-stored images could not be removed.',
      );
    }
    if (activeDraftId === draftId) {
      const nextId = createLessonPlanDraftId();
      setActiveLessonPlanDraftId(nextId);
      setActiveDraftId(nextId);
      setActiveDraftData(null);
      setDraftSaveStatus('ready');
      setDraftSaveError('');
    }
  };

  const handleDeleteDraft = async (draft) => {
    const label = draft.title || 'this lesson-plan draft';
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    setBusyDraftId(draft.id);
    setDraftLibraryError('');
    try {
      await removeDraft(draft.id);
    } catch (error) {
      const message = error?.message || 'Could not delete this lesson-plan draft.';
      setDraftLibraryError(message);
      setDraftLibraryErrorAction({
        label: 'Retry deleting draft',
        onClick: () => handleDeleteDraft(draft),
      });
    } finally {
      setBusyDraftId(null);
    }
  };

  const completeDraftAfterSave = async (draftId) => {
    if (!draftId) return;
    try {
      await removeDraft(draftId);
      setDraftSaveError('');
    } catch (error) {
      const message = error?.message || 'The plan was saved, but its draft could not be removed.';
      setDraftSaveStatus('error');
      setDraftSaveError(`Plan saved. ${message}`);
      console.error('Could not remove completed lesson-plan draft:', error);
    }
  };

  const registerAiRateLimit = (error) => {
    const data = error?.data || error?.response?.data || {};
    const status = error?.status || error?.response?.status;
    const rawMessage = String(
      data.detail || data.message || error?.message || '',
    );
    const throttledSeconds = Number(
      rawMessage.match(/available in\s+(\d+(?:\.\d+)?)\s+seconds?/i)?.[1],
    );
    const isThrottled = data.rate_limited === true ||
      status === 429 ||
      /request was throttled/i.test(rawMessage);
    if (!isThrottled) return null;

    const rawSeconds = data.retry_after_seconds ?? throttledSeconds;
    const retryAfterSeconds = rawSeconds == null ? null : Number(rawSeconds);
    const hasExactWait = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0;
    const retryAt = hasExactWait ? Date.now() + retryAfterSeconds * 1000 : null;
    setRateLimitNotice({ retryAt, hasExactWait });
    setRateLimitUntil(retryAt);
    setRateLimitRemaining(hasExactWait ? Math.ceil(retryAfterSeconds) : 0);
    setGenerateError(null);
    setGenerateErrorAction(null);
    setGenerateNotice(null);
    return hasExactWait
      ? 'Generation is temporarily paused because too many requests were sent at once. Your setup is saved.'
      : 'Generation is temporarily paused because too many requests were sent at once. Your setup is saved. Please wait a few minutes, then retry.';
  };

  const rateLimitBlocked = Boolean(rateLimitNotice && (!rateLimitNotice.hasExactWait || rateLimitRemaining > 0));

  // Saved Notes History
  const [savedPlans, setSavedPlans] = useState([]);
  const [savedPlanSearch, setSavedPlanSearch] = useState('');
  const [savedSubjectFilter, setSavedSubjectFilter] = useState('');
  const [savedPlanSort, setSavedPlanSort] = useState('newest');
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedHistoryError, setSavedHistoryError] = useState(null);
  const [downloadingAllPlans, setDownloadingAllPlans] = useState(false);

  // Curriculum counts for the header strip. These were hardcoded (5 / 14 / 30)
  // while the selector rendered the live `meta.indicators_count` from the API,
  // so the two surfaces could disagree. Now there is a single source of truth.
  const [curriculumMeta, setCurriculumMeta] = useState(null);

  const loadSavedHistory = useCallback(async () => {
    setLoadingSaved(true);
    setSavedHistoryError(null);
    try {
      if (isPublic) {
        const list = getPublicSavedPlans();
        setSavedPlans(list || []);
      } else {
        const list = await fetchSavedLessonPlans();
        setSavedPlans(list || []);
      }
    } catch (err) {
      console.error('Failed to load saved plans history:', err);
      setSavedHistoryError(
        'Saved plans could not be loaded. Check your connection and try again.',
      );
    } finally {
      setLoadingSaved(false);
    }
  }, [isPublic]);

  useEffect(() => {
    loadSavedHistory();
  }, [loadSavedHistory]);

  const handleRetryPersistGeneratedPlan = async () => {
    if (isPublic || !currentPlanData?._persistence_pending || isSavingRecoveredPlan) return;
    setPlannerError(null);
    setIsSavingRecoveredPlan(true);
    try {
      const envelope = await persistGeneratedLessonPlan({
        plan_data: currentPlanData,
        class_duration: Number(lastPayload?.duration_minutes) || 60,
        class_size: Number(lastPayload?.class_size) || 35,
        ...(currentPlanData._persistence_plan_id
          ? {
              plan_id: currentPlanData._persistence_plan_id,
              expected_version: currentPlanData.version,
            }
          : {}),
      });
      setCurrentPlanData(applyPlanEnvelope(envelope));
      setCurrentPlanId(envelope.id);
      loadSavedHistory();
      showToast('Your lesson plan is now saved to school history.', 'success');
      if (generationDraftIdRef.current) {
        const draftId = generationDraftIdRef.current;
        generationDraftIdRef.current = null;
        void completeDraftAfterSave(draftId);
      }
    } catch (err) {
      console.error('Could not retry saving generated lesson plan:', err);
      showToast(
        err.message || 'The plan is still available here. Please retry saving.',
        'error',
        'Retry saving',
        handleRetryPersistGeneratedPlan,
      );
    } finally {
      setIsSavingRecoveredPlan(false);
    }
  };

  const handleGeneratePlan = async (rawPayload, resumeJobOverride = null) => {
    const { _ui_meta: uiMeta, ...payload } = rawPayload || {};
    if (rateLimitBlocked) return;
    if (generationInFlightRef.current) return;
    lastRawPayloadRef.current = rawPayload;
    resetLiveStreamState();
    setRateLimitNotice(null);
    setRateLimitUntil(null);
    generationInFlightRef.current = true;
    setIsGenerating(true);
    setReviewSetupTarget(null);
    setPlannerError(null);
    setLastPayload(payload);
    if (payload.mode === 'learner_notes' && !payload.weekly_plan) {
      setCurrentPlanData(null);
      setCurrentPlanId(null);
      setPendingNotesMeta({
        indicator_code: payload.indicator_code || '',
        subject: payload.subject || '',
        level: payload.level || '',
        language_variant: payload.language_variant || '',
        topic: uiMeta?.topic || '',
        strand: uiMeta?.strand || '',
        sub_strand: uiMeta?.sub_strand || '',
        indicator_description: uiMeta?.indicator_description || '',
        has_source_material: Boolean(
          uiMeta?.has_source_material
          || (payload.indicator_source_materials_by_code && Object.keys(payload.indicator_source_materials_by_code).length > 0),
        ),
      });
      setActiveNotesStreamKey(`notes-gen-${Date.now()}`);
    } else {
      setPendingNotesMeta(null);
      setActiveNotesStreamKey(null);
    }
    generationDraftIdRef.current = activeDraftId;
    const generationHistoryId = isPublic && payload.mode !== 'learner_notes'
      ? recordPublicGenerationSettings(payload)
      : null;
    setActiveView('generating');
    setGenerateError(null);
    setGenerateErrorAction(null);
    setActiveReviewError(null);
    setGenerateNotice(null);
    playSound('generate');
    let canResumeWeeklyPlan = false;
    let failedWeeklyStep = null;
    let currentProgress = null;
    const saveProgress = (progress, checkpointUpdates = {}) => {
      currentProgress = progress;
      setGenerationProgress(progress);
      persistGenerationCheckpoint({
        status: 'running',
        payload,
        progress,
        ...checkpointUpdates,
      });
    };
    persistGenerationCheckpoint({
      status: 'running',
      payload,
      weeklyJob: resumeJobOverride || weeklyJob || null,
      progress: { completed: 0, total: null, label: 'Starting generation' },
      planData: null,
      planId: null,
    });

    const flushLiveBlocks = () => {
      liveRafRef.current = null;
      setLiveStreamBlocks(liveBlocksRef.current.map((block) => ({ ...block })));
    };
    const scheduleFlush = () => {
      if (liveRafRef.current === null) {
        liveRafRef.current = window.requestAnimationFrame(flushLiveBlocks);
      }
    };

    const runNotesStream = async (requestPayload, { isResume = false, signal } = {}) => {
      let sawBlockStart = isResume && liveBlocksRef.current.length > 0;
      if (!isResume) {
        liveBlocksRef.current = [];
        setLiveStreamBlocks([]);
        setLiveStreamStatus('thinking');
      } else {
        const hasExisting = liveBlocksRef.current.some(
          (b) => (b.text || '').trim().length > 0 || (b.title || '').trim().length > 0,
        );
        setLiveStreamStatus(hasExisting ? 'streaming' : 'thinking');
        setLiveThinkingLabel('Resuming study notes…');
      }

      const completePayload = await streamStudyNotes(requestPayload, {
        isPublic,
        signal,
        onEvent: ({ event, data }) => {
          if (event === 'thinking' && data?.label) {
            setLiveThinkingLabel(data.label);
            return;
          }
          if (event === 'block_start' && data?.slot_id) {
            sawBlockStart = true;
            setLiveStreamStatus('streaming');
            const existing = liveBlocksRef.current.find((b) => b.slot_id === data.slot_id);
            if (!existing) {
              liveBlocksRef.current.push({
                slot_id: data.slot_id,
                kind: data.kind || 'concept',
                title: data.title || '',
                text: '',
                closed: false,
              });
            }
            scheduleFlush();
            return;
          }
          if (event === 'delta' && data?.slot_id) {
            sawBlockStart = true;
            setLiveStreamStatus('streaming');
            const blocks = liveBlocksRef.current;
            let target = blocks[blocks.length - 1];
            if (!target || target.slot_id !== data.slot_id) {
              target = blocks.find((b) => b.slot_id === data.slot_id);
            }
            if (target) {
              target.text += data.text || '';
              scheduleFlush();
            }
            return;
          }
          if (event === 'block_end' && data?.slot_id) {
            const blocks = liveBlocksRef.current;
            let target = blocks[blocks.length - 1];
            if (!target || target.slot_id !== data.slot_id) {
              target = blocks.find((b) => b.slot_id === data.slot_id);
            }
            if (target) {
              target.closed = true;
              scheduleFlush();
            }
          }
        },
      });
      return { completePayload, sawBlockStart };
    };

    try {
      const abortController = new AbortController();
      generationAbortRef.current = abortController;
      userStoppedNotesRef.current = false;
      const stepOptions = {
        signal: abortController.signal,
        onRetryStateChange: setAutoRetryState,
      };
      let response;
      if (payload.weekly_plan) {
        const payloadKey = JSON.stringify({ isPublic, payload });
        const generateWeeklyStep = (stepPayload) => (
          isPublic
            ? generateLessonPlanPublic(stepPayload, stepOptions)
            : generateLessonPlan(stepPayload, stepOptions)
        );
        let job = resumeJobOverride?.payloadKey === payloadKey
          ? resumeJobOverride
          : weeklyJob?.payloadKey === payloadKey
            ? weeklyJob
          : { payloadKey, payload, outline: null, lessons: [], usageId: null };
        persistGenerationCheckpoint({
          status: 'running',
          payload,
          weeklyJob: job,
        });
        canResumeWeeklyPlan = Boolean(job.outline);
        const persistJob = (nextJob) => {
          job = nextJob;
          setWeeklyJob(nextJob);
          persistGenerationCheckpoint({
            status: 'running',
            payload,
            weeklyJob: nextJob,
            progress: getProgressFromWeeklyJob(nextJob),
          });
          try {
            sessionStorage.setItem(WEEKLY_PROGRESS_KEY, JSON.stringify(nextJob));
          } catch (storageError) {
            console.warn('Could not persist weekly lesson-plan progress:', storageError);
          }
        };

        saveProgress({
          completed: job.lessons.filter((lesson) => lesson && !lesson.missing_phases?.length).length,
          total: job.outline?.lessons?.length || null,
          label: job.outline ? 'Resuming weekly lessons' : 'Planning the weekly lesson sequence',
        });
        if (!job.outline) {
          failedWeeklyStep = { type: 'outline' };
          const outlineResponse = await runWeeklyStepWithStreaming(
            {
              ...payload,
              weekly_plan_step: 'outline',
            },
            {
              step: 'outline',
              signal: abortController.signal,
              fallbackFn: generateWeeklyStep,
            },
          );
          persistJob({
            ...job,
            outline: outlineResponse.weekly_outline,
            outlineApproved: false,
            lessons: [],
            usageId: outlineResponse.usage_id || null,
          });
          canResumeWeeklyPlan = true;
          failedWeeklyStep = null;
        }

        if (!job.outlineApproved) {
          canResumeWeeklyPlan = true;
          saveProgress({
            completed: 0,
            total: job.outline.lessons.length,
            failedStep: 'outline_review',
            label: 'Review the lesson sequence before drafting lessons',
          }, { status: 'interrupted', weeklyJob: job });
          setGenerateNotice('Review the AI lesson-count recommendation and indicator coverage, then approve the sequence to draft the lessons.');
          setActiveView('generating');
          return;
        }

        const lessons = [...(job.lessons || [])];
        saveProgress({
          completed: lessons.filter((lesson) => lesson && !lesson.missing_phases?.length).length,
          total: job.outline.lessons.length,
          label: 'Generating complete lesson plans',
        });
        for (let index = 0; index < job.outline.lessons.length; index += 1) {
          if (lessons[index]) continue;
          saveProgress({
            completed: lessons.filter((lesson) => lesson && !lesson.missing_phases?.length).length,
            total: job.outline.lessons.length,
            lessonIndex: index,
            label: `Generating lesson ${index + 1} of ${job.outline.lessons.length}`,
          });
          failedWeeklyStep = { type: 'lesson', index };
          const lessonResponse = await runWeeklyStepWithStreaming(
            {
              ...payload,
              weekly_plan_step: 'lesson',
              weekly_outline: job.outline,
              lesson_index: index,
              ...(job.usageId ? { usage_id: job.usageId } : {}),
            },
            {
              step: 'lesson',
              lessonIndex: index,
              signal: abortController.signal,
              fallbackFn: generateWeeklyStep,
            },
          );
          lessons[index] = lessonResponse.lesson;
          persistJob({ ...job, lessons });
          failedWeeklyStep = null;
        }

        const incompleteLessonIndexes = lessons.reduce((indexes, lesson, index) => (
          lesson?.missing_phases?.length ? [...indexes, index] : indexes
        ), []);
        if (incompleteLessonIndexes.length) {
          const completedLessons = lessons.filter(
            (lesson) => lesson && !lesson.missing_phases?.length,
          ).length;
          saveProgress({
            completed: completedLessons,
            total: lessons.length,
            failedStep: 'phases',
            label: 'Some lessons need individual phase retries',
          }, { status: 'interrupted', weeklyJob: job });
          setGenerateError(null);
          setGenerateNotice('Review the completed phase content below and retry only the missing phases. The plan will not be finalized until all phases pass validation.');
          setActiveView('generating');
          updatePublicGenerationStatus(generationHistoryId, 'needs_review');
          return;
        }

        saveProgress({
          completed: lessons.length,
          total: lessons.length,
          label: 'Checking coverage and saving the complete plan',
        });
        failedWeeklyStep = { type: 'finalize' };
        response = await generateWeeklyStep({
          ...payload,
          weekly_plan_step: 'finalize',
          weekly_outline: job.outline,
          weekly_lessons: lessons,
          ...(job.usageId ? { usage_id: job.usageId } : {}),
        });
        failedWeeklyStep = null;
        try {
          sessionStorage.removeItem(WEEKLY_PROGRESS_KEY);
        } catch (storageError) {
          console.warn('Could not clear completed weekly lesson-plan progress:', storageError);
        }
        setWeeklyJob(null);
        setGenerationProgress(null);
      } else if (payload.mode === 'learner_notes' && !payload.weekly_plan && isStudyNotesStreamingEnabled()) {
        let sawBlockStart = false;

        try {
          const streamResult = await runNotesStream(payload, {
            isResume: false,
            signal: abortController.signal,
          });
          sawBlockStart = streamResult.sawBlockStart;
          const completePayload = streamResult.completePayload;

          if (liveRafRef.current !== null) {
            window.cancelAnimationFrame(liveRafRef.current);
            liveRafRef.current = null;
          }
          response = {
            ...(completePayload?.plan_data || {}),
            ...(completePayload?.plan_id ? { plan_id: completePayload.plan_id } : {}),
            ...(completePayload?.version ? { version: completePayload.version } : {}),
            ...(completePayload?.usage_id ? { usage_id: completePayload.usage_id } : {}),
            ...(completePayload?.chat_session_token
              ? { _chat_token: completePayload.chat_session_token }
              : {}),
          };
          setStreamedLive(true);
          setLiveStreamStatus('complete');
        } catch (streamErr) {
          if (liveRafRef.current !== null) {
            window.cancelAnimationFrame(liveRafRef.current);
            liveRafRef.current = null;
          }
          if (streamErr?.name === 'AbortError') {
            throw streamErr;
          }
          if (streamErr?.status === 429 || streamErr?.code === 'rate_limited') {
            throw streamErr;
          }
          if (!sawBlockStart) {
            console.warn(
              'Streaming study notes unavailable before first token; falling back to JSON endpoint:',
              streamErr,
            );
            resetLiveStreamState();
            response = isPublic
              ? await generateLessonPlanPublic(payload)
              : await generateLessonPlan(payload);
          } else {
            // Mid-stream disconnect: keep streamed blocks visible and let user Regenerate cleanly.
            setLiveStreamBlocks(liveBlocksRef.current.map((block) => ({ ...block })));
            setLiveStreamStatus('interrupted');
            persistGenerationCheckpoint({
              status: 'idle',
              payload: null,
              planData: null,
              planId: null,
              weeklyJob: null,
              progress: null,
            });
            setActiveView('viewer');
            return;
          }
        }
      } else {
        response = isPublic
          ? await generateLessonPlanPublic(payload)
          : await generateLessonPlan(payload);
      }
      const { usage_id: usageId, ...documentResponse } = response;

      // The generate endpoint returns the plan body without the persistence
      // envelope, so carry the teacher's own inputs onto the document instead
      // of letting the printed sheet fall back to a hardcoded default.
      const planWithInputs = {
        ...withPlannerInputs(documentResponse, payload),
        created_on: response.created_on || new Date().toISOString(),
      };

      const isOfflineFallback = documentResponse._ai_generated === false;
      const sn = documentResponse.study_notes || {};
      const isBlankLearnerFallback =
        isOfflineFallback &&
        (payload.mode === 'learner_notes' || documentResponse.doc_type === 'learner_notes') &&
        !sn.introduction &&
        !(Array.isArray(sn.sections) && sn.sections.length > 0) &&
        !(Array.isArray(sn.examples) && sn.examples.length > 0) &&
        !(Array.isArray(sn.review_questions) && sn.review_questions.length > 0);

      if (isPublic && isBlankLearnerFallback) {
        setCurrentPlanData(planWithInputs);
        setCurrentPlanId(null);
        setCurrentUsageId(usageId || null);
        setFeedbackStatus('pending');
        setFeedbackHelpful(null);
        persistGenerationCheckpoint({
          status: 'idle',
          payload: null,
          planData: null,
          planId: null,
          weeklyJob: null,
          progress: null,
        });
        setActiveView('viewer');
        updatePublicGenerationStatus(generationHistoryId, 'failed');
        showToast(
          documentResponse._fallback_reason ||
            'AI could not generate notes right now. Showing a blank template — retry or edit manually.',
          'error',
          'Retry generation',
          () => handleGeneratePlan(payload),
        );
        return;
      }

      if (isPublic) {
        const savedEnvelope = savePublicPlan({ ...planWithInputs, usage_id: usageId });
        const savedPlanData = applyPlanEnvelope(savedEnvelope);
        setCurrentPlanData(savedPlanData);
        setCurrentPlanId(savedEnvelope.id);
        setCurrentUsageId(savedEnvelope.usage_id);
        setFeedbackStatus(savedEnvelope.feedback_status || 'pending');
        setFeedbackHelpful(savedEnvelope.feedback_helpful ?? null);
        persistGenerationCheckpoint({
          status: 'result_ready',
          payload,
          planData: savedPlanData,
          planId: savedEnvelope.id,
          weeklyJob: null,
          progress: null,
        });
      } else {
        setCurrentPlanData(planWithInputs);
        setCurrentPlanId(response.plan_id || null);
        setCurrentUsageId(null);
        persistGenerationCheckpoint({
          status: 'result_ready',
          payload,
          planData: planWithInputs,
          planId: response.plan_id || null,
          weeklyJob: null,
          progress: null,
        });
      }

      setActiveView('viewer');
      updatePublicGenerationStatus(generationHistoryId, 'complete');
      loadSavedHistory(); // refresh history list in background
      const generatedDraftId = generationDraftIdRef.current;
      if (
        generatedDraftId &&
        (isPublic || (!documentResponse._persistence_pending && Boolean(response.plan_id)))
      ) {
        generationDraftIdRef.current = null;
        void completeDraftAfterSave(generatedDraftId);
      }
      const artifactLabel = getArtifactLabel(
        payload.artifact_type ||
        (payload.mode === 'learner_notes' ? 'single_indicator_learner_notes' : 'lesson_plan')
      );
      showToast(
        !isPublic && documentResponse._persistence_pending
          ? documentResponse.persistence_message || 'Your plan was generated but could not be saved. Retry saving from the document.'
          : isPublic
          ? `${artifactLabel} generated and saved to your browser!`
          : `${artifactLabel} generated successfully!`,
        !isPublic && documentResponse._persistence_pending ? 'error' : 'success',
        !isPublic && documentResponse._persistence_pending ? 'Retry saving' : null,
        !isPublic && documentResponse._persistence_pending ? handleRetryPersistGeneratedPlan : null,
      );
    } catch (err) {
      updatePublicGenerationStatus(generationHistoryId, 'failed');
      if (err?.name === 'AbortError') {
        if (userStoppedNotesRef.current) {
          userStoppedNotesRef.current = false;
          setGenerateError(null);
          setGenerateErrorAction(null);
          setGenerateNotice(null);
          return;
        }
        setGenerateError(null);
        setGenerateErrorAction(null);
        setGenerateNotice(null);
        return;
      }
      console.error('Lesson plan generation failed:', err);
      const rateLimitErrorMessage = registerAiRateLimit(err);
      const serverErrorMessage = typeof err?.data?.error === 'string' ? err.data.error : null;
      const technicalGenerationError = (err?.status === 502 || err?.data?.error_code === 'ai_output_invalid')
        && !serverErrorMessage;
      const errMsg = serverErrorMessage || (technicalGenerationError
        ? 'We could not complete this step. Your saved progress is intact. Please try again.'
        : err.message || 'This step could not be completed. Your completed weekly-plan steps are saved; retry to continue.');
      setGenerateNotice(null);
      if (!rateLimitErrorMessage) {
        setGenerateError(errMsg);
        const resolvedReviewError = resolveLessonReviewError(err, payload, {
          isLearnerNotes: payload?.mode === 'learner_notes',
        });
        setActiveReviewError(resolvedReviewError);
        const shouldReviewSetup = Boolean(resolvedReviewError);
        setGenerateErrorAction(shouldReviewSetup
          ? {
              label: resolvedReviewError.suggestedFix
                ? 'See suggested fix'
                : (resolvedReviewError.actionLabel || 'Review setup'),
              onClick: () => {
                if (resolvedReviewError.suggestedFix) {
                  setActiveView('selector');
                  setActiveReviewError({
                    ...resolvedReviewError,
                    requestId: `${Date.now()}-focus`,
                  });
                  window.requestAnimationFrame(() => {
                    window.requestAnimationFrame(() => {
                      const card = document.querySelector(
                        `[data-review-error-field="${resolvedReviewError.sourceField}"]`,
                      );
                      card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      card?.querySelector('.review-tap-fix-btn')?.focus({ preventScroll: true });
                    });
                  });
                } else {
                  setReviewSetupTarget(resolvedReviewError);
                  setActiveReviewError(null);
                  setGenerateError(null);
                  setGenerateErrorAction(null);
                  setActiveView('selector');
                }
              },
            }
          : {
              label: failedWeeklyStep?.type === 'outline'
                ? 'Retry outline'
                : failedWeeklyStep?.type === 'finalize'
                  ? 'Retry finalization'
                  : failedWeeklyStep?.type === 'lesson'
                    ? `Retry lesson ${failedWeeklyStep.index + 1}`
                    : 'Retry generation',
              onClick: () => handleGeneratePlan(payload),
            });
      }
      if (canResumeWeeklyPlan) {
        if (failedWeeklyStep?.type === 'lesson' && Number.isInteger(failedWeeklyStep.index)) {
          const failureDetail = err?.message || 'This lesson could not be generated.';
          setWeeklyPhaseErrors((current) => ({
            ...current,
            [`${failedWeeklyStep.index}:lesson`]: failureDetail,
          }));
        }
        const nextProgress = {
          ...(currentProgress || generationProgress || {}),
          failedIndex: failedWeeklyStep?.type === 'lesson' ? failedWeeklyStep.index : null,
          failedStep: failedWeeklyStep?.type || 'lesson',
          label: failedWeeklyStep?.type === 'finalize'
            ? 'All lessons are ready; final validation needs retry'
            : failedWeeklyStep?.type === 'lesson'
              ? `Lesson ${failedWeeklyStep.index + 1} needs retry`
              : 'Weekly planning needs retry',
        };
        setGenerationProgress(nextProgress);
        persistGenerationCheckpoint({
          status: 'interrupted',
          payload,
          progress: nextProgress,
        });
        setActiveView('generating');
      } else {
        resetLiveStreamState();
        setActiveNotesStreamKey(null);
        setPendingNotesMeta(null);
        persistGenerationCheckpoint({
          status: 'idle',
          payload: null,
          planData: null,
          planId: null,
          weeklyJob: null,
          progress: null,
        });
        setActiveView('selector');
      }
    } finally {
      generationAbortRef.current = null;
      generationInFlightRef.current = false;
      resetLessonStreamState();
      setAutoRetryState(null);
      setIsGenerating(false);
    }
  };

  const updateWeeklyOutline = (updateLesson) => {
    if (!activeWeeklyJob?.outline || activeWeeklyJob.outlineApproved) return;
    setOutlineValidationErrors([]);
    setGenerateError(null);
    setGenerateNotice(null);
    const lessons = [...activeWeeklyJob.lessons];
    const outlineLessons = activeWeeklyJob.outline.lessons.map((lesson, index) => {
      const updatedLesson = updateLesson(lesson, index);
      if (updatedLesson !== lesson) {
        lessons[index] = null;
        const oldOutcomes = Array.isArray(lesson.performance_indicators) ? lesson.performance_indicators : [];
        const nextOutcomes = Array.isArray(updatedLesson.performance_indicators) ? updatedLesson.performance_indicators : [];
        if (JSON.stringify(oldOutcomes) !== JSON.stringify(nextOutcomes)) {
          const previousCoverage = Array.isArray(lesson.indicator_coverage) ? lesson.indicator_coverage : [];
          return {
            ...updatedLesson,
            indicator_coverage: nextOutcomes.map((performanceIndicator, outcomeIndex) => {
              const preserved = previousCoverage.find((item) => item.performance_indicator === performanceIndicator)
                || previousCoverage[outcomeIndex];
              return {
                indicator_code: preserved?.indicator_code || updatedLesson.indicator_codes?.[0] || '',
                performance_indicator: performanceIndicator,
                teaching_evidence: preserved?.performance_indicator === performanceIndicator ? preserved.teaching_evidence : '',
                assessment_evidence: preserved?.performance_indicator === performanceIndicator ? preserved.assessment_evidence : '',
              };
            }),
          };
        }
      }
      return updatedLesson;
    });
    const outline = {
      ...activeWeeklyJob.outline,
      lessons: outlineLessons,
    };
    const nextJob = { ...activeWeeklyJob, outline, lessons };
    setWeeklyJob(nextJob);
    persistGenerationCheckpoint({
      status: 'interrupted',
      payload: lastPayload,
      weeklyJob: nextJob,
    });
    try {
      sessionStorage.setItem(WEEKLY_PROGRESS_KEY, JSON.stringify(nextJob));
    } catch (storageError) {
      console.warn('Could not persist weekly lesson-plan review edits:', storageError);
    }
  };

  const handleApproveWeeklyOutline = () => {
    if (!activeWeeklyJob?.outline || isGenerating || rateLimitBlocked) return;
    let addedFinalPunctuation = false;
    const normalizedOutline = {
      ...activeWeeklyJob.outline,
      lessons: (Array.isArray(activeWeeklyJob.outline.lessons) ? activeWeeklyJob.outline.lessons : [])
        .map((lesson) => {
          if (!lesson || !Array.isArray(lesson.performance_indicators)) return lesson;
          return {
            ...lesson,
            performance_indicators: lesson.performance_indicators.map((indicator) => {
              if (typeof indicator !== 'string') return indicator;
              const trimmed = indicator.trimEnd();
              if (!trimmed || /[.!?]$/.test(trimmed)) return indicator;
              addedFinalPunctuation = true;
              return `${trimmed}.`;
            }),
          };
        }),
    };
    const reviewJob = addedFinalPunctuation
      ? { ...activeWeeklyJob, outline: normalizedOutline }
      : activeWeeklyJob;
    if (addedFinalPunctuation) {
      setWeeklyJob(reviewJob);
      persistGenerationCheckpoint({
        status: 'interrupted',
        payload: lastPayload,
        weeklyJob: reviewJob,
      });
      try {
        sessionStorage.setItem(WEEKLY_PROGRESS_KEY, JSON.stringify(reviewJob));
      } catch (storageError) {
        console.warn('Could not persist punctuation fixes to the weekly lesson indicators:', storageError);
      }
    }

    const outlineSubject = activeWeeklyJob?.payload?.subject || lastPayload?.subject || '';
    const outlineLanguageVariant = activeWeeklyJob?.payload?.language_variant || lastPayload?.language_variant || '';
    const invalidLessons = normalizedOutline.lessons.reduce((invalid, lesson, index) => {
      const indicators = Array.isArray(lesson.performance_indicators) ? lesson.performance_indicators : [];
      const reasons = [];
      if (indicators.length < 1 || indicators.length > 5) reasons.push('add 1 to 5 indicators');
      const indicatorErrors = indicators
        .map((text, indicatorIndex) => ({
          indicator: indicatorIndex + 1,
          error: getLessonPerformanceIndicatorError(text, {
            subject: outlineSubject,
            languageVariant: outlineLanguageVariant,
          }),
        }))
        .filter((item) => item.error);
      const coverage = Array.isArray(lesson.indicator_coverage) ? lesson.indicator_coverage : [];
      const coverageErrors = coverage.length !== indicators.length || coverage.some((item, coverageIndex) => (
        !item ||
        !lesson.indicator_codes?.includes(item.indicator_code) ||
        item.performance_indicator !== indicators[coverageIndex] ||
        typeof item.teaching_evidence !== 'string' || item.teaching_evidence.trim().length < 12 ||
        typeof item.assessment_evidence !== 'string' || item.assessment_evidence.trim().length < 12
      ));
      if (coverageErrors) reasons.push('complete teaching and assessment evidence for every performance indicator');
      if (reasons.length || indicatorErrors.length) {
        invalid.push({ lesson: index + 1, reasons, indicators: indicatorErrors });
      }
      return invalid;
    }, []);
    if (invalidLessons.length) {
      setOutlineValidationErrors(invalidLessons);
      setGenerateError(null);
      setGenerateNotice('Review the lesson performance indicators below, then approve the outline again.');
      return;
    }
    setOutlineValidationErrors([]);
    setGenerateError(null);
    setGenerateNotice(null);
    const approvedByCode = { ...(lastPayload?.approved_performance_indicators_by_code || {}) };
    Object.entries(approvedByCode).forEach(([code, sourceOutcomes]) => {
      if (!Array.isArray(sourceOutcomes) || !sourceOutcomes.length) return;
      approvedByCode[code] = normalizedOutline.lessons.flatMap((lesson) => (
        (lesson.indicator_coverage || [])
          .filter((coverage) => coverage.indicator_code === code)
          .map((coverage) => coverage.performance_indicator)
      )).filter((outcome, outcomeIndex, outcomes) => outcomes.indexOf(outcome) === outcomeIndex);
    });
    const approvedPayload = {
      ...lastPayload,
      approved_performance_indicators_by_code: approvedByCode,
    };
    const approvedPayloadKey = JSON.stringify({ isPublic, payload: approvedPayload });
    const approvedJob = {
      ...reviewJob,
      payload: approvedPayload,
      payloadKey: approvedPayloadKey,
      outlineApproved: true,
    };
    setLastPayload(approvedPayload);
    setWeeklyJob(approvedJob);
    persistGenerationCheckpoint({
      status: 'running',
      payload: approvedPayload,
      weeklyJob: approvedJob,
    });
    try {
      sessionStorage.setItem(WEEKLY_PROGRESS_KEY, JSON.stringify(approvedJob));
    } catch (storageError) {
      console.warn('Could not persist weekly lesson-plan approval:', storageError);
    }
    handleGeneratePlan(approvedPayload, approvedJob);
  };

  const handleSwitchToIndicatorBasedLesson = (indicatorCode) => {
    if (!lastPayload?.weekly_plan || !indicatorCode) return;
    const currentDraft = loadLocalLessonPlanDraft(activeDraftId)?.draft_data || activeDraftData || {};
    const approvedByCode = lastPayload.approved_performance_indicators_by_code || {};
    const outlinedIndicators = (activeWeeklyJob?.outline?.lessons || [])
      .filter((lesson) => (lesson.indicator_codes || []).includes(indicatorCode))
      .flatMap((lesson) => (lesson.indicator_coverage || [])
        .filter((coverage) => coverage.indicator_code === indicatorCode)
        .map((coverage) => coverage.performance_indicator));
    const performanceIndicators = outlinedIndicators.length
      ? [...new Set(outlinedIndicators)]
      : (Array.isArray(approvedByCode[indicatorCode]) ? approvedByCode[indicatorCode] : []);
    const nextDraftId = createLessonPlanDraftId();
    const switchedDraft = {
      ...currentDraft,
      wizardStepVersion: 5,
      activeStep: 6,
      docType: 'coverage_plan',
      selectedSubject: lastPayload.subject || currentDraft.selectedSubject || '',
      selectedLevel: lastPayload.level || currentDraft.selectedLevel || '',
      selectedIndicatorCode: indicatorCode,
      selectedIndicatorCodes: [indicatorCode],
      targetPerformanceIndicator: performanceIndicators.join('\n'),
      approvedPerformanceIndicators: performanceIndicators,
      performanceIndicatorsApproved: performanceIndicators.length > 0,
      objectiveApplied: performanceIndicators.length > 0,
      lessonNumber: 1,
      totalLessons: 1,
      exemplarScope: 'single',
      weekNumber: Number(lastPayload.week_number) || currentDraft.weekNumber || 1,
      durationMinutes: Number(lastPayload.duration_minutes) || currentDraft.durationMinutes || 60,
      classSize: Number(lastPayload.class_size) || currentDraft.classSize || 35,
      term: lastPayload.term || currentDraft.term || '',
      dateRangeStart: lastPayload.date_range?.start || currentDraft.dateRangeStart || '',
      dateRangeEnd: lastPayload.date_range?.end || currentDraft.dateRangeEnd || '',
      teacherNotes: lastPayload.teacher_notes || currentDraft.teacherNotes || '',
    };
    delete switchedDraft.generationCheckpoint;
    saveLocalLessonPlanDraft(nextDraftId, switchedDraft, null);
    setActiveLessonPlanDraftId(nextDraftId);
    setActiveDraftId(nextDraftId);
    setActiveDraftData(switchedDraft);
    setDraftSaveStatus('saved');
    setLastPayload(null);
    setWeeklyJob(null);
    setGenerationProgress(null);
    setGenerateError(null);
    setGenerateErrorAction(null);
    setGenerateNotice(null);
    generationDraftIdRef.current = null;
    try {
      sessionStorage.removeItem(WEEKLY_PROGRESS_KEY);
    } catch (storageError) {
      console.warn('Could not clear the previous weekly-plan checkpoint:', storageError);
    }
    setActiveView('selector');
    setPlannerSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('material', 'coverage_plan');
      next.set('step', '6');
      return next;
    });
    playSound('navigate');
  };

  const handleRetryWeeklyPhase = async (lessonIndex, phaseName) => {
    const payload = lastPayload;
    if (!payload?.weekly_plan || !activeWeeklyJob?.outline || phaseRetryState || rateLimitBlocked) return;
    const job = activeWeeklyJob;
    const lesson = job.lessons[lessonIndex];
    if (!lesson?.missing_phases?.includes(phaseName)) return;
    const abortController = new AbortController();
    generationAbortRef.current = abortController;
    const stepOptions = {
      signal: abortController.signal,
      onRetryStateChange: setAutoRetryState,
    };
    const generateWeeklyStep = (stepPayload) => (
      isPublic
        ? generateLessonPlanPublic(stepPayload, stepOptions)
        : generateLessonPlan(stepPayload, stepOptions)
    );

    setPhaseRetryState({ lessonIndex, phaseName });
    const phaseFailureKey = `${lessonIndex}:${phaseName}`;
    setWeeklyPhaseErrors((current) => {
      const next = { ...current };
      delete next[phaseFailureKey];
      return next;
    });
    setGenerateError(null);
    setGenerateErrorAction(null);
    setGenerateNotice(null);
    const retryProgress = {
      completed: job.lessons.filter((item) => item && !item.missing_phases?.length).length,
      total: job.outline.lessons.length,
      lessonIndex,
      phaseName,
      label: `Retrying Lesson ${lessonIndex + 1} ${phaseName.replaceAll('_', ' ')}`,
    };
    setGenerationProgress(retryProgress);
    persistGenerationCheckpoint({
      status: 'running',
      payload,
      weeklyJob: job,
      progress: retryProgress,
    });
    try {
      const phaseResponse = await runWeeklyStepWithStreaming(
        {
          ...payload,
          weekly_plan_step: 'phase',
          weekly_outline: job.outline,
          lesson_index: lessonIndex,
          phase_name: phaseName,
          weekly_lesson: lesson,
          ...(job.usageId ? { usage_id: job.usageId } : {}),
        },
        {
          step: 'phase',
          lessonIndex,
          signal: abortController.signal,
          fallbackFn: generateWeeklyStep,
        },
      );
      const lessons = [...job.lessons];
      lessons[lessonIndex] = phaseResponse.lesson;
      const nextJob = { ...job, lessons };
      setWeeklyJob(nextJob);
      persistGenerationCheckpoint({
        status: 'interrupted',
        payload,
        weeklyJob: nextJob,
        progress: getProgressFromWeeklyJob(nextJob),
      });
      try {
        sessionStorage.setItem(WEEKLY_PROGRESS_KEY, JSON.stringify(nextJob));
      } catch (storageError) {
        console.warn('Could not persist weekly lesson-plan phase retry:', storageError);
      }
      const totalOutlinedLessons = job.outline?.lessons?.length || lessons.length;
      const completedLessonCount = Array.from({ length: totalOutlinedLessons }, (_, idx) => lessons[idx])
        .filter((item) => item && !item.missing_phases?.length).length;
      const hasIncompletePhases = Array.from({ length: totalOutlinedLessons }, (_, idx) => lessons[idx])
        .some((item) => item?.missing_phases?.length);
      const firstPendingLessonIndex = Array.from({ length: totalOutlinedLessons }, (_, idx) => idx)
        .find((idx) => !lessons[idx]);
      if (hasIncompletePhases) {
        setGenerateError(null);
        setGenerateNotice('Phase updated. Retry any other missing phases below; the completed content is preserved.');
        const nextProgress = {
          completed: completedLessonCount,
          total: totalOutlinedLessons,
          failedStep: 'phases',
          label: 'Some lessons still need phase retries',
        };
        setGenerationProgress(nextProgress);
        persistGenerationCheckpoint({
          status: 'interrupted',
          payload,
          weeklyJob: nextJob,
          progress: nextProgress,
        });
      } else if (firstPendingLessonIndex !== undefined) {
        setGenerateError(null);
        setGenerateNotice(`Phase updated. Continue generating lesson ${firstPendingLessonIndex + 1} of ${totalOutlinedLessons}.`);
        const nextProgress = {
          completed: completedLessonCount,
          total: totalOutlinedLessons,
          failedIndex: firstPendingLessonIndex,
          failedStep: 'lesson',
          label: `Lesson ${firstPendingLessonIndex + 1} is ready to continue`,
        };
        setGenerationProgress(nextProgress);
        persistGenerationCheckpoint({
          status: 'interrupted',
          payload,
          weeklyJob: nextJob,
          progress: nextProgress,
        });
      } else {
        setGenerateError(null);
        setGenerateNotice('All lesson phases are ready. Finalize the weekly plan to validate and save it.');
        const nextProgress = {
          completed: totalOutlinedLessons,
          total: totalOutlinedLessons,
          failedStep: 'finalize',
          label: 'All phases are ready for final validation',
        };
        setGenerationProgress(nextProgress);
        persistGenerationCheckpoint({
          status: 'interrupted',
          payload,
          weeklyJob: nextJob,
          progress: nextProgress,
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setGenerateNotice(null);
        return;
      }
      console.error('Weekly lesson phase retry failed:', err);
      const rateLimitErrorMessage = registerAiRateLimit(err);
      setGenerateNotice(null);
      setWeeklyPhaseErrors((current) => ({
        ...current,
        [phaseFailureKey]: rateLimitErrorMessage || err.message || 'This phase could not be completed. Retry this phase.',
      }));
      const nextProgress = {
        ...(generationProgress || {}),
        failedIndex: lessonIndex,
        failedPhase: phaseName,
        label: `Lesson ${lessonIndex + 1} ${phaseName.replaceAll('_', ' ')} needs retry`,
      };
      setGenerationProgress(nextProgress);
      persistGenerationCheckpoint({
        status: 'interrupted',
        payload,
        weeklyJob: job,
        progress: nextProgress,
      });
    } finally {
      generationAbortRef.current = null;
      setAutoRetryState(null);
      setPhaseRetryState(null);
    }
  };

  const handleRegenerateRemaining = async (pendingIndexes, activeIndex = null) => {
    // Partial failure is normal when N AI calls share one wall-clock budget:
    // retry ONLY the days that fell back, then merge them into the same saved
    // document — the teacher edits nothing twice.
    const indexes = (Array.isArray(pendingIndexes) ? pendingIndexes : [])
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n >= 1);
    const meta = currentPlanData?.curriculum_metadata || {};
    if (!currentPlanId || indexes.length === 0 || !meta.indicator_code || rateLimitBlocked) return;
    setPlannerError(null);
    const weekNumber = Number(
      currentPlanData?.lesson_overview?.week ??
      currentPlanData?.study_notes?.week ??
      lastPayload?.week_number
    );

    const teacherOutcomes = teacherCoverageOutcomesForRetry(currentPlanData);
    if (teacherOutcomes === null) {
      setGenerateError('The saved teacher outcomes are incomplete. Review the lesson indicators before retrying.');
      setGenerateErrorAction({
        label: 'Review lesson setup',
        onClick: () => {
          setGenerateError(null);
          setGenerateErrorAction(null);
          setActiveView('selector');
        },
      });
      return;
    }
    const { approved_performance_indicators_by_exemplar: _previousOutcomes, ...retryPayload } = lastPayload || {};
    const payload = {
      ...retryPayload,
      teacher_source_material:
        retryPayload.teacher_source_material ||
        currentPlanData?._teacher_source_material ||
        { mode: 'not_required', type: 'other', title: '', content: '' },
      indicator_code: meta.indicator_code,
      subject: meta.subject || lastPayload?.subject,
      level: meta.level || lastPayload?.level,
      ...(Number.isInteger(weekNumber) && weekNumber > 0
        ? { week_number: weekNumber }
        : {}),
      exemplar_scope: 'all',
      ...(teacherOutcomes ? { approved_performance_indicators_by_exemplar: teacherOutcomes } : {}),
      plan_id: currentPlanId,
      regenerate_indexes: indexes,
      ...(isPublic && String(currentPlanId).startsWith('local_')
        ? {
            existing_exemplar_lessons: currentPlanData?.exemplar_lessons || [],
            existing_plan_ai_generated: Boolean(currentPlanData?._ai_generated),
          }
        : {}),
    };
    setIsRegenerating(true);
    setRegeneratingIndex(activeIndex);
    try {
      const response = isPublic
        ? await generateLessonPlanPublic(payload)
        : await generateLessonPlan(payload);
      const { usage_id: usageId, ...documentResponse } = response;

      const planWithInputs = {
        ...withPlannerInputs(documentResponse, payload),
        created_on: currentPlanData?.created_on || new Date().toISOString(),
      };

      if (isPublic) {
        const savedEnvelope = savePublicPlan({
          ...planWithInputs,
          plan_id: currentPlanId,
          usage_id: usageId,
        });
        setCurrentPlanData(applyPlanEnvelope(savedEnvelope));
        setCurrentPlanId(savedEnvelope.id);
        setCurrentUsageId(savedEnvelope.usage_id);
        setFeedbackStatus(savedEnvelope.feedback_status || 'pending');
        setFeedbackHelpful(savedEnvelope.feedback_helpful ?? null);
      } else {
        setCurrentPlanData(planWithInputs);
        setCurrentPlanId(response.plan_id || currentPlanId);
        setCurrentUsageId(null);
      }

      loadSavedHistory();
      const stillPending = Array.isArray(response.exemplars_pending)
        ? response.exemplars_pending
        : [];
      showToast(
        stillPending.length === 0
          ? 'Pending days regenerated with AI — the document is now complete.'
          : `Regenerated what the budget allowed; still pending: ${stillPending.map((n) => `E${n}`).join(', ')}.`,
        stillPending.length === 0 ? 'success' : 'info',
      );
    } catch (err) {
      console.error('Lesson day regeneration failed:', err);
      const rateLimitErrorMessage = registerAiRateLimit(err);
      if (!rateLimitErrorMessage) {
        showToast(
          err.message || 'Regeneration timed out. Please try the pending days again.',
          'error',
          'Retry pending days',
          () => handleRegenerateRemaining(indexes, activeIndex),
        );
      }
    } finally {
      setIsRegenerating(false);
      setRegeneratingIndex(null);
    }
  };

  const handleCopilotAction = async (actionKey) => {
    if (rateLimitBlocked) return;
    if (isPublic) {
      showToast(
        'AI Copilot pedagogical tools are available for schools on Genesis OS. Sign in to access full AI tools.',
        'info',
        'Sign In',
        () => window.location.assign('/login')
      );
      return;
    }

    if (copilotLoadingAction) return;

    const indicatorCode = currentPlanData?.curriculum_metadata?.indicator_code || 'B5.1.1.1.1';
    setPlannerError(null);
    setCopilotLoadingAction(actionKey);
    setCopilotMessage(null);

    try {
      const res = await runCopilotAction({
        action: actionKey,
        indicator_code: indicatorCode,
        plan_id: currentPlanId,
        expected_version: currentPlanData?.version,
        current_plan_data: currentPlanData,
      });

      if (res?.updated_plan_data) {
        setCurrentPlanData({
          ...res.updated_plan_data,
          ...(res.version ? { version: res.version } : {}),
        });
      }
      setCopilotMessage(res?.message || 'AI Copilot generated content successfully.');
      setTimeout(() => setCopilotMessage(null), 4500);
    } catch (err) {
      console.error('Copilot action failed:', err);
      const rateLimitErrorMessage = registerAiRateLimit(err);
      if (rateLimitErrorMessage) {
        setCopilotMessage(null);
      } else {
        setCopilotMessage(null);
        showToast(err?.message || 'Failed to run AI Copilot action. Please try again.', 'error', 'Retry AI action', () => handleCopilotAction(actionKey));
      }
    } finally {
      setCopilotLoadingAction(null);
    }
  };


  /**
   * Rebuilds the sheet's document data from a saved-plan envelope.
   *
   * Both the detail GET and the edit PATCH return the same shape, so a save
   * updates the sheet through exactly the path that opened it — including the
   * teacher's edits and the provenance line they print.
   */
  const applyPlanEnvelope = (envelope) => {
    const planBody = envelope.plan_data || {};
    return {
      ...planBody,
      // Older saved records predate the `doc_type` column, so resolve it from
      // the envelope first and only then fall back to the plan body.
      doc_type: envelope.doc_type || planBody.doc_type || 'lesson_plan',
      class_size: envelope.class_size,
      class_duration: Number(envelope.class_duration) || Number(planBody.class_duration) || Number(planBody.duration_minutes) || 60,
      created_on: envelope.created_at,
      plan_id: envelope.id,
      version: envelope.version,
      // Teacher edits live inside plan_data, but the envelope repeats them (and
      // the provenance) so a reader never has to dig for them.
      edits: envelope.edits || planBody.edits || {},
      edited_by: envelope.edited_by || null,
      edited_at: envelope.edited_at || null,
    };
  };

  const handleStopLearnerNotesGeneration = useCallback(() => {
    userStoppedNotesRef.current = true;
    generationAbortRef.current?.abort();
    generationAbortRef.current = null;
    if (liveRafRef.current !== null) {
      window.cancelAnimationFrame(liveRafRef.current);
      liveRafRef.current = null;
    }
    const snapshot = liveBlocksRef.current.map((block) => ({ ...block }));
    const hasContent = snapshot.some(
      (b) => (b.text || '').trim().length > 0 || (b.title || '').trim().length > 0,
    );
    setLiveStreamBlocks(snapshot);
    setLiveStreamStatus(hasContent ? 'stopped' : 'stopped_empty');
    setAutoRetryState(null);
    setIsGenerating(false);
    generationInFlightRef.current = false;
    setActiveView('viewer');
  }, []);

  const handleContinueLearnerNotesGeneration = useCallback(async () => {
    if (rateLimitBlocked || generationInFlightRef.current) return;
    const rawPayload = lastRawPayloadRef.current;
    if (!rawPayload) return;
    const { _ui_meta: _uiMeta, ...payload } = rawPayload;
    const existingBlocks = liveBlocksRef.current.map((block) => ({ ...block }));
    if (!existingBlocks.length) {
      void handleGeneratePlan(rawPayload);
      return;
    }

    generationInFlightRef.current = true;
    userStoppedNotesRef.current = false;
    setIsGenerating(true);
    setGenerateError(null);
    setGenerateErrorAction(null);
    setGenerateNotice(null);
    setLiveStreamStatus('streaming');
    setLiveThinkingLabel('Resuming study notes…');
    setActiveView('generating');

    const abortController = new AbortController();
    generationAbortRef.current = abortController;

    const flushLiveBlocks = () => {
      liveRafRef.current = null;
      setLiveStreamBlocks(liveBlocksRef.current.map((block) => ({ ...block })));
    };
    const scheduleFlush = () => {
      if (liveRafRef.current === null) {
        liveRafRef.current = window.requestAnimationFrame(flushLiveBlocks);
      }
    };

    try {
      const completePayload = await streamStudyNotes(
        {
          ...payload,
          continue_from: { blocks: existingBlocks },
        },
        {
          isPublic,
          signal: abortController.signal,
          onEvent: ({ event, data }) => {
            if (event === 'thinking' && data?.label) {
              setLiveThinkingLabel(data.label);
              return;
            }
            if (event === 'block_start' && data?.slot_id) {
              setLiveStreamStatus('streaming');
              const existing = liveBlocksRef.current.find((b) => b.slot_id === data.slot_id);
              if (!existing) {
                liveBlocksRef.current.push({
                  slot_id: data.slot_id,
                  kind: data.kind || 'concept',
                  title: data.title || '',
                  text: '',
                  closed: false,
                });
              }
              scheduleFlush();
              return;
            }
            if (event === 'delta' && data?.slot_id) {
              setLiveStreamStatus('streaming');
              const blocks = liveBlocksRef.current;
              let target = blocks[blocks.length - 1];
              if (!target || target.slot_id !== data.slot_id) {
                target = blocks.find((b) => b.slot_id === data.slot_id);
              }
              if (target) {
                target.text += data.text || '';
                scheduleFlush();
              }
              return;
            }
            if (event === 'block_end' && data?.slot_id) {
              const blocks = liveBlocksRef.current;
              let target = blocks[blocks.length - 1];
              if (!target || target.slot_id !== data.slot_id) {
                target = blocks.find((b) => b.slot_id === data.slot_id);
              }
              if (target) {
                target.closed = true;
                scheduleFlush();
              }
            }
          },
        },
      );

      if (liveRafRef.current !== null) {
        window.cancelAnimationFrame(liveRafRef.current);
        liveRafRef.current = null;
      }

      const documentResponse = {
        ...(completePayload?.plan_data || {}),
        ...(completePayload?.plan_id ? { plan_id: completePayload.plan_id } : {}),
        ...(completePayload?.version ? { version: completePayload.version } : {}),
        ...(completePayload?.chat_session_token
          ? { _chat_token: completePayload.chat_session_token }
          : {}),
      };
      const planWithInputs = {
        ...withPlannerInputs(documentResponse, payload),
        created_on: completePayload?.plan_data?.created_on || new Date().toISOString(),
      };

      if (isPublic) {
        const savedEnvelope = savePublicPlan({
          ...planWithInputs,
          usage_id: completePayload?.usage_id || null,
        });
        const savedPlanData = applyPlanEnvelope(savedEnvelope);
        setCurrentPlanData(savedPlanData);
        setCurrentPlanId(savedEnvelope.id);
        setCurrentUsageId(savedEnvelope.usage_id);
        setFeedbackStatus(savedEnvelope.feedback_status || 'pending');
        setFeedbackHelpful(savedEnvelope.feedback_helpful ?? null);
        persistGenerationCheckpoint({
          status: 'result_ready',
          payload,
          planData: savedPlanData,
          planId: savedEnvelope.id,
          weeklyJob: null,
          progress: null,
        });
      } else {
        setCurrentPlanData(planWithInputs);
        setCurrentPlanId(completePayload?.plan_id || null);
        setCurrentUsageId(null);
        persistGenerationCheckpoint({
          status: 'result_ready',
          payload,
          planData: planWithInputs,
          planId: completePayload?.plan_id || null,
          weeklyJob: null,
          progress: null,
        });
      }

      setStreamedLive(true);
      setLiveStreamStatus('complete');
      setActiveView('viewer');
      loadSavedHistory();
      showToast('Study notes resumed and completed!', 'success');
    } catch (err) {
      if (liveRafRef.current !== null) {
        window.cancelAnimationFrame(liveRafRef.current);
        liveRafRef.current = null;
      }
      if (err?.name === 'AbortError') {
        if (userStoppedNotesRef.current) {
          userStoppedNotesRef.current = false;
          return;
        }
        return;
      }
      console.error('Continue study notes generation failed:', err);
      const rateLimitErrorMessage = registerAiRateLimit(err);
      setLiveStreamBlocks(liveBlocksRef.current.map((block) => ({ ...block })));
      setLiveStreamStatus('stopped');
      setActiveView('viewer');
      if (!rateLimitErrorMessage) {
        showToast(
          err?.message || 'Could not continue study notes right now. Your partial notes are saved.',
          'error',
        );
      }
    } finally {
      generationAbortRef.current = null;
      generationInFlightRef.current = false;
      setAutoRetryState(null);
      setIsGenerating(false);
    }
  }, [
    rateLimitBlocked,
    isPublic,
    loadSavedHistory,
    persistGenerationCheckpoint,
  ]);

  const handleCancelLearnerNotesGeneration = useCallback(() => {
    userStoppedNotesRef.current = false;
    generationAbortRef.current?.abort();
    resetLiveStreamState();
    setAutoRetryState(null);
    setIsGenerating(false);
    setActiveNotesStreamKey(null);
    setPendingNotesMeta(null);
    persistGenerationCheckpoint({
      status: 'idle',
      payload: null,
      planData: null,
      planId: null,
      weeklyJob: null,
      progress: null,
    });
    setActiveView(standalone && initialView === 'saved' ? 'saved' : 'selector');
  }, [resetLiveStreamState, persistGenerationCheckpoint, standalone, initialView]);

  const handleOpenSavedPlan = async (planId) => {
    generationDraftIdRef.current = null;
    resetLiveStreamState();
    setActiveNotesStreamKey(null);
    setPendingNotesMeta(null);
    setPlannerError(null);
    try {
      if (isPublic) {
        const localRecord = getPublicPlan(planId);
        if (localRecord) {
          setCurrentPlanData(applyPlanEnvelope(localRecord));
          setCurrentPlanId(localRecord.id);
          setCurrentUsageId(localRecord.usage_id || null);
          setFeedbackStatus(localRecord.feedback_status || 'pending');
          setFeedbackHelpful(localRecord.feedback_helpful ?? null);
          setActiveView('viewer');
          playSound('navigate');
        }
      } else {
        const fullPlan = await fetchSavedLessonPlan(planId);
        // Keep the envelope (class size + creation date) alongside the plan body.
        // Previously only `plan_data` was retained, so the printed sheet silently
        // showed a default class size and today's date instead of the real ones.
        setCurrentPlanData(applyPlanEnvelope(fullPlan));
        setCurrentPlanId(fullPlan.id);
        setCurrentUsageId(null);
        setActiveView('viewer');
        playSound('navigate');
      }
    } catch (err) {
      console.error('Failed to open saved plan:', err);
      showToast(err?.message || 'Could not open this saved lesson plan.', 'error', 'Retry opening plan', () => handleOpenSavedPlan(planId));
    }
  };

  const handleDeleteSavedPlan = (e, planId) => {
    e.stopPropagation();
    if (isPublic) {
      deletePublicPlan(planId);
      loadSavedHistory();
      if (currentPlanId === planId) {
        setCurrentPlanData(null);
        setCurrentPlanId(null);
        setCurrentUsageId(null);
        setActiveView('selector');
      }
      playSound('delete');
      showToast('Lesson plan removed from your browser.', 'info');
    }
  };

  const handleDownloadAllSavedPlans = async () => {
    if (savedPlans.length === 0 || downloadingAllPlans) return;

    setPlannerError(null);
    setDownloadingAllPlans(true);
    try {
      const zip = new JSZip();
      const usedFileNames = new Map();

      savedPlans.forEach((plan, index) => {
        const planData = plan.plan_data || plan;
        const overview = planData.lesson_overview || {};
        const topic = plan.topic || overview.topic || planData.study_notes?.topic || plan.indicator?.description || 'lesson-plan';
        const baseName = String(topic)
          .normalize('NFKD')
          .replace(/[^\w\s.-]+/g, '')
          .trim()
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-')
          .slice(0, 80)
          .toLowerCase() || 'lesson-plan';
        const duplicateCount = usedFileNames.get(baseName) || 0;
        usedFileNames.set(baseName, duplicateCount + 1);
        const suffix = duplicateCount > 0 ? `-${duplicateCount + 1}` : '';
        const fileName = `${String(index + 1).padStart(2, '0')}-${baseName}${suffix}.json`;

        zip.file(fileName, JSON.stringify(plan, null, 2));
      });

      const archive = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
      const archiveUrl = URL.createObjectURL(archive);
      const link = document.createElement('a');
      link.href = archiveUrl;
      link.download = `genesisos-saved-plans-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(archiveUrl);
      showToast(`${savedPlans.length} saved plans downloaded as a ZIP file.`, 'success');
    } catch (error) {
      console.error('Failed to create saved plans archive:', error);
      showToast('The saved plans ZIP could not be created. Please try again.', 'error', 'Retry download', handleDownloadAllSavedPlans);
    } finally {
      setDownloadingAllPlans(false);
    }
  };

  /** A saved edit replaces what the sheet is showing, without a reload. */
  const handlePlanSaved = (envelope) => {
    if (!envelope) return;
    setCurrentPlanData(applyPlanEnvelope(envelope));
    loadSavedHistory();
    if (generationDraftIdRef.current) {
      const draftId = generationDraftIdRef.current;
      generationDraftIdRef.current = null;
      void completeDraftAfterSave(draftId);
    }
  };

  const activeWeeklyJob = weeklyJob?.payloadKey === JSON.stringify({
    isPublic,
    payload: lastPayload,
  }) ? weeklyJob : null;
  const weeklySplitIndicatorCodes = activeWeeklyJob?.outline?.lessons
    ? [...new Set(activeWeeklyJob.outline.lessons.flatMap((lesson) => lesson.indicator_codes || []))]
      .filter((code) => activeWeeklyJob.outline.lessons.filter((lesson) => (lesson.indicator_codes || []).includes(code)).length > 1)
    : [];
  const canFinalizeWeeklyPlan = Boolean(
    lastPayload?.weekly_plan &&
    generationProgress?.failedStep === 'finalize' &&
    activeWeeklyJob?.outlineApproved &&
    activeWeeklyJob.outline?.lessons?.length &&
    activeWeeklyJob.outline.lessons.every((_, index) => {
      const lesson = activeWeeklyJob.lessons[index];
      return lesson && !lesson.missing_phases?.length;
    })
  );
  const showWeeklyPlanReview = Boolean(
    activeView === 'generating' &&
    lastPayload?.weekly_plan &&
    activeWeeklyJob?.outlineApproved &&
    activeWeeklyJob.outline?.lessons?.length,
  );
  const activeStreamingLessonIndex = (
    lessonStreamState &&
    (lessonStreamState.step === 'lesson' || lessonStreamState.step === 'phase') &&
    Number.isInteger(lessonStreamState.lessonIndex)
  ) ? lessonStreamState.lessonIndex : null;
  const activeStreamingBaseLesson = (
    activeStreamingLessonIndex !== null && activeWeeklyJob?.lessons
      ? activeWeeklyJob.lessons[activeStreamingLessonIndex] || null
      : null
  );
  const activeLessonStreamPreview = activeStreamingLessonIndex !== null
    ? compileStreamBlocksToLessonPreview(
        lessonStreamState.blocks || [],
        activeStreamingBaseLesson,
      )
    : null;
  const activeOutlineStreamPreview = lessonStreamState?.step === 'outline'
    ? compileStreamBlocksToOutlinePreview(
        lessonStreamState.blocks || [],
        lastPayload?.indicator_codes || [],
      )
    : null;
  const isOutlineStreaming = Boolean(
    activeView === 'generating'
    && !showWeeklyPlanReview
    && lastPayload?.weekly_plan
    && !activeWeeklyJob?.outline
    && isGenerating,
  );
  const { showJumpButton: showOutlineJumpButton, jumpToLatest: jumpOutlineToLatest } = useSmartAutoScroll({
    enabled: isOutlineStreaming,
    anchorRef: outlineFrontierRef,
    deps: [activeOutlineStreamPreview?.streamSignature || '', lessonStreamState?.thinkingLabel || ''],
  });

  const weeklyReviewLessons = showWeeklyPlanReview
    ? activeWeeklyJob.outline.lessons.map((outlineLesson, index) => {
        const isStreamingThisLesson = activeStreamingLessonIndex === index && activeLessonStreamPreview;
        const lesson = isStreamingThisLesson
          ? activeLessonStreamPreview.partialLesson
          : (activeWeeklyJob.lessons[index] || null);
        const failedBeforeCompletion = !lesson && !isGenerating &&
          generationProgress?.failedIndex === index;
        const generationPending = !lesson && !failedBeforeCompletion && !isStreamingThisLesson;
        return {
          ...(lesson || {}),
          exemplar_index: index + 1,
          day_number: outlineLesson.day_number || index + 1,
          title: outlineLesson.title,
          focus: outlineLesson.focus,
          official_indicators: outlineLesson.official_indicators || [],
          indicator_codes: outlineLesson.indicator_codes?.length
            ? outlineLesson.indicator_codes
            : (outlineLesson.official_indicators || []).map((indicator) => indicator.code).filter(Boolean),
          performance_indicators: outlineLesson.performance_indicators || [],
          planned_duration_minutes: lesson?.planned_duration_minutes || Number(lastPayload.duration_minutes) || 60,
          teaching_learning_materials: lesson?.teaching_learning_materials || [],
          phases: lesson?.phases || {},
          missing_phases: isStreamingThisLesson
            ? []
            : (lesson?.missing_phases || (failedBeforeCompletion ? ['phase_2_main_activities'] : [])),
          generation_pending: generationPending,
          generation_failed: failedBeforeCompletion,
        };
      })
    : [];
  const weeklyReviewPendingSet = new Set(
    weeklyReviewLessons.flatMap((lesson, index) => lesson.generation_pending ? [index + 1] : []),
  );
  const weeklyReviewIndicators = showWeeklyPlanReview
    ? activeWeeklyJob.outline.lessons.flatMap((lesson) => (
        lesson.official_indicators?.length
          ? lesson.official_indicators
          : (lesson.indicator_codes || []).map((code) => ({ code, description: '' }))
      ))
    : [];
  const finalizeWeeklyPlan = () => handleGeneratePlan(lastPayload);
  const finalizationBlocked = isGenerating || Boolean(phaseRetryState) || rateLimitBlocked;
  const normalizedSavedPlanSearch = savedPlanSearch.trim().toLocaleLowerCase();
  const savedPlanSubjects = [...new Set(savedPlans.map((plan) => {
    const planData = plan.plan_data || plan;
    const metadata = plan.curriculum_metadata || planData.curriculum_metadata || {};
    return metadata.subject || plan.subject;
  }).filter(Boolean))].sort((first, second) => first.localeCompare(second));
  const visibleSavedPlans = savedPlans
    .filter((plan) => {
      const planData = plan.plan_data || plan;
      const metadata = plan.curriculum_metadata || planData.curriculum_metadata || {};
      const overview = planData.lesson_overview || {};
      const subject = metadata.subject || plan.subject || '';
      if (savedSubjectFilter && subject !== savedSubjectFilter) return false;
      if (!normalizedSavedPlanSearch) return true;
      const searchableText = [
        plan.topic,
        overview.topic,
        planData.study_notes?.topic,
        plan.indicator?.description,
        plan.indicator_code,
        plan.indicator?.code,
        metadata.indicator_code,
        metadata.subject,
        plan.subject,
        metadata.level,
        plan.level,
        overview.week,
        plan.week,
        getArtifactLabel(getArtifactType(plan)),
      ].filter(Boolean).join(' ').toLocaleLowerCase();
      return searchableText.includes(normalizedSavedPlanSearch);
    })
    .sort((first, second) => {
      const firstDate = new Date(first.edited_at || first.created_at || 0).getTime() || 0;
      const secondDate = new Date(second.edited_at || second.created_at || 0).getTime() || 0;
      return savedPlanSort === 'newest' ? secondDate - firstDate : firstDate - secondDate;
    });
  const isSavedPlansLibrary = standalone && initialView === 'saved';
  const isChatGeneratingLearnerNotes = (
    activeView === 'generating'
    && !showWeeklyPlanReview
    && lastPayload?.mode === 'learner_notes'
    && !lastPayload?.weekly_plan
  );
  const renderPlanViewer = (actionPortalTarget, backLabel) => (
    <LessonPlanView
      key={activeNotesStreamKey || currentPlanId || 'unsaved-plan'}
      planData={currentPlanData}
      planId={currentPlanId}
      isGeneratingNotes={isChatGeneratingLearnerNotes}
      pendingNotesMeta={pendingNotesMeta}
      notesStreamKey={activeNotesStreamKey}
      autoRetryState={autoRetryState}
      onCancelGeneration={handleCancelLearnerNotesGeneration}
      onStopGeneration={handleStopLearnerNotesGeneration}
      onContinueGeneration={handleContinueLearnerNotesGeneration}
      liveStreamBlocks={liveStreamBlocks}
      liveStreamStatus={liveStreamStatus}
      liveThinkingLabel={liveThinkingLabel}
      streamedLive={streamedLive}
      onRetryGeneration={() => {
        if (lastRawPayloadRef.current) {
          void handleGeneratePlan(lastRawPayloadRef.current);
        }
      }}
      onBack={() => {
        resetLiveStreamState();
        setActiveNotesStreamKey(null);
        setPendingNotesMeta(null);
        setActiveView(standalone && initialView === 'saved' ? 'saved' : 'selector');
      }}
      onSaved={handlePlanSaved}
      onPlanUpdated={(nextPlan) => {
        if (!nextPlan) return;
        setCurrentPlanData(nextPlan);
        loadSavedHistory();
      }}
      onRegenerateRemaining={handleRegenerateRemaining}
      rateLimitBlocked={rateLimitBlocked}
      isRegenerating={isRegenerating}
      regeneratingIndex={regeneratingIndex}
      onOpenRoadmap={() => setIsRoadmapOpen(true)}
      onOpenCopilot={() => setIsCopilotOpen(true)}
      actionPortalTarget={actionPortalTarget}
      backLabel={backLabel}
      actionDockContent={isPublic && (
        <PublicPlanFeedback
          key={currentUsageId || 'no-public-usage'}
          usageId={currentUsageId}
          initialStatus={feedbackStatus}
          initialHelpful={feedbackHelpful}
          onStatusChange={(nextStatus, helpful) => {
            setFeedbackStatus(nextStatus);
            setFeedbackHelpful(helpful);
            updatePublicPlanFeedbackStatus(currentPlanId, nextStatus, helpful);
          }}
        />
      )}
    />
  );

  useEffect(() => {
    if (!isOrientationMode || orientationAutoStartedRef.current) return;
    if (generationInFlightRef.current || isGenerating) return;
    const indicatorCode = plannerSearchParams.get('indicator') || 'B5.3.1.1.1';
    const subject = plannerSearchParams.get('subject') || 'Science';
    const level = plannerSearchParams.get('level') || 'Basic 5';
    const isNotes = orientationStepId === 'study_note' || plannerSearchParams.get('type') === 'learner_notes';
    const starterPack = getStarterPack();
    const defaultPerformanceIndicators = Array.isArray(starterPack?.defaultPerformanceIndicators)
      ? [...starterPack.defaultPerformanceIndicators]
      : [
        'Learners can identify the main organs of the human respiratory system.',
        'Learners can describe the functions of the lungs, trachea, and diaphragm during breathing.',
      ];
    orientationAutoStartedRef.current = true;

    const autoPayload = isNotes
      ? {
        mode: 'learner_notes',
        doc_type: 'learner_notes',
        subject,
        level,
        indicator_code: indicatorCode,
        tone: 'friendly',
        _ui_meta: {
          topic: starterPack?.indicatorTitle || 'Know the parts of the respiratory system in humans',
        },
      }
      : {
        mode: 'lesson_plan',
        doc_type: 'lesson_plan',
        subject,
        level,
        indicator_code: indicatorCode,
        duration_minutes: 60,
        class_size: 35,
        lesson_number: 1,
        approved_performance_indicators: defaultPerformanceIndicators,
        target_performance_indicator: defaultPerformanceIndicators.join('\n'),
      };
    void handleGeneratePlan(autoPayload);
  }, [isOrientationMode, orientationStepId, plannerSearchParams, isGenerating, currentPlanData]);

  return (
    <div className={`lesson-planner-page${standalone ? ' is-learn-standalone' : ''}`}>
      {isOrientationMode && activeView !== 'viewer' && !isChatGeneratingLearnerNotes && (
        <OrientationNextTaskBar
          stepId={orientationStepId}
          artifactRef={currentPlanId ? String(currentPlanId) : ''}
          isGenerating={isGenerating}
          isReady={Boolean(currentPlanData) && !isGenerating}
        />
      )}
      {/* Top Banner (No-Print) — Shown only for internal staff; public mode uses hero header */}
      {!isPublic && (
        <div className="no-print planner-top-banner">
          <div className="banner-left">
            <h1 className="planner-title">GenesisOs AI Teaching Plan Guide</h1>
          </div>

          <div className="banner-right">
            <button
              type="button"
              className="planner-drafts-trigger planner-drafts-trigger--header"
              aria-haspopup="dialog"
              aria-expanded={isDraftLibraryOpen}
              aria-controls="lesson-plan-draft-library"
              onClick={() => {
                setIsDraftLibraryOpen(true);
                void handleRefreshDrafts();
              }}
            >
              <FileText size={17} aria-hidden="true" />
              Draft library
              <span className="planner-drafts-trigger-count">{draftSummaries.length}</span>
            </button>
            <div className="planner-stats-strip">
              <div className="stat-pill">
                <span className="stat-num">{curriculumMeta?.strands_count ?? '—'}</span>
                <span className="stat-lbl">Strands</span>
              </div>
              <div className="stat-pill">
                <span className="stat-num">{curriculumMeta?.sub_strands_count ?? '—'}</span>
                <span className="stat-lbl">Sub-Strands</span>
              </div>
              <div className="stat-pill">
                <span className="stat-num">{curriculumMeta?.indicators_count ?? '—'}</span>
                <span className="stat-lbl">Indicators</span>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Workspace shell: sidebar nav + main content */}
      <div className="planner-body-with-sidebar">
        <aside className="planner-sidebar-nav no-print" aria-label="Lesson planner workspace">
          <p className="sidebar-nav-label">Workspace</p>
          <div
            className="view-tabs view-tabs--sidebar planner-view-switcher"
            role="tablist"
            aria-label="Lesson planner views"
            aria-orientation="vertical"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'selector' || activeView === 'generating'}
              onClick={() => setActiveView('selector')}
              className={`view-tab view-tab--selector${activeView === 'selector' || activeView === 'generating' ? ' is-active' : ''}`}
            >
              <span className="view-tab-icon">
                <BookOpen size={18} />
              </span>
              <span className="view-tab-text">
                <span className="view-tab-title">Curriculum Selector</span>
                <span className="view-tab-hint">Pick strand & indicators</span>
              </span>
            </button>

            {currentPlanData ? (
              <button
                type="button"
                role="tab"
                aria-selected={activeView === 'viewer'}
                onClick={() => setActiveView('viewer')}
                className={`view-tab view-tab--viewer${activeView === 'viewer' ? ' is-active' : ''}`}
              >
                <span className="view-tab-icon">
                  <FileText size={18} />
                </span>
                <span className="view-tab-text">
                  <span className="view-tab-title">
                    {getArtifactLabel(getArtifactType(currentPlanData))}{currentPlanId ? ` (#${currentPlanId})` : ''}
                  </span>
                  <span className="view-tab-hint">Read, edit & print</span>
                </span>
              </button>
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={false}
                aria-disabled="true"
                disabled
                title="Generate a plan first to unlock the viewer"
                className="view-tab view-tab--viewer is-disabled"
              >
                <span className="view-tab-icon">
                  <FileText size={18} />
                </span>
                <span className="view-tab-text">
                  <span className="view-tab-title">Active Plan</span>
                  <span className="view-tab-hint">Generate a plan to unlock</span>
                </span>
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'saved'}
              onClick={() => {
                setActiveView('saved');
                loadSavedHistory();
              }}
              className={`view-tab view-tab--saved${activeView === 'saved' ? ' is-active' : ''}`}
            >
              <span className="view-tab-icon">
                <History size={18} />
              </span>
              <span className="view-tab-text">
                <span className="view-tab-title">
                Saved Plans
                  <span className="view-tab-count">{savedPlans.length}</span>
                </span>
                <span className="view-tab-hint">Browse history & reprint</span>
              </span>
            </button>
          </div>
          <p className="sidebar-nav-footer">
            {currentPlanData
              ? 'Plan loaded — switch views without losing work.'
              : 'Start in the selector, then review saved plans.'}
          </p>
        </aside>

        <div className="planner-main-content">

      {/* One shared error surface for the lesson-planner workflow. */}
      {!showWeeklyPlanReview && (
      <NetlifyErrorBar
        error={plannerError?.message || generateError}
        notice={activeView === 'generating' && activeWeeklyJob?.outline && !activeWeeklyJob.outlineApproved ? '' : generateNotice}
        rateLimitNotice={rateLimitNotice}
        rateLimitRemaining={rateLimitRemaining}
        primaryAction={plannerError?.action || generateErrorAction || (
          generationProgress?.failedPhase && Number.isInteger(generationProgress.failedIndex)
            ? {
                label: `Retry ${generationProgress.failedPhase.replaceAll('_', ' ')}`,
                onClick: () => handleRetryWeeklyPhase(
                  generationProgress.failedIndex,
                  generationProgress.failedPhase,
                ),
              }
            : generateError && lastPayload
              ? { label: 'Retry generation', onClick: () => handleGeneratePlan(lastPayload) }
              : null
        )}
        onDismiss={() => {
          if (plannerError) {
            setPlannerError(null);
          } else {
            setGenerateError(null);
            setGenerateErrorAction(null);
            setGenerateNotice(null);
            setRateLimitNotice(null);
          }
        }}
        onRetry={lastPayload ? () => handleGeneratePlan(lastPayload) : null}
        noticeAction={activeView === 'generating' && canFinalizeWeeklyPlan && generateNotice ? {
          label: 'Finalize & view lesson plan',
          onClick: finalizeWeeklyPlan,
          disabled: finalizationBlocked,
        } : null}
        inline={activeView === 'generating' && Boolean(activeWeeklyJob?.outline) && !activeWeeklyJob?.outlineApproved}
        className={activeView === 'generating' && Boolean(activeWeeklyJob?.outline) && !activeWeeklyJob?.outlineApproved ? 'weekly-review-error' : ''}
      />
      )}

      {showWeeklyPlanReview && (
        <WeeklyPlanReview
          planLabel={lastPayload.artifact_type === 'indicator_based_lesson'
            ? 'Indicator-Based Lesson Sequence'
            : 'Weekly Lesson Plan'}
          title={activeWeeklyJob.outline.title || lastPayload.topic || 'Weekly Lesson Plan'}
          metadata={{
            subject: lastPayload.subject,
            level: lastPayload.level,
            term: lastPayload.term,
            indicators: weeklyReviewIndicators,
          }}
          overview={{
            week: lastPayload.week_number,
            sequenceRationale: activeWeeklyJob.outline.sequence_rationale,
          }}
          lessons={weeklyReviewLessons}
          pendingSet={weeklyReviewPendingSet}
          canRegenerate={!isGenerating && !phaseRetryState && !rateLimitBlocked}
          isRegenerating={Boolean(phaseRetryState)}
          isGenerating={isGenerating || Boolean(phaseRetryState)}
          regeneratingIndex={Number.isInteger(phaseRetryState?.lessonIndex) ? phaseRetryState.lessonIndex + 1 : null}
          retryingPhase={phaseRetryState?.phaseName || null}
          retryStatus={autoRetryState}
          phaseErrorMessages={weeklyPhaseErrors}
          rateLimitBlocked={rateLimitBlocked}
          onRetryPhase={handleRetryWeeklyPhase}
          onRegenerateLesson={() => lastPayload && handleGeneratePlan(lastPayload)}
          onBack={() => setActiveView('selector')}
          backLabel="Back to editor"
          onCancel={() => {
            generationAbortRef.current?.abort();
            resetLessonStreamState();
            setAutoRetryState(null);
            setIsGenerating(false);
            setActiveView('selector');
          }}
          streamingLessonIndex={activeStreamingLessonIndex}
          streamingPhase={activeLessonStreamPreview?.activePhase || null}
          streamingKind={activeLessonStreamPreview?.activeKind || null}
          streamingSlotId={activeLessonStreamPreview?.activeSlotId || null}
          streamingLabel={activeLessonStreamPreview?.activeLabel || lessonStreamState?.thinkingLabel || ''}
          streamSignature={activeLessonStreamPreview?.streamSignature || ''}
          onFinalize={finalizeWeeklyPlan}
          finalizeBlocked={finalizationBlocked}
          canFinalizeOverride={canFinalizeWeeklyPlan}
          errorMessage={plannerError?.message || generateError || ''}
          errorAction={plannerError?.action || generateErrorAction || null}
          noticeMessage={generateNotice || rateLimitNotice || ''}
          onDismissAlert={() => {
            if (plannerError) {
              setPlannerError(null);
            } else {
              setGenerateError(null);
              setGenerateErrorAction(null);
              setGenerateNotice(null);
              setRateLimitNotice(null);
            }
          }}
        />
      )}

      {/* View 1: Generating State Animation (replaced by Live AI Sequence Canvas during Step 1 streaming) */}
      {activeView === 'generating' && !showWeeklyPlanReview && !isChatGeneratingLearnerNotes && (
        isOutlineStreaming ? (
          <div className="generating-skeleton-container is-live-outline-canvas" data-testid="live-outline-canvas">
            <div className="live-outline-topbar" role="status" aria-live="polite">
              <div className="live-outline-status">
                <span className="live-outline-dot" aria-hidden="true" />
                <span>
                  {lessonStreamState?.thinkingLabel || 'Planning your lesson sequence…'}
                </span>
              </div>
              <button
                type="button"
                className="live-outline-cancel-btn"
                onClick={() => {
                  generationAbortRef.current?.abort();
                  resetLessonStreamState();
                  setAutoRetryState(null);
                  setIsGenerating(false);
                  persistGenerationCheckpoint({
                    status: 'idle',
                    payload: null,
                    planData: null,
                    planId: null,
                    weeklyJob: null,
                    progress: null,
                  });
                  setActiveView(isSavedPlansLibrary ? 'saved' : 'selector');
                }}
              >
                Cancel generation
              </button>
            </div>

            <div className="skeleton-steps">
              <div className="weekly-generation-results" aria-label="Live lesson sequence">
                {(() => {
                  const streamCodes = activeOutlineStreamPreview?.indicatorCodes?.length
                    ? activeOutlineStreamPreview.indicatorCodes
                    : (Array.isArray(lastPayload?.indicator_codes) ? lastPayload.indicator_codes : []);
                  const streamLessons = activeOutlineStreamPreview?.lessons || [];
                  const streamOutcomesCount = activeOutlineStreamPreview?.totalOutcomes || 0;
                  const streamRationale = activeOutlineStreamPreview?.rationale || '';
                  const activeKind = activeOutlineStreamPreview?.activeKind || null;

                  return (
                    <>
                      <section className="weekly-recommendation" aria-label="Lesson sequence recommendation">
                        {streamCodes.length > 0 && (
                          <div className="weekly-recommendation-codes" aria-label="Curriculum indicators">
                            {streamCodes.map((code) => (
                              <span key={code} className="weekly-recommendation-code-pill">{code}</span>
                            ))}
                          </div>
                        )}
                        <div className="weekly-recommendation-stat">
                          <strong>{streamLessons.length > 0 ? streamLessons.length : '…'}</strong>
                          <span>lessons recommended</span>
                        </div>
                        <div className="weekly-recommendation-stat weekly-recommendation-coverage-stat">
                          <strong>{streamOutcomesCount > 0 ? streamOutcomesCount : '…'}</strong>
                          <span>outcomes mapped</span>
                        </div>
                        <details className="weekly-recommendation-why" open>
                          <summary>
                            <span className="weekly-recommendation-why-icon" aria-hidden="true"><Sparkles size={16} /></span>
                            <span>
                              <strong>Why this number?</strong>
                              <small>{streamRationale ? 'Live AI reasoning' : 'Estimating lesson count from your indicators'}</small>
                            </span>
                            <ChevronDown size={18} aria-hidden="true" />
                          </summary>
                          <p>
                            {streamRationale || 'Analyzing indicator scope and available lesson duration…'}
                            {activeKind === 'outline_rationale' && (
                              <span className="live-outline-cursor" aria-hidden="true" />
                            )}
                          </p>
                        </details>
                      </section>

                      {activeOutlineStreamPreview?.title && (
                        <h4 className="weekly-proposed-heading">
                          <span className="weekly-proposed-heading-title">
                            {activeOutlineStreamPreview.title}
                            {activeKind === 'outline_title' && (
                              <span className="live-outline-cursor" aria-hidden="true" />
                            )}
                          </span>
                          <span className="weekly-proposed-count">
                            {streamLessons.length} {streamLessons.length === 1 ? 'lesson' : 'lessons'}
                          </span>
                        </h4>
                      )}

                      {streamLessons.length > 0 && (
                        <ol className="weekly-generation-lesson-list">
                          {streamLessons.map((outlineLesson, index) => {
                            const objectives = Array.isArray(outlineLesson.performance_indicators)
                              ? outlineLesson.performance_indicators
                              : [];
                            const coverageList = Array.isArray(outlineLesson.indicator_coverage)
                              ? outlineLesson.indicator_coverage
                              : [];
                            const isCardStreaming = Boolean(outlineLesson.isStreaming);
                            const isActiveLesson = activeOutlineStreamPreview?.activeLessonIndex === index;

                            return (
                              <li
                                key={outlineLesson.slotId || index}
                                className={`weekly-generation-lesson is-review${isCardStreaming ? ' is-streaming-live' : ''}`}
                              >
                                <details className="weekly-lesson-accordion" open>
                                  <summary>
                                    <span className="weekly-lesson-number">{String(index + 1).padStart(2, '0')}</span>
                                    <span className="weekly-lesson-summary-copy">
                                      <strong>{String(outlineLesson.title || `Lesson ${index + 1}`).replace(/^Lesson\s+\d+\s*:\s*/i, '')}</strong>
                                      <small>
                                        {outlineLesson.focus || (isCardStreaming ? 'Defining lesson focus…' : '')}
                                        {isActiveLesson && activeOutlineStreamPreview?.activeField === 'focus' && (
                                          <span className="live-outline-cursor" aria-hidden="true" />
                                        )}
                                      </small>
                                      <span className="weekly-lesson-outcome-count">
                                        {isCardStreaming ? (
                                          <span className="live-outline-dot live-outline-dot--sm" aria-hidden="true" />
                                        ) : (
                                          <Check size={13} aria-hidden="true" />
                                        )}
                                        {coverageList.length} mapped {coverageList.length === 1 ? 'outcome' : 'outcomes'}
                                      </span>
                                    </span>
                                    <span className="weekly-lesson-summary-end">
                                      <span className="weekly-lesson-expand-label">
                                        {isCardStreaming ? 'Writing…' : 'Ready'}
                                      </span>
                                      <ChevronDown className="weekly-lesson-chevron" size={18} aria-hidden="true" />
                                    </span>
                                  </summary>
                                  <div className="weekly-lesson-accordion-content">
                                    <div className="weekly-generation-lesson-heading">
                                      <div>
                                        <strong>Lesson {index + 1}: {String(outlineLesson.title || '').replace(/^Lesson\s+\d+\s*:\s*/i, '')}</strong>
                                        <strong className="weekly-generation-objectives-label">Lesson performance indicators (measurable objectives):</strong>
                                        <div className="weekly-objective-review-list">
                                          {objectives.map((objective, objectiveIndex) => {
                                            const coverage = coverageList[objectiveIndex];
                                            const isActiveOutcome = isActiveLesson && activeOutlineStreamPreview?.activeOutcomeIndex === objectiveIndex;
                                            return (
                                              <article className="weekly-objective-review-item" key={`stream-obj-${objectiveIndex}`}>
                                                <span className="weekly-objective-review-number">{objectiveIndex + 1}</span>
                                                <p>
                                                  {objective || 'Writing learning outcome…'}
                                                  {isActiveOutcome && activeOutlineStreamPreview?.activeField === 'outcome' && (
                                                    <span className="live-outline-cursor" aria-hidden="true" />
                                                  )}
                                                </p>
                                                {(coverage?.teaching_evidence || coverage?.assessment_evidence) && (
                                                  <div className="weekly-outcome-evidence live-stream-evidence">
                                                    <div className="weekly-outcome-evidence-body">
                                                      <dl className="weekly-outcome-readonly-details">
                                                        {coverage.indicator_code && (
                                                          <div>
                                                            <dt>Curriculum indicator</dt>
                                                            <dd><span className="weekly-outcome-indicator-code">{coverage.indicator_code}</span></dd>
                                                          </div>
                                                        )}
                                                        {coverage.teaching_evidence && (
                                                          <div>
                                                            <dt>Practice</dt>
                                                            <dd>
                                                              {coverage.teaching_evidence}
                                                              {isActiveOutcome && activeOutlineStreamPreview?.activeField === 'practice' && (
                                                                <span className="live-outline-cursor" aria-hidden="true" />
                                                              )}
                                                            </dd>
                                                          </div>
                                                        )}
                                                        {coverage.assessment_evidence && (
                                                          <div>
                                                            <dt>Assessment</dt>
                                                            <dd>
                                                              {coverage.assessment_evidence}
                                                              {isActiveOutcome && activeOutlineStreamPreview?.activeField === 'assessment' && (
                                                                <span className="live-outline-cursor" aria-hidden="true" />
                                                              )}
                                                            </dd>
                                                          </div>
                                                        )}
                                                      </dl>
                                                    </div>
                                                  </div>
                                                )}
                                              </article>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </details>
                              </li>
                            );
                          })}
                        </ol>
                      )}

                      <div ref={outlineFrontierRef} className="live-outline-frontier" role="status" aria-live="polite">
                        <span className="live-outline-dot" aria-hidden="true" />
                        <span>
                          {activeKind === 'outline_lesson' && activeOutlineStreamPreview?.activeLessonIndex >= 0
                            ? `Writing Lesson ${activeOutlineStreamPreview.activeLessonIndex + 1}…`
                            : lessonStreamState?.thinkingLabel || 'Drafting your lesson sequence…'}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>

            <JumpToLatestButton
              visible={isOutlineStreaming && showOutlineJumpButton}
              onClick={() => jumpOutlineToLatest()}
              label="Jump to latest"
              bottomOffset={28}
            />
          </div>
        ) : (
        <div className="generating-skeleton-container">
          <div className="ai-pulse-icon">
            <Sparkles size={36} />
          </div>
          <div className="skeleton-copy">
            {lastPayload?.weekly_plan && activeWeeklyJob?.outline && !activeWeeklyJob.outlineApproved && (
              <span className="weekly-review-eyebrow">Sequence review</span>
            )}
            <h3>{lastPayload?.weekly_plan
              ? activeWeeklyJob?.outline && !activeWeeklyJob.outlineApproved
                ? 'Review your lesson sequence'
                : generationProgress?.failedStep === 'outline_review'
                ? lastPayload.artifact_type === 'indicator_based_lesson'
                  ? 'Review the indicator-based lesson sequence'
                  : 'Review the performance-indicator lesson sequence'
                : canFinalizeWeeklyPlan
                ? lastPayload.artifact_type === 'indicator_based_lesson'
                  ? 'Indicator-Based Lesson Sequence Ready'
                  : 'Weekly Plan Ready for Finalization'
                : generateError || generateNotice
                  ? lastPayload.artifact_type === 'indicator_based_lesson'
                    ? 'Indicator-Based Lesson Sequence Needs Attention'
                    : 'Weekly Plan Needs Attention'
                  : lastPayload.artifact_type === 'indicator_based_lesson'
                    ? 'Planning Your Indicator-Based Lesson Sequence...'
                    : 'Building Your Weekly Teacher Lesson Plan...'
              : lastPayload?.artifact_type === 'coverage_plan'
                ? 'Building Your Full Exemplar Coverage Plan...'
                : lastPayload?.artifact_type === 'indicator_based_lesson'
                  ? 'Building Your Indicator-Based Lesson...'
                : lastPayload?.mode === 'learner_notes'
                  ? 'Preparing Your Study Notes...'
                  : 'Preparing Your Lesson Plan...'}</h3>
            <p>
              {lastPayload?.weekly_plan
                ? activeWeeklyJob?.outline && !activeWeeklyJob.outlineApproved
                  ? 'Verify the proposed lessons and mapped outcomes below, then approve to generate full lesson plans.'
                  : generationProgress?.failedStep === 'outline_review'
                    ? 'The AI has estimated how many lessons are needed and mapped every performance indicator to teaching and assessment evidence. Review the sequence before full lesson generation begins.'
                  : lastPayload.artifact_type === 'indicator_based_lesson'
                    ? 'The approved performance indicators have been mapped into a teachable sequence. Review the generated lessons and finalize after all lesson phases are ready.'
                    : 'Lessons are generated one request at a time. Completed lesson drafts appear below as soon as they are ready; the weekly plan is finalized only after every lesson passes validation.'
                : lastPayload?.artifact_type === 'coverage_plan'
                  ? 'Preparing one complete lesson for each official exemplar in the selected indicator.'
                  : lastPayload?.artifact_type === 'indicator_based_lesson'
                    ? 'Planning one lesson or a short sequence from the approved performance indicators. Official exemplars are supporting references only.'
                  : lastPayload?.mode === 'learner_notes'
                    ? 'Writing detailed, concept-focused study notes grounded in your NaCCA indicator.'
                    : 'Preparing a teacher-facing GES lesson plan grounded in the selected curriculum indicator.'}
            </p>
            {generateNotice && !(
              activeWeeklyJob?.outline &&
              !activeWeeklyJob.outlineApproved &&
              generateNotice.startsWith('Review the AI lesson-count recommendation')
            ) ? (
              <div
                className="generating-inline-alert generating-inline-alert--notice"
                role="status"
                aria-live="polite"
              >
                <Info size={18} />
                <span>{generateNotice}</span>
              </div>
            ) : null}
            {canFinalizeWeeklyPlan && (
              <button
                type="button"
                className="btn-generate weekly-finalize-action"
                onClick={finalizeWeeklyPlan}
                disabled={finalizationBlocked}
              >
                Finalize &amp; view lesson plan
              </button>
            )}
          </div>

          {lastPayload?.mode === 'learner_notes' && !lastPayload?.weekly_plan ? (
            <StudyNotesGeneratingView
              hasSourceMaterial={Boolean(
                lastPayload?.indicator_source_materials_by_code &&
                Object.keys(lastPayload.indicator_source_materials_by_code).length > 0
              )}
            />
          ) : (
            <div className="skeleton-steps">
              {lastPayload?.weekly_plan ? (
                <>
                {(!activeWeeklyJob?.outline || activeWeeklyJob.outlineApproved) && <div className={`sk-step ${isGenerating ? 'sk-step--active sk-step--spin' : 'sk-step--pending'}`}>
                  <Clock size={16} />
                  <span>{lessonStreamState?.thinkingLabel || generationProgress?.label || 'Preparing the next bounded generation step...'}</span>
                </div>}
                {!activeWeeklyJob?.outline && activeOutlineStreamPreview && (activeOutlineStreamPreview.title || activeOutlineStreamPreview.rationale || activeOutlineStreamPreview.lessons.length > 0) && (
                  <section className="wpr-outline-stream-preview" aria-live="polite" aria-label="Live lesson sequence preview">
                    <div className="wpr-streaming-banner">
                      <span className="wpr-live-dot" aria-hidden="true" />
                      <span>{lessonStreamState?.thinkingLabel || 'Drafting lesson sequence live…'}</span>
                    </div>
                    {activeOutlineStreamPreview.title && (
                      <h4 className="wpr-outline-stream-title">{activeOutlineStreamPreview.title}</h4>
                    )}
                    {activeOutlineStreamPreview.rationale && (
                      <p className="wpr-outline-stream-rationale">{activeOutlineStreamPreview.rationale}</p>
                    )}
                    {activeOutlineStreamPreview.lessons.length > 0 && (
                      <div className="wpr-outline-stream-lessons">
                        {activeOutlineStreamPreview.lessons.map((item) => (
                          <article key={item.slotId} className="wpr-outline-stream-card">
                            <strong>{item.title}</strong>
                            {item.focus && <p>{item.focus}</p>}
                            {item.outcomes.length > 0 && (
                              <ul>
                                {item.outcomes.map((outcome, oIdx) => (
                                  <li key={oIdx}>{outcome}</li>
                                ))}
                              </ul>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
                {activeWeeklyJob?.outlineApproved && generationProgress?.total && (
                  <div className="sk-step sk-step--pending">
                    <Clock size={16} />
                    <span>
                      {generationProgress.completed} of {generationProgress.total} lessons completed
                    </span>
                  </div>
                )}
                {activeWeeklyJob?.outline && (
                  <div className="weekly-generation-results" aria-label="Weekly lesson generation progress">
                    {activeWeeklyJob.outlineApproved && <h4>Weekly lesson progress</h4>}
                    {activeWeeklyJob.outlineApproved && <p className="weekly-generation-disclaimer">Completed lessons are available to review now. This is a draft; it is not saved as a complete plan until all lessons are generated and validated.</p>}
                    {!activeWeeklyJob.outlineApproved && (() => {
                      const indicatorCodes = [...new Set(activeWeeklyJob.outline.lessons.flatMap((item) => (
                        Array.isArray(item.official_indicators) && item.official_indicators.length
                          ? item.official_indicators.map((ind) => ind.code)
                          : (item.indicator_codes || [])
                      )).filter(Boolean))];
                      return (
                      <section className="weekly-recommendation" aria-label="Lesson sequence recommendation">
                        {indicatorCodes.length > 0 && (
                          <div className="weekly-recommendation-codes" aria-label="Curriculum indicators">
                            {indicatorCodes.map((code) => (
                              <span key={code} className="weekly-recommendation-code-pill">{code}</span>
                            ))}
                          </div>
                        )}
                        <div className="weekly-recommendation-stat">
                          <strong>{activeWeeklyJob.outline.lessons.length}</strong>
                          <span>lessons recommended</span>
                        </div>
                        <div className="weekly-recommendation-stat weekly-recommendation-coverage-stat">
                          <strong>{new Set(activeWeeklyJob.outline.lessons.flatMap((item) => (Array.isArray(item.indicator_coverage) ? item.indicator_coverage : []).map((coverage) => coverage.performance_indicator).filter(Boolean))).size}</strong>
                          <span>outcomes mapped</span>
                        </div>
                        <details className="weekly-recommendation-why">
                          <summary>
                            <span className="weekly-recommendation-why-icon" aria-hidden="true"><Sparkles size={16} /></span>
                            <span>
                              <strong>Why this number?</strong>
                              <small>{activeWeeklyJob.outline.sequence_rationale ? 'See the AI’s reasoning' : 'Based on the selected indicators and lesson time'}</small>
                            </span>
                            <ChevronDown size={18} aria-hidden="true" />
                          </summary>
                          <p>{activeWeeklyJob.outline.sequence_rationale || 'The lesson count is based on the time needed to teach and assess the selected performance indicators.'}</p>
                        </details>
                      </section>
                      );
                    })()}
                    {!activeWeeklyJob.outlineApproved && <h4 className="weekly-proposed-heading"><span className="weekly-proposed-heading-title">Proposed lesson sequence</span><span className="weekly-proposed-count">{activeWeeklyJob.outline.lessons.length} {activeWeeklyJob.outline.lessons.length === 1 ? 'lesson' : 'lessons'}</span></h4>}
                    <ol className="weekly-generation-lesson-list">
                      {activeWeeklyJob.outline.lessons.map((outlineLesson, index) => {
                        const lesson = activeWeeklyJob.lessons[index];
                        const missingPhases = Array.isArray(lesson?.missing_phases)
                          ? lesson.missing_phases
                          : [];
                        const isFailed = generationProgress?.failedIndex === index;
                        const isCurrent = isGenerating && generationProgress?.lessonIndex === index;
                        const isComplete = Boolean(lesson && missingPhases.length === 0);
                        const objectives = Array.isArray(outlineLesson.performance_indicators)
                          ? outlineLesson.performance_indicators
                          : [];
                        const lessonIndicatorErrors = outlineValidationErrors.find(
                          (item) => item.lesson === index + 1,
                        );
                        const isOutlineReview = !activeWeeklyJob.outlineApproved;
                        const statusLabel = isOutlineReview
                          ? 'Review'
                          : isComplete
                          ? 'Complete'
                          : lesson
                            ? 'Needs phase retry'
                          : isFailed
                            ? 'Needs retry'
                            : isCurrent
                              ? 'Generating'
                              : 'Waiting';
                        const phases = lesson?.phases || {};
                        const mainActivities = Array.isArray(phases.phase_2_main_activities)
                          ? phases.phase_2_main_activities
                          : [];
                        const boardNote = phases.detailed_student_notes || {};
                        const reflection = phases.phase_3_reflection || {};
                        const renderPhaseRetry = (phaseName, phaseLabel) => {
                          const phaseFailureKey = `${index}:${phaseName}`;
                          return (
                            <NetlifyErrorBar
                              inline
                              className="weekly-phase-error-alert"
                              error={weeklyPhaseErrors[phaseFailureKey] || `${phaseLabel} could not be generated.`}
                              primaryAction={{
                                label: phaseRetryState?.lessonIndex === index && phaseRetryState.phaseName === phaseName
                                  ? `Retrying ${phaseLabel}…`
                                  : `Retry ${phaseLabel}`,
                                onClick: () => handleRetryWeeklyPhase(index, phaseName),
                                disabled: Boolean(phaseRetryState) || rateLimitBlocked,
                              }}
                            />
                          );
                        };

                        return (
                          <li
                            id={`weekly-lesson-${index}`}
                            tabIndex={-1}
                            key={index}
                            className={`weekly-generation-lesson ${outlineValidationErrors.some((item) => item.lesson === index + 1) ? 'has-validation-error' : ''} ${
                              isOutlineReview
                                ? 'is-review'
                                : isComplete
                                  ? 'is-complete'
                                  : lesson || isFailed
                                    ? 'needs-retry'
                                    : isCurrent
                                      ? 'is-current'
                                      : 'is-waiting'
                            }`}
                          >
                            <details className="weekly-lesson-accordion" open={!isOutlineReview}>
                                <summary>
                                  <span className="weekly-lesson-number">{String(index + 1).padStart(2, '0')}</span>
                                  <span className="weekly-lesson-summary-copy">
                                    <strong>{String(outlineLesson.title || `Lesson ${index + 1}`).replace(/^Lesson\s+\d+\s*:\s*/i, '')}</strong>
                                    <small>{outlineLesson.focus || 'Review the proposed lesson focus'}</small>
                                    <span className="weekly-lesson-outcome-count">{isOutlineReview ? <><Check size={13} aria-hidden="true" />{Array.isArray(outlineLesson.indicator_coverage) ? outlineLesson.indicator_coverage.length : 0} mapped {outlineLesson.indicator_coverage?.length === 1 ? 'outcome' : 'outcomes'}</> : statusLabel}</span>
                                  </span>
                                  <span className="weekly-lesson-summary-end">
                                    <span className="weekly-lesson-expand-label">Review details</span>
                                    <ChevronDown className="weekly-lesson-chevron" size={18} aria-hidden="true" />
                                  </span>
                                </summary>
                                <div className="weekly-lesson-accordion-content">
                            <div className="weekly-generation-lesson-heading">
                              <div>
                                <strong>Lesson {index + 1}: {String(outlineLesson.title || '').replace(/^Lesson\s+\d+\s*:\s*/i, '')}</strong>
                                <strong className="weekly-generation-objectives-label">Lesson performance indicators (measurable objectives):</strong>
                                {isOutlineReview ? (
                                  <div className="weekly-objective-review-list">
                                    {objectives.map((objective, objectiveIndex) => {
                                      const coverageForObjective = (Array.isArray(outlineLesson.indicator_coverage) ? outlineLesson.indicator_coverage : [])
                                        .flatMap((coverage, coverageIndex) => {
                                          const mappedIndex = objectives.indexOf(coverage.performance_indicator);
                                          return mappedIndex === objectiveIndex || (mappedIndex < 0 && coverageIndex === objectiveIndex)
                                            ? [{ coverage, coverageIndex }]
                                            : [];
                                        });
                                      return (
                                      <article className="weekly-objective-review-item" key={`objective-${objectiveIndex}`}>
                                        <span className="weekly-objective-review-number">{objectiveIndex + 1}</span>
                                        <p>{objective || 'Add a measurable learning outcome.'}</p>
                                        <details className="weekly-objective-edit">
                                          <summary>Edit</summary>
                                          <div className="weekly-generation-objective-field">
                                            <label htmlFor={`weekly-objective-${index}-${objectiveIndex}`}>Learning outcome {objectiveIndex + 1}</label>
                                            <textarea
                                              id={`weekly-objective-${index}-${objectiveIndex}`}
                                              className={lessonIndicatorErrors?.indicators?.some((item) => item.indicator === objectiveIndex + 1) ? 'is-invalid' : ''}
                                              rows="2"
                                              value={objective}
                                              aria-invalid={Boolean(lessonIndicatorErrors?.indicators?.some((item) => item.indicator === objectiveIndex + 1))}
                                              aria-describedby={lessonIndicatorErrors?.indicators?.some((item) => item.indicator === objectiveIndex + 1) ? `weekly-objective-error-${index}-${objectiveIndex}` : undefined}
                                              onChange={(event) => updateWeeklyOutline((currentLesson, lessonIndex) => (
                                                lessonIndex === index
                                                  ? {
                                                      ...currentLesson,
                                                      performance_indicators: currentLesson.performance_indicators.map(
                                                        (item, itemIndex) => itemIndex === objectiveIndex ? event.target.value : item,
                                                      ),
                                                    }
                                                  : currentLesson
                                              ))}
                                            />
                                            {lessonIndicatorErrors?.indicators?.find((item) => item.indicator === objectiveIndex + 1) && (
                                              <NetlifyErrorBar
                                                inline
                                                messageId={`weekly-objective-error-${index}-${objectiveIndex}`}
                                                error={lessonIndicatorErrors.indicators.find((item) => item.indicator === objectiveIndex + 1).error}
                                                primaryAction={{
                                                  label: 'Edit outcome',
                                                  onClick: () => document.getElementById(`weekly-objective-${index}-${objectiveIndex}`)?.focus(),
                                                }}
                                              />
                                            )}
                                            {objectives.length > 1 && (
                                              <button
                                                type="button"
                                                className="weekly-generation-objective-remove"
                                                onClick={() => updateWeeklyOutline((currentLesson, lessonIndex) => (
                                                  lessonIndex === index
                                                    ? { ...currentLesson, performance_indicators: currentLesson.performance_indicators.filter((_, itemIndex) => itemIndex !== objectiveIndex) }
                                                    : currentLesson
                                                ))}
                                              >
                                                Remove outcome
                                              </button>
                                            )}
                                          </div>
                                        </details>
                                        {coverageForObjective.map(({ coverage, coverageIndex }) => (
                                          <details className="weekly-outcome-evidence" key={`outcome-evidence-${coverageIndex}`}>
                                            <summary>
                                              <span>Practice and assessment</span>
                                              <ChevronDown size={16} aria-hidden="true" />
                                            </summary>
                                            {editingOutcomeDetailsKey === `${index}:${coverageIndex}` ? (
                                              <div className="weekly-outcome-evidence-body is-editing">
                                                <label>
                                                  Curriculum indicator
                                                  <select
                                                    value={coverage.indicator_code || ''}
                                                    onChange={(event) => updateWeeklyOutline((currentLesson, lessonIndex) => (
                                                      lessonIndex === index
                                                        ? { ...currentLesson, indicator_coverage: currentLesson.indicator_coverage.map((item, itemIndex) => itemIndex === coverageIndex ? { ...item, indicator_code: event.target.value } : item) }
                                                        : currentLesson
                                                    ))}
                                                  >
                                                    {(outlineLesson.indicator_codes || []).map((code) => <option value={code} key={code}>{code}</option>)}
                                                  </select>
                                                </label>
                                                <label>
                                                  How learners will practise this outcome
                                                  <textarea
                                                    rows="2"
                                                    value={coverage.teaching_evidence || ''}
                                                    onChange={(event) => updateWeeklyOutline((currentLesson, lessonIndex) => (
                                                      lessonIndex === index
                                                        ? { ...currentLesson, indicator_coverage: currentLesson.indicator_coverage.map((item, itemIndex) => itemIndex === coverageIndex ? { ...item, teaching_evidence: event.target.value } : item) }
                                                        : currentLesson
                                                    ))}
                                                  />
                                                </label>
                                                <label>
                                                  What learner work or question will check it
                                                  <textarea
                                                    rows="2"
                                                    value={coverage.assessment_evidence || ''}
                                                    onChange={(event) => updateWeeklyOutline((currentLesson, lessonIndex) => (
                                                      lessonIndex === index
                                                        ? { ...currentLesson, indicator_coverage: currentLesson.indicator_coverage.map((item, itemIndex) => itemIndex === coverageIndex ? { ...item, assessment_evidence: event.target.value } : item) }
                                                        : currentLesson
                                                    ))}
                                                  />
                                                </label>
                                                <button type="button" className="weekly-outcome-edit-done" onClick={() => setEditingOutcomeDetailsKey(null)}>Done editing</button>
                                              </div>
                                            ) : (
                                              <div className="weekly-outcome-evidence-body">
                                                <dl className="weekly-outcome-readonly-details">
                                                  <div><dt>Curriculum indicator</dt><dd><span className="weekly-outcome-indicator-code">{coverage.indicator_code || 'Not assigned'}</span></dd></div>
                                                  <div><dt>Practice</dt><dd>{coverage.teaching_evidence || 'No practice plan supplied.'}</dd></div>
                                                  <div><dt>Assessment</dt><dd>{coverage.assessment_evidence || 'No assessment evidence supplied.'}</dd></div>
                                                </dl>
                                                <button type="button" className="weekly-outcome-edit-details" aria-label={`Edit practice and assessment for outcome ${objectiveIndex + 1}`} onClick={() => setEditingOutcomeDetailsKey(`${index}:${coverageIndex}`)}>Edit details</button>
                                              </div>
                                            )}
                                          </details>
                                        ))}
                                      </article>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <ul className="weekly-generation-objectives-list">
                                    {objectives.map((objective, objectiveIndex) => (
                                      <li key={objectiveIndex}>{objective}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                                <div className="weekly-generation-status-actions">
                                  <span className="weekly-generation-status">{statusLabel}</span>
                                  {isFailed && !isOutlineReview && !lesson && (
                                    <button
                                      type="button"
                                      className="weekly-generation-card-retry"
                                      disabled={isGenerating || rateLimitBlocked}
                                      onClick={() => handleGeneratePlan(lastPayload)}
                                    >
                                      {isGenerating ? (
                                        <Loader2 className="weekly-generation-card-retry-spinner" size={15} aria-hidden="true" />
                                      ) : (
                                        <RotateCcw size={15} aria-hidden="true" />
                                      )}
                                      {isGenerating ? 'Retrying...' : 'Retry Lesson'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            {lesson && (
                              <div className="weekly-generation-lesson-content">
                                {Number.isFinite(lesson.planned_duration_minutes) && (
                                  <p><strong>Duration:</strong> {lesson.planned_duration_minutes} minutes</p>
                                )}
                                <p><strong>Materials:</strong> {(Array.isArray(lesson.teaching_learning_materials) ? lesson.teaching_learning_materials : []).filter((item) => typeof item === 'string').join(', ')}</p>
                                {missingPhases.includes('phase_1_starter') ? (
                                  renderPhaseRetry('phase_1_starter', 'Phase 1 — Starter')
                                ) : phases.phase_1_starter && typeof phases.phase_1_starter === 'object' ? (
                                  <>
                                    <h5>Phase 1 — Starter</h5>
                                    <p><strong>Teacher:</strong> {typeof phases.phase_1_starter.teacher_activities === 'string' ? phases.phase_1_starter.teacher_activities : ''}</p>
                                    <p><strong>Learners:</strong> {typeof phases.phase_1_starter.learner_activities === 'string' ? phases.phase_1_starter.learner_activities : ''}</p>
                                  </>
                                ) : null}
                                {missingPhases.includes('phase_2_main_activities') ? (
                                  renderPhaseRetry('phase_2_main_activities', 'Phase 2 — Main activities')
                                ) : (
                                  <>
                                    <h5>Main activities</h5>
                                    <ol>
                                      {mainActivities.map((activity, activityIndex) => (
                                        <li key={activityIndex}>
                                          <strong>{typeof activity?.title === 'string' ? activity.title : `Activity ${activityIndex + 1}`}</strong>
                                          <p><strong>Teacher:</strong> {typeof activity?.teacher_activities === 'string' ? activity.teacher_activities : ''}</p>
                                          <p><strong>Learners:</strong> {typeof activity?.learner_activities === 'string' ? activity.learner_activities : ''}</p>
                                        </li>
                                      ))}
                                    </ol>
                                    {boardNote && typeof boardNote === 'object' && (
                                      <>
                                        <h5>{typeof boardNote.title === 'string' ? boardNote.title : 'Learner notes'}</h5>
                                        {(Array.isArray(boardNote.sections) ? boardNote.sections : []).map((section, sectionIndex) => (
                                          <div key={sectionIndex}>
                                            <strong>{typeof section?.heading === 'string' ? section.heading : ''}</strong>
                                            <ul>{(Array.isArray(section?.points) ? section.points : []).filter((point) => typeof point === 'string').map((point, pointIndex) => <li key={pointIndex}>{point}</li>)}</ul>
                                          </div>
                                        ))}
                                      </>
                                    )}
                                    <h5>Class exercises</h5>
                                    <ol>{(Array.isArray(phases.class_exercises) ? phases.class_exercises : []).filter((exercise) => typeof exercise === 'string').map((exercise, exerciseIndex) => <li key={exerciseIndex}>{exercise}</li>)}</ol>
                                  </>
                                )}
                                {missingPhases.includes('phase_3_reflection') ? (
                                  renderPhaseRetry('phase_3_reflection', 'Phase 3 — Reflection')
                                ) : reflection && typeof reflection === 'object' && Object.keys(reflection).length > 0 ? (
                                  <>
                                    <h5>Phase 3 — Reflection and assessment</h5>
                                    <p>{typeof reflection.summary_plenary === 'string' ? reflection.summary_plenary : ''}</p>
                                    <ol>{(Array.isArray(reflection.formative_assessment_questions) ? reflection.formative_assessment_questions : []).filter((question) => typeof question === 'string').map((question, questionIndex) => <li key={questionIndex}>{question}</li>)}</ol>
                                  </>
                                ) : null}
                              </div>
                            )}
                                </div>
                            </details>
                          </li>
                        );
                      })}
                    </ol>
                    {!activeWeeklyJob.outlineApproved && lastPayload.artifact_type !== 'indicator_based_lesson' && weeklySplitIndicatorCodes.length > 0 && (
                      <div className="weekly-indicator-split-alert" role="status">
                        <div className="weekly-indicator-split-copy">
                          <strong>This curriculum indicator needs more than one lesson</strong>
                          <p>
                            {weeklySplitIndicatorCodes.join(', ')} is spread across multiple lessons for separate teaching and assessment time. Keep this weekly sequence or switch to an indicator-based lesson (your draft remains saved).
                          </p>
                        </div>
                        <div className="weekly-indicator-split-actions">
                          {weeklySplitIndicatorCodes.map((code) => (
                            <button
                              type="button"
                              className="weekly-indicator-split-action"
                              key={code}
                              onClick={() => handleSwitchToIndicatorBasedLesson(code)}
                            >
                              Switch for {code}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {!activeWeeklyJob.outlineApproved && (() => {
                      const reviewLessons = activeWeeklyJob.outline.lessons;
                      const curriculumIndicators = [...new Map(reviewLessons.flatMap((item) => (
                        Array.isArray(item.official_indicators) && item.official_indicators.length
                          ? item.official_indicators
                          : (item.indicator_codes || []).map((code) => ({ code, description: '' }))
                      )).filter((indicator) => indicator.code).map((indicator) => [indicator.code, indicator])).values()];
                      const coverageRows = reviewLessons.flatMap((item, lessonIndex) => (
                        (Array.isArray(item.indicator_coverage) ? item.indicator_coverage : []).map((coverage, coverageIndex) => ({
                          ...coverage,
                          lessonIndex,
                          coverageIndex,
                        }))
                      ));
                      const uniqueOutcomes = [...new Set(coverageRows.map((row) => row.performance_indicator).filter(Boolean))];
                      return (
                        <div className="weekly-review-sections-wrap">
                          <h5 className="weekly-supporting-heading">Supporting coverage</h5>
                          <div className="weekly-review-sections">
                            <details className="weekly-curriculum-summary">
                              <summary>
                                <span className="weekly-review-section-icon is-standard"><BookOpen size={16} aria-hidden="true" /></span>
                                <span className="weekly-review-section-copy">
                                  <strong>Official curriculum indicator{curriculumIndicators.length === 1 ? '' : 's'}</strong>
                                  <small>{curriculumIndicators.map((indicator) => indicator.code).join(' · ') || 'No curriculum code supplied'}</small>
                                </span>
                                <ChevronDown className="weekly-review-chevron" size={18} aria-hidden="true" />
                              </summary>
                              <div className="weekly-curriculum-summary-body">
                                {curriculumIndicators.map((indicator) => (
                                  <article key={indicator.code}><strong>{indicator.code}</strong>{indicator.description && <p>{indicator.description}</p>}</article>
                                ))}
                              </div>
                            </details>
                            <details className="weekly-review-section">
                              <summary>
                                <span className="weekly-review-section-icon is-covered"><Check size={16} aria-hidden="true" /></span>
                                <span className="weekly-review-section-copy"><strong>Performance indicator coverage</strong><small>{uniqueOutcomes.length ? `${uniqueOutcomes.length} outcomes mapped to the lesson sequence` : 'Review the objectives and their lesson assignments above'}</small></span>
                                <ChevronDown className="weekly-review-chevron" size={18} aria-hidden="true" />
                              </summary>
                              <div className="weekly-review-section-body">
                                {coverageRows.length ? coverageRows.map((row, rowIndex) => (
                                  <article className="weekly-review-coverage-row" key={`coverage-${row.lessonIndex}-${row.coverageIndex}-${rowIndex}`}>
                                    <span className="weekly-review-coverage-check" aria-hidden="true"><Check size={14} /></span>
                                    <div><strong>Outcome {Math.max(uniqueOutcomes.indexOf(row.performance_indicator) + 1, 1)}</strong><small>{row.indicator_code ? `${row.indicator_code} · ` : ''}Mapped to Lesson {row.lessonIndex + 1}</small></div>
                                  </article>
                                )) : <p className="weekly-review-empty">No indicator mapping was supplied. Review each lesson objective before approving.</p>}
                                <p className="weekly-review-caveat">Coverage means the sequence has mapped these outcomes; learner achievement is established through teaching and assessment.</p>
                              </div>
                            </details>
                          </div>
                        </div>
                      );
                    })()}
                    {!isGenerating && !activeWeeklyJob.outlineApproved && (
                      <>
                        <div className="weekly-approval-panel">
                          <div className="weekly-approval-mark"><BookOpen size={21} aria-hidden="true" /></div>
                          <div className="weekly-approval-copy">
                            <strong>Approve when you’re ready</strong>
                            <span>Review the sequence above. Approval starts full lesson generation.</span>
                          </div>
                          <button
                            type="button"
                            className="btn-generate"
                            disabled={rateLimitBlocked}
                            onClick={handleApproveWeeklyOutline}
                          >
                            <Check size={18} aria-hidden="true" />
                            Approve sequence &amp; generate lessons
                          </button>
                        </div>
                        {outlineValidationErrors.length > 0 && (
                          <NetlifyErrorBar
                            inline
                            className="weekly-outline-alert"
                            error="Some lesson indicators need changes."
                            primaryAction={{
                              label: 'Fix first issue',
                              onClick: () => {
                                const firstIssue = outlineValidationErrors[0];
                                const firstIndicator = firstIssue?.indicators?.[0]?.indicator;
                                const target = firstIndicator
                                  ? document.getElementById(`weekly-objective-${firstIssue.lesson - 1}-${firstIndicator - 1}`)
                                  : document.getElementById(`weekly-lesson-${(firstIssue?.lesson || 1) - 1}`);
                                target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                target?.focus({ preventScroll: true });
                              },
                            }}
                          >
                            <ul>
                              {outlineValidationErrors.map(({ lesson, reasons, indicators }) => (
                                <li key={lesson}>
                                  <strong>Lesson {lesson}:</strong>
                                  {reasons.length > 0 && <span> {reasons.join('; ')}.</span>}
                                  {indicators.length > 0 && (
                                    <ul>
                                      {indicators.map(({ indicator, error }) => (
                                        <li key={indicator}>
                                          <a href={`#weekly-objective-${lesson - 1}-${indicator - 1}`}>
                                            Performance indicator {indicator}: {error}
                                          </a>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </li>
                              ))}
                            </ul>
                            {(() => {
                              const ghHintConfig = getOutcomeLanguageConfig(
                                activeWeeklyJob?.payload?.subject || lastPayload?.subject || '',
                                activeWeeklyJob?.payload?.language_variant || lastPayload?.language_variant || '',
                              );
                              return (
                                <p className="planner-alert-hint">
                                  {ghHintConfig?.exampleSentence
                                    ? `Write one clear, observable ${ghHintConfig.variant} sentence; for example, “${ghHintConfig.exampleSentence}”`
                                    : 'Match one observable Bloom action verb to the official indicator’s thinking level; for example, “Learners can compare two local sources of water.”'}
                                </p>
                              );
                            })()}
                          </NetlifyErrorBar>
                        )}
                      </>
                    )}
                    {!isGenerating && !canFinalizeWeeklyPlan && activeWeeklyJob.outlineApproved && generateError && !activeWeeklyJob.lessons.some(
                      (lesson) => lesson?.missing_phases?.length,
                    ) && (
                      <button
                        type="button"
                        className="btn-generate"
                        disabled={rateLimitBlocked || Boolean(phaseRetryState)}
                        onClick={() => lastPayload && handleGeneratePlan(lastPayload)}
                      >
                        {generationProgress?.failedStep === 'finalize'
                          ? 'Finalize weekly plan'
                          : 'Continue generation'}
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
            <div className="sk-step sk-step--done">
              <CheckCircle2 size={16} />
              <span>Verifying authoritative NaCCA indicator hierarchy</span>
            </div>
            <div className="sk-step sk-step--done">
              <CheckCircle2 size={16} />
              <span>Embedding classroom exemplars & science practices</span>
            </div>
            <div className="sk-step sk-step--active sk-step--spin">
              <Clock size={16} />
              <span>
                {lastPayload?.exemplar_scope === 'all'
                  ? 'Writing one complete lesson per exemplar...'
                  : 'Formulating Phase 1 Starter & Phase 2 Scaffolding...'}
              </span>
            </div>
            <div className="sk-step sk-step--pending">
              <Clock size={16} />
              <span>
                {lastPayload?.exemplar_scope === 'all'
                  ? 'Pacing each lesson, then checking every exemplar is covered'
                  : 'Structuring reflection, plenary & printable layout'}
              </span>
            </div>
              </>
            )}
          </div>
          )}

          {autoRetryState?.active && (
            <div
              className="auto-retry-status"
              role="status"
              aria-live="polite"
              style={{
                marginTop: '1rem',
                padding: '0.85rem 1rem',
                borderRadius: '10px',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                background: 'rgba(245, 158, 11, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.9rem', fontWeight: 600 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Clock size={15} />
                  {autoRetryState.reason} — retrying automatically
                </span>
                <span>
                  Retry {autoRetryState.attempt} of {autoRetryState.maxRetries}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', opacity: 0.9 }}>
                <span>Step: {String(autoRetryState.step || 'step').replaceAll('_', ' ')}</span>
                <span>Next attempt in {autoRetryState.secondsRemaining}s</span>
              </div>
              <div
                style={{
                  width: '100%',
                  height: '4px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.15)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(0, Math.min(100, ((autoRetryState.totalWaitSeconds - autoRetryState.secondsRemaining) / Math.max(1, autoRetryState.totalWaitSeconds)) * 100))}%`,
                    background: '#f59e0b',
                    transition: 'width 0.9s linear',
                  }}
                />
              </div>
            </div>
          )}

          <div className="generating-cancel-wrap mt-4">
            <button
              type="button"
              className="btn-cancel-generating"
              onClick={() => {
                generationAbortRef.current?.abort();
                setAutoRetryState(null);
                setIsGenerating(false);
                persistGenerationCheckpoint({
                  status: 'idle',
                  payload: null,
                  planData: null,
                  planId: null,
                  weeklyJob: null,
                  progress: null,
                });
                setActiveView(isSavedPlansLibrary ? 'saved' : 'selector');
              }}
            >
              Cancel and return to editor
            </button>
          </div>
        </div>
        )
      )}

      {/* View 2: Curriculum Selector / Learner Notes Studio Composer (kept mounted to preserve selections across timeouts/retries) */}
      <div style={{ display: activeView === 'selector' ? 'block' : 'none' }}>
        {!forceLegacySelector && (activeDraftData?.docType || initialDocType) === 'learner_notes' ? (
          <NotesComposer
            key={activeDraftId || 'notes-studio'}
            isPublic={isPublic}
            standalone={standalone}
            draftId={activeDraftId}
            isGenerating={isGenerating}
            rateLimitBlocked={rateLimitBlocked}
            savedCount={savedPlans.length}
            onOpenSaved={() => {
              setActiveView('saved');
              loadSavedHistory();
            }}
            onSwitchToLessonPlan={() => setForceLegacySelector(true)}
            onGenerate={handleGeneratePlan}
          />
        ) : (
        <CurriculumSelector
          key={activeDraftId}
          initialDocType={activeDraftData?.docType || initialDocType}
          skipMaterialTypeStep={initialDocType === 'learner_notes'}
          initialDraft={activeDraftData}
          draftId={activeDraftId}
          isPublic={isPublic}
          onGenerate={handleGeneratePlan}
          onDraftUpdate={saveDraftSnapshot}
          onStartNewDraft={startNewDraft}
          onOpenDraftLibrary={() => {
            setIsDraftLibraryOpen(true);
            void handleRefreshDrafts();
          }}
          draftLibraryCount={draftSummaries.length}
          isDraftLibraryOpen={isDraftLibraryOpen}
          onTreeLoaded={setCurriculumMeta}
          isGenerating={isGenerating}
          generateError={generateError}
          activeReviewError={activeReviewError}
          onClearReviewError={() => setActiveReviewError(null)}
          reviewSetupTarget={reviewSetupTarget}
          onClearReviewSetupTarget={() => setReviewSetupTarget(null)}
          rateLimitBlocked={rateLimitBlocked}
          generationProgress={generationProgress}
          onClearError={() => {
            setGenerateError(null);
            setGenerateErrorAction(null);
          }}
          onDraftStateChange={setHasSelectorDraft}
          draftSaveStatus={draftSaveStatus}
          draftSaveError={draftSaveError}
          onDismissDraftSaveError={() => {
            setDraftSaveError('');
            setDraftSaveStatus('ready');
          }}
        />
        )}
      </div>

      {/* View 3: 3-Pane Modular Teaching Workspace View (and ChatGPT Thinking->Streaming view for learner notes) */}
      {(activeView === 'viewer' || isChatGeneratingLearnerNotes) && (
        isSavedPlansLibrary && !isChatGeneratingLearnerNotes ? (
          <SavedPlanViewerDialog onClose={() => setActiveView('saved')}>
            {(actionPortalTarget) => renderPlanViewer(actionPortalTarget, 'Back to saved plans')}
          </SavedPlanViewerDialog>
        ) : (
          <div className="module-workspace-layout">
            <div className="center-canvas-stage">
              {renderPlanViewer(null)}
            </div>
          </div>
        )
      )}

      {/* View 4: Saved Plans History */}
      {activeView === 'saved' && (
        <div className="curriculum-selector-container">
          <div className="selector-header">
            <div className="selector-header-main">
              <div>
                <h2 className="selector-title">
                  <History className="title-icon title-icon--emerald" size={24} />
                  Saved Plans
                </h2>
                <p className="selector-subtitle">
                  {isPublic
                    ? 'Browse your saved plans stored in this browser. Select any plan to preview, edit, or print.'
                    : 'Browse previously generated and persisted plans for every subject and level. Select any plan to preview or print.'}
                </p>
              </div>
              <div className="selector-header-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                {!isSavedPlansLibrary && (
                  <button
                    type="button"
                    className="lns-ghost-btn"
                    onClick={() => setActiveView('selector')}
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>Back to Create Study Notes</span>
                  </button>
                )}
                <button
                  type="button"
                  className="saved-plans-download-button"
                  onClick={handleDownloadAllSavedPlans}
                  disabled={loadingSaved || downloadingAllPlans || savedPlans.length === 0}
                  aria-label={`Download all ${savedPlans.length} saved plans as a ZIP archive`}
                >
                  {downloadingAllPlans
                    ? <Loader2 className="saved-plans-download-spinner" size={18} aria-hidden="true" />
                    : <Download size={18} aria-hidden="true" />}
                  <span>{downloadingAllPlans ? 'Preparing ZIP...' : 'Download All as ZIP'}</span>
                </button>
              </div>
            </div>
          </div>

          {loadingSaved ? (
            <div className="planner-loading-note">Loading saved plans...</div>
          ) : savedHistoryError ? (
            <NetlifyErrorBar
              inline
              error={savedHistoryError}
              primaryAction={{ label: 'Retry loading plans', onClick: loadSavedHistory }}
            />
          ) : savedPlans.length === 0 ? (
            <div className="planner-empty-state">
              <FileText size={36} />
              <p>No plans generated yet.</p>
              <button
                type="button"
                onClick={() => setActiveView('selector')}
                className="btn-generate"
              >
                Create Your First Plan
              </button>
            </div>
          ) : (
            <>
              <div className="saved-plans-toolbar">
                <label className="saved-plans-search">
                  <Search size={18} aria-hidden="true" />
                  <input
                    type="search"
                    value={savedPlanSearch}
                    onChange={(event) => setSavedPlanSearch(event.target.value)}
                    aria-label="Search saved plans"
                    placeholder="Search title, subject, class, or code"
                  />
                </label>
                <select
                  className="saved-plans-filter"
                  value={savedSubjectFilter}
                  onChange={(event) => setSavedSubjectFilter(event.target.value)}
                  aria-label="Filter saved plans by subject"
                >
                  <option value="">All subjects</option>
                  {savedPlanSubjects.map((subject) => (
                    <option key={subject} value={subject}>{subject}</option>
                  ))}
                </select>
                <select
                  className="saved-plans-filter"
                  value={savedPlanSort}
                  onChange={(event) => setSavedPlanSort(event.target.value)}
                  aria-label="Sort saved plans"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
                <span className="saved-plans-result-count" aria-live="polite">
                  {visibleSavedPlans.length} of {savedPlans.length} plans
                </span>
              </div>
              {visibleSavedPlans.length === 0 ? (
                <div className="saved-plans-no-results">
                  <Search size={20} aria-hidden="true" />
                  <p>No saved plans match your search and filters.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSavedPlanSearch('');
                      setSavedSubjectFilter('');
                    }}
                  >
                    Clear search and filters
                  </button>
                </div>
              ) : (
                <div className="saved-notes-grid">
                  {visibleSavedPlans.map(plan => {
                    const indicatorCode = plan.indicator_code || plan.indicator?.code || plan.curriculum_metadata?.indicator_code;
                    const planData = plan.plan_data || plan;
                    const metadata = plan.curriculum_metadata || planData.curriculum_metadata || {};
                    const overview = planData.lesson_overview || {};
                    const topic = plan.topic || overview.topic || planData.study_notes?.topic || plan.indicator?.description || 'Lesson Plan';
                    const artifactType = getArtifactType(plan);
                    const lessonCount = plan.lesson_count ||
                      planData.teaching_days?.length ||
                      planData.exemplar_lessons?.length ||
                      overview.total_lessons ||
                      overview.session_count ||
                      1;
                    const savedDate = plan.edited_at || plan.created_at;
                    const parsedSavedDate = savedDate ? new Date(savedDate) : null;
                    const savedAtLabel = parsedSavedDate && !Number.isNaN(parsedSavedDate.getTime())
                      ? parsedSavedDate.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' })
                      : 'Date unavailable';
                    const isLocal = String(plan.id).startsWith('local_');

                    return (
                      <button
                        type="button"
                        key={plan.id}
                        onClick={() => handleOpenSavedPlan(plan.id)}
                        className="saved-note-card"
                      >
                        <span className="saved-note-body">
                          <span className="saved-note-topline">
                            <span className="saved-note-indicator">{indicatorCode}</span>
                            <span className="saved-note-id">
                              {isLocal ? 'Saved' : `Plan #${plan.id}`} · {savedAtLabel}{plan.edited_at ? ' · edited' : ''}
                            </span>
                          </span>
                          <span className="saved-note-topic">{topic}</span>
                          <span className={`saved-note-doctype${artifactType === 'single_indicator_learner_notes' ? ' is-notes' : ''}`}>
                            {getArtifactLabel(artifactType)}
                          </span>
                          <span className="saved-note-facts">
                            <span>{metadata.subject || plan.subject || 'Subject'} · {metadata.level || plan.level || 'Class'}</span>
                            {(overview.week || plan.week) ? <span>Week {overview.week || plan.week}</span> : null}
                            {artifactType === 'single_indicator_learner_notes' ? (
                              <span>NaCCA Study Notes</span>
                            ) : (
                              <>
                                <span>{lessonCount} {lessonCount === 1 ? 'lesson' : 'lessons'}</span>
                                <span><Clock size={12} /> {plan.class_duration || planData.class_duration || 60} mins per lesson</span>
                              </>
                            )}
                          </span>
                        </span>

                        <span className="saved-note-cta" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span>View & Print</span>
                          <Printer size={14} />
                          {isPublic && (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => handleDeleteSavedPlan(e, plan.id)}
                              title="Delete from browser"
                              style={{
                                marginLeft: 'auto',
                                padding: '4px',
                                color: '#ef4444',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <Trash2 size={14} />
                            </span>
                          )}

                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <DraftLibrary
        isOpen={isDraftLibraryOpen}
        drafts={draftSummaries}
        activeDraftId={activeDraftId}
        isLoading={draftsLoading}
        error={draftLibraryError}
        errorAction={draftLibraryErrorAction}
        busyDraftId={busyDraftId}
        onNew={startNewDraft}
        onResume={resumeDraft}
        onDelete={handleDeleteDraft}
        onRefresh={handleRefreshDrafts}
        onClose={() => setIsDraftLibraryOpen(false)}
      />

        </div>{/* /.planner-main-content */}
      </div>{/* /.planner-body-with-sidebar */}

      {/* Floating Toast Notification */}
      {toast && (
        <MobileToast
          message={toast.message}
          type={toast.type}
          actionLabel={toast.actionLabel}
          onAction={toast.onAction}
          onClose={() => setToast(null)}
        />
      )}

      {/* Mobile Sticky Bottom Navigation Bar */}
      {!standalone && activeView !== 'selector' && activeView !== 'drafts' && <MobileBottomNav
        activeView={activeView}
        setActiveView={setActiveView}
        hasActivePlan={Boolean(currentPlanData)}
        savedCount={savedPlans.length}
        onOpenCopilot={() => setIsCopilotOpen(true)}
        onOpenRoadmap={() => setIsRoadmapOpen(true)}
      />}

      {/* Copilot Mobile Bottom Sheet */}
      <CopilotBottomSheet
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        currentPlanData={currentPlanData}
        copilotLoadingAction={copilotLoadingAction}
        handleCopilotAction={handleCopilotAction}
        copilotMessage={copilotMessage}
      />

      {/* Unit Roadmap Mobile Bottom Sheet */}
      <UnitRoadmapDrawer
        isOpen={isRoadmapOpen}
        onClose={() => setIsRoadmapOpen(false)}
        currentPlanData={currentPlanData}
        currentPlanId={currentPlanId}
        savedPlans={savedPlans}
        onOpenSavedPlan={handleOpenSavedPlan}
        onOpenSelector={() => setActiveView('selector')}
      />
    </div>
  );
}
