import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Layers,
  Target,
  Sparkles,
  Users,
  FileText,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  CheckSquare,
  Edit3,
  GripVertical,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Plus,
  X,
  GraduationCap,
  CalendarDays,
  History,
} from 'lucide-react';
import { fetchCurriculumCatalog, fetchCurriculumTree, generateLearnerNotesIndicators, generateIndicatorBasedLessonIndicators, suggestPerformanceIndicators } from '../../../api/staff/lessons';
import { generateLearnerNotesIndicatorsPublic, generateIndicatorBasedLessonIndicatorsPublic, suggestPerformanceIndicatorsPublic } from '../../../api/public/lessons';
import { playSound } from '../../../utils/soundEngine';
import { getPublicGenerationHistory, PUBLIC_LESSON_STORAGE_UPDATED } from '../../../utils/publicLessonStorage';
import NetlifyErrorBar from './components/NetlifyErrorBar';
import Step2ClassSubject from './CurriculumWizard/Step2ClassSubject';
import WizardNavigationDock from './CurriculumWizard/WizardNavigationDock';
import Step1MaterialType from './CurriculumWizard/Step1MaterialType';
import Step3AcademicWeek from './CurriculumWizard/Step3AcademicWeek';
import StepTermStream from './CurriculumWizard/StepTermStream';
import Step4TopicCascade from './CurriculumWizard/Step4TopicCascade';
import Step5Indicators from './CurriculumWizard/Step5Indicators';
import Step6TeachingTime from './CurriculumWizard/Step6TeachingTime';
import Step7ClassDetails from './CurriculumWizard/Step7ClassDetails';
import Step8ReviewGenerate from './CurriculumWizard/Step8ReviewGenerate';
import { getSourceMaterialTypes } from './CurriculumWizard/sourceMaterialTypes';
import WizardBreadcrumbs from './CurriculumWizard/WizardBreadcrumbs';
import ActionVerbPicker from './CurriculumWizard/ActionVerbPicker';
import SharedCoverageOutcomes from './CurriculumWizard/SharedCoverageOutcomes';
import {
  isCoverageOutcomeCountValid,
  isExemplarCoverageRequested,
  resolveCoverageOutcomes,
} from './coverageOutcomes';
import './CurriculumSelector.css';
import './CurriculumWizard/styles/wizard-visual-polish.css';

const DRAFT_STORAGE_KEY = 'genesis_learner_plan_draft';
const WEEK_PREFERENCES_STORAGE_KEY = 'genesis_lesson_week_preferences';
const WIZARD_STEP_VERSION = 6;

const EMPTY_TEACHER_SOURCE = {
  mode: 'not_required',
  type: 'other',
  title: '',
  content: '',
};
const SOURCE_MATERIAL_TYPES = [
  'poem', 'passage', 'story', 'song', 'play', 'image', 'video', 'diagram',
  'data_chart', 'manipulatives', 'model', 'apparatus', 'map', 'document',
  'artefact', 'other',
];

function SelectionList({ id, options, value, onChange, ariaLabel, className = '' }) {
  return (
    <div id={id} className={`wizard-choice-list ${className}`} role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            id={`${id}-${String(option.value).replace(/[^a-zA-Z0-9_-]/g, '-')}`}
            type="button"
            className={`wizard-choice-option${selected ? ' is-selected' : ''}`}
            aria-pressed={selected}
            onClick={() => {
              playSound('select');
              onChange(option.value);
            }}
          >
            <span className="wizard-choice-option-copy">
              <span className="wizard-choice-option-label">{option.label}</span>
              {option.description && (
                <span className="wizard-choice-option-description">{option.description}</span>
              )}
            </span>
            {selected && <Check size={17} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

const formatDateInput = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateLabel = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(`${dateValue}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? dateValue
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const getCalendarWeekNumber = (dateValue) => {
  if (!dateValue) return 1;
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return 1;
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((utcDate - yearStart) / 86400000) + 1) / 7);
};

/**
 * Snaps any date to the Monday of its ISO week.
 */
const snapToMonday = (date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayOfWeek = d.getDay();              // 0 = Sun, 1 = Mon … 6 = Sat
  const offset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setDate(d.getDate() + offset);
  return d;
};

/**
 * Returns the Friday that ends the school week starting on `monday`.
 */
const fridayOfWeek = (monday) => {
  const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate());
  d.setDate(d.getDate() + 4);
  return d;
};

/**
 * Returns the current school week as Monday → Friday.
 */
const getCurrentWeekDates = () => {
  const monday = snapToMonday(new Date());
  const friday = fridayOfWeek(monday);
  return { start: formatDateInput(monday), end: formatDateInput(friday) };
};

const loadWeekPreferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(WEEK_PREFERENCES_STORAGE_KEY) || '{}');
    return {
      term: typeof saved.term === 'string' ? saved.term : '',
    };
  } catch {
    return { term: '' };
  }
};

const loadSavedDraft = () => {
  try {
    const localRaw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (localRaw) return JSON.parse(localRaw);

    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const migratedDraft = JSON.parse(raw);
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(migratedDraft));
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Failed to parse learner plan draft:', err);
    return null;
  }
};

// Step metadata for the progress bar
const LESSON_PLAN_STEPS = [
  { id: 1, label: 'Material Type' },
  { id: 2, label: 'Class & Subject' },
  { id: 3, label: 'Academic Week' },
  { id: 4, label: 'Term' },
  { id: 5, label: 'Topic' },
  { id: 6, label: 'Indicators' },
  { id: 7, label: 'Teaching Time' },
  { id: 8, label: 'Class Details' },
  { id: 9, label: 'Review & Generate' },
];

const LEARNER_NOTES_STEPS = [
  { id: 1, label: 'Material Type' },
  { id: 2, label: 'Class & Subject' },
  { id: 5, label: 'Topic' },
  { id: 6, label: 'Indicators' },
  { id: 9, label: 'Review & Generate' },
];

export default function CurriculumSelector({
  initialDocType = null,
  isPublic = false,
  onGenerate,
  onTreeLoaded,
  isGenerating,
  generateError,
  generationProgress,
  onClearError,
  onRetry,
  rateLimitBlocked = false,
  onDraftStateChange,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [generationHistory, setGenerationHistory] = useState(() => (
    isPublic ? getPublicGenerationHistory() : []
  ));
  const [isGenerationHistoryOpen, setIsGenerationHistoryOpen] = useState(false);
  const generationHistoryToggleRef = useRef(null);
  const generationHistoryContainerRef = useRef(null);

  useEffect(() => {
    if (!isPublic) return undefined;
    const refreshHistory = () => setGenerationHistory(getPublicGenerationHistory());
    window.addEventListener('focus', refreshHistory);
    window.addEventListener('storage', refreshHistory);
    window.addEventListener(PUBLIC_LESSON_STORAGE_UPDATED, refreshHistory);
    return () => {
      window.removeEventListener('focus', refreshHistory);
      window.removeEventListener('storage', refreshHistory);
      window.removeEventListener(PUBLIC_LESSON_STORAGE_UPDATED, refreshHistory);
    };
  }, [isPublic]);

  useEffect(() => {
    if (!isGenerationHistoryOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsGenerationHistoryOpen(false);
        generationHistoryToggleRef.current?.focus();
      }
    };
    const closeOnOutsideClick = (event) => {
      if (
        generationHistoryContainerRef.current &&
        !generationHistoryContainerRef.current.contains(event.target)
      ) {
        setIsGenerationHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOnOutsideClick);
    };
  }, [isGenerationHistoryOpen]);
  const storedDraft = useMemo(() => loadSavedDraft(), []);
  const weekPreferences = useMemo(() => loadWeekPreferences(), []);
  const defaultWeekDates = useMemo(() => getCurrentWeekDates(), []);
  const initialDraft = initialDocType && storedDraft?.docType !== initialDocType
    ? null
    : storedDraft;
  const startsWithLearnerNotes = (initialDocType || initialDraft?.docType) === 'learner_notes';

  // Clamp the restored draft step or URL param to the current wizard.
  const [activeStep, setActiveStep] = useState(() => {
    let rawStep = null;
    try {
      const search = new URLSearchParams(window.location.search);
      const param = Number(search.get('step'));
      if (param >= 1 && param <= 9) rawStep = param;
    } catch {}

    const s = rawStep !== null ? rawStep : initialDraft?.activeStep;
    const restoredStep = [WIZARD_STEP_VERSION, 5].includes(initialDraft?.wizardStepVersion)
      ? s
      : initialDraft?.wizardStepVersion === 4
        ? (s >= 4 && s <= 8 ? s + 1 : s)
        : initialDraft?.wizardStepVersion === 3
          ? (s >= 4 && s <= 8 ? s + 1 : s)
          : initialDraft?.wizardStepVersion === 2
          ? (s === 7 ? 9 : s >= 4 && s <= 6 ? s + 1 : s)
          : s >= 3 && s <= 6 ? s + 2 : s;
    if (startsWithLearnerNotes && [3, 4, 7, 8].includes(restoredStep)) {
      return [3, 4].includes(restoredStep) ? 5 : 9;
    }
    return (restoredStep >= 1 && restoredStep <= 9) ? restoredStep : 1;
  });
  const [stepDirection, setStepDirection] = useState('forward');
  const activeStepRef = useRef(activeStep);

  const [catalog, setCatalog] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(initialDraft?.selectedSubject || '');
  const [selectedLevel, setSelectedLevel] = useState(initialDraft?.selectedLevel || '');
  const [isChangingLevel, setIsChangingLevel] = useState(false);
  const [treeData, setTreeData] = useState(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [treeError, setTreeError] = useState(null);

  // Cascading Selection State
  const [selectedStrandCode, setSelectedStrandCode] = useState(initialDraft?.selectedStrandCode || '');
  const [expandedStrandCode, setExpandedStrandCode] = useState(initialDraft?.selectedStrandCode || '');
  const [selectedSubStrandCode, setSelectedSubStrandCode] = useState(initialDraft?.selectedSubStrandCode || '');
  const [selectedContentStandardCode, setSelectedContentStandardCode] = useState(initialDraft?.selectedContentStandardCode || '');
  const [selectedIndicatorCode, setSelectedIndicatorCode] = useState(initialDraft?.selectedIndicatorCode || '');
  const [selectedIndicatorCodes, setSelectedIndicatorCodes] = useState(() => (
    Array.isArray(initialDraft?.selectedIndicatorCodes)
      ? initialDraft.selectedIndicatorCodes
      : (initialDraft?.selectedIndicatorCode ? [initialDraft.selectedIndicatorCode] : [])
  ));
  const [mobileIndicatorsExpanded, setMobileIndicatorsExpanded] = useState(true);
  const [collapsedStandardCodes, setCollapsedStandardCodes] = useState({});
  const [activeStandardCode, setActiveStandardCode] = useState('');

  // Lesson Configuration State
  const initialWeekStart = initialDraft?.dateRangeStart || defaultWeekDates.start;
  const initialWeekEnd = initialDraft?.dateRangeStart
    ? (initialDraft.dateRangeEnd || '')
    : defaultWeekDates.end;
  const [weekNumber, setWeekNumber] = useState(
    initialDraft?.dateRangeStart && initialDraft.weekNumber != null
      ? initialDraft.weekNumber
      : getCalendarWeekNumber(initialWeekStart),
  );
  const [term, setTerm] = useState(initialDraft?.term || weekPreferences.term);
  const [dateRangeStart, setDateRangeStart] = useState(initialWeekStart);
  const [dateRangeEnd, setDateRangeEnd] = useState(initialWeekEnd);
  const [lessonCountMode, setLessonCountMode] = useState(
    initialDraft?.lessonCountMode || 'ai_decide',
  );
  const [requestedLessonCount, setRequestedLessonCount] = useState(
    initialDraft?.requestedLessonCount || 3,
  );
  const [teachingDays, setTeachingDays] = useState(
    Array.isArray(initialDraft?.teachingDays) ? initialDraft.teachingDays : [],
  );
  const [lessonNumber, setLessonNumber] = useState(initialDraft?.lessonNumber || 1);
  const [totalLessons, setTotalLessons] = useState(initialDraft?.totalLessons || 1);
  const [exemplarScope, setExemplarScope] = useState(initialDraft?.exemplarScope || 'single');
  const [targetPerformanceIndicator, setTargetPerformanceIndicator] = useState(
    typeof initialDraft?.targetPerformanceIndicator === 'string'
      ? initialDraft.targetPerformanceIndicator
      : Array.isArray(initialDraft?.approvedPerformanceIndicators)
      ? initialDraft.approvedPerformanceIndicators.join('\n')
      : '',
  );
  const [coverageOverrides, setCoverageOverrides] = useState(
    initialDraft?.coverageOverrides && typeof initialDraft.coverageOverrides === 'object'
      ? initialDraft.coverageOverrides : {},
  );
  const [isDraftingPerformanceIndicators, setIsDraftingPerformanceIndicators] = useState(false);
  const [performanceIndicatorError, setPerformanceIndicatorError] = useState('');
  const [performanceIndicatorRetryAfter, setPerformanceIndicatorRetryAfter] = useState(null);
  const [performanceIndicatorRateLimited, setPerformanceIndicatorRateLimited] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(initialDraft?.durationMinutes || 60);
  const [classSize, setClassSize] = useState(initialDraft?.classSize || 35);
  const [teacherNotes, setTeacherNotes] = useState(initialDraft?.teacherNotes || '');
  const [teacherSourceMaterial, setTeacherSourceMaterial] = useState(() => {
    const saved = initialDraft?.teacherSourceMaterial;
    if (!saved || typeof saved !== 'object') return { ...EMPTY_TEACHER_SOURCE };
    return {
      mode: ['not_required', 'teacher_provided', 'teacher_will_select'].includes(saved.mode)
        ? saved.mode
        : 'not_required',
      type: SOURCE_MATERIAL_TYPES.includes(saved.type) ? saved.type : 'other',
      title: typeof saved.title === 'string' ? saved.title : '',
      content: typeof saved.content === 'string' ? saved.content : '',
    };
  });
  const updateTeacherSourceMaterial = (updates) => {
    setTeacherSourceMaterial((current) => ({ ...current, ...updates }));
  };
  const [docType, setDocType] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const m = search.get('material');
      if (m && ['lesson_plan', 'learner_notes', 'coverage_plan'].includes(m)) return m;
    } catch {}
    return initialDocType || initialDraft?.docType || null;
  });
  const [aiSuggestingForCode, setAiSuggestingForCode] = useState(null);
  const [isAddingForCode, setIsAddingForCode] = useState(null);
  const [newPiText, setNewPiText] = useState('');
  const performanceIndicatorInputRefs = useRef(new Map());
  const setPerformanceIndicatorInputRef = (key) => (element) => {
    if (element) performanceIndicatorInputRefs.current.set(key, element);
    else performanceIndicatorInputRefs.current.delete(key);
  };
  const getPerformanceIndicatorInputRef = (key) => () => performanceIndicatorInputRefs.current.get(key);

  /* Drag-and-drop reorder state */
  const [draggedItem, setDraggedItem] = useState(null);
  const [dragOverItem, setDragOverItem] = useState(null);
  const dragRef = useRef(null);

  const [isEditingObjective, setIsEditingObjective] = useState(false);
  const [objectiveApplied, setObjectiveApplied] = useState(Boolean(initialDraft?.performanceIndicatorsApproved));
  const [performanceIndicatorsExpanded, setPerformanceIndicatorsExpanded] = useState(
    Boolean(initialDraft?.approvedPerformanceIndicators?.length)
  );
  const isLearnerNotes = docType === 'learner_notes';
  const visibleSteps = isLearnerNotes ? LEARNER_NOTES_STEPS : LESSON_PLAN_STEPS;
  const progressStepIndex = Math.max(0, visibleSteps.findIndex((step) => step.id === activeStep));

  const hasMeaningfulDraft = Boolean(
    activeStep > 1 ||
    selectedLevel ||
    selectedSubject ||
    selectedStrandCode ||
    selectedSubStrandCode ||
    selectedContentStandardCode ||
    selectedIndicatorCode ||
    selectedIndicatorCodes.length ||
    teacherNotes.trim() ||
    teacherSourceMaterial.mode !== 'not_required' ||
    teacherSourceMaterial.title.trim() ||
    teacherSourceMaterial.content.trim() ||
    targetPerformanceIndicator.trim(),
  );

  useEffect(() => {
    onDraftStateChange?.(hasMeaningfulDraft);
  }, [hasMeaningfulDraft, onDraftStateChange]);

  useEffect(() => () => onDraftStateChange?.(false), [onDraftStateChange]);

  useEffect(() => {
    if (performanceIndicatorRetryAfter == null) return undefined;
    if (performanceIndicatorRetryAfter <= 0) {
      setPerformanceIndicatorRetryAfter(null);
      setPerformanceIndicatorRateLimited(false);
      return undefined;
    }
    const timeout = window.setTimeout(() => {
      setPerformanceIndicatorRetryAfter((seconds) => (seconds == null ? null : seconds - 1));
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, [performanceIndicatorRetryAfter]);

  // Scroll-into-view ref — the entire wizard wrapper
  const wizardTopRef = useRef(null);
  const levelSelectRef = useRef(null);
  const classSizeInputRef = useRef(null);

  // Navigate to a step. The active-step effect below handles scrolling after render.
  const goToStep = useCallback((step, { replace = false } = {}) => {
    const targetStep = isLearnerNotes
      ? ({ 3: 5, 4: 5, 7: 9, 8: 9 }[step] || step)
      : step;
    setStepDirection(targetStep < activeStepRef.current ? 'backward' : 'forward');
    activeStepRef.current = targetStep;
    setActiveStep(targetStep);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (targetStep === 1) {
        next.delete('step');
      } else {
        next.set('step', String(targetStep));
      }
      return next;
    }, { replace });
    playSound('navigate');
  }, [isLearnerNotes, setSearchParams]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const stepContainer = wizardTopRef.current?.querySelector('.wizard-step-container');
      if (!stepContainer) return;

      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const breadcrumb = wizardTopRef.current?.querySelector('.wizard-breadcrumbs');
      const breadcrumbHeight = breadcrumb?.getBoundingClientRect().height || 0;
      const stepTop = stepContainer.getBoundingClientRect().top;
      const top = stepTop + window.scrollY - breadcrumbHeight - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    });

    return () => cancelAnimationFrame(frame);
  }, [activeStep]);

  // Sync activeStep with URL searchParams (supports browser Back / Forward and mobile swipe-to-back)
  useEffect(() => {
    const raw = searchParams.get('step');
    const paramStep = raw ? Number(raw) : 1;
    const clampedStep = paramStep >= 1 && paramStep <= 9 ? paramStep : 1;
    const safeStep = isLearnerNotes && [3, 4, 7, 8].includes(clampedStep)
      ? ([3, 4].includes(clampedStep) ? 5 : 9)
      : clampedStep;

    if (safeStep !== activeStepRef.current) {
      setStepDirection(safeStep < activeStepRef.current ? 'backward' : 'forward');
      activeStepRef.current = safeStep;
      setActiveStep(safeStep);
    }
  }, [searchParams, isLearnerNotes]);

  const handleResetForm = () => {
    if (isGenerating || isDraftingPerformanceIndicators) return;
    const confirmed = window.confirm('Start a new form? This clears the selections and entries in your current draft.');
    if (!confirmed) return;

    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('step');
      next.delete('material');
      return next;
    });

    const week = getCurrentWeekDates();
    activeStepRef.current = 1;
    setActiveStep(1);
    setStepDirection('backward');
    setSelectedSubject('');
    setSelectedLevel('');
    setIsChangingLevel(false);
    setSelectedStrandCode('');
    setExpandedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setMobileIndicatorsExpanded(true);
    setWeekNumber(getCalendarWeekNumber(week.start));
    setTerm('');
    setDateRangeStart(week.start);
    setDateRangeEnd(week.end);
    setLessonCountMode('ai_decide');
    setRequestedLessonCount(3);
    setTeachingDays([]);
    setLessonNumber(1);
    setTotalLessons(1);
    setExemplarScope('single');
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setIsDraftingPerformanceIndicators(false);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorRetryAfter(null);
    setPerformanceIndicatorRateLimited(false);
    setDurationMinutes(60);
    setClassSize(35);
    setTeacherNotes('');
    setTeacherSourceMaterial({ ...EMPTY_TEACHER_SOURCE });
    setDocType(initialDocType || null);
    setIsEditingObjective(false);
    setObjectiveApplied(false);
    if (onClearError) onClearError();
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Keep reset usable when browser storage is unavailable.
    }
    requestAnimationFrame(() => {
      document.querySelector('.learner-plan-wizard .wizard-step-container')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  // Auto-focus primary field when step changes
  useEffect(() => {
    if (activeStep === 2 && levelSelectRef.current) {
      levelSelectRef.current.focus();
    } else if (activeStep === 8 && classSizeInputRef.current) {
      classSizeInputRef.current.focus();
    }
  }, [activeStep]);

  // If parent reports a generation error / timeout, go to review and retry.
  useEffect(() => {
    if (generateError) {
      goToStep(9);
    }
  }, [generateError, goToStep]);

  // Persist setup drafts across refreshes, tabs, and navigation until generation starts.
  useEffect(() => {
    if (isGenerating) return undefined;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
        wizardStepVersion: WIZARD_STEP_VERSION,
        activeStep,
        selectedLevel,
        selectedSubject,
        selectedStrandCode,
        selectedSubStrandCode,
        selectedContentStandardCode,
        selectedIndicatorCode,
        selectedIndicatorCodes,
        weekNumber,
        lessonNumber,
        totalLessons,
        exemplarScope,
        targetPerformanceIndicator,
        coverageOverrides,
        approvedPerformanceIndicators: targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean),
        performanceIndicatorsApproved: objectiveApplied,
        objectiveApplied,
        durationMinutes,
        classSize,
        teacherNotes,
        teacherSourceMaterial,
        docType,
        term,
        dateRangeStart,
        dateRangeEnd,
        lessonCountMode,
        requestedLessonCount,
        teachingDays,
      }));
    } catch (e) {
      // storage quota or private mode fail-safe
    }
  }, [
    activeStep, selectedLevel, selectedSubject, selectedStrandCode,
    selectedSubStrandCode, selectedContentStandardCode, selectedIndicatorCode,
    selectedIndicatorCodes,
    weekNumber, lessonNumber, totalLessons, exemplarScope,
    targetPerformanceIndicator, coverageOverrides, objectiveApplied, durationMinutes,
    classSize, teacherNotes, teacherSourceMaterial, docType, term, dateRangeStart,
    dateRangeEnd, lessonCountMode, requestedLessonCount, teachingDays,
    isGenerating,
  ]);

  useEffect(() => {
    try {
      const preferences = {};
      if (term.trim()) preferences.term = term.trim();
      if (Object.keys(preferences).length) {
        localStorage.setItem(WEEK_PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
      } else {
        localStorage.removeItem(WEEK_PREFERENCES_STORAGE_KEY);
      }
    } catch {
      // Keep the planner usable when browser storage is unavailable.
    }
  }, [term]);

  // Fetch catalog on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingCatalog(true);
      try {
        const data = await fetchCurriculumCatalog();
        if (cancelled) return;
        setCatalog(data);
      } catch (err) {
        console.error('Failed to load curriculum catalog:', err);
        if (!cancelled) setTreeError('Failed to load the subject catalogue. Please check connection.');
      } finally {
        if (!cancelled) setLoadingCatalog(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load Tree when subject/level changes
  const loadTree = async (subject, level) => {
    setLoadingTree(true);
    setTreeError(null);
    try {
      const data = await fetchCurriculumTree({ subject, level });
      setTreeData(data);
      if (onTreeLoaded) onTreeLoaded(data?.meta || null);
    } catch (err) {
      console.error('Failed to load curriculum tree:', err);
      setTreeError(err.message || 'Failed to load NaCCA curriculum data. Please check connection.');
    } finally {
      setLoadingTree(false);
    }
  };

  useEffect(() => {
    if (selectedSubject && selectedLevel) {
      loadTree(selectedSubject, selectedLevel);
    } else {
      setTreeData(null);
      setLoadingTree(false);
      setTreeError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, selectedLevel]);

  const levelOptions = useMemo(
    () => (catalog?.levels?.length ? catalog.levels : []),
    [catalog]
  );

  const subjectOptions = useMemo(() => {
    if (!selectedLevel || !Array.isArray(catalog?.pairs)) return [];
    const subjectsForLevel = catalog.pairs
      .filter((p) => p.level === selectedLevel)
      .map((p) => p.subject);
    return Array.from(new Set(subjectsForLevel));
  }, [catalog, selectedLevel]);

  const handleLevelChange = (value) => {
    setSelectedLevel(value);
    setIsChangingLevel(false);
    setSelectedSubject('');
    setSelectedStrandCode('');
    setExpandedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    window.requestAnimationFrame(() => {
      const subjectSection = document.getElementById('curriculum-subject-label')
        ?.closest('.class-subject-section-card');
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      subjectSection?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    });
  };

  const handleSubjectChange = (value) => {
    setSelectedSubject(value);
    setSelectedStrandCode('');
    setExpandedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    if (activeStep === 2) goToStep(isLearnerNotes ? 5 : 3);
  };

  const handleWeekStartChange = (value) => {
    if (!value) {
      setDateRangeStart('');
      return;
    }
    const picked = new Date(`${value}T00:00:00`);
    if (Number.isNaN(picked.getTime())) {
      setDateRangeStart(value);
      return;
    }
    // Snap to Monday → Friday
    const monday = snapToMonday(picked);
    const friday = fridayOfWeek(monday);
    setDateRangeStart(formatDateInput(monday));
    setDateRangeEnd(formatDateInput(friday));
    setWeekNumber(getCalendarWeekNumber(formatDateInput(monday)));
  };

  const handleUseCurrentWeek = () => {
    const currentWeek = getCurrentWeekDates();
    setDateRangeStart(currentWeek.start);
    setDateRangeEnd(currentWeek.end);
    setWeekNumber(getCalendarWeekNumber(currentWeek.start));
  };

  // Cascading Lookups
  const currentStrand = useMemo(() => {
    if (!treeData || !selectedStrandCode) return null;
    return treeData.strands?.find(s => s.code === selectedStrandCode) || null;
  }, [treeData, selectedStrandCode]);

  const currentSubStrand = useMemo(() => {
    if (!currentStrand || !selectedSubStrandCode) return null;
    return currentStrand.sub_strands?.find(ss => ss.code === selectedSubStrandCode) || null;
  }, [currentStrand, selectedSubStrandCode]);

  const currentContentStandard = useMemo(() => {
    if (!currentSubStrand || !selectedIndicatorCode) return null;
    return (
      currentSubStrand.content_standards?.find((cs) =>
        cs.indicators?.some((ind) => ind.code === selectedIndicatorCode)
      ) || null
    );
  }, [currentSubStrand, selectedIndicatorCode]);

  const currentIndicator = useMemo(() => {
    if (!currentContentStandard || !selectedIndicatorCode) return null;
    return currentContentStandard.indicators?.find(ind => ind.code === selectedIndicatorCode) || null;
  }, [currentContentStandard, selectedIndicatorCode]);
  const currentExemplars = (currentIndicator?.exemplars || [])
    .map((exemplar) => String(exemplar).trim())
    .filter(Boolean);
  const isExemplarCoveragePlan = docType === 'coverage_plan' &&
    isExemplarCoverageRequested(exemplarScope, currentExemplars);
  const isIndicatorBasedLesson = docType === 'coverage_plan' && !isExemplarCoveragePlan;

  // Dynamic lesson options based on indicator exemplars
  const dynamicLessonOptions = useMemo(() => {
    if (!currentIndicator) return [];
    const exemplars = currentIndicator.exemplars || [];
    const count = exemplars.length;

    if (count === 0) {
      return [{
        value: '1/1',
        lessonNumber: 1,
        totalLessons: 1,
        exemplarScope: 'single',
        label: 'Lesson 1 of 1 (Single Standalone Lesson)',
        performanceIndicator: '',
      }];
    }

    if (count === 1) {
      return [{
        value: '1/1',
        lessonNumber: 1,
        totalLessons: 1,
        exemplarScope: 'single',
        label: `Lesson 1 of 1: ${exemplars[0]}`,
        performanceIndicator: exemplars[0],
      }];
    }

    const options = [
      {
        value: '1/1',
        lessonNumber: 1,
        totalLessons: 1,
        exemplarScope: 'all',
        label: `Single Lesson (all ${count} exemplars \u2192 ${count} lesson sections)`,
        performanceIndicator: '',
      },
    ];

    exemplars.forEach((ex, idx) => {
      const lNum = idx + 1;
      options.push({
        value: `${lNum}/${count}`,
        lessonNumber: lNum,
        totalLessons: count,
        exemplarScope: 'single',
        label: `Lesson ${lNum} of ${count}: ${ex}`,
        performanceIndicator: ex,
      });
    });

    if (count > 3) {
      const half = Math.ceil(count / 2);
      options.push(
        {
          value: '1/2',
          lessonNumber: 1,
          totalLessons: 2,
          exemplarScope: 'single',
          label: `Lesson 1 of 2 (Part 1 - First ${half} exemplars)`,
          performanceIndicator: exemplars[0] || '',
        },
        {
          value: '2/2',
          lessonNumber: 2,
          totalLessons: 2,
          exemplarScope: 'single',
          label: `Lesson 2 of 2 (Part 2 - Remaining ${count - half} exemplars)`,
          performanceIndicator: exemplars[half] || '',
        },
      );
    }

    return options;
  }, [currentIndicator]);
  const selectedLessonOption = dynamicLessonOptions.find(
    (option) => option.value === `${lessonNumber}/${totalLessons}`,
  );
  const selectedIndicators = useMemo(() => (
    (currentSubStrand?.content_standards || [])
      .flatMap((standard) => standard.indicators || [])
      .filter((indicator) => selectedIndicatorCodes.includes(indicator.code))
  ), [currentSubStrand, selectedIndicatorCodes]);
  const subStrandIndicatorCount = useMemo(() => (
    (currentSubStrand?.content_standards || [])
      .reduce((count, standard) => count + (standard.indicators || []).length, 0)
  ), [currentSubStrand]);
  const getIndicatorPi = (code) => targetPerformanceIndicator ? (targetPerformanceIndicator.split('\n---\n').find((block) => block.startsWith(`[${code}]\n`))?.slice(`[${code}]\n`.length) || '') : '';
  const setIndicatorPi = (code, value, keepEmpty = false) => {
    const blocks = targetPerformanceIndicator ? targetPerformanceIndicator.split('\n---\n') : [];
    const existing = blocks.findIndex((block) => block.startsWith(`[${code}]\n`));
    const newBlock = `[${code}]\n${value}`;
    if (!value && !keepEmpty) {
      if (existing >= 0) blocks.splice(existing, 1);
    } else if (existing >= 0) {
      blocks[existing] = newBlock;
    } else {
      blocks.push(newBlock);
    }
    setTargetPerformanceIndicator(blocks.filter((b) => b.trim()).join('\n---\n'));
    setObjectiveApplied(false);
  };

  const getIndicatorPiList = useCallback((code) => {
    const prefix = `[${code}]\n`;
    const block = targetPerformanceIndicator.split('\n---\n').find((item) => item.startsWith(prefix));
    return block ? block.slice(prefix.length).split('\n') : [];
  }, [targetPerformanceIndicator]);
  const currentLessonOutcomeInputs = currentIndicator ? getIndicatorPiList(currentIndicator.code) : [];
  const currentLessonPerformanceIndicators = currentIndicator
    ? currentLessonOutcomeInputs.map((item) => item.trim()).filter(Boolean)
    : [];
  const coveragePerformanceIndicatorsValid = docType !== 'coverage_plan' || isIndicatorBasedLesson ||
    isCoverageOutcomeCountValid(currentLessonOutcomeInputs, currentExemplars);

  const setIndicatorPiList = useCallback((code, items) => {
    const nextItems = items || [];
    setIndicatorPi(code, nextItems.join('\n'), nextItems.length > 0);
    if (!nextItems.length) {
      setCoverageOverrides((current) => {
        const next = { ...current };
        delete next[code];
        return next;
      });
    }
  }, [targetPerformanceIndicator]);

  const updateCoverageOverride = (code, key, value) => {
    setCoverageOverrides((current) => ({
      ...current,
      [code]: { ...(current[code] || {}), [key]: value },
    }));
    setObjectiveApplied(false);
  };

  const addIndicatorPiItem = useCallback((code, text) => {
    const trimmed = (text || '').trim();
    if (!trimmed) return;
    const current = getIndicatorPiList(code);
    setIndicatorPiList(code, [...current, trimmed]);
  }, [getIndicatorPiList, setIndicatorPiList]);

  const removeIndicatorPiItem = useCallback((code, index) => {
    const current = getIndicatorPiList(code);
    const updated = current.filter((_, i) => i !== index);
    setIndicatorPiList(code, updated);
  }, [getIndicatorPiList, setIndicatorPiList]);

  const updateIndicatorPiItem = useCallback((code, index, newText) => {
    const current = getIndicatorPiList(code);
    const updated = [...current];
    updated[index] = newText;
    setIndicatorPiList(code, updated);
  }, [getIndicatorPiList, setIndicatorPiList]);

  const reorderIndicatorPiItems = useCallback((code, fromIndex, toIndex) => {
    const current = getIndicatorPiList(code);
    if (fromIndex < 0 || fromIndex >= current.length || toIndex < 0 || toIndex >= current.length) return;
    const updated = [...current];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);
    setIndicatorPiList(code, updated);
  }, [getIndicatorPiList, setIndicatorPiList]);

  // Called by the dock's "Add indicators" button when PIs are missing.
  // On mobile: open the bottom-sheet for the first content standard that has
  // a selected indicator without a PI.
  // On desktop: expand that standard if collapsed, open the inline add input for
  // its first incomplete indicator, and scroll/focus it.
  const handleAddIndicatorsClick = useCallback(() => {
    if (!currentSubStrand) return;
    const standards = currentSubStrand.content_standards || [];
    let incompleteStandard = null;
    let incompleteIndicator = null;

    for (const standard of standards) {
      const missing = (standard.indicators || []).find(
        (ind) => selectedIndicatorCodes.includes(ind.code) && getIndicatorPiList(ind.code).length === 0,
      );
      if (missing) {
        incompleteStandard = standard;
        incompleteIndicator = missing;
        break;
      }
    }

    if (!incompleteStandard || !incompleteIndicator) return;

    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile) {
      setActiveStandardCode(incompleteStandard.code);
      return;
    }

    setCollapsedStandardCodes((prev) => (
      prev[incompleteStandard.code]
        ? { ...prev, [incompleteStandard.code]: false }
        : prev
    ));
    setIsAddingForCode(incompleteIndicator.code);
    setNewPiText('');

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const targetInput = performanceIndicatorInputRefs.current.get(`${incompleteIndicator.code}:new`)
          || document.querySelector('.pi-add-input')
          || document.querySelector('.pi-item-input');
        if (targetInput) {
          targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetInput.focus({ preventScroll: true });
        } else {
          document.getElementById('performance-required-notice')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });
  }, [currentSubStrand, selectedIndicatorCodes, getIndicatorPiList]);

  const handleDragStart = useCallback((e, code, index) => {
    dragRef.current = { code, index };
    setDraggedItem({ code, index });
    e.dataTransfer.setData('text/plain', JSON.stringify({ code, index }));
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragOver = useCallback((e, code, index) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (draggedItem && draggedItem.code === code && draggedItem.index !== index) {
      setDragOverItem({ code, index });
    } else if (!draggedItem || draggedItem.code !== code) {
      setDragOverItem(null);
    }
  }, [draggedItem]);

  const handleDrop = useCallback((e, code, toIndex) => {
    e.preventDefault();
    const from = dragRef.current;
    if (!from || from.code !== code) {
      setDragOverItem(null);
      setDraggedItem(null);
      dragRef.current = null;
      return;
    }
    reorderIndicatorPiItems(code, from.index, toIndex);
    setDraggedItem(null);
    setDragOverItem(null);
    dragRef.current = null;
  }, [reorderIndicatorPiItems]);

  const handleDragEnd = useCallback(() => {
    setDraggedItem(null);
    setDragOverItem(null);
    dragRef.current = null;
  }, []);

  const handleAiSuggestIndicators = useCallback(async (indicator) => {
    if (aiSuggestingForCode || isGenerating) return;
    setAiSuggestingForCode(indicator.code);
    playSound('select');
    try {
      const fn = isPublic ? suggestPerformanceIndicatorsPublic : suggestPerformanceIndicators;
      const res = await fn({
        indicator_code: indicator.code,
        subject: selectedSubject,
        level: selectedLevel,
        doc_type: docType,
      });
      const suggested = Array.isArray(res?.performance_indicators) ? res.performance_indicators : [];
      if (!suggested.length) {
        throw new Error('No suggestions returned for this indicator. Please retry.');
      }
      const currentList = getIndicatorPiList(indicator.code);
      const toAdd = suggested.filter((item) => !currentList.includes(item.trim()));
      setIndicatorPiList(indicator.code, [...currentList, ...toAdd]);
      playSound('success');
    } catch (err) {
      console.error('Failed to suggest performance indicators:', err);
      playSound('error');
      const msg = err?.data?.error || err?.response?.data?.error || err?.message || 'Could not draft indicators. Please retry.';
      setPerformanceIndicatorError(msg);
    } finally {
      setAiSuggestingForCode(null);
    }
  }, [aiSuggestingForCode, isGenerating, isPublic, selectedSubject, selectedLevel, docType, getIndicatorPiList, setIndicatorPiList]);
  const handleAppendPiStem = (code, stem) => {
    const current = getIndicatorPi(code);
    if (!current.trim()) {
      setIndicatorPi(code, `${stem} `);
    } else {
      const endsWithNewline = current.endsWith('\n');
      setIndicatorPi(code, `${current}${endsWithNewline ? '' : '\n'}${stem} `);
    }
  };

  const hasIndicatorPi = (code) => {
    const pi = getIndicatorPi(code);
    return pi.split('\n').some((line) => line.trim().length > 0);
  };
  const toggleStandardCollapse = (code) => {
    setCollapsedStandardCodes((prev) => ({
      ...prev,
      [code]: !prev[code],
    }));
  };

  const handleExpandAllStandards = () => {
    setCollapsedStandardCodes({});
  };

  const handleCollapseAllStandards = () => {
    const allCollapsed = {};
    (currentSubStrand?.content_standards || []).forEach((standard) => {
      allCollapsed[standard.code] = true;
    });
    setCollapsedStandardCodes(allCollapsed);
  };

  const toggleAllStandards = () => {
    const standards = currentSubStrand?.content_standards || [];
    const expandedCount = standards.filter((standard) => !collapsedStandardCodes[standard.code]).length;
    if (expandedCount > 0) handleCollapseAllStandards();
    else handleExpandAllStandards();
  };

  const indicatorGroups = (currentSubStrand?.content_standards || []).map((standard) => {
    const isCollapsed = Boolean(collapsedStandardCodes[standard.code]);
    const isExpanded = !isCollapsed;
    const standardIndicators = standard.indicators || [];
    const selectedInStandard = standardIndicators.filter((ind) => selectedIndicatorCodes.includes(ind.code));
    const selectedCount = selectedInStandard.length;
    const hasCompletedAllSelected = selectedCount > 0 && selectedInStandard.every((ind) => hasIndicatorPi(ind.code));

    return (
      <section className={`weekly-content-standard${isExpanded ? ' is-expanded' : ' is-collapsed'}`} key={standard.code}>
        <button
          type="button"
          className="content-standard-toggle-btn"
          aria-expanded={isExpanded}
          aria-controls={`standard-body-${standard.code}`}
          onClick={() => toggleStandardCollapse(standard.code)}
        >
          <div className="content-standard-header-left">
            <span className="content-standard-badge">{standard.code}</span>
            <span className="content-standard-copy">
              <span className="content-standard-kicker">Content standard</span>
              <span className="content-standard-desc">{standard.description}</span>
            </span>
          </div>
          <div className="content-standard-header-right">
            {selectedCount > 0 ? (
              <span className={`content-standard-count-pill ${hasCompletedAllSelected ? 'pill--ready' : 'pill--active'}`}>
                {hasCompletedAllSelected ? (
                  <Check size={12} strokeWidth={2.8} />
                ) : (
                  <Edit3 size={12} strokeWidth={2.4} />
                )}
                {selectedCount} selected
              </span>
            ) : (
              <span className="content-standard-count-pill pill--neutral">
                {standardIndicators.length} {standardIndicators.length === 1 ? 'indicator inside' : 'indicators inside'}
              </span>
            )}
            <ChevronDown
              size={18}
              className={`content-standard-chevron${isExpanded ? ' is-open' : ''}`}
              aria-hidden="true"
            />
          </div>
        </button>

        {isExpanded && (
          <div className="content-standard-body" id={`standard-body-${standard.code}`}>
            {standardIndicators.map((indicator) => {
              const isChecked = selectedIndicatorCodes.includes(indicator.code);
              const piValue = getIndicatorPi(indicator.code);
              const hasPi = piValue.split('\n').some((line) => line.trim().length > 0);
              return (
                <div key={indicator.code} className={`weekly-indicator-wrapper${isChecked ? ' is-composite-open' : ''}`}>
                  <label className={`weekly-indicator-option${isChecked ? ' is-selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => handleIndicatorToggle(indicator.code)}
                    />
                    <span className="weekly-indicator-copy">
                      <strong>{indicator.code}</strong>
                      <span>{indicator.description}</span>
                    </span>
                    {isChecked ? (
                      hasPi ? (
                        <span className="weekly-indicator-check-badge" aria-label="Completed" title="Performance indicators entered">
                          <Check size={15} strokeWidth={2.8} />
                        </span>
                      ) : (
                        <span className="weekly-indicator-guide-badge" aria-label="Objectives needed" title="Add your lesson performance indicators below">
                          <Edit3 size={13} strokeWidth={2.2} />
                        </span>
                      )
                    ) : null}
                  </label>
               {isChecked && (
  <div className="inline-pi-card">
    <div className="pi-card-header">
      <span className="pi-card-title">Performance Indicators {docType === 'coverage_plan' && !isIndicatorBasedLesson ? '(Optional)' : '(Required)'}</span>
      <span className="pi-card-subtitle">
        {isExemplarCoveragePlan
          ? 'Optional: add one shared outcome for all lessons, or one outcome per exemplar. Leave blank for AI-drafted outcomes.'
          : isIndicatorBasedLesson
            ? 'These performance indicators define this lesson. Exemplars may support activities but will not add lesson targets.'
            : 'Define what learners will be able to do.'}
      </span>
    </div>
    {isExemplarCoveragePlan && !coveragePerformanceIndicatorsValid && (
      <p className="weekly-indicator-warning" role="alert">
        Use one shared outcome, enter one for each of the {currentExemplars.length} exemplars, or clear the list for AI-drafted outcomes.
      </p>
    )}

    {/* List of items */}
    {getIndicatorPiList(indicator.code).length > 0 && (
      <div className="pi-list-container">
        {getIndicatorPiList(indicator.code).map((item, index) => {
          const isDragged = draggedItem?.code === indicator.code && draggedItem.index === index;
          const isDragOver = dragOverItem?.code === indicator.code && dragOverItem.index === index;
          const piCount = getIndicatorPiList(indicator.code).length;
          return (
            <div
              key={index}
              className={`pi-list-item ${isDragged ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''}`}
              draggable={true}
              onDragStart={(e) => handleDragStart(e, indicator.code, index)}
              onDragOver={(e) => handleDragOver(e, indicator.code, index)}
              onDrop={(e) => handleDrop(e, indicator.code, index)}
              onDragEnd={handleDragEnd}
            >
              <button
                type="button"
                className="drag-handle"
                aria-label="Drag to reorder performance indicator"
                onMouseDown={(e) => e.preventDefault()}
              >
                <GripVertical size={16} />
              </button>
              <span className="pi-item-number">{index + 1}</span>
              <div className="pi-item-editor">
                {isExemplarCoveragePlan && piCount === 1 && (
                  <small className="pi-item-exemplar">Shared outcome for all lessons</small>
                )}
                {isExemplarCoveragePlan && piCount > 1 && currentExemplars[index] && (
                  <small className="pi-item-exemplar">For exemplar {index + 1}: {currentExemplars[index]}</small>
                )}
                <input
                  type="text"
                  className="pi-item-input"
                  value={item}
                  onChange={(e) => updateIndicatorPiItem(indicator.code, index, e.target.value)}
                  placeholder="e.g. Learners can..."
                  aria-label={`Performance indicator ${index + 1} for ${indicator.code}`}
                  ref={setPerformanceIndicatorInputRef(`${indicator.code}:item:${index}`)}
                />
                <ActionVerbPicker
                  id={`${indicator.code}-item-${index}`}
                  value={item}
                  onChange={(value) => updateIndicatorPiItem(indicator.code, index, value)}
                  inputRef={getPerformanceIndicatorInputRef(`${indicator.code}:item:${index}`)}
                />
              </div>
              <button
                type="button"
                className="btn-pi-move-up"
                disabled={index === 0}
                onClick={() => reorderIndicatorPiItems(indicator.code, index, index - 1)}
                title="Move up"
                aria-label="Move indicator up"
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                className="btn-pi-move-down"
                disabled={index === piCount - 1}
                onClick={() => reorderIndicatorPiItems(indicator.code, index, index + 1)}
                title="Move down"
                aria-label="Move indicator down"
              >
                <ChevronDown size={14} />
              </button>
              <button
                type="button"
                className="btn-pi-remove"
                onClick={() => removeIndicatorPiItem(indicator.code, index)}
                title="Remove this indicator"
                aria-label="Remove indicator"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    )}

    {isExemplarCoveragePlan && getIndicatorPiList(indicator.code).length === 1 && (
      <SharedCoverageOutcomes
        exemplars={currentExemplars}
        overrides={coverageOverrides[indicator.code] || {}}
        onChange={(key, value) => updateCoverageOverride(indicator.code, key, value)}
      />
    )}

    {/* Inline Add Input if currently adding */}
    {isAddingForCode === indicator.code ? (
      <div className="pi-add-row">
        <div className="pi-add-editor">
          <input
            type="text"
            className="pi-add-input"
            value={newPiText}
            onChange={(e) => setNewPiText(e.target.value)}
            placeholder="e.g. Learners can describe..."
            aria-label={`Add performance indicator for ${indicator.code}`}
            autoFocus
            ref={setPerformanceIndicatorInputRef(`${indicator.code}:new`)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (newPiText.trim()) {
                  addIndicatorPiItem(indicator.code, newPiText);
                  setNewPiText('');
                }
              } else if (e.key === 'Escape') {
                setIsAddingForCode(null);
                setNewPiText('');
              }
            }}
          />
          <ActionVerbPicker
            id={`${indicator.code}-new`}
            value={newPiText}
            onChange={setNewPiText}
            inputRef={getPerformanceIndicatorInputRef(`${indicator.code}:new`)}
          />
        </div>
        <button
          type="button"
          className="btn-pi-confirm-add"
          disabled={!newPiText.trim()}
          onClick={() => {
            if (newPiText.trim()) {
              addIndicatorPiItem(indicator.code, newPiText);
              setNewPiText('');
            }
          }}
        >
          <Plus size={14} />
          <span>Add</span>
        </button>
        <button
          type="button"
          className="btn-pi-cancel-add"
          onClick={() => {
            setIsAddingForCode(null);
            setNewPiText('');
          }}
        >
          Cancel
        </button>
      </div>
    ) : null}

    {/* Actions bar */}
    <div className="pi-actions-bar">
      <button
        type="button"
        className="btn-pi-ai-suggest"
        disabled={Boolean(aiSuggestingForCode) || isGenerating}
        onClick={() => handleAiSuggestIndicators(indicator)}
        title="Suggest Bloom-aligned performance indicators with AI"
      >
        {aiSuggestingForCode === indicator.code ? (
          <>
            <RefreshCw size={14} className="spin" />
            <span>Drafting...</span>
          </>
        ) : (
          <>
            <Sparkles size={14} />
            <span>Draft with AI</span>
          </>
        )}
      </button>

      {isAddingForCode !== indicator.code && (
        <button
          type="button"
          className="btn-pi-add-trigger"
          onClick={() => {
            setIsAddingForCode(indicator.code);
            setNewPiText('');
          }}
        >
          <Plus size={14} />
          <span>{getIndicatorPiList(indicator.code).length > 0 ? 'Add another' : 'Add custom indicator'}</span>
        </button>
      )}

      {getIndicatorPiList(indicator.code).length > 0 && (
        <button
          type="button"
          className="btn-pi-clear-all"
          onClick={() => setIndicatorPiList(indicator.code, [])}
          title="Clear all indicators for this topic"
        >
          Clear all
        </button>
      )}
    </div>

    {getIndicatorPiList(indicator.code).length === 0 && isAddingForCode !== indicator.code && (
      <span className="inline-pi-hint">
        Add your own performance indicators for this topic.
      </span>
    )}
  </div>
)} 
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  });

  const handleStrandChange = (value) => {
    setSelectedStrandCode(value);
    setExpandedStrandCode(value);
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setCollapsedStandardCodes({});
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
  };

  const handleSubStrandChange = (value) => {
    setSelectedSubStrandCode(value);
    setMobileIndicatorsExpanded(true);
    setCollapsedStandardCodes({});
    setSelectedContentStandardCode('');
    const nextSubStrand = currentStrand?.sub_strands?.find((item) => item.code === value);
    const availableCodes = (nextSubStrand?.content_standards || [])
      .flatMap((standard) => standard.indicators || [])
      .map((indicator) => indicator.code);
    const codes = docType === 'lesson_plan' ? [] : availableCodes.slice(0, 1);
    setSelectedIndicatorCodes(codes);
    setSelectedIndicatorCode(codes[0] || '');
    if (codes.length > 0) {
      setPerformanceIndicatorsExpanded(true);
    }
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    if (activeStep === 5) goToStep(6);
  };

  const handleIndicatorToggle = (code) => {
    const next = selectedIndicatorCodes.includes(code)
      ? selectedIndicatorCodes.filter((selected) => selected !== code)
      : [...selectedIndicatorCodes, code];
    const nextPrimary = next[0] || '';
    if (nextPrimary !== selectedIndicatorCode) {
      setTargetPerformanceIndicator('');
      setCoverageOverrides({});
      setObjectiveApplied(false);
      setIsEditingObjective(false);
      setPerformanceIndicatorError('');
    }
    setSelectedIndicatorCodes(next);
    setSelectedIndicatorCode(nextPrimary);
    if (next.length > 0) {
      setPerformanceIndicatorsExpanded(true);
    }
    playSound('select');
    if (onClearError) onClearError();
  };

  const handleDocTypeChange = (nextType) => {
    playSound('select');
    if (nextType !== docType) {
      setDocType(nextType);
      setTargetPerformanceIndicator('');
      setCoverageOverrides({});
      setObjectiveApplied(false);
      setIsEditingObjective(false);
      setPerformanceIndicatorError('');
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        if (nextType) {
          next.set('material', nextType);
        } else {
          next.delete('material');
        }
        return next;
      }, { replace: true });
    }
    if (nextType !== 'lesson_plan' && selectedIndicatorCodes.length > 1) {
      const [firstCode] = selectedIndicatorCodes;
      setSelectedIndicatorCodes([firstCode]);
      setSelectedIndicatorCode(firstCode);
      setTargetPerformanceIndicator('');
      setCoverageOverrides({});
      setObjectiveApplied(false);
    }
    if (onClearError) onClearError();
  };

  const handleAcceptObjective = () => {
    const indicators = targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean);
    if (!indicators.length || indicators.length > 5) {
      setPerformanceIndicatorError('Keep between 1 and 5 indicators, with one indicator per line.');
      playSound('error');
      return;
    }
    setTargetPerformanceIndicator(indicators.join('\n'));
    setObjectiveApplied(true);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    playSound('success');
  };

  const handleDraftPerformanceIndicators = async () => {
    if (!currentIndicator || isDraftingPerformanceIndicators || performanceIndicatorRateLimited || rateLimitBlocked) return;
    setIsDraftingPerformanceIndicators(true);
    setPerformanceIndicatorError('');
    setObjectiveApplied(false);
    try {
      const draftIndicators = isIndicatorBasedLesson
        ? (isPublic ? generateIndicatorBasedLessonIndicatorsPublic : generateIndicatorBasedLessonIndicators)
        : (isPublic ? generateLearnerNotesIndicatorsPublic : generateLearnerNotesIndicators);
      const result = await draftIndicators({
        indicator_code: selectedIndicatorCode,
        subject: selectedSubject,
        level: selectedLevel,
      });
      if (!Array.isArray(result.performance_indicators) || !result.performance_indicators.length) {
        throw new Error('No performance indicators were returned. Please retry.');
      }
      setTargetPerformanceIndicator(result.performance_indicators.join('\n'));
      setIsEditingObjective(true);
    } catch (error) {
      const data = error?.data || error?.response?.data;
      const responseStatus = error?.status || error?.response?.status;
      if (responseStatus === 429 || data?.rate_limited) {
        const retrySeconds = Number(data?.retry_after_seconds);
        setPerformanceIndicatorRateLimited(true);
        setPerformanceIndicatorRetryAfter(Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.ceil(retrySeconds) : null);
        setPerformanceIndicatorError(data?.message || 'Groq is sharing its capacity so every teacher gets a fair turn. Please wait for the service to be ready before trying again.');
      } else {
        setPerformanceIndicatorError(data?.error || data?.detail || error?.message || 'Could not prepare indicators. Please retry.');
      }
    } finally {
      setIsDraftingPerformanceIndicators(false);
    }
  };

  // Submit Handler
  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited) return;
    if (requiresPerformanceIndicators && !hasEnteredPerformanceIndicators) {
      setPerformanceIndicatorError('Add at least one performance indicator before generating the lesson plan.');
      goToStep(6);
      return;
    }

    if (onClearError) onClearError();
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Generation can continue when browser storage is unavailable.
    }

    onGenerate({
      indicator_code: selectedIndicatorCodes[0] || selectedIndicatorCode,
      subject: selectedSubject,
      level: selectedLevel,
      mode: docType === 'learner_notes' ? 'learner_notes' : 'lesson_plan',
      week_number: Number(weekNumber) || 1,
      ...(docType === 'lesson_plan'
        ? {
            weekly_plan: true,
            indicator_codes: selectedIndicatorCodes,
            lesson_count_mode: lessonCountMode,
            ...(lessonCountMode === 'teacher_selected'
              ? { lesson_count: Number(requestedLessonCount) }
              : {}),
            teaching_days: teachingDays,
            term: term.trim(),
            class_stream: '',
            date_range: dateRangeStart && dateRangeEnd
              ? { start: dateRangeStart, end: dateRangeEnd }
              : null,
            approved_performance_indicators: selectedIndicatorCodes.flatMap((code) =>
              getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)
            ),
            approved_performance_indicators_by_code: Object.fromEntries(
              selectedIndicatorCodes.map((code) => [
                code,
                getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean),
              ])
            ),
          }
        : docType === 'coverage_plan' && isIndicatorBasedLesson
          ? {
              artifact_type: 'indicator_based_lesson',
              exemplar_scope: 'single',
              approved_performance_indicators: selectedIndicatorCodes.flatMap((code) => getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)),
            }
        : docType === 'coverage_plan' && isExemplarCoveragePlan
          ? {
              artifact_type: 'coverage_plan',
              exemplar_scope: 'all',
              ...(currentLessonPerformanceIndicators.length
                ? { approved_performance_indicators_by_exemplar: resolveCoverageOutcomes(
                    currentLessonPerformanceIndicators, currentExemplars, coverageOverrides[currentIndicator.code],
                  ) }
                : {}),
            }
        : {
            lesson_number: Number(lessonNumber) || 1,
            total_lessons: Number(totalLessons) || 1,
            exemplar_scope: exemplarScope,
            approved_performance_indicators: selectedIndicatorCodes.flatMap((code) => getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)),
          }),
      duration_minutes: Number(durationMinutes) || 60,
      class_size: Number(classSize) || 35,
      teacher_notes: [
        teacherNotes.trim(),
        ...selectedIndicatorCodes.map((code) => {
          const pi = getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean);
          return pi.length ? `Performance indicators for ${code}:\n${pi.map((p) => `- ${p}`).join('\n')}` : '';
        }).filter(Boolean),
      ].filter(Boolean).join('\n\n'),
      teacher_source_material: teacherSourceMaterial,
    });
  };

  // Step validity checks
  const isStep1Valid = Boolean(docType);
  const isStep2Valid = Boolean(selectedLevel && selectedSubject);
  const isStep3Valid =
    Number.isInteger(Number(weekNumber)) && Number(weekNumber) >= 1 && Number(weekNumber) <= 53 &&
    Boolean((!dateRangeStart && !dateRangeEnd) || (
      dateRangeStart && dateRangeEnd && dateRangeEnd >= dateRangeStart
    ));
  const isStep4Valid = Boolean(selectedStrandCode && selectedSubStrandCode);
  const hasEnteredPerformanceIndicators = selectedIndicatorCodes.length > 0 &&
    selectedIndicatorCodes.every((code) => hasIndicatorPi(code));
  const canDraftWithAi = docType === 'learner_notes' || isIndicatorBasedLesson;
  const requiresPerformanceIndicators =
    docType === 'lesson_plan' || docType === 'learner_notes' ||
    (docType === 'coverage_plan' && isIndicatorBasedLesson);
  const isStep5Valid = docType === 'lesson_plan'
    ? selectedIndicatorCodes.length >= 1 && selectedIndicatorCodes.length <= 8 &&
      hasEnteredPerformanceIndicators
    : selectedIndicatorCodes.length === 1 &&
      (!requiresPerformanceIndicators || hasEnteredPerformanceIndicators) &&
      coveragePerformanceIndicatorsValid;
  const isStep6Valid = Number(durationMinutes) >= 30 && Number(durationMinutes) <= 120 &&
    (docType !== 'lesson_plan' || (
      lessonCountMode === 'ai_decide' ||
      (lessonCountMode === 'teacher_selected' &&
        Number(requestedLessonCount) >= 1 && Number(requestedLessonCount) <= 5)
    )) &&
    (docType !== 'lesson_plan' || teachingDays.length === 0 || (
      lessonCountMode !== 'teacher_selected' ||
      teachingDays.length === Number(requestedLessonCount)
    ));
  const isStep7Valid = Number(classSize) >= 5 && Number(classSize) <= 100;
  const poetrySourceContext = /\bpoem(?:s)?\b|\bpoetry\b|\bpoetic\b/i.test([
    ...selectedIndicators.map((indicator) => indicator.description || ''),
    ...selectedIndicators.flatMap((indicator) => indicator.exemplars || []),
    ...currentExemplars,
    targetPerformanceIndicator,
    teacherNotes,
    ...selectedIndicatorCodes.flatMap((code) => getIndicatorPiList(code)),
  ].join(' '));
  const isSourceMaterialValid =
    (!poetrySourceContext ||
      teacherSourceMaterial.mode === 'not_required' ||
      teacherSourceMaterial.type === 'poem') &&
    (teacherSourceMaterial.mode !== 'teacher_provided' ||
      Boolean(teacherSourceMaterial.content.trim()));
  const isAllValid = isLearnerNotes
    ? isStep1Valid && isStep2Valid && isStep4Valid && isStep5Valid && isSourceMaterialValid
    : isStep1Valid && isStep2Valid && isStep3Valid &&
      isStep4Valid && isStep5Valid && isStep6Valid && isStep7Valid && isSourceMaterialValid;
  useEffect(() => {
    const availableTypes = getSourceMaterialTypes(selectedSubject, {
      poetryContext: poetrySourceContext,
    });
    if (!availableTypes.some(({ value }) => value === teacherSourceMaterial.type)) {
      setTeacherSourceMaterial((current) => ({
        ...current,
        type: poetrySourceContext ? 'poem' : 'other',
      }));
    }
  }, [selectedSubject, poetrySourceContext, teacherSourceMaterial.type]);

  const canGoToStep = useCallback((step) => {
    const targetStep = isLearnerNotes
      ? ({ 3: 5, 4: 5, 7: 9, 8: 9 }[step] || step)
      : step;
    const hasTopic = Boolean(docType && selectedLevel && selectedSubject && selectedStrandCode && selectedSubStrandCode);
    const prerequisites = {
      1: true,
      2: Boolean(docType),
      3: Boolean(docType && selectedLevel && selectedSubject),
      4: Boolean(docType && selectedLevel && selectedSubject),
      5: Boolean(docType && selectedLevel && selectedSubject),
      6: hasTopic,
      7: hasTopic && isStep5Valid,
      8: hasTopic && isStep5Valid,
      9: hasTopic && isStep5Valid,
    };
    return Boolean(prerequisites[targetStep]);
  }, [isLearnerNotes, docType, selectedLevel, selectedSubject, selectedStrandCode, selectedSubStrandCode, isStep5Valid]);

  const validByStep = useMemo(() => ({
    1: isStep1Valid,
    2: isStep2Valid,
    3: isStep3Valid,
    4: true,
    5: isStep4Valid,
    6: isStep5Valid,
    7: isStep6Valid,
    8: isStep7Valid,
    9: isAllValid,
  }), [isStep1Valid, isStep2Valid, isStep3Valid, isStep4Valid, isStep5Valid, isStep6Valid, isStep7Valid, isAllValid]);

  const previousVisibleStep = visibleSteps[Math.max(0, progressStepIndex - 1)];

  if (loadingCatalog) {
    return (
      <div className="curriculum-card loading-state" role="status" aria-live="polite">
        <div className="spinner-orbit">
          <RefreshCw className="spin-icon" size={32} />
        </div>
        <h3>Loading Official NaCCA Curriculum...</h3>
        <p>Fetching classes and subjects catalogue from Genesis repository</p>
      </div>
    );
  }

  const historyControl = isPublic && docType === 'lesson_plan' ? (
    <div className="lesson-generation-history" ref={generationHistoryContainerRef}>
      <button
        ref={generationHistoryToggleRef}
        type="button"
        className={`lesson-generation-history-toggle${generationHistory.length === 0 ? ' is-empty-count' : ''}`}
        aria-expanded={isGenerationHistoryOpen}
        aria-controls="lesson-generation-history-panel"
        onClick={() => setIsGenerationHistoryOpen((open) => !open)}
      >
        <History size={15} aria-hidden="true" />
        <span>Recent settings</span>
        <small>{generationHistory.length}</small>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {isGenerationHistoryOpen && (
        <aside
          id="lesson-generation-history-panel"
          className={`lesson-generation-history-panel${generationHistory.length === 0 ? ' is-empty' : ''}`}
          aria-label="Recent lesson settings"
        >
          <header>
            <div>
              <strong>Recent lesson settings</strong>
              <p>Review settings from your previous plans.</p>
            </div>
            <button
              type="button"
              aria-label="Close recent lesson settings"
              onClick={() => {
                setIsGenerationHistoryOpen(false);
                generationHistoryToggleRef.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </header>
          <div className="lesson-generation-history-list">
            {generationHistory.length === 0 ? (
              <div className="lesson-generation-history-empty">
                <span className="lesson-generation-history-empty-icon"><History size={18} aria-hidden="true" /></span>
                <strong>No recent settings yet</strong>
                <span>Your saved lesson settings will appear here once you create one.</span>
                <button
                  type="button"
                  className="lesson-generation-history-empty-action"
                  onClick={() => setIsGenerationHistoryOpen(false)}
                >
                  Create your first lesson plan
                </button>
              </div>
            ) : generationHistory.map((entry) => (
              <details className="lesson-generation-history-entry" key={entry.id}>
                <summary>
                  <span>
                    <strong>{entry.subject || 'Lesson plan'}{entry.level ? ` · ${entry.level}` : ''}</strong>
                    <small>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.created_at))}</small>
                  </span>
                  <em className={`is-${entry.status || 'complete'}`}>
                    {entry.status === 'needs_review' ? 'Needs review' : entry.status === 'failed' ? 'Failed' : entry.status === 'generating' ? 'Generating' : 'Complete'}
                  </em>
                </summary>
                <dl>
                  <div><dt>Plan</dt><dd>{entry.weekly_plan ? 'Weekly lesson plan' : 'Lesson plan'}</dd></div>
                  {entry.term && <div><dt>Term</dt><dd>{entry.term}</dd></div>}
                  {entry.week_number && <div><dt>Week</dt><dd>{entry.week_number}</dd></div>}
                  {entry.class_stream && <div><dt>Class / stream</dt><dd>{entry.class_stream}</dd></div>}
                  {entry.lesson_count && <div><dt>Number of lessons</dt><dd>{entry.lesson_count}</dd></div>}
                  {entry.lesson_count_mode && <div><dt>Lesson count</dt><dd>{entry.lesson_count_mode === 'teacher_selected' ? 'Teacher selected' : 'AI decided'}</dd></div>}
                  {entry.teaching_days?.length > 0 && <div><dt>Teaching days</dt><dd>{entry.teaching_days.join(', ')}</dd></div>}
                  {entry.date_range?.start && <div><dt>Date range</dt><dd>{entry.date_range.start} – {entry.date_range.end}</dd></div>}
                  {entry.duration_minutes && <div><dt>Duration</dt><dd>{entry.duration_minutes} minutes</dd></div>}
                  {entry.class_size && <div><dt>Class size</dt><dd>{entry.class_size} learners</dd></div>}
                  {entry.indicator_codes?.length > 0 && <div><dt>Indicators</dt><dd>{entry.indicator_codes.join(', ')}</dd></div>}
                </dl>
              </details>
            ))}
          </div>
        </aside>
      )}
    </div>
  ) : null;

  return (
    <div className="learner-plan-wizard" ref={wizardTopRef} data-step-direction={stepDirection} data-active-step={activeStep}>
      <div className="wizard-main">
        <WizardBreadcrumbs
          activeStep={activeStep}
          canGoToStep={canGoToStep}
          classSize={classSize}
          currentStrand={currentStrand}
          currentSubStrand={currentSubStrand}
          docType={docType}
          durationMinutes={durationMinutes}
          goToStep={goToStep}
          isExemplarCoveragePlan={isExemplarCoveragePlan}
          isLearnerNotes={isLearnerNotes}
          levelOptions={levelOptions}
          rightSlot={historyControl}
          selectedIndicatorCodes={selectedIndicatorCodes}
          selectedLevel={selectedLevel}
          selectedSubject={selectedSubject}
          subjectOptions={subjectOptions}
          weekNumber={weekNumber}
        />
        {activeStep > 6 && requiresPerformanceIndicators && !hasEnteredPerformanceIndicators && (
          <div className="wizard-retry-banner" role="alert">
            <div className="retry-banner-text">
              <strong>Performance indicators required</strong>
              <p>Add at least one performance indicator for each selected NaCCA indicator before continuing.</p>
            </div>
            <button type="button" className="btn-retry-now" onClick={() => goToStep(6)}>
              Add performance indicators
            </button>
          </div>
        )}
       
        {/* -- STEP 1: DOCUMENT TYPE ---------------------------------- */}
        {activeStep === 1 && (
          <Step1MaterialType
            visibleStepsCount={visibleSteps.length}
            docType={docType}
            handleDocTypeChange={handleDocTypeChange}
            goToStep={goToStep}
          />
        )}
        {activeStep === 2 && (
          <Step2ClassSubject
            selectedLevel={selectedLevel}
            selectedSubject={selectedSubject}
            levelOptions={levelOptions}
            subjectOptions={subjectOptions}
            isChangingLevel={isChangingLevel}
            levelSelectRef={levelSelectRef}
            handleLevelChange={handleLevelChange}
            handleSubjectChange={handleSubjectChange}
            setIsChangingLevel={setIsChangingLevel}
            goToStep={goToStep}
            visibleSteps={visibleSteps}
            progressStepIndex={progressStepIndex}
            canGoToStep={canGoToStep}
          />
        )}

        {!isLearnerNotes && activeStep === 3 && (
          <Step3AcademicWeek
            weekNumber={weekNumber}
            dateRangeStart={dateRangeStart}
            dateRangeEnd={dateRangeEnd}
            handleUseCurrentWeek={handleUseCurrentWeek}
            setDateRangeStart={setDateRangeStart}
            setDateRangeEnd={setDateRangeEnd}
            handleWeekStartChange={handleWeekStartChange}
            setWeekNumber={setWeekNumber}
            isStep3Valid={isStep3Valid}
            loadingTree={loadingTree}
            goToStep={goToStep}
          />
        )}
        {!isLearnerNotes && activeStep === 4 && (
          <StepTermStream
            term={term}
            setTerm={setTerm}
            goToStep={goToStep}
          />
        )}
        {activeStep === 5 && (
          <Step4TopicCascade
            selectedSubject={selectedSubject}
            selectedLevel={selectedLevel}
            isLearnerNotes={isLearnerNotes}
            treeError={treeError}
            currentSubStrand={currentSubStrand}
            loadingTree={loadingTree}
            treeData={treeData}
            selectedStrandCode={selectedStrandCode}
            handleStrandChange={handleStrandChange}
            currentStrand={currentStrand}
            selectedSubStrandCode={selectedSubStrandCode}
            handleSubStrandChange={handleSubStrandChange}
            expandedStrandCode={expandedStrandCode}
            setExpandedStrandCode={setExpandedStrandCode}
            SelectionList={SelectionList}
            goToStep={goToStep}
          />
        )}
        {activeStep === 6 && (
          <Step5Indicators
            docType={docType}
            selectedIndicatorCodes={selectedIndicatorCodes}
            hasEnteredPerformanceIndicators={hasEnteredPerformanceIndicators}
            requiresPerformanceIndicators={requiresPerformanceIndicators}
            currentSubStrand={currentSubStrand}
            currentStrand={currentStrand}
            handleToggleAllStandards={toggleAllStandards}
            allStandardsCollapsed={(currentSubStrand?.content_standards || []).length > 0
              && (currentSubStrand?.content_standards || []).every((standard) => collapsedStandardCodes[standard.code])}
            setSelectedIndicatorCodes={setSelectedIndicatorCodes}
            setSelectedIndicatorCode={setSelectedIndicatorCode}
            setCollapsedStandardCodes={setCollapsedStandardCodes}
            setPerformanceIndicatorsExpanded={setPerformanceIndicatorsExpanded}
            setTargetPerformanceIndicator={setTargetPerformanceIndicator}
            setObjectiveApplied={setObjectiveApplied}
            indicatorGroups={indicatorGroups}
            handleIndicatorToggle={handleIndicatorToggle}
            getIndicatorPiList={getIndicatorPiList}
            setIndicatorPiList={setIndicatorPiList}
            addIndicatorPiItem={addIndicatorPiItem}
            updateIndicatorPiItem={updateIndicatorPiItem}
            removeIndicatorPiItem={removeIndicatorPiItem}
            handleAiSuggestIndicators={handleAiSuggestIndicators}
            aiSuggestingForCode={aiSuggestingForCode}
            currentExemplars={currentExemplars}
            coveragePerformanceIndicatorsValid={coveragePerformanceIndicatorsValid}
            isIndicatorBasedLesson={isIndicatorBasedLesson}
            coverageOverrides={coverageOverrides}
            updateCoverageOverride={updateCoverageOverride}
            subStrandIndicatorCount={subStrandIndicatorCount}
            mobileIndicatorsExpanded={mobileIndicatorsExpanded}
            setMobileIndicatorsExpanded={setMobileIndicatorsExpanded}
            activeStandardCode={activeStandardCode}
            setActiveStandardCode={setActiveStandardCode}
            isStep5Valid={isStep5Valid}
            isLearnerNotes={isLearnerNotes}
            goToStep={goToStep}
          />
        )}
        {!isLearnerNotes && activeStep === 7 && (
          <Step6TeachingTime
            docType={docType}
            lessonCountMode={lessonCountMode}
            setLessonCountMode={setLessonCountMode}
            requestedLessonCount={requestedLessonCount}
            setRequestedLessonCount={setRequestedLessonCount}
            teachingDays={teachingDays}
            setTeachingDays={setTeachingDays}
            durationMinutes={durationMinutes}
            setDurationMinutes={setDurationMinutes}
            hasOfficialExemplars={currentExemplars.length > 0}
            exemplarScope={exemplarScope}
            setExemplarScope={setExemplarScope}
            isStep6Valid={isStep6Valid}
            goToStep={goToStep}
            SelectionList={SelectionList}
          />
        )}
        {!isLearnerNotes && activeStep === 8 && (
          <Step7ClassDetails
            classSize={classSize}
            setClassSize={setClassSize}
            classSizeInputRef={classSizeInputRef}
            teacherNotes={teacherNotes}
            setTeacherNotes={setTeacherNotes}
            isStep7Valid={isStep7Valid}
            goToStep={goToStep}
          />
        )}
        {activeStep === 9 && (
          <Step8ReviewGenerate
            isLearnerNotes={isLearnerNotes}
            selectedLevel={selectedLevel}
            selectedSubject={selectedSubject}
            docType={docType}
            term={term}
            weekNumber={weekNumber}
            dateRangeStart={dateRangeStart}
            dateRangeEnd={dateRangeEnd}
            currentStrand={currentStrand}
            currentSubStrand={currentSubStrand}
            selectedIndicators={selectedIndicators}
            requiresPerformanceIndicators={requiresPerformanceIndicators}
            targetPerformanceIndicator={selectedIndicatorCodes.flatMap((code) => getIndicatorPiList(code)).join('\n')}
            coverageOutcomes={isExemplarCoveragePlan && currentLessonPerformanceIndicators.length === 1
              ? resolveCoverageOutcomes(currentLessonPerformanceIndicators, currentExemplars, coverageOverrides[currentIndicator.code])
              : null}
            coverageExemplars={currentExemplars}
            isIndicatorBasedLesson={isIndicatorBasedLesson}
            isExemplarCoveragePlan={isExemplarCoveragePlan}
            durationMinutes={durationMinutes}
            lessonCountMode={lessonCountMode}
            teachingDays={teachingDays}
            requestedLessonCount={requestedLessonCount}
            classSize={classSize}
            teacherNotes={teacherNotes}
            setTeacherNotes={setTeacherNotes}
            teacherSourceMaterial={teacherSourceMaterial}
            updateTeacherSourceMaterial={updateTeacherSourceMaterial}
            poetrySourceContext={poetrySourceContext}
            isSourceMaterialValid={isSourceMaterialValid}
            goToStep={goToStep}
            generateError={generateError}
            handleSubmit={handleSubmit}
            isGenerating={isGenerating}
            rateLimitBlocked={rateLimitBlocked}
            performanceIndicatorRateLimited={performanceIndicatorRateLimited}
            generationProgress={generationProgress}
          />
        )}

      </div>
      <WizardNavigationDock
        progressStepIndex={progressStepIndex}
        visibleSteps={visibleSteps}
        activeStep={activeStep}
        goToStep={goToStep}
        isGenerating={isGenerating}
        isLearnerNotes={isLearnerNotes}
        handleResetForm={handleResetForm}
        isDraftingPerformanceIndicators={isDraftingPerformanceIndicators}
        validByStep={validByStep}
        loadingTree={loadingTree}
        docType={docType}
        isExemplarCoveragePlan={isExemplarCoveragePlan}
        generateError={generateError}
        handleSubmit={handleSubmit}
        isAllValid={isAllValid}
        rateLimitBlocked={rateLimitBlocked}
        performanceIndicatorRateLimited={performanceIndicatorRateLimited}
        needsPerformanceIndicators={requiresPerformanceIndicators && selectedIndicatorCodes.length > 0 && !hasEnteredPerformanceIndicators}
        onAddIndicatorsClick={handleAddIndicatorsClick}
      />
      <NetlifyErrorBar
        error={generateError || treeError || performanceIndicatorError}
        onDismiss={() => {
          if (generateError && onClearError) onClearError();
          if (treeError) setTreeError(null);
          if (performanceIndicatorError) setPerformanceIndicatorError('');
        }}
        onRetry={
          generateError && onRetry
            ? onRetry
            : treeError && selectedSubject && selectedLevel
              ? () => loadTree(selectedSubject, selectedLevel)
              : null
        }
      />
    </div>
  );
}
