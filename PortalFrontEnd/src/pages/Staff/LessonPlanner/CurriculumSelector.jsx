import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  ChevronsDown,
  ChevronsUp,
  CheckSquare,
  Edit3,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Plus,
  X,
  GraduationCap,
  CalendarDays,
} from 'lucide-react';
import { fetchCurriculumCatalog, fetchCurriculumTree, generateLearnerNotesIndicators, generateIndicatorBasedLessonIndicators, suggestPerformanceIndicators } from '../../../api/staff/lessons';
import { generateLearnerNotesIndicatorsPublic, generateIndicatorBasedLessonIndicatorsPublic, suggestPerformanceIndicatorsPublic } from '../../../api/public/lessons';
import { playSound } from '../../../utils/soundEngine';
import NetlifyErrorBar from './components/NetlifyErrorBar';
import './CurriculumSelector.css';

const DRAFT_STORAGE_KEY = 'genesis_learner_plan_draft';
const WEEK_PREFERENCES_STORAGE_KEY = 'genesis_lesson_week_preferences';
const WIZARD_STEP_VERSION = 4;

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
              {option.description && <span className="wizard-choice-option-description">{option.description}</span>}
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

const getCurrentWeekDates = () => {
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const friday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 4);
  return { start: formatDateInput(monday), end: formatDateInput(friday) };
};

const loadWeekPreferences = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(WEEK_PREFERENCES_STORAGE_KEY) || '{}');
    return {
      term: typeof saved.term === 'string' ? saved.term : '',
      classStream: typeof saved.classStream === 'string' ? saved.classStream : '',
    };
  } catch {
    return { term: '', classStream: '' };
  }
};

const loadSavedDraft = () => {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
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
  { id: 4, label: 'Topic' },
  { id: 5, label: 'Indicators' },
  { id: 6, label: 'Teaching Time' },
  { id: 7, label: 'Class Details' },
  { id: 8, label: 'Review & Generate' },
];

const LEARNER_NOTES_STEPS = [
  { id: 1, label: 'Material Type' },
  { id: 2, label: 'Class & Subject' },
  { id: 4, label: 'Topic' },
  { id: 5, label: 'Indicators' },
  { id: 8, label: 'Review & Generate' },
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
  rateLimitBlocked = false
}) {
  const storedDraft = useMemo(() => loadSavedDraft(), []);
  const weekPreferences = useMemo(() => loadWeekPreferences(), []);
  const defaultWeekDates = useMemo(() => getCurrentWeekDates(), []);
  const initialDraft = initialDocType && storedDraft?.docType !== initialDocType
    ? null
    : storedDraft;
  const startsWithLearnerNotes = (initialDocType || initialDraft?.docType) === 'learner_notes';

  // Clamp the restored draft step to the current wizard.
  const [activeStep, setActiveStep] = useState(() => {
    const s = initialDraft?.activeStep;
    const restoredStep = initialDraft?.wizardStepVersion === WIZARD_STEP_VERSION
      ? s
      : initialDraft?.wizardStepVersion === 3
        ? s
        : initialDraft?.wizardStepVersion === 2
        ? (s === 7 ? 8 : s)
        : s >= 3 && s <= 6 ? s + 1 : s;
    if (startsWithLearnerNotes && [3, 6, 7].includes(restoredStep)) {
      return restoredStep === 3 ? 4 : 8;
    }
    return (restoredStep >= 1 && restoredStep <= 8) ? restoredStep : 1;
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
  const [classStream, setClassStream] = useState(initialDraft?.classStream || weekPreferences.classStream);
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
    Array.isArray(initialDraft?.approvedPerformanceIndicators)
      ? initialDraft.approvedPerformanceIndicators.join('\n')
      : '',
  );
  const [isDraftingPerformanceIndicators, setIsDraftingPerformanceIndicators] = useState(false);
  const [performanceIndicatorError, setPerformanceIndicatorError] = useState('');
  const [performanceIndicatorRetryAfter, setPerformanceIndicatorRetryAfter] = useState(null);
  const [performanceIndicatorRateLimited, setPerformanceIndicatorRateLimited] = useState(false);
  const [durationMinutes, setDurationMinutes] = useState(initialDraft?.durationMinutes || 60);
  const [classSize, setClassSize] = useState(initialDraft?.classSize || 35);
  const [teacherNotes, setTeacherNotes] = useState(initialDraft?.teacherNotes || '');
  const [docType, setDocType] = useState(initialDocType || initialDraft?.docType || 'lesson_plan');
  const [aiSuggestingForCode, setAiSuggestingForCode] = useState(null);
  const [isAddingForCode, setIsAddingForCode] = useState(null);
  const [newPiText, setNewPiText] = useState('');

  const [isEditingObjective, setIsEditingObjective] = useState(false);
  const [objectiveApplied, setObjectiveApplied] = useState(Boolean(initialDraft?.performanceIndicatorsApproved));
  const [performanceIndicatorsExpanded, setPerformanceIndicatorsExpanded] = useState(
    Boolean(initialDraft?.approvedPerformanceIndicators?.length)
  );
  const isLearnerNotes = docType === 'learner_notes';
  const visibleSteps = isLearnerNotes ? LEARNER_NOTES_STEPS : LESSON_PLAN_STEPS;
  const progressStepIndex = Math.max(0, visibleSteps.findIndex((step) => step.id === activeStep));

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

  // Navigate to a step and always scroll wizard top into view
  const goToStep = useCallback((step) => {
    const targetStep = isLearnerNotes
      ? ({ 3: 4, 6: 8, 7: 8 }[step] || step)
      : step;
    setStepDirection(targetStep < activeStepRef.current ? 'backward' : 'forward');
    activeStepRef.current = targetStep;
    setActiveStep(targetStep);
    playSound('navigate');
    // Allow React to paint the new step before scrolling
    requestAnimationFrame(() => {
      if (wizardTopRef.current) {
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        wizardTopRef.current.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    });
  }, [isLearnerNotes]);

  const handleResetForm = () => {
    if (isGenerating || isDraftingPerformanceIndicators) return;
    const confirmed = window.confirm('Start a new form? This clears the selections and entries in your current draft.');
    if (!confirmed) return;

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
    setClassStream('');
    setDateRangeStart(week.start);
    setDateRangeEnd(week.end);
    setLessonCountMode('ai_decide');
    setRequestedLessonCount(3);
    setTeachingDays([]);
    setLessonNumber(1);
    setTotalLessons(1);
    setExemplarScope('single');
    setTargetPerformanceIndicator('');
    setIsDraftingPerformanceIndicators(false);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorRetryAfter(null);
    setPerformanceIndicatorRateLimited(false);
    setDurationMinutes(60);
    setClassSize(35);
    setTeacherNotes('');
    setDocType(initialDocType || 'lesson_plan');
    setIsEditingObjective(false);
    setObjectiveApplied(false);
    if (onClearError) onClearError();
    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Keep reset usable when browser storage is unavailable.
    }
    wizardTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Auto-focus primary field when step changes
  useEffect(() => {
    if (activeStep === 2 && levelSelectRef.current) {
      levelSelectRef.current.focus();
    } else if (activeStep === 7 && classSizeInputRef.current) {
      classSizeInputRef.current.focus();
    }
  }, [activeStep]);

  // If parent reports a generation error / timeout, go to review and retry.
  useEffect(() => {
    if (generateError) {
      goToStep(8);
    }
  }, [generateError, goToStep]);

  // Persist draft to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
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
        approvedPerformanceIndicators: targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean),
        performanceIndicatorsApproved: objectiveApplied,
        objectiveApplied,
        durationMinutes,
        classSize,
        teacherNotes,
        docType,
        term,
        classStream,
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
    targetPerformanceIndicator, objectiveApplied, durationMinutes,
    classSize, teacherNotes, docType, term, classStream, dateRangeStart,
    dateRangeEnd, lessonCountMode, requestedLessonCount, teachingDays,
  ]);

  useEffect(() => {
    try {
      const preferences = {};
      if (term.trim()) preferences.term = term.trim();
      if (classStream.trim()) preferences.classStream = classStream.trim();
      if (Object.keys(preferences).length) {
        localStorage.setItem(WEEK_PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
      } else {
        localStorage.removeItem(WEEK_PREFERENCES_STORAGE_KEY);
      }
    } catch {
      // Keep the planner usable when browser storage is unavailable.
    }
  }, [term, classStream]);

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
    setObjectiveApplied(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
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
    setObjectiveApplied(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    if (activeStep === 2) goToStep(isLearnerNotes ? 4 : 3);
  };

  const handleWeekStartChange = (value) => {
    setDateRangeStart(value);
    if (value) setWeekNumber(getCalendarWeekNumber(value));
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

  // Responsive breadcrumbs ref and auto-scroll
  const breadcrumbsNavRef = useRef(null);
  useEffect(() => {
    if (breadcrumbsNavRef.current) {
      breadcrumbsNavRef.current.scrollTo({
        left: breadcrumbsNavRef.current.scrollWidth,
        behavior: 'smooth',
      });
    }
  }, [activeStep, selectedLevel, selectedSubject, selectedStrandCode, selectedSubStrandCode]);

  const breadcrumbItems = useMemo(() => {
    const items = [];
    const levelLabel = levelOptions.find((o) => o.value === selectedLevel)?.label || selectedLevel;
    const subjectLabel = subjectOptions.find((o) => o.value === selectedSubject)?.label || selectedSubject;

    if (selectedLevel) {
      items.push({
        id: 'level',
        label: levelLabel,
        step: 2,
        canClick: activeStep > 2,
      });
    }
    if (selectedSubject) {
      items.push({
        id: 'subject',
        label: subjectLabel,
        step: 2,
        canClick: activeStep > 2,
      });
    }
    if (currentStrand?.name) {
      items.push({
        id: 'strand',
        label: currentStrand.name,
        step: 3,
        canClick: activeStep > 3,
      });
    }
    if (currentSubStrand?.name) {
      items.push({
        id: 'substrand',
        label: currentSubStrand.name,
        step: 4,
        canClick: activeStep > 4,
      });
    }

    if (items.length > 0) {
      items[items.length - 1].isActive = true;
    }

    return items;
  }, [selectedLevel, selectedSubject, currentStrand, currentSubStrand, levelOptions, subjectOptions, activeStep]);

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
  const isIndicatorBasedLesson = docType === 'coverage_plan' && Boolean(currentIndicator) &&
    !(currentIndicator.exemplars || []).some((exemplar) => String(exemplar).trim());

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
  const setIndicatorPi = (code, value) => {
    const blocks = targetPerformanceIndicator ? targetPerformanceIndicator.split('\n---\n') : [];
    const existing = blocks.findIndex((block) => block.startsWith(`[${code}]\n`));
    const newBlock = `[${code}]\n${value}`;
    if (existing >= 0) {
      blocks[existing] = newBlock;
    } else {
      blocks.push(newBlock);
    }
    setTargetPerformanceIndicator(blocks.filter((b) => b.trim()).join('\n---\n'));
    setObjectiveApplied(false);
  };

  const getIndicatorPiList = useCallback((code) => {
    const raw = getIndicatorPi(code);
    if (!raw || !raw.trim()) return [];
    return raw.split('\n').map((item) => item.trim()).filter(Boolean);
  }, [targetPerformanceIndicator]);

  const setIndicatorPiList = useCallback((code, items) => {
    const cleanItems = (items || []).map((i) => i.trim()).filter(Boolean);
    setIndicatorPi(code, cleanItems.join('\n'));
  }, [targetPerformanceIndicator]);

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
            <span className="content-standard-desc">{standard.description}</span>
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
                {standardIndicators.length} {standardIndicators.length === 1 ? 'indicator' : 'indicators'}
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
      <span className="pi-card-title">Performance Indicators (Optional)</span>
      <span className="pi-card-subtitle">Define what learners will do, or let AI suggest from the curriculum</span>
    </div>

    {/* List of items */}
    {getIndicatorPiList(indicator.code).length > 0 && (
      <div className="pi-list-container">
        {getIndicatorPiList(indicator.code).map((item, index) => (
          <div key={index} className="pi-list-item">
            <span className="pi-item-number">{index + 1}</span>
            <input
              type="text"
              className="pi-item-input"
              value={item}
              onChange={(e) => updateIndicatorPiItem(indicator.code, index, e.target.value)}
              placeholder="e.g. Learners can..."
            />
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
        ))}
      </div>
    )}

    {/* Inline Add Input if currently adding */}
    {isAddingForCode === indicator.code ? (
      <div className="pi-add-row">
        <input
          type="text"
          className="pi-add-input"
          value={newPiText}
          onChange={(e) => setNewPiText(e.target.value)}
          placeholder="e.g. Learners can describe..."
          autoFocus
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
        disabled={aiSuggestingForCode === indicator.code}
        onClick={() => handleAiSuggestIndicators(indicator)}
      >
        {aiSuggestingForCode === indicator.code ? (
          <>
            <RefreshCw size={14} className="spin-icon" />
            <span>AI is drafting indicators...</span>
          </>
        ) : (
          <>
            <Sparkles size={14} />
            <span>{getIndicatorPiList(indicator.code).length > 0 ? '✨ Suggest more with AI' : '✨ Suggest with AI'}</span>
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

    {/* Quick stems when adding */}
    {isAddingForCode === indicator.code && (
      <div className="pi-quick-chips" role="group" aria-label="Quick stems">
        <span className="pi-chips-prefix">Quick stems:</span>
        {['Learners can identify', 'Learners can classify', 'Learners can explain', 'Learners can demonstrate'].map((stem) => (
          <button
            key={stem}
            type="button"
            className="btn-quick-chip"
            onClick={() => setNewPiText((prev) => (prev ? `${prev} ${stem.replace('Learners can ', '')}` : `${stem} `))}
          >
            + {stem.replace('Learners can ', '')}...
          </button>
        ))}
      </div>
    )}

    {getIndicatorPiList(indicator.code).length === 0 && isAddingForCode !== indicator.code && (
      <span className="inline-pi-hint">
        Optional suggestion: Click &quot;Suggest with AI&quot; to auto-generate textbook outcomes, or add custom ones.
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
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    if (activeStep === 4) goToStep(5);
  };

  const handleIndicatorToggle = (code) => {
    const next = selectedIndicatorCodes.includes(code)
      ? selectedIndicatorCodes.filter((selected) => selected !== code)
      : [...selectedIndicatorCodes, code];
    const nextPrimary = next[0] || '';
    if (nextPrimary !== selectedIndicatorCode) {
      setTargetPerformanceIndicator('');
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
      setObjectiveApplied(false);
      setIsEditingObjective(false);
      setPerformanceIndicatorError('');
    }
    if (nextType !== 'lesson_plan' && selectedIndicatorCodes.length > 1) {
      const [firstCode] = selectedIndicatorCodes;
      setSelectedIndicatorCodes([firstCode]);
      setSelectedIndicatorCode(firstCode);
      setTargetPerformanceIndicator('');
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

    if (onClearError) onClearError();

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
            class_stream: classStream.trim(),
            date_range: dateRangeStart && dateRangeEnd
              ? { start: dateRangeStart, end: dateRangeEnd }
              : null,
            approved_performance_indicators: selectedIndicatorCodes.flatMap((code) =>
              getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)
            ),
          }
        : docType === 'coverage_plan' && isIndicatorBasedLesson
          ? {
              artifact_type: 'indicator_based_lesson',
              exemplar_scope: 'single',
              approved_performance_indicators: selectedIndicatorCodes.flatMap((code) => getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)),
            }
        : docType === 'coverage_plan'
          ? { artifact_type: 'coverage_plan', exemplar_scope: 'all' }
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
  const requiresPerformanceIndicators = false;
  const isStep5Valid = docType === 'lesson_plan'
    ? selectedIndicatorCodes.length >= 1 && selectedIndicatorCodes.length <= 8
    : selectedIndicatorCodes.length === 1;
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
  const isAllValid = isLearnerNotes
    ? isStep1Valid && isStep2Valid && isStep4Valid && isStep5Valid
    : isStep1Valid && isStep2Valid && isStep3Valid &&
      isStep4Valid && isStep5Valid && isStep6Valid && isStep7Valid;

  const validByStep = {
    1: isStep1Valid,
    2: isStep2Valid,
    3: isStep3Valid,
    4: isStep4Valid,
    5: isStep5Valid,
    6: isStep6Valid,
    7: isStep7Valid,
    8: isAllValid,
  };

  const stepCompleted = (id) => {
    if (id === 1) return isStep1Valid;
    if (id === 2) return isStep2Valid;
    if (id === 3) return isStep3Valid;
    if (id === 4) return isStep4Valid;
    if (id === 5) return isStep5Valid;
    if (id === 6) return isStep6Valid;
    if (id === 7) return isStep7Valid;
    if (id === 8) return isAllValid && !isGenerating;
    return false;
  };

  const canGoToStep = (step) => {
    const index = visibleSteps.findIndex((item) => item.id === step);
    if (index < 0) return false;
    return visibleSteps.slice(0, index).every((item) => validByStep[item.id]);
  };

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

  return (
    <div className="learner-plan-wizard" ref={wizardTopRef} data-step-direction={stepDirection}>
      <div className="wizard-main">
        {/* Ultra-Responsive Breadcrumbs */}
        {breadcrumbItems.length > 0 && (
          <nav className="wizard-breadcrumbs" ref={breadcrumbsNavRef} aria-label="Curriculum path">
            {breadcrumbItems.map((item, index) => (
              <React.Fragment key={item.id}>
                {index > 0 && (
                  <span className="breadcrumb-separator" aria-hidden="true">
                    /
                  </span>
                )}
                {item.canClick && !item.isActive ? (
                  <button
                    type="button"
                    className="breadcrumb-btn"
                    onClick={() => goToStep(item.step)}
                    title={`Jump back to ${item.label}`}
                    aria-label={`Jump back to ${item.label}`}
                  >
                    <span className="breadcrumb-text">{item.label}</span>
                  </button>
                ) : (
                  <span
                    className={`breadcrumb-segment ${item.isActive ? 'breadcrumb-segment--active' : ''}`}
                    aria-current={item.isActive ? 'step' : undefined}
                    title={item.label}
                  >
                    <span className="breadcrumb-text">{item.label}</span>
                  </span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
       
        {/* -- STEP 1: DOCUMENT TYPE ---------------------------------- */}
        {activeStep === 1 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
           
              <h2 className="step-section-title">What would you like to create?</h2>
       
            </div>

            <div className="experience-types-grid" role="radiogroup" aria-label="Material types">
              {/* Card 1: Weekly Teacher Lesson Plan */}
              <button
                type="button"
                className={`experience-type-card card--lesson-plan ${docType === 'lesson_plan' ? 'is-active' : ''}`}
                role="radio"
                aria-checked={docType === 'lesson_plan'}
                onClick={() => handleDocTypeChange('lesson_plan')}
                onDoubleClick={() => goToStep(2)}
              >
                <div className="card-top-row">
                  <div className="card-top-identity">
                    <div className="experience-type-icon icon--indigo"><CalendarDays size={22} /></div>
                    <span className="card-audience-badge badge--indigo"><Users size={12} /><span>FOR TEACHERS • WEEKLY</span></span>
                  </div>
                  <span className="card-radio-indicator">
                    {docType === 'lesson_plan' && <Check size={12} strokeWidth={3} />}
                  </span>
                </div>
                <div className="card-main-row">
                  <div className="card-copy-block">
                    <h3 className="experience-type-title">Weekly Lesson Plan</h3>
                    <p className="experience-type-desc">
                      Plan a week of teaching with learning objectives, lesson starters, activities and assessments based on your selected NaCCA indicators.
                    </p>
                  </div>
                </div>
                <div className="card-feature-chips">
                  <span className="feature-chip">1–5 Lessons</span>
                  <span className="feature-chip">GES-aligned</span>
                </div>
              </button>

              {/* Card 2: Learner Study Notes & Exercises */}
              <button
                type="button"
                className={`experience-type-card card--learner-notes ${docType === 'learner_notes' ? 'is-active' : ''}`}
                role="radio"
                aria-checked={docType === 'learner_notes'}
                onClick={() => handleDocTypeChange('learner_notes')}
                onDoubleClick={() => goToStep(2)}
              >
                <div className="card-top-row">
                  <div className="card-top-identity">
                    <div className="experience-type-icon icon--emerald"><GraduationCap size={22} /></div>
                    <span className="card-audience-badge badge--emerald"><GraduationCap size={12} /><span>FOR LEARNERS • SELF-STUDY</span></span>
                  </div>
                  <span className="card-radio-indicator">
                    {docType === 'learner_notes' && <Check size={12} strokeWidth={3} />}
                  </span>
                </div>
                <div className="card-main-row">
                  <div className="card-copy-block">
                    <h3 className="experience-type-title">Study Notes &amp; Exercises</h3>
                    <p className="experience-type-desc">
                      Create learner-friendly explanations, summaries and practice questions for a selected NaCCA indicator.
                    </p>
                  </div>
                </div>
                <div className="card-feature-chips">
                  <span className="feature-chip">Study notes</span>
                  <span className="feature-chip">Practice questions</span>
                  <span className="feature-chip">Revision</span>
                </div>
              </button>

              {/* Card 3: Full Indicator Coverage Plan */}
              <button
                type="button"
                className={`experience-type-card card--coverage-plan ${docType === 'coverage_plan' ? 'is-active' : ''}`}
                role="radio"
                aria-checked={docType === 'coverage_plan'}
                onClick={() => handleDocTypeChange('coverage_plan')}
                onDoubleClick={() => goToStep(2)}
              >
                <div className="card-top-row">
                  <div className="card-top-identity">
                    <div className="experience-type-icon icon--purple"><Layers size={22} /></div>
                    <span className="card-audience-badge badge--purple"><Layers size={12} /><span>FOR TEACHING • FULL COVERAGE</span></span>
                  </div>
                  <span className="card-radio-indicator">
                    {docType === 'coverage_plan' && <Check size={12} strokeWidth={3} />}
                  </span>
                </div>
                <div className="card-main-row">
                  <div className="card-copy-block">
                    <h3 className="experience-type-title">Complete Indicator Guide</h3>
                    <p className="experience-type-desc">
                      Work through every curriculum exemplar under one indicator with detailed explanations and teaching guidance.
                    </p>
                  </div>
                </div>
                <div className="card-feature-chips">
                  <span className="feature-chip">All exemplars</span>
                  <span className="feature-chip">Full coverage</span>
                  <span className="feature-chip">Mastery support</span>
                </div>
              </button>
            </div>

          </div>
        )}

        {/* -- STEP 2: CLASS & SUBJECT -------------------------------- */}
        {activeStep === 2 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Which class and subject?</h2>
              <p className="step-section-desc">Choose a class and subject. Selecting a subject takes you straight to the academic week.</p>
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--blue">
                    <BookOpen size={18} />
                  </div>
                  <span className="field-card-title">Subject &amp; Class Level</span>
                  {selectedLevel && selectedSubject ? (
                    <span className="field-card-pill field-card-pill--success">
                      <Check size={12} strokeWidth={2.8} /> {selectedLevel} &bull; {selectedSubject}
                    </span>
                  ) : (
                    <span className="field-card-pill field-card-pill--red">
                      <AlertCircle size={12} strokeWidth={2.4} /> * Required
                    </span>
                  )}
                </div>

                <div className="curriculum-choice-section" aria-labelledby="curriculum-level-label">
                  <div className="curriculum-choice-heading">
                    <span id="curriculum-level-label" className="selector-label">1. Choose a class</span>
                    <span>{selectedLevel || 'Select your learners’ level'}</span>
                  </div>
                  <div className={`curriculum-level-grid${selectedLevel && !isChangingLevel ? ' is-collapsed' : ''}`} role="group" aria-labelledby="curriculum-level-label">
                    {levelOptions.map((name, index) => (
                      <button
                        type="button"
                        key={name}
                        ref={index === 0 ? levelSelectRef : undefined}
                        className={`curriculum-choice-card curriculum-level-card${selectedLevel === name ? ' is-selected' : ''}`}
                        aria-pressed={selectedLevel === name}
                        onClick={() => handleLevelChange(name)}
                      >
                        {selectedLevel === name && <span className="curriculum-choice-mark" aria-hidden="true"><Check size={15} /></span>}
                        <span className="curriculum-level-number" aria-hidden="true">{name.match(/\d+/)?.[0] || name.slice(0, 1)}</span>
                        <span className="curriculum-choice-name">{name}</span>
                      </button>
                    ))}
                  </div>
                  {selectedLevel && !isChangingLevel && (
                    <div className="curriculum-selected-level">
                      <span><Check size={15} aria-hidden="true" /><strong>{selectedLevel}</strong> selected</span>
                      <button type="button" onClick={() => setIsChangingLevel(true)}>Change class</button>
                    </div>
                  )}
                </div>
                <div className={`curriculum-choice-section${!selectedLevel ? ' is-locked' : ''}`} aria-labelledby="curriculum-subject-label">
                  <div className="curriculum-choice-heading">
                    <span id="curriculum-subject-label" className="selector-label">2. Choose a subject</span>
                    <span>{selectedLevel ? `Choose from ${subjectOptions.length} subjects for ${selectedLevel}` : 'Choose a class to see its subjects'}</span>
                  </div>
                  {selectedLevel ? (
                    <div className="curriculum-subject-grid" role="group" aria-labelledby="curriculum-subject-label">
                      {subjectOptions.map((name) => (
                        <button type="button" key={name} className={`curriculum-choice-card curriculum-subject-card${selectedSubject === name ? ' is-selected' : ''}`} aria-pressed={selectedSubject === name} onClick={() => handleSubjectChange(name)}>
                          <span className="curriculum-subject-initial" aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
                          <span className="curriculum-choice-name">{name}</span>
                          {selectedSubject === name && <Check size={17} className="curriculum-subject-check" aria-hidden="true" />}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="curriculum-subject-placeholder"><BookOpen size={18} /><span>Your class subjects will appear here.</span></div>
                  )}
                </div>
              </div>

            </div>

            <div className="wizard-step-footer">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(1)}><ArrowLeft size={16} /><span>Back</span></button>
            </div>
          </div>
        )}

        {!isLearnerNotes && activeStep === 3 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Which week are you planning for?</h2>
              <p className="step-section-desc">We’ve suggested this calendar week. Change the dates or week number to match your school timetable.</p>
            </div>
            <div className="compact-field-card">
              <div className="academic-week-summary" aria-live="polite">
                <div><span>Planning for</span><strong>Week {weekNumber}{dateRangeStart && dateRangeEnd ? ` · ${formatDateLabel(dateRangeStart)}–${formatDateLabel(dateRangeEnd)}` : ''}</strong></div>
                <div className="week-quick-actions">
                  <button type="button" className="week-current-button" onClick={handleUseCurrentWeek}>Use this week</button>
                  {(dateRangeStart || dateRangeEnd) && <button type="button" className="week-clear-button" onClick={() => { setDateRangeStart(''); setDateRangeEnd(''); }}>Clear dates</button>}
                </div>
              </div>
              <div className="academic-week-fields">
                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-date-start">Dates for this plan (optional)</label>
                  <div className="date-range-inputs">
                    <input id="planner-date-start" type="date" value={dateRangeStart} onChange={(event) => handleWeekStartChange(event.target.value)} className="logistics-input" aria-label="Week start date" />
                    <span aria-hidden="true">to</span>
                    <input type="date" value={dateRangeEnd} onChange={(event) => setDateRangeEnd(event.target.value)} className="logistics-input" aria-label="Week end date" />
                  </div>
                  {Boolean(dateRangeStart) !== Boolean(dateRangeEnd) && <p className="weekly-indicator-warning">Enter both dates, or clear both dates.</p>}
                  {dateRangeStart && dateRangeEnd && dateRangeEnd < dateRangeStart && <p className="weekly-indicator-warning">The end date must not be before the start date.</p>}
                </div>
                <div className="selector-field academic-week-number-field">
                  <label className="selector-label" htmlFor="planner-week">Week number</label>
                  <input id="planner-week" type="number" min="1" max="53" value={weekNumber} onChange={(event) => setWeekNumber(event.target.value)} className="logistics-input" />
                  <span className="selector-hint">Suggested from the start date; change it if your school counts weeks differently.</span>
                </div>
              </div>
              <details className="academic-week-details">
                <summary>
                  <span>Term and class stream</span>
                  {(term || classStream) && <small>{[term, classStream].filter(Boolean).join(' · ')}</small>}
                </summary>
                <div className="academic-week-details-fields">
                  <div className="selector-field"><label className="selector-label" htmlFor="planner-term">Academic term (optional)</label><input id="planner-term" maxLength={80} value={term} onChange={(event) => setTerm(event.target.value)} className="logistics-input" placeholder="e.g. Term 1" /></div>
                  <div className="selector-field"><label className="selector-label" htmlFor="planner-stream">Class / stream (optional)</label><input id="planner-stream" maxLength={80} value={classStream} onChange={(event) => setClassStream(event.target.value)} className="logistics-input" placeholder="e.g. Basic 5 Blue" /></div>
                </div>
              </details>
            </div>
            <div className="wizard-step-footer step-footer-split mt-4"><button type="button" className="btn-wizard-back" onClick={() => goToStep(2)}><ArrowLeft size={16} /><span>Back to class &amp; subject</span></button><button type="button" className="btn-wizard-next" disabled={!isStep3Valid || loadingTree} onClick={() => goToStep(4)}><span>Continue to topic</span><ArrowRight size={17} /></button></div>
          </div>
        )}

        {/* -- STEP 4: CURRICULUM AREA ------------------------------- */}
        {activeStep === 4 && (
          <div className="wizard-step-container topic-cascade-container">
            <div className="topic-card-surface">
              {/* Header row */}
              <div className="topic-header-row">
                <div className="topic-header-text">
                  <h2 className="topic-main-title">Choose a topic</h2>
                  <p className="topic-main-subtitle">Strand and sub-strand</p>
                </div>
                {(currentSubStrand || currentStrand) && (
                  <div className="topic-selected-badge" aria-live="polite">
                    {(currentSubStrand || currentStrand).code} selected
                  </div>
                )}
              </div>

              {/* 2-Column Grid */}
              <div className="topic-two-columns">
                {/* Column 1: Curriculum Strand */}
                <div className="topic-column">
                  <h3 className="topic-col-heading">1. Curriculum strand</h3>
                  {loadingTree ? (
                    <div className="topic-loading-box">
                      <span className="topic-loading-spinner" />
                      <span>Loading syllabus strands…</span>
                    </div>
                  ) : treeData?.strands?.length ? (
                    <div className="topic-options-list" role="radiogroup" aria-label="Curriculum strand">
                      {treeData.strands.map((strand) => {
                        const isSelected = selectedStrandCode === strand.code;
                        return (
                          <button
                            key={strand.code}
                            type="button"
                            className={`topic-card-item ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => handleStrandChange(strand.code)}
                            role="radio"
                            aria-checked={isSelected}
                          >
                            <div className="topic-card-info">
                              <span className="topic-code-pill">{strand.code}</span>
                              <span className="topic-title-text">{strand.name}</span>
                            </div>
                            {isSelected && (
                              <div className="topic-check-circle" aria-hidden="true">
                                <Check size={13} strokeWidth={3} />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="topic-muted-hint">Select a class and subject to load the available strands.</p>
                  )}
                </div>

                {/* Column 2: Sub-strand */}
                <div className="topic-column">
                  <h3 className="topic-col-heading">2. Sub-strand</h3>
                  {currentStrand?.sub_strands?.length ? (
                    <>
                      <div className="topic-options-list" role="radiogroup" aria-label="Sub-strand">
                        {currentStrand.sub_strands.map((sub) => {
                          const isSelected = selectedSubStrandCode === sub.code;
                          const indicatorCount = sub.indicator_count ?? (
                            sub.content_standards?.reduce((acc, cs) => acc + (cs.indicators?.length || 0), 0) ||
                            sub.indicators?.length || 0
                          );
                          return (
                            <button
                              key={sub.code}
                              type="button"
                              className={`topic-card-item topic-card-item--substrand ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => handleSubStrandChange(sub.code)}
                              role="radio"
                              aria-checked={isSelected}
                            >
                              <div className="topic-card-info">
                                <span className="topic-code-pill">{sub.code}</span>
                                <div className="topic-title-stack">
                                  <span className="topic-title-text">{sub.name}</span>
                                  <span className="topic-indicator-count">
                                    {indicatorCount > 0 ? `${indicatorCount} indicators` : '[n] indicators'}
                                  </span>
                                </div>
                              </div>
                              {isSelected && (
                                <div className="topic-check-circle" aria-hidden="true">
                                  <Check size={13} strokeWidth={3} />
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="topic-dashed-hint">
                        Next you will choose an indicator under{' '}
                        <strong>{currentSubStrand?.code || currentStrand.code}</strong>.
                        Change the strand above to see other sub-strands.
                      </div>
                    </>
                  ) : (
                    <p className="topic-muted-hint">Choose a strand on the left to see its sub-strands.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* -- STEP 5: INDICATORS FOR THE WEEK ----------------------- */}
        {activeStep === 5 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">
                {docType === 'lesson_plan' ? 'Which NaCCA learning indicators are you teaching this week?' : 'Choose one NaCCA learning indicator'}
              </h2>
              <p className="step-section-desc">
                {docType === 'lesson_plan'
                  ? 'Choose the official NaCCA learning indicators you are responsible for teaching this week. Nothing is preselected; select only the indicators you want included. You can deduce and enter your performance indicators below, and review lesson objectives before final generation.'
                  : docType === 'coverage_plan'
                    ? 'Choose one NaCCA learning indicator. Coverage mode will create one complete lesson for each official exemplar.'
                    : 'Choose one NaCCA learning indicator for learner-facing study notes.'}
              </p>
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--purple">
                    <Target size={18} />
                  </div>
                  <span className="field-card-title">
                    {docType === 'lesson_plan'
                      ? 'NaCCA learning indicators for this weekly plan'
                      : docType === 'coverage_plan'
                        ? 'Learning indicator for exemplar coverage'
                        : 'Learning indicator for these learner notes'}
                  </span>
                  {selectedIndicatorCodes.length > 0 && hasEnteredPerformanceIndicators ? (
                    <span className="field-card-pill field-card-pill--success">
                      <Check size={12} strokeWidth={2.8} /> {selectedIndicatorCodes.length} {selectedIndicatorCodes.length === 1 ? 'indicator' : 'indicators'} ready
                    </span>
                  ) : selectedIndicatorCodes.length > 0 ? (
                    <span className="field-card-pill field-card-pill--guidance">
                      <Sparkles size={12} /> Add lesson objectives below
                    </span>
                  ) : (
                    <span className="field-card-pill field-card-pill--neutral">
                      Select indicators
                    </span>
                  )}
                </div>

                {docType === 'lesson_plan' && currentSubStrand && (
                  <div className="weekly-indicator-actions">
                    <span>Select up to 8 indicators for this weekly plan.</span>
                    <div className="weekly-indicator-action-btns">
                      {(currentSubStrand.content_standards || []).length > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn-pill-action"
                            onClick={handleExpandAllStandards}
                            title="Expand all content standards"
                          >
                            <ChevronsDown size={13} />
                            <span>Expand all</span>
                          </button>
                          <button
                            type="button"
                            className="btn-pill-action"
                            onClick={handleCollapseAllStandards}
                            title="Collapse all content standards"
                          >
                            <ChevronsUp size={13} />
                            <span>Collapse all</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-pill-action"
                        onClick={() => {
                          const codes = (currentSubStrand.content_standards || [])
                            .flatMap((standard) => standard.indicators || [])
                            .map((indicator) => indicator.code);
                          setSelectedIndicatorCodes(codes);
                          setSelectedIndicatorCode(codes[0] || '');
                          setCollapsedStandardCodes({});
                          if (codes.length > 0) setPerformanceIndicatorsExpanded(true);
                        }}
                        title="Select all indicators"
                      >
                        <CheckSquare size={13} />
                        <span>Select all</span>
                      </button>
                      <button
                        type="button"
                        className="btn-pill-action btn-pill-action--clear"
                        onClick={() => {
                          setSelectedIndicatorCodes([]);
                          setSelectedIndicatorCode('');
                          setTargetPerformanceIndicator('');
                          setObjectiveApplied(false);
                          setPerformanceIndicatorsExpanded(false);
                        }}
                        title="Clear all selections"
                      >
                        <RotateCcw size={12} />
                        <span>Clear all</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="weekly-indicator-content weekly-indicator-content--desktop">
                  {currentSubStrand && (
                    <p className="weekly-indicator-scope-note" aria-live="polite">
                      Showing all {subStrandIndicatorCount} indicators across {currentSubStrand.content_standards?.length || 0} content standards in this sub-strand. The list is not filtered by week.
                    </p>
                  )}
                  <div className="weekly-indicator-list">
                    {indicatorGroups}
                    {!currentSubStrand && (
                      <p className="selector-hint">Choose a sub-strand first to see its indicators.</p>
                    )}
                    {currentSubStrand && subStrandIndicatorCount === 0 && (
                      <p className="selector-hint">No indicators are recorded for this sub-strand in the loaded curriculum.</p>
                    )}
                  </div>
                </div>
                {currentSubStrand && (
                  <div className="mobile-indicator-hierarchy">
                    <div className="mobile-indicator-strand-label">
                      <span>Strand</span>
                      <strong>{currentStrand?.code} — {currentStrand?.name}</strong>
                    </div>
                    <section className="mobile-indicator-substrand">
                      <button
                        type="button"
                        className="mobile-indicator-substrand-toggle"
                        aria-expanded={mobileIndicatorsExpanded}
                        aria-controls="mobile-selected-substrand-indicators"
                        onClick={() => setMobileIndicatorsExpanded((expanded) => !expanded)}
                      >
                        <span className="mobile-strand-copy">
                          <small>SUB-STRAND</small>
                          <strong>{currentSubStrand.code} — {currentSubStrand.name}</strong>
                        </span>
                        <ChevronDown className={`mobile-strand-chevron${mobileIndicatorsExpanded ? ' is-open' : ''}`} size={17} aria-hidden="true" />
                      </button>
                      <div className="mobile-substrand-indicators" id="mobile-selected-substrand-indicators" hidden={!mobileIndicatorsExpanded}>
                        <p className="weekly-indicator-scope-note" aria-live="polite">
                          All {subStrandIndicatorCount} indicators for this sub-strand. The list is not filtered by week.
                        </p>
                        <div className="weekly-indicator-list">
                          {indicatorGroups}
                          {subStrandIndicatorCount === 0 && (
                            <p className="selector-hint">No indicators are recorded for this sub-strand in the loaded curriculum.</p>
                          )}
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {docType === 'lesson_plan' && selectedIndicatorCodes.length > 8 && (
                  <p className="weekly-indicator-warning" role="alert">
                    A weekly plan can include up to 8 indicators at a time. Unselect at least {selectedIndicatorCodes.length - 8}.
                  </p>
                )}
                {docType !== 'lesson_plan' && selectedIndicatorCodes.length !== 1 && (
                  <p className="weekly-indicator-warning" role="alert">
                    {docType === 'coverage_plan'
                      ? 'Full Indicator Coverage Plans cover one indicator. Select exactly one indicator to continue.'
                      : 'Learner Notes cover one indicator. Select exactly one indicator to continue.'}
                  </p>
                )}

                {/* Textbook Guidance Banner — shown once when indicators are selected */}
                {selectedIndicatorCodes.length > 0 && (
                  <div className="textbook-guidance-callout" style={{ marginTop: '14px' }}>
                    <div className="textbook-callout-icon">
                      <BookOpen size={20} />
                    </div>
                    <div className="textbook-callout-body">
                      <strong>Use your favorite textbook(s) to deduce performance indicators (Compulsory)</strong>
                      <p>
                        At this point, you will need your favorite textbook(s) to see the various topics and deduce the performance indicators from there. Type them directly under each selected indicator above.
                      </p>
                      <p className="textbook-callout-hint">
                        Format: State what learners can do by the end of each lesson (e.g. <em>"Learners can identify..."</em>, <em>"Learners can differentiate between..."</em>). One per line.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Step 5 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(4)}>
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep5Valid}
                onClick={() => goToStep(isLearnerNotes ? 8 : 6)}
                title={!isStep5Valid ? 'Select at least one indicator to continue' : ''}
              >
                <span>{isLearnerNotes ? 'Review Learner Notes' : 'Next: Teaching Time'}</span>
                <ArrowRight size={17} />
              </button>
            </div>

            
          </div>
        )}

        {/* -- STEP 6: TEACHING TIME --------------------------------- */}
        {!isLearnerNotes && activeStep === 6 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">How many lessons, and when?</h2>
              <p className="step-section-desc">Choose a lesson count and duration. Teaching days are optional.</p>
            </div>

            {/* Timing & Pacing Card */}
            <div className="compact-field-card weekly-pacing-card mt-3">
              <div className="selector-grid weekly-pacing-grid">
                {docType === 'learner_notes' ? (
                  <div className="selector-field weekly-pacing-panel">
                    <span className="selector-label">
                      Learner note scope
                    </span>
                    <SelectionList
                      id="planner-lesson-scheme"
                      ariaLabel="Learner note scope"
                      value={`${lessonNumber}/${totalLessons}`}
                      options={dynamicLessonOptions.map((option) => ({
                        value: option.value,
                        label: option.label,
                      }))}
                      onChange={(val) => {
                        const matched = dynamicLessonOptions.find((option) => option.value === val);
                        if (matched) {
                          setLessonNumber(matched.lessonNumber);
                          setTotalLessons(matched.totalLessons);
                          setExemplarScope(matched.exemplarScope || 'single');
                        }
                      }}
                    />
                    {selectedLessonOption && (
                      <p className="curriculum-selection-detail" aria-live="polite">
                        {selectedLessonOption.label}
                      </p>
                    )}
                  </div>
                ) : docType === 'lesson_plan' ? (
                  <div className="weekly-planning-options weekly-pacing-panel">
                    <span className="selector-label">Number of lessons this week</span>
                    <SelectionList
                      id="planner-lesson-count-mode"
                      ariaLabel="How to choose the number of lessons"
                      value={lessonCountMode}
                      onChange={setLessonCountMode}
                      options={[
                        { value: 'ai_decide', label: 'Let the planner decide' },
                        { value: 'teacher_selected', label: 'Choose lesson count' },
                      ]}
                      className="wizard-choice-list--compact"
                    />
                    {lessonCountMode === 'teacher_selected' && (
                      <div className="selector-field">
                        <span className="selector-label">Lesson count</span>
                        <SelectionList
                          id="planner-requested-lessons"
                          ariaLabel="Lesson count"
                          value={requestedLessonCount}
                          onChange={setRequestedLessonCount}
                          options={[1, 2, 3, 4, 5].map((count) => ({
                            value: count,
                            label: `${count} ${count === 1 ? 'lesson' : 'lessons'}`,
                          }))}
                          className="wizard-choice-list--inline"
                        />
                      </div>
                    )}
                    <fieldset className="teaching-days-fieldset">
                      <legend>Teaching days (optional)</legend>
                      <div className="teaching-days-options">
                        {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) => (
                          <label key={day}>
                            <input
                              type="checkbox"
                              checked={teachingDays.includes(day)}
                              onChange={() => setTeachingDays((current) => (
                                current.includes(day)
                                  ? current.filter((selected) => selected !== day)
                                  : [...current, day]
                              ))}
                            />
                            {day}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    {teachingDays.length > 0 && lessonCountMode === 'teacher_selected' &&
                      teachingDays.length !== Number(requestedLessonCount) && (
                        <p className="weekly-indicator-warning" role="alert">
                          Choose exactly {requestedLessonCount} teaching days or clear the day selection.
                        </p>
                      )}
                    {teachingDays.length > 0 && lessonCountMode === 'ai_decide' && (
                      <p className="selector-hint">Using {teachingDays.length} lessons from the selected days.</p>
                    )}
                  </div>
                ) : (
                  <p className="weekly-plan-pacing-hint weekly-pacing-panel">
                    One lesson per official exemplar.
                  </p>
                )}

                <div className="selector-field weekly-pacing-panel weekly-pacing-duration">
                  <label className="selector-label" htmlFor="planner-duration">
                    Available minutes per lesson
                  </label>
                  <input
                    id="planner-duration"
                    type="number"
                    step="5"
                    min="30"
                    max="120"
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className="logistics-input"
                  />
                  {docType === 'learner_notes' && exemplarScope === 'all' && (
                    <p className="selector-hint">
                      Minutes for EACH exemplar lesson &mdash; total document will run to{' '}
                      {(currentIndicator?.exemplars?.length || 0) * (Number(durationMinutes) || 60)} mins.
                    </p>
                  )}
                </div>

              </div>
            </div>

            {/* Step 5 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(5)}>
                <ArrowLeft size={16} />
                <span>Back to Indicators</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep6Valid}
                onClick={() => goToStep(7)}
              >
                <span>Next: Class details</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* -- STEP 7: CLASS DETAILS ---------------------------------- */}
        {!isLearnerNotes && activeStep === 7 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Tell us about your class</h2>
              <p className="step-section-desc">Set the class size and add any teaching support the plan should account for.</p>
            </div>

            <div className="compact-field-card weekly-class-guidance-card">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--blue"><Users size={18} /></div>
                <span className="field-card-title">Class details</span>
                {isStep7Valid ? (
                  <span className="field-card-pill field-card-pill--success">
                    <Check size={12} strokeWidth={2.8} /> {classSize} learners
                  </span>
                ) : (
                  <span className="field-card-pill field-card-pill--red">
                    <AlertCircle size={12} strokeWidth={2.4} /> * Required
                  </span>
                )}
              </div>

              <div className="selector-grid mb-3">
                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-class-size">Number of learners</label>
                  <div className="touch-stepper-wrap">
                    <button
                      type="button"
                      className="touch-stepper-btn"
                      onClick={() => setClassSize((prev) => Math.max(5, Number(prev) - 1))}
                      aria-label="Decrease class size"
                    >
                      &minus;
                    </button>
                    <input
                      ref={classSizeInputRef}
                      id="planner-class-size"
                      type="number"
                      min="5"
                      max="100"
                      value={classSize}
                      onChange={(e) => setClassSize(e.target.value)}
                      className="logistics-input touch-stepper-input"
                    />
                    <button
                      type="button"
                      className="touch-stepper-btn"
                      onClick={() => setClassSize((prev) => Math.min(100, Number(prev) + 1))}
                      aria-label="Increase class size"
                    >
                      +
                    </button>
                  </div>
                  <p className="selector-hint">Enter a number from 5 to 100.</p>
                </div>
              </div>

              <label className="selector-label" htmlFor="planner-teacher-notes">Optional teaching guidance</label>
              <textarea
                id="planner-teacher-notes"
                rows={3}
                placeholder="Add a focus, learner support need, or practical approach..."
                value={teacherNotes}
                onChange={(e) => setTeacherNotes(e.target.value)}
                className="logistics-input"
                style={{ width: '100%', resize: 'vertical' }}
              />

              <details className="weekly-review-guidance">
                <summary>Quick suggestions</summary>
                <div className="exemplar-chips-row mt-2">
                  <div className="chips-list">
                    {[
                      'Focus on slow learners',
                      'Hands-on group activities',
                      'Outdoor discovery & real specimens',
                      'Use improvised local materials',
                      'STEM inquiry method'
                    ].map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="exemplar-chip"
                        onClick={() => {
                          if (!teacherNotes.includes(chip)) {
                            setTeacherNotes(prev => prev ? `${prev}, ${chip}` : chip);
                          }
                        }}
                      >
                        <Sparkles size={11} />
                        <span>{chip}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            </div>

            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(6)}>
                <ArrowLeft size={16} />
                <span>Back to Teaching Time</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep7Valid}
                onClick={() => goToStep(8)}
              >
                <span>Review plan</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* -- STEP 8: REVIEW & GENERATE ------------------------------ */}
        {activeStep === 8 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">
                {docType === 'lesson_plan'
                  ? 'Review your weekly plan setup'
                  : docType === 'coverage_plan'
                    ? (isIndicatorBasedLesson ? 'Review your indicator-based lesson setup' : 'Review your coverage plan setup')
                    : 'Review your learner notes setup'}
              </h2>
              <p className="step-section-desc">
                {docType === 'lesson_plan'
                  ? 'Check your setup, then review the objectives before lessons are generated.'
                  : docType === 'coverage_plan'
                    ? (isIndicatorBasedLesson
                      ? 'Review your approved performance indicators; this lesson will be grounded in the NaCCA indicator because no official exemplars are listed.'
                      : 'Check your setup, then review the objectives before the exemplar lessons are generated.')
                    : 'Check your selected curriculum indicator and approved performance indicators before generating notes.'}
              </p>
            </div>

            {/* Error / Retry Banner */}
            {generateError && (
              <div className="wizard-retry-banner" role="alert">
                <AlertCircle className="retry-banner-icon" size={24} />
                <div className="retry-banner-text">
                  <h4 className="retry-banner-title">Generation Paused</h4>
                  <p className="retry-banner-desc">
                    {generateError}. Your configuration and completed {isLearnerNotes ? 'notes setup' : 'generation steps'} are saved. Retry to continue.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-retry-now"
                  onClick={handleSubmit}
                  disabled={isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
                >
                  <RefreshCw className={isGenerating ? 'spin-icon' : ''} size={16} />
                  <span>{isGenerating ? 'Continuing...' : 'Continue Generation'}</span>
                </button>
              </div>
            )}
            {isGenerating && generationProgress && (
              <p className="selector-pacing-note" role="status" aria-live="polite">
                {generationProgress.label}
                {generationProgress.total
                  ? ` — ${generationProgress.completed} of ${generationProgress.total} lessons complete.`
                  : '...'}
              </p>
            )}

            <div className="compact-field-card weekly-final-review-card">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--purple">
                  <CheckCircle2 size={18} />
                </div>
                <span className="field-card-title">Plan summary</span>
              </div>
              <dl className="weekly-final-review-grid">
                <div>
                  <dt>Plan type</dt>
                  <dd>{docType === 'lesson_plan'
                    ? 'Weekly lesson plan'
                    : docType === 'coverage_plan'
                      ? (isIndicatorBasedLesson ? 'Indicator-based lesson' : 'Exemplar coverage plan')
                      : 'Learner notes'}</dd>
                </div>
                <div>
                  <dt>Class and subject</dt>
                  <dd>{selectedLevel} — {selectedSubject}</dd>
                </div>
                {!isLearnerNotes && <div>
                  <dt>Week</dt>
                  <dd>
                    {term ? `${term}, ` : ''}Week {weekNumber}
                    {classStream ? ` — ${classStream}` : ''}
                    {dateRangeStart && dateRangeEnd
                      ? ` (${dateRangeStart} to ${dateRangeEnd})`
                      : ''}
                  </dd>
                </div>}
                <div className="weekly-final-review-curriculum">
                  <dt>Curriculum area</dt>
                  <dd>
                    {currentStrand?.name || 'No strand selected'}
                    {currentSubStrand ? ` — ${currentSubStrand.name}` : ''}
                  </dd>
                </div>
                <div className="weekly-final-review-indicators">
                  <dt>NaCCA indicators</dt>
                  <dd>
                    {selectedIndicators.length
                      ? (
                        <details className="weekly-review-disclosure">
                          <summary>{selectedIndicators.length} selected · View descriptions</summary>
                          <ul>
                            {selectedIndicators.map((indicator) => (
                              <li key={indicator.code}>
                                <strong>{indicator.code}:</strong> {indicator.description}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )
                      : 'No indicators selected'}
                  </dd>
                </div>
                {(requiresPerformanceIndicators || Boolean(targetPerformanceIndicator.trim())) && (
                  <div className="weekly-final-review-indicators">
                    <dt>Performance indicators</dt>
                    <dd>
                      <ul>
                        {targetPerformanceIndicator
                          .split('\n')
                          .map((item) => item.trim())
                          .filter(Boolean)
                          .map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                      </ul>
                    </dd>
                  </div>
                )}
                {!isLearnerNotes && <div className="weekly-final-review-teaching-time">
                  <dt>Teaching time</dt>
                  <dd>
                    <span>{durationMinutes} minutes per lesson</span>
                    {docType === 'lesson_plan' && (
                      <span className="weekly-final-review-detail">
                        {lessonCountMode === 'ai_decide'
                          ? teachingDays.length
                            ? `${teachingDays.length} ${teachingDays.length === 1 ? 'lesson' : 'lessons'}`
                            : 'AI chooses 1–5 lessons'
                          : `${requestedLessonCount} ${Number(requestedLessonCount) === 1 ? 'lesson' : 'lessons'}`}
                        {teachingDays.length ? ` · ${teachingDays.join(', ')}` : ''}
                      </span>
                    )}
                  </dd>
                </div>}
                {!isLearnerNotes && <div className="weekly-final-review-class-size">
                  <dt>Number of learners</dt>
                  <dd>{classSize}</dd>
                </div>}
              </dl>
              <div className="weekly-final-review-actions" aria-label="Edit plan setup">
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(2)}>
                  Edit class &amp; subject
                </button>
                {!isLearnerNotes && <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(3)}>
                  Edit academic week
                </button>}
                <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(4)}>
                  Edit topic
                </button>
                {selectedIndicatorCodes.length > 0 && selectedIndicatorCodes.length <= 8 && (
                  <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(5)}>
                    Edit indicators
                  </button>
                )}
                {!isLearnerNotes && <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(6)}>
                  Edit teaching time
                </button>}
                {!isLearnerNotes && <button type="button" className="weekly-final-review-edit" onClick={() => goToStep(7)}>
                  Edit class details
                </button>}
              </div>
            </div>

            {isLearnerNotes && (
              <div className="compact-field-card weekly-class-guidance-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--purple"><FileText size={18} /></div>
                  <span className="field-card-title">Optional focus for the notes</span>
                </div>
                <p className="selector-hint">Add a local example, emphasis, or vocabulary preference. The NaCCA indicator remains the curriculum scope.</p>
                <textarea
                  className="logistics-input"
                  value={teacherNotes}
                  onChange={(event) => setTeacherNotes(event.target.value)}
                  rows={3}
                  maxLength={1200}
                  placeholder="For example: use familiar examples from our community."
                  aria-label="Optional focus for learner notes"
                />
              </div>
            )}

            {/* Review footer – Generate */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button
                type="button"
                className="btn-wizard-back"
                onClick={() => goToStep(isLearnerNotes ? 5 : 7)}
              >
                <ArrowLeft size={16} />
                <span>{isLearnerNotes ? 'Back to Indicators' : 'Back to Class Details'}</span>
              </button>

              {generateError ? (
                <button
                  type="button"
                  className="btn-wizard-next btn-wizard-retry"
                  disabled={!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
                  onClick={handleSubmit}
                >
                  <RefreshCw className={isGenerating ? 'spin-icon' : ''} size={17} />
                  <span>{isGenerating ? 'Retrying...' : 'Retry Generation'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-wizard-next btn-generate-primary"
                  disabled={!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
                  onClick={handleSubmit}
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="spin-icon" size={17} />
                      <span>{isLearnerNotes ? 'Generating Learner Notes...' : 'Synthesizing Plan...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} />
                      <span>
                        {isGenerating ? 'Generating...' : docType === 'lesson_plan'
                          ? 'Generate objectives for review'
                          : docType === 'coverage_plan'
                            ? 'Generate Full Coverage Plan'
                            : 'Generate Learner Notes'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {/* ────────────────────────────────────────────────────────────
          UNIFIED STICKY NAVIGATION DOCK & STEPPER
          Pinned to the bottom of the screen with ergonomic Back, Stepper, and Next
          ──────────────────────────────────────────────────────────── */}
      <nav className="wizard-navigation-dock" aria-label="Wizard navigation toolbar">
        <div className="nav-dock-container">
          <div className="nav-dock-left">
            <button
              type="button"
              className="btn-dock-action btn-dock-back"
              disabled={progressStepIndex === 0 || isGenerating}
              onClick={() => previousVisibleStep && goToStep(previousVisibleStep.id)}
              aria-label={previousVisibleStep ? `Back to ${previousVisibleStep.label}` : 'Back'}
            >
              <span>Back</span>
            </button>
            <button
              type="button"
              className="btn-dock-action btn-dock-reset"
              onClick={handleResetForm}
              disabled={isGenerating || isDraftingPerformanceIndicators}
              title="Reset wizard back to start"
            >
              <span className="btn-dock-reset-label">Reset</span>
            </button>
          </div>

          <div className="nav-dock-center">
            
            <div className="wizard-stepper nav-dock-stepper" role="navigation" aria-label={isLearnerNotes ? 'Learner notes steps' : 'Lesson plan steps'}>
              {visibleSteps.map((step, idx) => {
                const isActive = activeStep === step.id;
                const isCompleted = stepCompleted(step.id);
                const canClick = canGoToStep(step.id);

                return (
                  <React.Fragment key={step.id}>
                    <button
                      type="button"
                      className={`stepper-step ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''}`}
                      onClick={() => canClick && goToStep(step.id)}
                      disabled={!canClick || isGenerating}
                      aria-label={`Step ${idx + 1}: ${step.label}${isCompleted ? ', completed' : ''}`}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <span className="step-circle" aria-hidden="true">
                        {isCompleted && !isActive ? <Check size={14} /> : idx + 1}
                      </span>
                      
                    </button>
                    {idx < visibleSteps.length - 1 && (
                      <div className={`stepper-connector ${isCompleted ? 'is-completed' : ''}`} aria-hidden="true" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <div className="nav-dock-right">
            {progressStepIndex < visibleSteps.length - 1 ? (
              <button
                type="button"
                className="btn-dock-action btn-dock-next"
                disabled={!validByStep[activeStep] || isGenerating || (activeStep === 3 && loadingTree)}
                onClick={() => {
                  const next = visibleSteps[progressStepIndex + 1];
                  if (next) goToStep(next.id);
                }}
              >
                <span>
                  {activeStep === 1
                    ? 'Continue to Class & Subject'
                    : activeStep === 2
                      ? (isLearnerNotes ? 'Continue to Strand' : 'Continue to Academic Week')
                      : activeStep === 3
                        ? 'Continue to Topic'
                        : activeStep === 4
                          ? 'Continue to Indicators'
                          : activeStep === 5
                            ? (isLearnerNotes ? 'Review Learner Notes' : 'Continue to Teaching Time')
                            : activeStep === 6
                              ? 'Continue to Class Context'
                              : 'Review & Finalize'}
                </span>
                <ArrowRight size={17} />
              </button>
            ) : (
              <button
                type="button"
                className="btn-dock-action btn-dock-next btn-dock-generate"
                disabled={!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited}
                onClick={handleSubmit}
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="spin-icon" size={17} />
                    <span>{isLearnerNotes ? 'Generating Notes...' : 'Synthesizing Plan...'}</span>
                  </>
                ) : generateError ? (
                  <>
                    <RefreshCw size={17} />
                    <span>Retry Generation</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={17} />
                    <span>
                      {docType === 'lesson_plan'
                        ? 'Generate objectives for review'
                        : docType === 'coverage_plan'
                          ? 'Generate Full Coverage Plan'
                          : 'Generate Learner Notes'}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </nav>
    
      {/* Netlify-style bottom error bar */}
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
