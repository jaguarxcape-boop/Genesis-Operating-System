import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle } from 'lucide-react';
import { stepSlideVariants } from '../../motion/presets';
import { API_BASE_URL, isQuestionStreamingEnabled } from '../../api/config';
import { streamPublicQuestions } from '../../api/questionsStream';
import { useSmartAutoScroll } from '../../hooks/useSmartAutoScroll';
import JumpToLatestButton from '../../components/Common/JumpToLatestButton';
import { fetchCurriculumBootstrap, fetchCurriculumCatalog, fetchNavigationTree, fetchCurriculumTree } from '../../api/staff/lessons';
import { useSound } from '../../hooks/useSound';
import { useLearnAuthStore } from './learnAuthStore';
import { upsertLearnArtifact } from './learnAuthApi';
import { canSyncLearnArtifact } from './learnProfileMode';
import QuestionProjection from './QuestionProjection';
import CurriculumSearchEngine from './CurriculumSearchEngine';
import {
  curriculumIndicatorsInOrder, indicatorIdsForStrand, nextCurriculumIndicator,
  summarizeIndicatorCoverage, suggestedQuestionCount,
} from './questionCoverage';
import { getPublicQuestionVisitorId, recordQuestionEvent, recordQuestionTiming } from '../../utils/publicQuestionAnalytics';
import {
  getRecentClasses, recordClassContext, recordLastBatch, getLastBatch, syncRecentGenerationsFromServer,
} from '../../utils/publicQuestionMemory';

import {
  ACTIVE_BATCH_KEY, CORE_SUBJECTS, DEPARTMENTS, SINGLE_STAGES, STORAGE_KEY,
  DEFAULT_BLOOM_LEVELS, normalizeBloomLevels,
  isGhanaianLanguageSubject, inferGhanaianLanguageDialect,
  isReadingLevelEligible, defaultReadingLevelForClass,
} from './QuestionGenerator/constants';
import { useQuestionGeneratorNav } from './QuestionGenerator/useQuestionGeneratorNav';
import QuestionProgressNav from './QuestionGenerator/QuestionProgressNav';
import OrientationNextTaskBar from './TeacherOrientation/OrientationNextTaskBar';
import { readOrientationFromSearchParams } from './TeacherOrientation/orientationTracker';
import QuestionGeneratorLanding from './QuestionGenerator/QuestionGeneratorLanding';
import SingleIndicatorDrilldown from './QuestionGenerator/SingleIndicatorDrilldown';
import MockCurriculumPicker from './QuestionGenerator/MockCurriculumPicker';
import MaterialUploadStep from './QuestionGenerator/MaterialUploadStep';
import QuestionOptionsStep from './QuestionGenerator/QuestionOptionsStep';
import PreGenerationReviewStep from './QuestionGenerator/PreGenerationReviewStep';
import QuestionReviewStep from './QuestionGenerator/QuestionReviewStep';
import QuestionActionBar from './QuestionGenerator/QuestionActionBar';
import GenerationDialog from './QuestionGenerator/GenerationDialog';
import QuestionHistory from './QuestionGenerator/QuestionHistory';
import GenerationSuccessModal from './QuestionGenerator/GenerationSuccessModal';
import {
  clearQuestionHistory, deleteQuestionHistoryBatch, findQuestionHistoryByGenerationId,
  getQuestionHistoryBatch, getQuestionHistorySummaries, saveQuestionHistoryBatch,
} from '../../utils/publicQuestionHistory';

import './PublicQuestionGenerator.css';
import '../../styles/shared-components.css';

const API = `${API_BASE_URL}/ai-coach/question-generator/public`;

async function request(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('Could not reach the question service. Check your connection and try again.');
  }
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    if (response.status === 429) {
      const waitTime = data.retry_after_seconds ? ` Please wait ${Math.ceil(data.retry_after_seconds)} seconds before retrying.` : '';
      const message = (data.message || data.error || 'AI rate limit reached.') + waitTime;
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    const validationMessage = data.error || data.detail || Object.values(data).flat().join(' ');
    const providerMessage = String(validationMessage || '').toLowerCase();
    const message = response.status === 503
      ? (providerMessage.includes('rate limit') || providerMessage.includes('quota')
        ? 'The AI service is busy right now. Wait a little and try again.'
        : 'The AI could not return usable questions this time. Your current saved questions are unchanged. Please try again.')
      : response.status >= 500
        ? 'The question service encountered a problem. Please try again shortly.'
        : validationMessage || 'The request could not be completed.';
    const error = new Error(message);
    error.status = response.status;
    error.generationId = data.generation_id;
    throw error;
  }
  return data;
}

function buildContinueContext(existingQuestions = [], isSubjective = false) {
  const existingStems = existingQuestions
    .map((q) => {
      if (isSubjective) {
        const firstPrompt = q?.sub_questions?.[0]?.prompt_text
          || q?.sub_questions?.[0]?.sub_questions?.[0]?.prompt_text
          || '';
        return String(firstPrompt || q?.strand || '').trim().slice(0, 300);
      }
      return String(q?.question_text || '').trim().slice(0, 300);
    })
    .filter(Boolean)
    .slice(0, 40);

  const existingAnswerCounts = { A: 0, B: 0, C: 0, D: 0 };
  let existingVisualsDelivered = 0;
  const codeSet = new Set();

  for (const q of existingQuestions) {
    if (!isSubjective) {
      const key = String(q?.correct_answer || '').trim().toUpperCase();
      if (key in existingAnswerCounts) existingAnswerCounts[key] += 1;
    }
    if (q?.visual) existingVisualsDelivered += 1;
    if (Array.isArray(q?.indicator_codes)) {
      q.indicator_codes.forEach((c) => { if (c) codeSet.add(String(c)); });
    } else if (q?.indicator_code) {
      codeSet.add(String(q.indicator_code));
    }
  }

  return {
    start_index: Math.min(39, existingQuestions.length),
    existing_stems: existingStems,
    existing_answer_counts: existingAnswerCounts,
    existing_visuals_delivered: existingVisualsDelivered,
    existing_indicator_codes: [...codeSet].slice(0, 40),
  };
}

export default function PublicQuestionGenerator({ onWorkflowStateChange, onGenerationStateChange }) {
  const { playNavigate, playStepAdvance, playPageBack, playSelect, playGenerate, playSuccess, playError, playClick } = useSound();
  const [stepDirection, setStepDirection] = useState(1);
  const [step, setStep] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramStep = Number(search.get('step'));
      if (paramStep >= 2 && paramStep <= 4) return paramStep;
    } catch { /* URL parameters are optional. */ }
    return 1;
  });
  const [selectionValidationAttempt, setSelectionValidationAttempt] = useState(0);
  const [quantityValidationAttempt, setQuantityValidationAttempt] = useState(0);
  const [showSelectionErrors, setShowSelectionErrors] = useState(false);
  const [showQuantityError, setShowQuantityError] = useState(false);

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [level, setLevel] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('level') || '';
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [subject, setSubject] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('subject') || '';
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [mode, setMode] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramMode = search.get('mode');
      if (paramMode === 'single' || paramMode === 'mock' || paramMode === 'upload') return paramMode;
    } catch { /* URL parameters are optional. */ }
    return null;
  });
  const [uploadedSource, setUploadedSource] = useState(null);
  const [focusNote, setFocusNote] = useState('');
  const [indicatorFocus, setIndicatorFocus] = useState('');
  const [indicatorFocusById, setIndicatorFocusById] = useState({});
  const [languageDialect, setLanguageDialect] = useState('');
  const [singleStage, setSingleStage] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramStage = search.get('stage');
      if (paramStage && SINGLE_STAGES.includes(paramStage)) return paramStage;
    } catch { /* URL parameters are optional. */ }
    return 'subject';
  });
  const [department, setDepartment] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const dept = search.get('department');
      if (dept) return dept;
      const lvl = search.get('level');
      if (lvl) {
        return DEPARTMENTS.find((item) => item.levels.includes(lvl))?.name || '';
      }
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [scope, setScope] = useState('all');
  const [coverageMode, setCoverageMode] = useState(null);
  const [wholeStrandIds, setWholeStrandIds] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return (search.get('strands') || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
    } catch { /* URL parameters are optional. */ }
    return [];
  });
  const [tree, setTree] = useState(null);
  const [treeContext, setTreeContext] = useState(null);
  const [treeError, setTreeError] = useState('');
  const [treeAttempt, setTreeAttempt] = useState(0);
  const [strandId, setStrandId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('strand') || '';
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [subStrandId, setSubStrandId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('sub_strand') || '';
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [standardId, setStandardId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('standard') || '';
    } catch { /* URL parameters are optional. */ }
    return '';
  });
  const [selectedIds, setSelectedIds] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return (search.get('selected_ids') || '')
        .split(',')
        .map((id) => id.trim())
        .map((id) => /^\d+$/.test(id) ? Number(id) : id)
        .filter(Boolean);
    } catch { /* URL parameters are optional. */ }
    return [];
  });
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [indicator, setIndicator] = useState(null);
  const [quantity, setQuantity] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const qtyParam = Number(search.get('quantity'));
      if (Number.isFinite(qtyParam) && qtyParam >= 1 && qtyParam <= 40) {
        return qtyParam;
      }
      return search.get('format') === 'subjective' ? 4 : 5;
    } catch {
      return 5;
    }
  });
  const [quantityEdited, setQuantityEdited] = useState(false);
  const [customQuestionRange, setCustomQuestionRange] = useState(false);
  const [partLayout, setPartLayout] = useState('nested');
  const [subquestionPattern, setSubquestionPattern] = useState('auto');
  const [customSubquestionCount, setCustomSubquestionCount] = useState('5');
  const [questionFormat, setQuestionFormat] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('format') === 'subjective'
        ? 'subjective'
        : 'multiple_choice';
    } catch {
      return 'multiple_choice';
    }
  });
  const [bloom, setBloom] = useState(() => [...DEFAULT_BLOOM_LEVELS]);
  const [difficulty, setDifficulty] = useState('core');
  const [visualMode, setVisualMode] = useState(() => {
    try {
      const vm = new URLSearchParams(window.location.search).get('visual_mode');
      return vm === 'more' || vm === 'none' || vm === 'auto' ? vm : 'auto';
    } catch {
      return 'auto';
    }
  });
  const orientationAutoStartedRef = useRef(false);
  const [readingLevel, setReadingLevel] = useState('');
  const [loading, setLoading] = useState(false);
  const [generationPhase, setGenerationPhase] = useState('generating');
  const [generationQuantity, setGenerationQuantity] = useState(0);
  const [generationStartedAt, setGenerationStartedAt] = useState(0);
  const [streamState, setStreamState] = useState('idle');
  const [streamThinkingLabel, setStreamThinkingLabel] = useState('');
  const [streamRequestedCount, setStreamRequestedCount] = useState(0);
  const [streamError, setStreamError] = useState('');
  const [hasStreamed, setHasStreamed] = useState(false);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [editingIndex, setEditingIndex] = useState(null);
  const [draft, setDraft] = useState(null);
  const [projecting, setProjecting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [showGenerationSuccess, setShowGenerationSuccess] = useState(false);
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false);
  const [formattingOptionsOpen, setFormattingOptionsOpen] = useState(false);

  const headingRef = useRef(null);
  const errorRef = useRef(null);
  const generationDialogRef = useRef(null);
  const generationInFlightRef = useRef(false);
  const streamAbortRef = useRef(null);
  const userStoppedRef = useRef(false);
  const lastStreamPayloadRef = useRef(null);
  const lastStreamMetaRef = useRef(null);
  const streamedQuestionsRef = useRef([]);
  const frontierRef = useRef(null);
  const profilePrefillAppliedRef = useRef(false);
  const projectionPreparationRef = useRef(0);
  const editTextRef = useRef(null);
  const editButtonRefs = useRef([]);
  const restoreEditFocusRef = useRef(null);
  const optionFocusRef = useRef(null);
  const previousStep = useRef(step);
  const previousMode = useRef(mode);

  const [recentClasses, setRecentClasses] = useState(() => getRecentClasses());
  const [lastBatch, setLastBatch] = useState(() => getLastBatch());
  const [batch, setBatch] = useState(null);
  const [historySummaries, setHistorySummaries] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const historyInitRef = useRef(false);

  const authProfile = useLearnAuthStore((s) => s.session?.profile);
  const isStreaming = streamState === 'thinking' || streamState === 'streaming';

  const {
    showJumpButton,
    jumpToLatest,
    resetFollow,
  } = useSmartAutoScroll({
    enabled: isStreaming,
    anchorRef: frontierRef,
    deps: [batch?.questions?.length || 0, streamThinkingLabel, streamState],
    bottomMargin: 120,
  });

  useEffect(() => {
    if (!isGhanaianLanguageSubject(subject)) {
      setLanguageDialect('');
      return;
    }
    const inferred = inferGhanaianLanguageDialect(subject);
    if (inferred) {
      setLanguageDialect(inferred);
    } else if (authProfile?.preferred_dialect) {
      setLanguageDialect((current) => current || authProfile.preferred_dialect);
    }
  }, [subject, authProfile?.preferred_dialect]);

  useEffect(() => {
    if (historyInitRef.current) return undefined;
    historyInitRef.current = true;

    async function loadQuestionHistory() {
      let legacyBatch = null;
      try {
        const legacyRaw = window.localStorage.getItem(STORAGE_KEY);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          if (Array.isArray(parsed?.questions) && parsed.questions.length) legacyBatch = parsed;
        }

        let summaries = await getQuestionHistorySummaries();
        const activeId = window.localStorage.getItem(ACTIVE_BATCH_KEY);
        let activeBatch = activeId ? await getQuestionHistoryBatch(activeId) : null;

        if (legacyBatch) {
          const existing = await findQuestionHistoryByGenerationId(legacyBatch.generation_id);
          const imported = existing || await saveQuestionHistoryBatch({
            ...legacyBatch,
            history_created_at: legacyBatch.timestamp || new Date().toISOString(),
            history_migrated: true,
          });
          if (!activeBatch) activeBatch = imported;
          window.localStorage.removeItem(STORAGE_KEY);
          summaries = await getQuestionHistorySummaries();
        }

        const launchedFromOrientation = (() => {
          try {
            const params = new URLSearchParams(window.location.search);
            return params.get('from') === 'orientation' || params.get('orientation') === '1';
          } catch {
            return false;
          }
        })();

        if (!launchedFromOrientation) {
          if (!activeBatch && summaries.length) {
            activeBatch = await getQuestionHistoryBatch(summaries[0].history_id);
          }
          if (activeBatch) window.localStorage.setItem(ACTIVE_BATCH_KEY, activeBatch.history_id);
          setBatch(activeBatch || null);
        }
        setHistorySummaries(summaries);
        setHistoryLoading(false);
      } catch (err) {
        console.warn('Could not load question history from this browser.', err);
        setBatch(legacyBatch);
        setStorageError(legacyBatch
          ? 'Your previous questions are open, but this browser could not create the question history archive.'
          : 'Question history is unavailable in this browser. You can still generate and use questions for this session.');
        setHistoryLoading(false);
      }
    }

    loadQuestionHistory();
    return undefined;
  }, []);

  // Prefill default grade_level and preferred_dialect from authenticated Learn profile
  // only when no URL parameter or restored active batch overrides it.
  useEffect(() => {
    if (profilePrefillAppliedRef.current || historyLoading) return;
    if (!authProfile) return;
    if (batch) {
      profilePrefillAppliedRef.current = true;
      return;
    }
    let hasUrlOverride = false;
    try {
      const search = new URLSearchParams(window.location.search);
      hasUrlOverride = Boolean(
        search.get('level')
        || search.get('subject')
        || search.get('step')
        || search.get('indicator')
      );
    } catch { /* ignore */ }
    if (hasUrlOverride) {
      profilePrefillAppliedRef.current = true;
      return;
    }

    const rawGrade = String(authProfile.grade_level || '').trim();
    if (rawGrade && !level) {
      const norm = rawGrade.toLowerCase().replace(/\s+/g, ' ');
      const allLevels = DEPARTMENTS.flatMap((d) => d.levels);
      const matchedLevel = allLevels.find((l) => l.toLowerCase() === norm)
        || (catalog?.pairs || []).map((p) => p.level).find((l) => String(l).toLowerCase() === norm);
      if (matchedLevel) {
        setLevel(matchedLevel);
        const matchedDept = DEPARTMENTS.find((d) => d.levels.includes(matchedLevel));
        if (matchedDept && !department) {
          setDepartment(matchedDept.name);
        }
      }
    }

    const rawDialect = String(authProfile.preferred_dialect || '').trim();
    if (rawDialect && !languageDialect) {
      setLanguageDialect(rawDialect);
    }

    if (catalog || rawDialect || rawGrade) {
      profilePrefillAppliedRef.current = true;
    }
  }, [authProfile, historyLoading, batch, catalog, level, department, languageDialect]);

  // Background sync recent classes
  useEffect(() => {
    if (recentClasses.length === 0) {
      const visitorId = getPublicQuestionVisitorId();
      syncRecentGenerationsFromServer(visitorId).then((serverRecents) => {
        if (serverRecents && serverRecents.length > 0) {
          setRecentClasses(getRecentClasses());
        }
      });
    }
  }, [recentClasses.length]);

  // Keep Basic 1-5 wording default synced when the class changes.
  useEffect(() => {
    setReadingLevel(defaultReadingLevelForClass(level));
  }, [level]);

  // Derived tree & curriculum nodes
  const strand = tree?.strands.find((item) => String(item.id) === strandId);
  const wholeStrands = useMemo(
    () => (tree?.strands || []).filter((item) => wholeStrandIds.includes(String(item.id))),
    [tree, wholeStrandIds],
  );
  const subStrand = strand?.sub_strands.find((item) => String(item.id) === subStrandId);
  const standard = subStrand?.content_standards.find((item) => String(item.id) === standardId);
  const allIndicators = useMemo(() => (tree?.strands || []).flatMap((item) => item.sub_strands
    .flatMap((sub) => sub.content_standards.flatMap((itemStandard) => itemStandard.indicators
      .map((entry) => ({
        id: entry.id,
        code: entry.code,
        description: entry.description,
        strand: item.name,
        sub_strand: sub.name,
        subject,
        level,
        needs_diagram: entry.needs_diagram ?? null,
        diagram_types: Array.isArray(entry.diagram_types) ? entry.diagram_types : [],
        allow_diagram_labels: entry.allow_diagram_labels ?? null,
        diagram_note: entry.diagram_note || '',
      }))))), [tree, subject, level]);

  const standards = scope === 'all'
    ? (tree?.strands || []).flatMap((item) => item.sub_strands.flatMap((sub) => sub.content_standards))
    : scope === 'strand' ? (strand?.sub_strands || []).flatMap((item) => item.content_standards)
      : scope === 'sub_strand' ? (subStrand?.content_standards || []) : standard ? [standard] : [];

  const availableIds = useMemo(() => new Set(standards.flatMap((item) => item.indicators.map((entry) => entry.id))), [standards]);
  const availableIndicators = useMemo(() => allIndicators.filter((item) => availableIds.has(item.id)
    && `${item.code} ${item.description} ${item.strand}`.toLowerCase().includes(search.trim().toLowerCase())), [allIndicators, availableIds, search]);

  const visibleIndicators = availableIndicators.slice((page - 1) * 25, page * 25);
  const unselectedVisibleCount = visibleIndicators.filter((item) => !selectedIds.includes(item.id)).length;
  const selectedIndicators = mode === 'single'
    ? (indicator ? [indicator] : [])
    : allIndicators.filter((item) => selectedIds.includes(item.id));
  const selectedCoverage = summarizeIndicatorCoverage(selectedIndicators);

  const selectionValid = mode === 'upload'
    ? Boolean(subject?.trim() && level?.trim() && uploadedSource?.content?.trim())
    : selectedIndicators.length > 0
      && (mode !== 'mock' || (subject && level && wholeStrands.length > 0 && selectedIndicators.length <= 40));

  const suggestedQuantity = suggestedQuestionCount(selectedIndicators.length);
  const defaultQuestionQuantity = mode === 'mock' ? suggestedQuantity : 5;
  const navigationSuggestedQuantity = suggestedQuantity;
  const target = mode === 'single'
    ? indicator
    : mode === 'mock' && level && subject
      ? {
        code: 'Multi-topic assessment',
        description: 'Questions from your selected curriculum indicators',
        level,
        subject,
      }
      : mode === 'upload' && level && subject && uploadedSource?.content
        ? {
          code: `${uploadedSource.files?.length || 1} uploaded file${(uploadedSource.files?.length || 1) === 1 ? '' : 's'}`,
          description: (uploadedSource.files || []).join(', ') || 'Uploaded teaching materials',
          level,
          subject,
        }
        : null;

  const quantityInRange = quantity !== '' && Number.isInteger(Number(quantity))
    && Number(quantity) >= 1 && Number(quantity) <= 40;
  const quantityValid = quantityInRange && (questionFormat === 'subjective' || Number(quantity) >= selectedIndicators.length);
  const resolvedSubquestionCount = subquestionPattern === 'auto'
    ? null
    : subquestionPattern === 'custom'
      ? (Number.isInteger(Number(customSubquestionCount)) && Number(customSubquestionCount) >= 2 && Number(customSubquestionCount) <= 12 ? Number(customSubquestionCount) : null)
      : Number(subquestionPattern);
  const subquestionPatternValid = subquestionPattern !== 'custom' || resolvedSubquestionCount !== null;
  const subjectiveQuestionSuggestions = [5, 10, 15];
  const estimatedDurationMinutes = ({ 5: 20, 10: 40, 15: 60 })[Number(quantity)]
    || Math.max(10, Math.round((Number(quantity) * 4) / 5) * 5);
  const subjectiveAllowed = mode !== 'upload'
    && ['mathematics', 'maths', 'math'].includes(String(subject || target?.subject || '').trim().toLowerCase())
    && /^Basic [1-6]$/i.test(String(level || target?.level || '').trim());
  const bloomValid = normalizeBloomLevels(bloom).length > 0;
  const hasCompleteClassContext = Boolean((subject || target?.subject) && (level || target?.level));
  const generationOptionsValid = quantityValid && bloomValid && (questionFormat !== 'subjective' || (subjectiveAllowed && subquestionPatternValid));

  useEffect(() => {
    setShowSelectionErrors(false);
    setShowQuantityError(false);
  }, [step]);

  const requestStepValidation = (invalidStep) => {
    if (invalidStep === 1) {
      setShowSelectionErrors(true);
      setSelectionValidationAttempt((attempt) => attempt + 1);
    }
    if (invalidStep === 2) {
      setShowQuantityError(true);
      setQuantityValidationAttempt((attempt) => attempt + 1);
      if (questionFormat === 'subjective' && !subquestionPatternValid) setFormattingOptionsOpen(true);
    }
  };

  const nextIndicator = useMemo(() => {
    const batchSubject = batch?.subject || batch?.indicator?.subject;
    const batchLevel = batch?.level || batch?.indicator?.level;
    if (batch?.scope === 'mock' || (batch?.selectedIndicators?.length || 0) > 1
      || !batchSubject || !batchLevel
      || treeContext?.subject !== batchSubject || treeContext?.level !== batchLevel) return null;
    return nextCurriculumIndicator(tree, batch?.indicator?.code, batchSubject, batchLevel);
  }, [batch, tree, treeContext]);

  const hasDraft = loading || isStreaming || editingIndex !== null || Boolean(storageError) || (step !== 4 && (Boolean(indicator) || selectedIds.length > 0 || (mode === 'single' && singleStage !== 'subject')));

  const subjects = useMemo(() => [...new Set((catalog?.pairs || []).map((pair) => pair.subject))].sort(), [catalog]);
  const levels = useMemo(() => [...new Set((catalog?.pairs || [])
    .filter((pair) => pair.subject === subject)
    .map((pair) => pair.level))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [catalog, subject]);

  const singleSubjects = useMemo(() => [...new Set((catalog?.pairs || [])
    .filter((pair) => DEPARTMENTS.some((item) => item.levels.includes(pair.level)))
    .map((pair) => pair.subject))].sort(), [catalog]);

  const subjectLevels = useMemo(() => (catalog?.pairs || []).filter((pair) => pair.subject === subject).map((pair) => pair.level), [catalog, subject]);
  const availableDepartments = useMemo(() => DEPARTMENTS.filter((item) => item.levels.some((itemLevel) => subjectLevels.includes(itemLevel))), [subjectLevels]);
  const departmentLevels = useMemo(() => (DEPARTMENTS.find((item) => item.name === department)?.levels || [])
    .filter((item) => subjectLevels.includes(item)), [department, subjectLevels]);

  const singleStageIndex = SINGLE_STAGES.indexOf(singleStage);
  const singleChoices = singleStage === 'subject' ? singleSubjects.map((name) => ({ value: name, title: name }))
    : singleStage === 'department' ? availableDepartments.map((item) => ({
      value: item.name, title: item.name, detail: item.levels.filter((itemLevel) => subjectLevels.includes(itemLevel)).join(' · '),
    }))
      : singleStage === 'class' ? departmentLevels.map((name) => ({ value: name, title: name }))
        : singleStage === 'strand' ? (tree?.strands || []).map((item) => ({ value: String(item.id), title: item.name, detail: item.code }))
          : singleStage === 'sub-strand' ? (strand?.sub_strands || []).map((item) => ({ value: String(item.id), title: item.name, detail: item.code }))
            : singleStage === 'content standard' ? (subStrand?.content_standards || []).map((item) => ({ value: String(item.id), title: item.description, detail: item.code }))
              : [];

  const singlePath = [
    { stage: 'subject', label: subject },
    { stage: 'department', label: department },
    { stage: 'class', label: level },
    { stage: 'strand', label: strand?.name },
    { stage: 'sub-strand', label: subStrand?.name },
    { stage: 'content standard', label: standard?.code },
    { stage: 'indicator', label: indicator?.code },
  ].filter((item) => item.label);

  const visiblePath = step === 1
    ? singlePath.filter((item) => SINGLE_STAGES.indexOf(item.stage) < singleStageIndex)
    : singlePath;

  const filteredChoices = singleChoices;

  const subjectGroups = [
    { label: 'Core subjects', choices: filteredChoices.filter((item) => CORE_SUBJECTS.has(item.value.trim().toLowerCase())) },
    { label: 'Other subjects', choices: filteredChoices.filter((item) => !CORE_SUBJECTS.has(item.value.trim().toLowerCase())) },
  ].filter((group) => group.choices.length > 0);

  // Hook up navigation
  const {
    searchParams,
    setSearchParams,
    handleOpenProjection,
    handleCloseProjection,
    switchMode,
    advanceSingleStage,
    moveTo,
  } = useQuestionGeneratorNav({
    batch,
    setProjecting,
    setStep,
    mode,
    setMode,
    singleStage,
    setSingleStage,
    setSubject,
    setLevel,
    setDepartment,
    setStrandId,
    setSubStrandId,
    setStandardId,
    setIndicator,
    setSelectedIds,
    setWholeStrandIds,
    playNavigate,
    setError,
    suggestedQuantity: navigationSuggestedQuantity,
    quantityEdited,
    setQuantity,
    recordQuestionEvent,
  });

  useEffect(() => {
    if (mode !== 'mock') return undefined;
    const nextSelected = selectedIds.length > 0 ? selectedIds.join(',') : '';
    const nextStrands = wholeStrandIds.length > 0 ? wholeStrandIds.join(',') : '';
    setSearchParams((prev) => {
      const currentSelected = prev.get('selected_ids') || '';
      const currentStrands = prev.get('strands') || '';
      if (currentSelected === nextSelected && currentStrands === nextStrands) {
        return null;
      }
      const next = new URLSearchParams(prev);
      if (nextSelected) next.set('selected_ids', nextSelected);
      else next.delete('selected_ids');
      if (nextStrands) next.set('strands', nextStrands);
      else next.delete('strands');
      return next;
    }, { replace: true });
    return undefined;
  }, [mode, selectedIds, wholeStrandIds, setSearchParams]);

  const {
    isFromOrientation: isOrientationMode,
    orientationStep: orientationStepId,
  } = readOrientationFromSearchParams(searchParams, 'assessment');

  const showHistory = searchParams.get('view') === 'history';

  function openQuestionHistory() {
    setStepDirection(1);
    setShowGenerationSuccess(false);
    setError('');
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('view', 'history');
      return next;
    });
    playStepAdvance?.();
  }

  function closeQuestionHistory() {
    setStepDirection(-1);
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('view');
      return next;
    });
    playPageBack?.();
  }

  async function openHistoryBatch(historyId) {
    try {
      const saved = await getQuestionHistoryBatch(historyId);
      if (!saved) throw new Error('This saved question set could not be found.');
      setBatch(saved);
      setStorageError('');
      setEditingIndex(null);
      setDraft(null);
      try {
        window.localStorage.setItem(ACTIVE_BATCH_KEY, saved.history_id);
      } catch (err) {
        console.warn('Could not remember the active question set.', err);
      }
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.delete('view');
        next.set('step', '4');
        next.delete('coverage_step');
        next.delete('indicator');
        if (saved.subject) next.set('subject', saved.subject);
        if (saved.level) next.set('level', saved.level);
        if (saved.scope === 'indicator' && saved.indicator?.code) {
          next.set('mode', 'single');
          next.set('stage', 'indicator');
          next.set('indicator', saved.indicator.code);
        } else {
          next.set('mode', 'mock');
          next.delete('stage');
        }
        if (saved.question_format === 'subjective') next.set('format', 'subjective');
        else next.delete('format');
        return next;
      });
      setStep(4);
      playNavigate?.();
    } catch (err) {
      setStorageError(err.message || 'Could not open this saved question set.');
    }
  }

  async function reuseHistoryBatch(historyId) {
    try {
      const saved = await getQuestionHistoryBatch(historyId);
      if (!saved) throw new Error('This saved question set could not be found.');
      playSelect?.();
      setStorageError('');

      const isIndicator = saved.scope === 'indicator' && saved.indicator?.code;

      if (saved.subject) setSubject(saved.subject);
      if (saved.level) setLevel(saved.level);
      if (saved.department) setDepartment(saved.department);
      if (saved.indicator) setIndicator(saved.indicator);
      if (saved.selectedIndicators && saved.selectedIndicators.length) {
        setSelectedIds(saved.selectedIndicators.map((i) => i.id).filter(Boolean));
      }
      if (saved.quantity || saved.requested_count) {
        setQuantity(String(saved.quantity || saved.requested_count));
      }
      if (saved.bloom_levels || saved.bloom_level || saved.bloom) {
        setBloom(normalizeBloomLevels(saved.bloom_levels || saved.bloom_level || saved.bloom));
      }
      if (saved.difficulty_level || saved.difficulty) {
        setDifficulty(saved.difficulty_level || saved.difficulty);
      }
      if (saved.question_format) {
        changeQuestionFormat(saved.question_format);
      }
      setLanguageDialect(saved.language_dialect || '');
      setIndicatorFocus(saved.focus_note || '');
      setIndicatorFocusById(saved.indicator_focus_notes || {});
      if (saved.reading_level && isReadingLevelEligible(saved.level || level)) {
        setReadingLevel(saved.reading_level);
      } else {
        setReadingLevel(defaultReadingLevelForClass(saved.level || level));
      }

      if (isIndicator) {
        setMode('single');
        setSingleStage('indicator');
      } else {
        setMode('mock');
      }

      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        next.delete('view');
        next.set('step', '2');
        if (saved.subject) next.set('subject', saved.subject);
        if (saved.level) next.set('level', saved.level);
        if (saved.department) next.set('department', saved.department);
        if (isIndicator) {
          next.set('mode', 'single');
          next.set('stage', 'indicator');
          next.set('indicator', saved.indicator.code);
        } else {
          next.set('mode', 'mock');
          next.delete('stage');
          next.delete('indicator');
        }
        if (saved.question_format === 'subjective') next.set('format', 'subjective');
        else next.delete('format');
        return next;
      });

      setStep(2);
      playNavigate?.();
    } catch (err) {
      setStorageError(err.message || 'Could not populate generator configuration.');
    }
  }

  async function renameHistoryBatch(historyId, title) {
    try {
      const saved = await getQuestionHistoryBatch(historyId);
      if (!saved) return;
      const renamed = await saveQuestionHistoryBatch({ ...saved, history_title: title });
      if (batch?.history_id === historyId) setBatch(renamed);
      setStorageError('');
      await refreshHistorySummaries();
    } catch (err) {
      setStorageError(err.message || 'Could not rename this question set.');
    }
  }

  async function removeHistoryBatch(historyId) {
    const item = historySummaries.find((summary) => summary.history_id === historyId);
    const label = item?.title || [item?.subject, item?.level].filter(Boolean).join(' · ') || 'this question set';
    if (!window.confirm(`Delete “${label}” from this browser's question history?`)) return;
    try {
      await deleteQuestionHistoryBatch(historyId);
      if (batch?.history_id === historyId) {
        setBatch(null);
        try {
          window.localStorage.removeItem(ACTIVE_BATCH_KEY);
        } catch { /* History can still open without query-string restoration. */ }
      }
      await refreshHistorySummaries();
    } catch (err) {
      setStorageError(err.message || 'Could not delete this question set.');
    }
  }

  async function removeAllHistory(skipPrompt = false) {
    if (!skipPrompt && !window.confirm(`Delete all ${historySummaries.length} saved question sets from this browser? This cannot be undone.`)) return;
    try {
      await clearQuestionHistory();
      setHistorySummaries([]);
      setBatch(null);
      try {
        window.localStorage.removeItem(ACTIVE_BATCH_KEY);
        window.localStorage.removeItem(STORAGE_KEY);
      } catch { /* History can still open without query-string restoration. */ }
      setStorageError('');
    } catch (err) {
      setStorageError(err.message || 'Could not clear question history.');
    }
  }

  const changeQuestionFormat = useCallback((nextFormat) => {
    setQuestionFormat(nextFormat);
    if (nextFormat === 'subjective' && !quantityEdited) {
      setQuantity(5);
      setCustomQuestionRange(false);
    }
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      if (nextFormat === 'subjective') next.set('format', 'subjective');
      else next.delete('format');
      return next;
    }, { replace: true });
  }, [quantityEdited, setSearchParams]);

  useEffect(() => {
    if (hasCompleteClassContext && !subjectiveAllowed && questionFormat === 'subjective') {
      changeQuestionFormat('multiple_choice');
    }
  }, [hasCompleteClassContext, subjectiveAllowed, questionFormat, changeQuestionFormat]);

  // Deep-linking hydration for indicator
  useEffect(() => {
    if (!tree) return;
    const targetIndCodeOrId = searchParams.get('indicator');
    if (!targetIndCodeOrId) return;
    if (indicator && (indicator.code === targetIndCodeOrId || String(indicator.id) === targetIndCodeOrId)) return;

    for (const st of tree.strands || []) {
      for (const sub of st.sub_strands || []) {
        for (const cs of sub.content_standards || []) {
          const match = cs.indicators.find(
            (ind) => ind.code === targetIndCodeOrId || String(ind.id) === targetIndCodeOrId
          );
          if (match) {
            setStrandId(String(st.id));
            setSubStrandId(String(sub.id));
            setStandardId(String(cs.id));
            setIndicator({
              id: match.id,
              code: match.code,
              description: match.description,
              strand: st.name,
              sub_strand: sub.name,
              standard: cs.code,
              subject,
              level,
            });
            const currentStepParam = searchParams.get('step');
            if (!isOrientationMode && (!currentStepParam || currentStepParam === '1')) {
              moveTo(2, { replace: true });
            }
            return;
          }
        }
      }
    }
  }, [tree, searchParams, indicator, subject, level, moveTo, isOrientationMode]);

  useEffect(() => {
    if (!isOrientationMode || orientationAutoStartedRef.current) return;
    if (!indicator || loading || generationInFlightRef.current) return;
    const targetInd = searchParams.get('indicator');
    if (targetInd && indicator.code !== targetInd && String(indicator.id) !== targetInd) return;
    orientationAutoStartedRef.current = true;
    const qtyParam = Number(searchParams.get('quantity'));
    if (Number.isFinite(qtyParam) && qtyParam >= 1 && qtyParam <= 40) {
      setQuantity(qtyParam);
    }
    const vmParam = searchParams.get('visual_mode');
    if (vmParam === 'more' || vmParam === 'none' || vmParam === 'auto') {
      setVisualMode(vmParam);
    }
    // Jump straight into Stage 4 (review/stream view) via the normal generate() pipeline.
    void generate();
  }, [isOrientationMode, indicator, loading, searchParams]);

  useEffect(() => {
    onWorkflowStateChange?.(hasDraft);
  }, [hasDraft, onWorkflowStateChange]);

  useEffect(() => () => onWorkflowStateChange?.(false), [onWorkflowStateChange]);

  useEffect(() => {
    onGenerationStateChange?.(loading || isStreaming);
  }, [loading, isStreaming, onGenerationStateChange]);

  useEffect(() => () => {
    onGenerationStateChange?.(false);
    streamAbortRef.current?.abort();
  }, [onGenerationStateChange]);

  useEffect(() => {
    const useModalDialog = loading && streamState === 'idle' && step !== 4;
    if (!useModalDialog) return undefined;
    const dialog = generationDialogRef.current;
    dialog?.showModal();
    dialog?.focus();
    return () => dialog?.close();
  }, [loading, streamState, step]);

  useEffect(() => {
    if (previousStep.current !== step) {
      if (step === 2 && optionFocusRef.current) {
        document.getElementById(optionFocusRef.current)?.focus();
        optionFocusRef.current = null;
      } else {
        headingRef.current?.focus();
      }
      previousStep.current = step;
    }
  }, [step]);

  useEffect(() => {
    if (!error) return;
    errorRef.current?.focus();
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  useEffect(() => {
    if (previousMode.current !== mode && step === 1) headingRef.current?.focus();
    previousMode.current = mode;
  }, [mode, step]);

  useEffect(() => {
    if (mode === 'single' && step === 1) headingRef.current?.focus();
  }, [singleStage, mode, step]);

  useEffect(() => {
    if (editingIndex !== null) {
      editTextRef.current?.focus();
    } else if (restoreEditFocusRef.current !== null) {
      editButtonRefs.current[restoreEditFocusRef.current]?.focus();
      restoreEditFocusRef.current = null;
    }
  }, [editingIndex]);

  useEffect(() => {
    let active = true;
    fetchCurriculumBootstrap().then((bootstrap) => {
      if (active) {
        setCatalog(bootstrap.catalog);
        setCatalogError('');
      }
    }).catch((bootstrapError) => {
      console.error('Could not load curriculum bootstrap.', bootstrapError);
      fetchCurriculumCatalog().then((data) => {
        if (active) {
          setCatalog(data);
          setCatalogError('');
        }
      }).catch((catalogError) => {
        console.error('Could not load curriculum classes and subjects.', catalogError);
        if (active) setCatalogError('Could not load classes and subjects. Check your connection and try again.');
      });
    });
    return () => { active = false; };
  }, [catalogAttempt]);

  useEffect(() => {
    if (!mode || !level || !subject) return undefined;
    let active = true;
    const loadTree = async () => {
      const navigation = await fetchNavigationTree({ level, subject });
      if (navigation) return navigation;
      await fetchCurriculumBootstrap().catch(() => undefined);
      return await fetchNavigationTree({ level, subject })
        || await fetchCurriculumTree({ level, subject });
    };
    loadTree().then((data) => {
      if (active) {
        setTree(data);
        setTreeContext({ subject, level });
        setTreeError('');
      }
    }).catch((err) => {
      console.error('Could not load the curriculum tree.', err);
      if (active) setTreeError('Could not load this curriculum. Check your connection and try again.');
    });
    return () => { active = false; };
  }, [mode, level, subject, treeAttempt]);

  useEffect(() => {
    if (!projecting) projectionPreparationRef.current += 1;
  }, [projecting]);

  function editOption(fieldId) {
    optionFocusRef.current = fieldId;
    if (fieldId === 'question-bloom' || fieldId === 'question-difficulty') {
      setAdvancedOptionsOpen(true);
    }
    if (fieldId === 'subjective-part-layout' || fieldId === 'subjective-subquestion-pattern') {
      setFormattingOptionsOpen(true);
    }
    moveTo(2);
  }

  function resetSetup() {
    if (isStreaming) {
      userStoppedRef.current = true;
      streamAbortRef.current?.abort();
    }
    setStreamState('idle');
    setStreamThinkingLabel('');
    setStreamRequestedCount(0);
    setStreamError('');
    setShowGenerationSuccess(false);
    setShowSelectionErrors(false);
    setShowQuantityError(false);
    setSearchParams(new URLSearchParams());
    setStep(1);
    setMode(null);
    setSingleStage('subject');
    setSearch('');
    setPage(1);
    setLevel('');
    setSubject('');
    setDepartment('');
    setScope('all');
    setCoverageMode(null);
    setWholeStrandIds([]);
    setTree(null);
    setTreeError('');
    setStrandId('');
    setSubStrandId('');
    setStandardId('');
    setSelectedIds([]);
    setIndicator(null);
    setQuantity(5);
    setQuantityEdited(false);
    setCustomQuestionRange(false);
    setQuestionFormat('multiple_choice');
    setPartLayout('nested');
    setSubquestionPattern('auto');
    setCustomSubquestionCount('5');
    setAdvancedOptionsOpen(false);
    setFormattingOptionsOpen(false);
    setBloom([...DEFAULT_BLOOM_LEVELS]);
    setDifficulty('core');
    setIndicatorFocus('');
    setIndicatorFocusById({});
    setError('');
    playNavigate();
  }

  function goToSingleStage(stage) {
    const prevIdx = SINGLE_STAGES.indexOf(singleStage);
    const stageIdx = SINGLE_STAGES.indexOf(stage);
    const goingBack = stageIdx < prevIdx || step > 1;
    setStepDirection(goingBack ? -1 : 1);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', stage);
      next.delete('step');
      if (stageIdx <= 0) {
        next.delete('department'); next.delete('level'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stageIdx <= 1) {
        next.delete('level'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stageIdx <= 2) {
        next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stageIdx <= 3) {
        next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stageIdx <= 4) {
        next.delete('standard'); next.delete('indicator');
      } else if (stageIdx <= 5) {
        next.delete('indicator');
      }
      return next;
    });
    setSingleStage(stage);
    setStep(1);
    setError('');
    if (goingBack) playPageBack?.();
    else playStepAdvance?.();
  }

  function jumpToRecentClass(rc) {
    if (!rc) return;
    playSelect();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', 'strand');
      next.set('subject', rc.subject);
      next.set('level', rc.level);
      if (rc.department) next.set('department', rc.department);
      next.delete('step'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      return next;
    });
    setSingleStage('strand');
    setSubject(rc.subject);
    setDepartment(rc.department || '');
    setLevel(rc.level);
    setStep(1);
    setSearch('');
    setStrandId('');
    setSubStrandId('');
    setStandardId('');
    setIndicator(null);
    setSelectedIds([]);
    if (rc.quantity) setQuantity(rc.quantity);
    if (rc.bloom) setBloom(normalizeBloomLevels(rc.bloom));
    if (rc.difficulty) setDifficulty(rc.difficulty);
    setError('');
  }

  function handleResumeRepeat(lb) {
    if (!lb?.indicator) return;
    playSelect();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', 'indicator');
      next.set('subject', lb.subject);
      next.set('level', lb.level);
      if (lb.department) next.set('department', lb.department);
      if (lb.indicator.code) next.set('indicator', lb.indicator.code);
      next.set('step', '2');
      return next;
    });
    setSingleStage('indicator');
    setSubject(lb.subject);
    setDepartment(lb.department || '');
    setLevel(lb.level);
    setIndicator(lb.indicator);
    if (lb.quantity) setQuantity(lb.quantity);
    if (lb.bloom) setBloom(normalizeBloomLevels(lb.bloom));
    if (lb.difficulty) setDifficulty(lb.difficulty);
    setError('');
    setStep(2);
  }

  function handleResumeExplore(lb) {
    if (!lb) return;
    playSelect();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', 'strand');
      next.set('subject', lb.subject);
      next.set('level', lb.level);
      if (lb.department) next.set('department', lb.department);
      next.delete('step'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      return next;
    });
    setSingleStage('strand');
    setSubject(lb.subject);
    setDepartment(lb.department || '');
    setLevel(lb.level);
    setStep(1);
    setSearch('');
    setStrandId('');
    setSubStrandId('');
    setStandardId('');
    setIndicator(null);
    setSelectedIds([]);
    setError('');
  }

  function chooseSingleStage(stage, value) {
    const nextStage = SINGLE_STAGES[SINGLE_STAGES.indexOf(stage) + 1];
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', nextStage);

      if (stage === 'subject') {
        next.set('subject', value);
        next.delete('department'); next.delete('level'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stage === 'department') {
        next.set('department', value);
        next.delete('level'); next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stage === 'class') {
        next.set('level', value);
        next.delete('strand'); next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stage === 'strand') {
        next.set('strand', value);
        next.delete('sub_strand'); next.delete('standard'); next.delete('indicator');
      } else if (stage === 'sub-strand') {
        next.set('sub_strand', value);
        next.delete('standard'); next.delete('indicator');
      } else if (stage === 'content standard') {
        next.set('standard', value);
        next.delete('indicator');
      }
      return next;
    });

    if (stage === 'subject') {
      if (value !== subject) {
        setSubject(value); setDepartment(''); setLevel(''); setTree(null); setTreeError('');
        setStrandId(''); setSubStrandId(''); setStandardId(''); setIndicator(null); setSelectedIds([]);
      }
    } else if (stage === 'department') {
      if (value !== department) {
        setDepartment(value); setLevel(''); setTree(null); setTreeError('');
        setStrandId(''); setSubStrandId(''); setStandardId(''); setIndicator(null); setSelectedIds([]);
      }
    } else if (stage === 'class') {
      if (value !== level) {
        setLevel(value); setTree(null); setTreeError('');
        setStrandId(''); setSubStrandId(''); setStandardId(''); setIndicator(null); setSelectedIds([]);
      }
    } else if (stage === 'strand') {
      if (value !== strandId) {
        setStrandId(value); setSubStrandId(''); setStandardId(''); setIndicator(null);
      }
    } else if (stage === 'sub-strand') {
      if (value !== subStrandId) {
        setSubStrandId(value); setStandardId(''); setIndicator(null);
      }
    } else if (stage === 'content standard') {
      if (value !== standardId) {
        setStandardId(value); setIndicator(null);
      }
    }
    setStepDirection(1);
    setSingleStage(nextStage);
    playStepAdvance?.();
  }

  function handleSelectIndicatorFromSearch(item) {
    playSelect();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', 'indicator');
      next.set('subject', item.subject);
      next.set('level', item.level);
      if (item.code) next.set('indicator', item.code);
      next.set('step', '2');
      return next;
    });
    setSingleStage('indicator');
    setSubject(item.subject);
    setLevel(item.level);
    const indObj = {
      id: item.id,
      code: item.code,
      description: item.description,
      strand: item.strand,
      sub_strand: item.sub_strand,
      standard: item.standard,
      subject: item.subject,
      level: item.level,
    };
    setIndicator(indObj);
    setError('');
    setStep(2);
  }

  function handleToggleIndicatorFromSearch(item) {
    if (!item?.id) return;
    const alreadySelected = selectedIds.some((id) => String(id) === String(item.id));
    if (alreadySelected) {
      setSelectedIds((current) => current.filter((id) => String(id) !== String(item.id)));
      setError('');
      return;
    }
    if (selectedIds.length >= 40) {
      setError('Choose up to 40 indicators for one assessment.');
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (!subject || !level) {
      setError('Choose a subject and class below before adding indicators from search.');
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (item.subject !== subject || item.level !== level) {
      setError(`Multi-topic assessments must use one subject and class. Your current selection is ${subject} · ${level}.`);
      window.requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }

    setError('');
    setSelectedIds((current) => [...new Set([...current, item.id])]);
    playSelect();
  }

  function prepareNextIndicator(nextInd) {
    if (!nextInd) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('view');
      next.set('mode', 'single');
      next.set('stage', 'indicator');
      if (nextInd.subject) next.set('subject', nextInd.subject);
      if (nextInd.level) next.set('level', nextInd.level);
      if (nextInd.code) next.set('indicator', nextInd.code);
      next.set('step', '2');
      return next;
    });
    setProjecting(false);
    playSelect();
    setSingleStage('indicator');
    setIndicator(nextInd);
    setError('');
    setStep(2);
  }

  async function prepareProjectionRetry(nextDifficulty) {
    const requestId = ++projectionPreparationRef.current;
    const batchSubject = batch?.subject || batch?.indicator?.subject;
    const batchLevel = batch?.level || batch?.indicator?.level;
    const isUploadedMaterial = batch?.scope === 'uploaded_material';
    const isSingle = !isUploadedMaterial && batch?.scope !== 'mock' && (batch?.selectedIndicators?.length || 0) <= 1
      && Boolean(batch?.indicator?.code);
    const savedIndicators = isSingle ? [batch.indicator] : batch?.selectedIndicators || [];
    const savedQuantity = Number(batch?.requested_count ?? batch?.quantity ?? batch?.questions?.length);
    if (!batchSubject || !batchLevel || (!isUploadedMaterial && !savedIndicators.length)) {
      throw new Error('This set does not include enough curriculum details to prepare another set.');
    }
    if (!Number.isInteger(savedQuantity) || savedQuantity < 1 || savedQuantity > 40) {
      throw new Error('This set has an invalid question count. Open question options to choose a new count.');
    }
    if (isUploadedMaterial && !uploadedSource?.content?.trim()) {
      throw new Error('Uploaded material text is no longer in memory. Upload the materials again to regenerate.');
    }

    let restoredIndicators = [];
    let restoredIds = [];
    let restoredStrands = [];
    if (!isUploadedMaterial) {
      let retryTree = treeContext?.subject === batchSubject && treeContext?.level === batchLevel ? tree : null;
      if (!retryTree) retryTree = await fetchCurriculumTree({ subject: batchSubject, level: batchLevel });
      if (requestId !== projectionPreparationRef.current) return;
      const available = curriculumIndicatorsInOrder(retryTree, batchSubject, batchLevel);
      restoredIndicators = savedIndicators.map((saved) => available.find((item) => (
        (saved.id != null && String(item.id) === String(saved.id))
        || (saved.code && item.code === saved.code)
      )));
      if (restoredIndicators.some((item) => !item)) {
        throw new Error('Some indicators from this set are no longer available. Choose the topics again to continue.');
      }
      restoredIds = restoredIndicators.map((item) => item.id);
      restoredStrands = (retryTree.strands || [])
        .filter((strand) => indicatorIdsForStrand(strand).some((id) => restoredIds.includes(id)))
        .map((strand) => String(strand.id));
      if (!isSingle && !restoredStrands.length) {
        throw new Error('Could not restore the topics in this set. Choose the topics again to continue.');
      }
      setTree(retryTree);
      setTreeContext({ subject: batchSubject, level: batchLevel });
    }

    const format = isUploadedMaterial
      ? 'multiple_choice'
      : (batch.question_format === 'subjective' ? 'subjective' : 'multiple_choice');
    const partCount = Number(batch.subquestion_count);
    setSubject(batchSubject);
    setLevel(batchLevel);
    setDepartment(batch.department || '');
    setMode(isUploadedMaterial ? 'upload' : (isSingle ? 'single' : 'mock'));
    setSingleStage('indicator');
    setIndicator(isSingle ? restoredIndicators[0] : null);
    setSelectedIds(isSingle || isUploadedMaterial ? [] : restoredIds);
    setWholeStrandIds(isSingle || isUploadedMaterial ? [] : restoredStrands);
    setQuantity(savedQuantity);
    setQuantityEdited(true);
    setCustomQuestionRange(![5, 10, 15].includes(savedQuantity));
    setQuestionFormat(format);
    setPartLayout(batch.part_layout === 'lettered' ? 'lettered' : 'nested');
    setSubquestionPattern(Number.isInteger(partCount) && partCount >= 2 && partCount <= 12
      ? ([2, 3, 4].includes(partCount) ? String(partCount) : 'custom') : 'auto');
    if (partCount >= 2 && partCount <= 12) setCustomSubquestionCount(String(partCount));
    setBloom(normalizeBloomLevels(batch.bloom_levels ?? batch.bloom_level ?? batch.bloom, DEFAULT_BLOOM_LEVELS));
    setDifficulty(nextDifficulty);
    setAdvancedOptionsOpen(format === 'subjective');
    setError('');
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('view');
      next.delete('coverage_step');
      next.delete('strand');
      next.delete('sub_strand');
      next.delete('standard');
      next.set('step', '3');
      next.set('mode', isUploadedMaterial ? 'upload' : (isSingle ? 'single' : 'mock'));
      if (!isUploadedMaterial) {
        next.set('subject', batchSubject);
        next.set('level', batchLevel);
        if (batch.department) next.set('department', batch.department);
        else next.delete('department');
        if (isSingle) {
          next.set('stage', 'indicator');
          next.set('indicator', restoredIndicators[0].code);
        } else {
          next.delete('stage');
          next.delete('indicator');
        }
      }
      if (format === 'subjective') next.set('format', 'subjective');
      else next.delete('format');
      return next;
    });
    setProjecting(false);
    playNavigate?.();

    await generate(
      isUploadedMaterial
        ? {
          scope: 'uploaded_material',
          sourceMaterial: {
            content: uploadedSource.content,
            files: uploadedSource.files || [],
            subject: batchSubject.trim(),
            level: batchLevel.trim(),
            ...(focusNote.trim() ? { focus_note: focusNote.trim() } : {}),
          },
          quantity: savedQuantity,
          difficulty: nextDifficulty,
        }
        : {
          indicators: restoredIndicators,
          indicatorIds: restoredIds,
          isSingle,
          scope: isSingle ? 'indicator' : 'mock',
          quantity: savedQuantity,
          difficulty: nextDifficulty,
        },
    );
  }

  async function refreshHistorySummaries() {
    try {
      setHistorySummaries(await getQuestionHistorySummaries());
    } catch (err) {
      console.warn('Could not refresh question history.', err);
    }
  }

  async function saveBatch(result) {
    try {
      const saved = await saveQuestionHistoryBatch(result);
      setBatch(saved);
      setStorageError('');
      const { session: learnSession, activeViewMode } = useLearnAuthStore.getState();
      if (canSyncLearnArtifact(learnSession, activeViewMode, 'teacher_resource')) {
        upsertLearnArtifact({
          kind: 'teacher_resource',
          externalId: saved.history_id,
          payload: saved,
        }).catch((syncError) => {
          console.warn('Teacher question set could not sync to Learn.', syncError);
        });
      }
      try {
        window.localStorage.setItem(ACTIVE_BATCH_KEY, saved.history_id);
      } catch (err) {
        console.warn('Could not remember the active question set.', err);
        setStorageError('This question set is saved in history, but the browser could not remember it as the last opened set.');
      }
      await refreshHistorySummaries();
      return saved;
    } catch (err) {
      console.error('Could not save questions in the history archive.', err);
      setBatch(result);
      setStorageError('This question set is open for this session, but could not be saved to history. Keep this page open or export it before leaving.');
      return result;
    }
  }

  function buildBatchRecord({
    responseData,
    questions,
    meta,
    append = false,
    priorBatch = null,
    overrideStatus = null,
  }) {
    const requestedTotal = append
      ? (priorBatch?.requested_count ?? priorBatch?.quantity ?? meta.safeQuantity)
      : meta.safeQuantity;
    const priorUncovered = append ? (priorBatch?.coverage?.uncovered_indicators || []) : [];
    const targetInds = meta.recoveryIndicators || meta.selectedIndicators || [];
    const uncovered = responseData
      ? (append
        ? priorUncovered
          .filter((item) => !targetInds.some((t) => String(t.id) === String(item.id)))
          .concat(responseData.coverage?.uncovered_indicators || [])
        : (responseData.coverage?.uncovered_indicators || []))
      : priorUncovered;
    const deliveredCount = questions.length;
    const computedStatus = overrideStatus
      || (uncovered.length || deliveredCount < requestedTotal ? 'partial' : 'complete');
    const warnings = responseData
      ? (append
        ? (uncovered.length
          ? [{ code: 'INDICATOR_UNCOVERED', message: 'Some selected indicators are not represented in these questions.', indicators: uncovered }]
          : [])
        : (responseData.warnings || []))
      : (priorBatch?.warnings || []);
    const generationRun = responseData
      ? {
        generation_id: responseData.generation_id || null,
        created_at: new Date().toISOString(),
        requested_count: responseData.requested_count ?? meta.safeQuantity,
        generated_count: responseData.generated_count ?? deliveredCount,
        delivered_count: responseData.delivered_count ?? deliveredCount,
        generation_status: computedStatus,
        warnings,
      }
      : null;

    return {
      ...(priorBatch || {}),
      ...(responseData || {}),
      questions,
      history_id: append ? priorBatch?.history_id : undefined,
      generation_id: append
        ? (priorBatch?.generation_id || responseData?.generation_id)
        : (responseData?.generation_id || priorBatch?.generation_id),
      generation_runs: append
        ? [...(priorBatch?.generation_runs || []), ...(generationRun ? [generationRun] : [])]
        : (generationRun ? [generationRun] : []),
      requested_count: requestedTotal,
      generated_count: append
        ? (priorBatch?.generated_count || priorBatch?.questions?.length || 0)
          + (responseData?.generated_count ?? Math.max(0, deliveredCount - (priorBatch?.questions?.length || 0)))
        : (responseData?.generated_count ?? deliveredCount),
      delivered_count: deliveredCount,
      omitted_count: append
        ? (priorBatch?.omitted_count || 0) + (responseData?.omitted_count || 0)
        : (responseData?.omitted_count || 0),
      coverage: { uncovered_indicators: uncovered },
      warnings,
      generation_status: computedStatus,
      indicator: meta.indicatorTarget,
      scope: meta.scope,
      question_format: meta.requestFormat,
      ...(meta.requestFormat === 'subjective' ? {
        part_layout: meta.requestPartLayout,
        subquestion_count: meta.requestSubquestionCount,
        exam_metadata: responseData?.exam_metadata || priorBatch?.exam_metadata,
      } : {}),
      selectedIndicators: meta.selectedIndicators,
      subject: meta.requestSubject,
      level: meta.requestLevel,
      language_dialect: responseData?.language_dialect || meta.requestDialect || '',
      ...(meta.requestReadingLevel || responseData?.reading_level
        ? { reading_level: responseData?.reading_level || meta.requestReadingLevel }
        : {}),
      ...(meta.requestFocusNote || responseData?.focus_note
        ? { focus_note: responseData?.focus_note || meta.requestFocusNote }
        : {}),
      ...(Object.keys(meta.requestIndicatorFocusNotes || {}).length
        || Object.keys(responseData?.indicator_focus_notes || {}).length
        ? { indicator_focus_notes: responseData?.indicator_focus_notes || meta.requestIndicatorFocusNotes }
        : {}),
      language_review_required: Boolean(
        responseData?.language_review_required || isGhanaianLanguageSubject(meta.requestSubject),
      ),
      quantity: requestedTotal,
      bloom_level: meta.requestBloom,
      bloom_levels: meta.requestBloomLevels,
      difficulty_level: meta.requestDifficulty,
      timestamp: new Date().toISOString(),
    };
  }

  function recordBatchSideEffects(meta, responseData) {
    const {
      requestSubject: eventSubject,
      requestLevel: eventLevel,
      indicatorTarget,
      safeQuantity,
      requestBloom,
      requestBloomLevels,
      requestDifficulty,
      requestFormat,
      requestPartLayout,
      requestSubquestionCount,
      scope: eventScope,
      isRegeneration,
    } = meta;
    recordClassContext({
      subject: eventSubject,
      level: eventLevel,
      department,
      quantity: safeQuantity,
      bloom: requestBloomLevels,
      difficulty: requestDifficulty,
    });
    setRecentClasses(getRecentClasses());
    recordLastBatch({
      subject: eventSubject,
      level: eventLevel,
      department,
      indicator: indicatorTarget,
      quantity: safeQuantity,
      bloom: requestBloomLevels,
      difficulty: requestDifficulty,
      timestamp: new Date().toISOString(),
    });
    setLastBatch(getLastBatch());
    if (responseData?.generation_id) {
      recordQuestionEvent(
        responseData.generation_id,
        isRegeneration ? 'regenerated_batch' : 'generated_batch',
        {
          quantity: safeQuantity,
          question_format: requestFormat,
          ...(requestFormat === 'subjective' ? {
            part_layout: requestPartLayout,
            subquestion_count: requestSubquestionCount,
          } : {}),
          bloom_level: requestBloom,
          bloom_levels: requestBloomLevels,
          difficulty_level: requestDifficulty,
          scope: eventScope,
        },
      );
    }
  }

  async function runNonStreamingFallback({ payload, meta, append, priorBatch, visitorId, requestStartedAt }) {
    setStreamState('thinking');
    setStreamThinkingLabel('Generating your questions…');
    const data = await request(`${API}/generate/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const clientRequestDurationMs = Math.round(window.performance.now() - requestStartedAt);
    const mergedQuestions = append ? [...(priorBatch?.questions || []), ...data.questions] : data.questions;
    const record = buildBatchRecord({
      responseData: data,
      questions: mergedQuestions,
      meta,
      append,
      priorBatch,
    });
    const clientSaveStartedAt = window.performance.now();
    await saveBatch(record);
    const clientSaveDurationMs = Math.round(window.performance.now() - clientSaveStartedAt);
    if (data.generation_id) {
      recordQuestionTiming(data.generation_id, visitorId, {
        client_request_duration_ms: clientRequestDurationMs,
        client_save_duration_ms: clientSaveDurationMs,
      });
    }
    recordBatchSideEffects(meta, data);
    streamedQuestionsRef.current = mergedQuestions;
    setStreamState('complete');
    setStreamThinkingLabel('');
    setHasStreamed(true);
    playSuccess();
  }

  function stopStreaming() {
    if (!isStreaming && !loading) return;
    userStoppedRef.current = true;
    streamAbortRef.current?.abort();
  }

  async function generate(recovery = null) {
    if (generationInFlightRef.current || (!target && !recovery) || (!recovery && (!selectionValid || !generationOptionsValid))) return;
    const recoveryIndicators = recovery?.indicators?.length
      ? recovery.indicators
      : (recovery?.indicatorIds
        ? [...allIndicators, ...(batch?.selectedIndicators || [])]
          .filter((item, index, items) => items.findIndex((candidate) => String(candidate.id) === String(item.id)) === index)
          .filter((item) => recovery.indicatorIds.map(String).includes(String(item.id)))
        : null);
    const requestedQuantity = recovery?.quantity || Number(quantity);
    const requestFormat = recovery ? (batch?.question_format || questionFormat) : questionFormat;
    const requestBloomLevels = normalizeBloomLevels(
      recovery ? (batch?.bloom_levels ?? batch?.bloom_level ?? bloom) : bloom,
      [4],
    );
    const requestBloom = requestBloomLevels[0];
    const requestDifficulty = recovery ? (recovery.difficulty || batch?.difficulty_level || difficulty) : difficulty;
    const requestPartLayout = recovery ? (batch?.part_layout || partLayout) : partLayout;
    const requestSubquestionCount = recovery ? (batch?.subquestion_count ?? resolvedSubquestionCount) : resolvedSubquestionCount;
    const requestSubject = recovery ? (batch?.subject || subject) : subject;
    const requestLevel = recovery ? (batch?.level || level) : level;
    const requestDialect = isGhanaianLanguageSubject(requestSubject)
      ? (recovery ? (batch?.language_dialect || languageDialect) : languageDialect)
      : '';
    const requestReadingLevel = isReadingLevelEligible(requestLevel)
      ? (recovery
        ? (batch?.reading_level || readingLevel || defaultReadingLevelForClass(requestLevel))
        : (readingLevel || defaultReadingLevelForClass(requestLevel)))
      : '';
    if (recovery && !recovery.sourceMaterial && (!recoveryIndicators?.length || !requestedQuantity)) return;
    const safeQuantity = Math.min(Math.max(1, requestedQuantity || 1), 40);
    const visitorId = getPublicQuestionVisitorId();
    const isRegeneration = Boolean(batch && batch.questions?.length);
    const isUploadRequest = Boolean(recovery?.sourceMaterial) || (!recoveryIndicators && mode === 'upload');
    const targetIndicatorList = recoveryIndicators
      || (mode === 'single' && indicator ? [indicator] : selectedIndicators);
    const targetIdSet = new Set(targetIndicatorList.map((item) => String(item.id)));
    const requestFocusNote = isUploadRequest
      ? ''
      : String(recovery ? (recovery.focusNote ?? batch?.focus_note ?? indicatorFocus) : indicatorFocus).trim();
    const rawIndicatorFocusMap = isUploadRequest
      ? {}
      : (recovery ? (recovery.indicatorFocusNotes ?? batch?.indicator_focus_notes ?? indicatorFocusById) : indicatorFocusById) || {};
    const requestIndicatorFocusNotes = Object.fromEntries(
      Object.entries(rawIndicatorFocusMap)
        .filter(([key, val]) => targetIdSet.has(String(key)) && String(val || '').trim())
        .map(([key, val]) => [String(key), String(val).trim()]),
    );
    const isAppend = Boolean(recovery?.append);
    const priorBatch = isAppend ? batch : null;
    const effectiveTotalRequested = isAppend
      ? (priorBatch?.requested_count ?? priorBatch?.quantity ?? safeQuantity)
      : safeQuantity;
    const indicatorTarget = recovery
      ? (recovery.isSingle ? recoveryIndicators?.[0] : (batch?.indicator || target))
      : target;
    const requestScope = recovery
      ? (recovery.scope || batch?.scope || 'mock')
      : mode === 'single' ? 'indicator' : mode === 'upload' ? 'uploaded_material' : 'mock';
    const requestSelectedIndicators = recovery
      ? (recovery.isSingle ? [] : (recoveryIndicators || batch?.selectedIndicators || selectedIndicators))
      : selectedIndicators;

    const payload = {
      ...(recovery?.sourceMaterial
        ? { source_material: recovery.sourceMaterial }
        : recoveryIndicators
          ? (recovery?.isSingle
            ? { indicator: recoveryIndicators[0].id }
            : { indicators: recoveryIndicators.map((item) => item.id) })
          : mode === 'upload'
            ? {
              source_material: {
                content: uploadedSource.content,
                files: uploadedSource.files || [],
                subject: subject.trim(),
                level: level.trim(),
                ...(focusNote.trim() ? { focus_note: focusNote.trim() } : {}),
              },
            }
            : mode === 'single'
              ? { indicator: indicator.id }
              : { indicators: selectedIndicators.map((item) => item.id) }),
      quantity: safeQuantity,
      bloom_level: requestBloom,
      bloom_levels: requestBloomLevels,
      difficulty_level: requestDifficulty,
      question_format: (recovery?.scope === 'uploaded_material' || mode === 'upload') ? 'multiple_choice' : requestFormat,
      ...(isGhanaianLanguageSubject(requestSubject) && requestDialect
        ? { language_dialect: requestDialect }
        : {}),
      ...(requestReadingLevel ? { reading_level: requestReadingLevel } : {}),
      ...(requestFocusNote ? { focus_note: requestFocusNote } : {}),
      ...(Object.keys(requestIndicatorFocusNotes).length
        ? { indicator_focus_notes: requestIndicatorFocusNotes }
        : {}),
      ...((recovery?.scope !== 'uploaded_material' && mode !== 'upload') && requestFormat === 'multiple_choice'
        ? {
          visual_mode: visualMode,
          learner_visuals: visualMode !== 'none',
        }
        : {}),
      ...(requestFormat === 'subjective' ? {
        part_layout: requestPartLayout,
        ...(requestSubquestionCount ? { subquestion_count: requestSubquestionCount } : {}),
      } : {}),
      visitor_id: visitorId,
      is_regeneration: isRegeneration,
      ...(recovery?.continueContext ? { continue_context: recovery.continueContext } : {}),
    };

    const meta = {
      safeQuantity: effectiveTotalRequested,
      requestFormat,
      requestBloom,
      requestBloomLevels,
      requestDifficulty,
      requestPartLayout,
      requestSubquestionCount,
      requestSubject,
      requestLevel,
      requestDialect,
      requestReadingLevel,
      requestFocusNote,
      requestIndicatorFocusNotes,
      recoveryIndicators,
      selectedIndicators: requestSelectedIndicators,
      indicatorTarget,
      scope: requestScope,
      isRegeneration,
    };

    // Remember payload & metadata for Stop -> Continue remaining / Retry
    const basePayload = { ...payload };
    delete basePayload.continue_context;
    lastStreamPayloadRef.current = basePayload;
    lastStreamMetaRef.current = meta;

    const initialQuestions = isAppend ? [...(priorBatch?.questions || [])] : [];
    streamedQuestionsRef.current = initialQuestions;
    userStoppedRef.current = false;

    const abortController = new AbortController();
    streamAbortRef.current = abortController;

    generationInFlightRef.current = true;
    playGenerate();
    setGenerationPhase('generating');
    setGenerationQuantity(effectiveTotalRequested);
    setGenerationStartedAt(Date.now());
    setLoading(true);
    setShowGenerationSuccess(false);
    setError('');
    setStreamError('');
    setEditingIndex(null);
    setDraft(null);
    setStreamRequestedCount(effectiveTotalRequested);
    setStreamState('thinking');
    setStreamThinkingLabel(
      recovery?.continueContext
        ? 'Resuming remaining questions…'
        : 'Preparing curriculum-aligned questions…',
    );
    setHasStreamed(true);
    resetFollow({ scroll: true });

    // Immediately show live Step 4 placeholder batch (without writing to IndexedDB yet)
    // so useQuestionGeneratorNav keeps step === 4 even when no prior batch exists.
    const livePlaceholder = buildBatchRecord({
      responseData: null,
      questions: initialQuestions,
      meta,
      append: isAppend,
      priorBatch,
      overrideStatus: 'streaming',
    });
    setBatch(livePlaceholder);
    moveTo(4);

    const requestStartedAt = window.performance.now();
    const streamingEnabled = isQuestionStreamingEnabled();

    try {
      if (!streamingEnabled) {
        await runNonStreamingFallback({
          payload: basePayload,
          meta,
          append: isAppend,
          priorBatch,
          visitorId,
          requestStartedAt,
        });
        return;
      }

      const completePayload = await streamPublicQuestions(payload, {
        signal: abortController.signal,
        onEvent: ({ event, data }) => {
          if (userStoppedRef.current) return;
          if (event === 'thinking') {
            if (data?.label) {
              setStreamThinkingLabel(data.label);
            }
            setStreamState((prev) => (prev === 'streaming' ? prev : 'thinking'));
          } else if (event === 'question' && data?.question) {
            const nextQuestions = [...streamedQuestionsRef.current, data.question];
            streamedQuestionsRef.current = nextQuestions;
            setStreamState('streaming');
            setStreamThinkingLabel('');
            setBatch((current) => ({
              ...(current || livePlaceholder),
              questions: nextQuestions,
              delivered_count: nextQuestions.length,
              requested_count: effectiveTotalRequested,
              quantity: effectiveTotalRequested,
            }));
          }
        },
      });

      const clientRequestDurationMs = Math.round(window.performance.now() - requestStartedAt);
      const finalQuestions = [...streamedQuestionsRef.current];
      const finalRecord = buildBatchRecord({
        responseData: completePayload,
        questions: finalQuestions,
        meta,
        append: isAppend,
        priorBatch,
      });

      const clientSaveStartedAt = window.performance.now();
      if (finalQuestions.length > 0) {
        await saveBatch(finalRecord);
      } else {
        setBatch(finalRecord);
      }
      const clientSaveDurationMs = Math.round(window.performance.now() - clientSaveStartedAt);

      if (completePayload?.generation_id) {
        recordQuestionTiming(completePayload.generation_id, visitorId, {
          client_request_duration_ms: clientRequestDurationMs,
          client_save_duration_ms: clientSaveDurationMs,
        });
      }
      recordBatchSideEffects(meta, completePayload);
      setStreamState('complete');
      setStreamThinkingLabel('');
      playSuccess();
    } catch (err) {
      const arrivedTotal = streamedQuestionsRef.current.length;
      const isUserAbort = userStoppedRef.current || err?.name === 'AbortError';

      if (isUserAbort) {
        setStreamThinkingLabel('');
        setStreamState('stopped');
        if (arrivedTotal > 0) {
          const partialRecord = buildBatchRecord({
            responseData: null,
            questions: [...streamedQuestionsRef.current],
            meta,
            append: isAppend,
            priorBatch,
            overrideStatus: 'partial',
          });
          await saveBatch(partialRecord);
        }
        playClick?.();
        return;
      }

      const sawFirstQuestion = Boolean(err?.sawFirstContent) || arrivedTotal > initialQuestions.length;
      const isRateLimit = err?.status === 429 || err?.code === 'rate_limited';

      // Transparent non-streaming fallback when streaming fails BEFORE any question arrived
      // (excluding user AbortError and HTTP 429 rate limits).
      if (!sawFirstQuestion && !isRateLimit) {
        try {
          await runNonStreamingFallback({
            payload: basePayload,
            meta,
            append: isAppend,
            priorBatch,
            visitorId,
            requestStartedAt,
          });
          return;
        } catch (fallbackErr) {
          console.error('Fallback generation failed.', fallbackErr);
          const reference = fallbackErr.generationId ? ` Reference: ${fallbackErr.generationId}.` : '';
          setStreamThinkingLabel('');
          setStreamState('error');
          setStreamError((fallbackErr.message || 'Could not generate questions. Check your connection and try again.') + reference);
          playError();
          return;
        }
      }

      console.error('Question stream interrupted.', err);
      setStreamThinkingLabel('');
      setStreamState(arrivedTotal > 0 ? 'stopped' : 'error');
      const retryNote = isRateLimit && err.retryAfterSeconds
        ? ` Please wait ${Math.ceil(err.retryAfterSeconds)} seconds before retrying.`
        : '';
      const reference = err.generationId ? ` Reference: ${err.generationId}.` : '';
      setStreamError(
        (err.message || 'Connection interrupted while generating questions.') + retryNote + reference,
      );
      if (arrivedTotal > 0) {
        const partialRecord = buildBatchRecord({
          responseData: null,
          questions: [...streamedQuestionsRef.current],
          meta,
          append: isAppend,
          priorBatch,
          overrideStatus: 'partial',
        });
        await saveBatch(partialRecord);
      }
      playError();
    } finally {
      setLoading(false);
      generationInFlightRef.current = false;
      streamAbortRef.current = null;
      userStoppedRef.current = false;
    }
  }

  function continueRemainingStream() {
    if (generationInFlightRef.current) return;
    const savedPayload = lastStreamPayloadRef.current;
    const savedMeta = lastStreamMetaRef.current;
    const currentQuestions = batch?.questions || streamedQuestionsRef.current || [];
    const requested = streamRequestedCount || batch?.requested_count || batch?.quantity || Number(quantity);
    const remaining = Math.max(0, Number(requested) - currentQuestions.length);
    if (!remaining) return;

    if (savedPayload && savedMeta) {
      const isSubjective = (savedMeta.requestFormat || batch?.question_format) === 'subjective';
      const continueContext = buildContinueContext(currentQuestions, isSubjective);
      const recoveryIndicators = savedMeta.recoveryIndicators || savedMeta.selectedIndicators;
      generate({
        indicators: recoveryIndicators?.length ? recoveryIndicators : undefined,
        isSingle: savedMeta.scope === 'indicator',
        scope: savedMeta.scope,
        sourceMaterial: savedPayload.source_material,
        quantity: remaining,
        difficulty: savedMeta.requestDifficulty,
        focusNote: savedMeta.requestFocusNote,
        indicatorFocusNotes: savedMeta.requestIndicatorFocusNotes,
        append: true,
        continueContext,
      });
      return;
    }

    generateRemainingQuestions();
  }

  function retryGenerationStream() {
    if (generationInFlightRef.current) return;
    const savedPayload = lastStreamPayloadRef.current;
    const savedMeta = lastStreamMetaRef.current;
    if (savedPayload && savedMeta) {
      const recoveryIndicators = savedMeta.recoveryIndicators || savedMeta.selectedIndicators;
      generate({
        indicators: recoveryIndicators?.length ? recoveryIndicators : undefined,
        isSingle: savedMeta.scope === 'indicator',
        scope: savedMeta.scope,
        sourceMaterial: savedPayload.source_material,
        quantity: savedMeta.safeQuantity || Number(quantity),
        difficulty: savedMeta.requestDifficulty,
        focusNote: savedMeta.requestFocusNote,
        indicatorFocusNotes: savedMeta.requestIndicatorFocusNotes,
      });
      return;
    }
    generate();
  }

  function generateMissingQuestions() {
    const missingIds = (batch?.coverage?.uncovered_indicators || []).map((item) => item.id);
    if (!missingIds.length) return;
    generate({ indicatorIds: missingIds, quantity: missingIds.length, append: true });
  }

  function generateRemainingQuestions() {
    const requested = batch?.requested_count ?? batch?.quantity ?? quantity;
    const remaining = Math.max(0, Number(requested) - (batch?.questions?.length || 0));
    if (!remaining) return;
    const selectedForBatch = batch?.selectedIndicators?.length ? batch.selectedIndicators : selectedIndicators;
    const selectedIds = selectedForBatch.slice(0, Math.min(remaining, selectedForBatch.length)).map((item) => item.id);
    if (!selectedIds.length) return;
    generate({ indicatorIds: selectedIds, quantity: remaining, append: true });
  }

  function requestGeneration() {
    generate();
  }

  function closeGenerationSuccess() {
    setShowGenerationSuccess(false);
  }

  function reviewGeneratedQuestions() {
    closeGenerationSuccess();
    window.requestAnimationFrame(() => headingRef.current?.focus());
  }

  function answerGeneratedQuestions() {
    closeGenerationSuccess();
    handleOpenProjection();
  }

  function generateRemainingFromSuccess() {
    closeGenerationSuccess();
    generateRemainingQuestions();
  }

  function focusSelectionSummary() {
    window.requestAnimationFrame(() => {
      const summary = document.querySelector('.public-questions-footer-summary');
      const focusTarget = summary?.getClientRects().length ? summary : headingRef.current;
      focusTarget?.focus();
      focusTarget?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  async function exportQuestions() {
    setExporting(true);
    setExportError('');
    try {
      const { downloadQuestionDocument } = await import('./questionWordExport');
      await downloadQuestionDocument(batch);
      if (batch?.generation_id) {
        recordQuestionEvent(batch.generation_id, 'exported_word_doc');
      }
      playSuccess();
    } catch (err) {
      console.error('Could not download Word document.', err);
      setExportError('Could not download the document. Please try again.');
      playError();
    } finally {
      setExporting(false);
    }
  }

  const workflowViewKey = showHistory
    ? 'history'
    : step === 1
      ? (!mode ? 'landing' : mode === 'single' ? `single:${singleStage}` : mode)
      : `step:${step}`;

  const moveWithDirection = useCallback((nextStep, options) => {
    const dir = nextStep < step ? -1 : 1;
    setStepDirection(dir);
    if (dir < 0) playPageBack?.();
    else if (nextStep > step) playStepAdvance?.();
    moveTo(nextStep, options);
  }, [step, moveTo, playPageBack, playStepAdvance]);

  const switchModeWithDirection = useCallback((nextMode, options) => {
    setStepDirection(nextMode ? 1 : -1);
    if (nextMode) playStepAdvance?.();
    else playPageBack?.();
    switchMode(nextMode, options);
  }, [switchMode, playStepAdvance, playPageBack]);

  return (
    <section className="public-questions" aria-labelledby="questions-title">
      {isOrientationMode && (
        <OrientationNextTaskBar
          stepId={orientationStepId}
          artifactRef={batch?.generation_id ? String(batch.generation_id) : ''}
          isGenerating={loading}
          isReady={Boolean(batch?.questions?.length) && !loading && step === 4}
        />
      )}
      <div className="public-questions-panel">
        {isOrientationMode && !batch && !error && !showHistory && step !== 4 && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex items-center gap-3 rounded-[var(--radius-xl)] border border-[var(--learn-border,rgba(148,178,214,0.2))] bg-surface p-4 text-sm font-medium text-fg-primary shadow-surface"
          >
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
            <span>
              Preparing {Number(quantity) || 5} {level || 'Basic 5'} {subject || 'Science'} diagram questions…
            </span>
          </div>
        )}
        {!showHistory && <QuestionProgressNav
          mode={mode}
          step={step}
          questionFormat={questionFormat}
          visiblePath={visiblePath}
          goToSingleStage={goToSingleStage}
        />}

        <AnimatePresence mode="wait" initial={false} custom={stepDirection}>
          <motion.div
            key={workflowViewKey}
            custom={stepDirection}
            variants={stepSlideVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
        {showHistory && (
          <QuestionHistory
            summaries={historySummaries}
            loading={historyLoading}
            onBack={closeQuestionHistory}
            onOpen={openHistoryBatch}
            onReuse={reuseHistoryBatch}
            onDelete={removeHistoryBatch}
            onClear={() => removeAllHistory(true)}
            onRename={renameHistoryBatch}
          />
        )}

        {!showHistory && step === 1 && !mode && (
          <QuestionGeneratorLanding
            questionFormat={questionFormat}
            headingRef={headingRef}
            lastBatch={lastBatch}
            batch={batch}
            recentClasses={recentClasses}
            handleResumeRepeat={handleResumeRepeat}
            handleResumeExplore={handleResumeExplore}
            jumpToRecentClass={jumpToRecentClass}
            switchMode={switchModeWithDirection}
            advanceSingleStage={advanceSingleStage}
            setScope={setScope}
            setSearch={setSearch}
            setPage={setPage}
            playNavigate={playNavigate}
            moveTo={moveWithDirection}
            historyCount={historySummaries.length}
            onOpenHistory={openQuestionHistory}
          />
        )}

        {!showHistory && step === 1 && mode === 'single' && (
          <div className="public-questions-assessment-search">
          
            <CurriculumSearchEngine
              mode="single"
              onSelectIndicator={handleSelectIndicatorFromSearch}
              showResultsOnQuery
              compact
              accented
              placeholder="Search by topic (e.g. Basic 5 ecosystem) or code..."
            />
          </div>
        )}

        {!showHistory && step === 1 && mode === 'mock' && !searchParams.get('coverage_step') && (
          <div className="public-questions-assessment-search">
            <CurriculumSearchEngine
              mode="mock"
              selectedIds={selectedIds}
              onToggleIndicator={handleToggleIndicatorFromSearch}
              showResultsOnQuery
              compact
              accented
              placeholder="Search indicators after choosing the subject and class below..."
            />
          </div>
        )}

        {!showHistory && step === 1 && mode === 'single' && (
          <SingleIndicatorDrilldown
            headingRef={headingRef}
            singleStage={singleStage}
            singleStageIndex={singleStageIndex}
            catalog={catalog}
            catalogError={catalogError}
            setCatalogAttempt={setCatalogAttempt}
            tree={tree}
            treeError={treeError}
            setTreeError={setTreeError}
            setTree={setTree}
            setTreeAttempt={setTreeAttempt}
            filteredChoices={filteredChoices}
            subjectGroups={subjectGroups}
            chooseSingleStage={chooseSingleStage}
            standard={standard}
            indicator={indicator}
            setIndicator={setIndicator}
            allIndicators={allIndicators}
            setSearchParams={setSearchParams}
            playSelect={playSelect}
          />
        )}

        {!showHistory && step === 1 && mode === 'mock' && (
          <MockCurriculumPicker
            headingRef={headingRef}
            questionFormat={questionFormat}
            switchMode={switchMode}
            catalog={catalog}
            catalogError={catalogError}
            setCatalogAttempt={setCatalogAttempt}
            subject={subject}
            setSubject={setSubject}
            level={level}
            setLevel={setLevel}
            subjects={subjects}
            levels={levels}
            indicator={indicator}
            selectedIds={selectedIds}
            setSelectedIds={setSelectedIds}
            setCoverageMode={setCoverageMode}
            setWholeStrandIds={setWholeStrandIds}
            setIndicator={setIndicator}
            setTree={setTree}
            setTreeError={setTreeError}
            setStrandId={setStrandId}
            setSubStrandId={setSubStrandId}
            setStandardId={setStandardId}
            setPage={setPage}
            setSearchParams={setSearchParams}
            tree={tree}
            treeError={treeError}
            setTreeAttempt={setTreeAttempt}
            coverageMode={coverageMode}
            coverageStep={searchParams.get('coverage_step') || ''}
            wholeStrands={wholeStrands}
            selectedIndicators={selectedIndicators}
            selectionValidationAttempt={selectionValidationAttempt}
            showRequiredErrors={showSelectionErrors}
            resetSelectionValidation={() => setShowSelectionErrors(false)}
            onBulkSelectionConfirmed={focusSelectionSummary}
            scope={scope}
            setScope={setScope}
            strandId={strandId}
            strand={strand}
            subStrandId={subStrandId}
            subStrand={subStrand}
            standardId={standardId}
            search={search}
            setSearch={setSearch}
            unselectedVisibleCount={unselectedVisibleCount}
            availableIndicators={availableIndicators}
            visibleIndicators={visibleIndicators}
            page={page}
            playSelect={playSelect}
            playClick={playClick}
            playNavigate={playNavigate}
            onResetSetup={resetSetup}
          />
        )}

        {!showHistory && step === 1 && mode === 'upload' && (
          <MaterialUploadStep
            headingRef={headingRef}
            subjects={subjects}
            subject={subject}
            setSubject={setSubject}
            level={level}
            setLevel={setLevel}
            uploadedSource={uploadedSource}
            setUploadedSource={setUploadedSource}
            focusNote={focusNote}
            setFocusNote={setFocusNote}
            showRequiredErrors={showSelectionErrors}
            playSelect={playSelect}
            playSuccess={playSuccess}
            playError={playError}
          />
        )}

        {!showHistory && step === 2 && (
          <QuestionOptionsStep
            headingRef={headingRef}
            target={target}
            mode={mode}
            questionFormat={questionFormat}
            setQuestionFormat={changeQuestionFormat}
            subjectiveAllowed={subjectiveAllowed}
            partLayout={partLayout}
            setPartLayout={setPartLayout}
            subjectiveQuestionSuggestions={subjectiveQuestionSuggestions}
            customQuestionRange={customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))}
            setCustomQuestionRange={setCustomQuestionRange}
            subquestionPattern={subquestionPattern}
            setSubquestionPattern={setSubquestionPattern}
            customSubquestionCount={customSubquestionCount}
            setCustomSubquestionCount={setCustomSubquestionCount}
            resolvedSubquestionCount={resolvedSubquestionCount}
            subquestionPatternValid={subquestionPatternValid}
            advancedOptionsOpen={advancedOptionsOpen}
            setAdvancedOptionsOpen={setAdvancedOptionsOpen}
            formattingOptionsOpen={formattingOptionsOpen}
            setFormattingOptionsOpen={setFormattingOptionsOpen}
            selectedIndicators={selectedIndicators}
            quantity={quantity}
            setQuantity={setQuantity}
            setQuantityEdited={setQuantityEdited}
            quantityInRange={quantityInRange}
            quantityValid={quantityValid}
            showQuantityError={showQuantityError}
            quantityValidationAttempt={quantityValidationAttempt}
            suggestedQuantity={suggestedQuantity}
            defaultQuestionQuantity={defaultQuestionQuantity}
            bloom={bloom}
            setBloom={setBloom}
            bloomValid={bloomValid}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            visualMode={visualMode}
            setVisualMode={setVisualMode}
            level={level}
            readingLevel={readingLevel}
            setReadingLevel={setReadingLevel}
            subject={subject}
            languageDialect={languageDialect}
            setLanguageDialect={setLanguageDialect}
            indicatorFocus={indicatorFocus}
            setIndicatorFocus={setIndicatorFocus}
            indicatorFocusById={indicatorFocusById}
            setIndicatorFocusById={setIndicatorFocusById}
            playSelect={playSelect}
            onChangeTopic={() => moveTo(1)}
            onResetOptions={() => {
              setQuantity(defaultQuestionQuantity);
              setQuantityEdited(false);
              setCustomQuestionRange(false);
              changeQuestionFormat('multiple_choice');
              setBloom([...DEFAULT_BLOOM_LEVELS]);
              setDifficulty('core');
              setVisualMode('auto');
              setReadingLevel(defaultReadingLevelForClass(level));
              setIndicatorFocus('');
              setIndicatorFocusById({});
              setShowQuantityError(false);
              playNavigate();
            }}
          />
        )}

        {!showHistory && step === 3 && (
          <PreGenerationReviewStep
            headingRef={headingRef}
            target={target}
            mode={mode}
            subject={subject}
            level={level}
            selectedIndicators={selectedIndicators}
            selectedCoverage={selectedCoverage}
            quantity={quantity}
            questionFormat={questionFormat}
            setQuestionFormat={changeQuestionFormat}
            subjectiveAllowed={subjectiveAllowed}
            partLayout={partLayout}
            subquestionPattern={subquestionPattern}
            resolvedSubquestionCount={resolvedSubquestionCount}
            estimatedDurationMinutes={estimatedDurationMinutes}
            bloom={bloom}
            setBloom={setBloom}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            visualMode={visualMode}
            readingLevel={readingLevel}
            languageDialect={languageDialect}
            indicatorFocus={indicatorFocus}
            indicatorFocusById={indicatorFocusById}
            quantityValid={quantityValid}
            subquestionPatternValid={subquestionPatternValid}
            generationOptionsValid={generationOptionsValid}
            moveTo={moveTo}
            editOption={editOption}
            playSelect={playSelect}
          />
        )}

          </motion.div>
        </AnimatePresence>

        {error && (
          <div ref={errorRef} className="public-questions-notice public-questions-notice--error" role="alert" tabIndex={-1}>
            <AlertCircle size={19} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {storageError && (
          <div className="public-questions-notice public-questions-notice--error" role="alert">
            <AlertCircle size={19} aria-hidden="true" />
            {storageError}
          </div>
        )}

        {!showHistory && <QuestionActionBar
          step={step}
          mode={mode}
          singleStage={singleStage}
          singleStageIndex={singleStageIndex}
          selectionValid={selectionValid}
          quantityValid={generationOptionsValid}
          selectedIndicators={selectedIndicators}
          quantity={quantity}
          questionFormat={questionFormat}
          bloom={bloom}
          difficulty={difficulty}
          visualMode={visualMode}
          subject={subject}
          level={level}
          wholeStrands={wholeStrands}
          loading={loading}
          switchMode={switchModeWithDirection}
          goToSingleStage={goToSingleStage}
          moveTo={moveWithDirection}
          requestStepValidation={requestStepValidation}
          resetSetup={resetSetup}
          generate={requestGeneration}
          playNavigate={playNavigate}
        />}

        {!showHistory && step === 4 && batch && (
          <QuestionReviewStep
            headingRef={headingRef}
            batch={batch}
            editingIndex={editingIndex}
            setEditingIndex={setEditingIndex}
            draft={draft}
            setDraft={setDraft}
            editTextRef={editTextRef}
            editButtonRefs={editButtonRefs}
            restoreEditFocusRef={restoreEditFocusRef}
            exportQuestions={exportQuestions}
            exporting={exporting}
            exportError={exportError}
            handleOpenProjection={handleOpenProjection}
            saveBatch={saveBatch}
            nextIndicator={nextIndicator}
            prepareNextIndicator={prepareNextIndicator}
            moveTo={moveTo}
            playClick={playClick}
            playSuccess={playSuccess}
            onGenerateMissing={generateMissingQuestions}
            onGenerateRemainder={generateRemainingQuestions}
            generatingMissing={loading}
            onOpenHistory={openQuestionHistory}
            onReturnToGenerator={resetSetup}
            streamState={streamState}
            streamThinkingLabel={streamThinkingLabel}
            streamRequestedCount={streamRequestedCount || batch?.requested_count || batch?.quantity || 0}
            streamError={streamError}
            hasStreamed={hasStreamed}
            frontierRef={frontierRef}
            onStopStreaming={stopStreaming}
            onContinueStreaming={continueRemainingStream}
            onRetryStreaming={retryGenerationStream}
          />
        )}

        <JumpToLatestButton
          visible={isStreaming && showJumpButton}
          onClick={jumpToLatest}
        />

        {!showHistory && projecting && (
          <QuestionProjection
            batch={batch}
            nextIndicator={nextIndicator}
            onClose={handleCloseProjection}
            onNextIndicator={prepareNextIndicator}
            onRetryDifficulty={prepareProjectionRetry}
            playNavigate={playNavigate}
            playClick={playClick}
          />
        )}
      </div>

      {!showHistory && ((step === 1 && !mode) || (step === 4 && Boolean(batch) && !storageError)) && (
        <footer className="public-questions-footer">
          <span>Generated questions are saved only in this browser.</span>
          {step === 1 && !mode && batch && (
            <button type="button" className="public-questions-saved" onClick={() => moveTo(4)}>
              View last saved set
            </button>
          )}
        </footer>
      )}

      <GenerationDialog
        dialogRef={generationDialogRef}
        quantity={generationQuantity}
        loading={loading}
        phase={generationPhase}
        startedAt={generationStartedAt}
      />
      <GenerationSuccessModal
        open={showGenerationSuccess}
        batch={batch}
        exporting={exporting}
        exportError={exportError}
        onClose={closeGenerationSuccess}
        onReview={reviewGeneratedQuestions}
        onInteractive={answerGeneratedQuestions}
        onDownload={exportQuestions}
        onGenerateRemainder={generateRemainingFromSuccess}
        generatingRemainder={loading}
      />
    </section>
  );
}
