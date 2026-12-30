import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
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
import { useLearnAuthStore } from '../../Learn/learnAuthStore';
import { getStoredTemplateId, setStoredTemplateId } from './templates/templateRegistry';
import NetlifyErrorBar from './components/NetlifyErrorBar';
import Step2ClassSubject from './CurriculumWizard/Step2ClassSubject';
import WizardNavigationDock from './CurriculumWizard/WizardNavigationDock';
import Step1MaterialType from './CurriculumWizard/Step1MaterialType';
import Step4TopicCascade from './CurriculumWizard/Step4TopicCascade';
import Step5Indicators from './CurriculumWizard/Step5Indicators';
import TeacherSourceUpload from './CurriculumWizard/TeacherSourceUpload';
import IndicatorSourceSection from './CurriculumWizard/IndicatorSourceSection';
import Step7ClassDetails from './CurriculumWizard/Step7ClassDetails';
import Step8ReviewGenerate from './CurriculumWizard/Step8ReviewGenerate';
import { getSourceMaterialTypes } from './CurriculumWizard/sourceMaterialTypes';
import ActionVerbPicker from './CurriculumWizard/ActionVerbPicker';
import { getOutcomePlaceholder } from './CurriculumWizard/actionVerbs';
import SharedCoverageOutcomes from './CurriculumWizard/SharedCoverageOutcomes';
import { deduplicatePerformanceIndicators } from './performanceIndicatorDedupe';
import {
  isCoverageOutcomeCountValid,
  isExemplarCoverageRequested,
  resolveCoverageOutcomes,
} from './coverageOutcomes';
import './CurriculumSelector.css';
import './CurriculumWizard/styles/wizard-visual-polish.css';

const WEEK_PREFERENCES_STORAGE_KEY = 'genesis_lesson_week_preferences';
const WIZARD_STEP_VERSION = 7;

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

function normalizeSourcePreview(preview) {
  if (!preview || typeof preview !== 'object' || Array.isArray(preview)) return null;
  const sources = Array.isArray(preview.sources)
    ? preview.sources
      .filter((source) => (
        source &&
        typeof source.filename === 'string' &&
        ['image', 'document'].includes(source.kind) &&
        ['success', 'failed'].includes(source.status)
      ))
      .map((source, index) => ({
        index: Number.isInteger(source.index) ? source.index : index,
        sourceId: typeof source.sourceId === 'string' ? source.sourceId : '',
        filename: source.filename,
        kind: source.kind,
        status: source.status,
        content: typeof source.content === 'string' ? source.content : '',
        extractedContent: typeof source.extractedContent === 'string'
          ? source.extractedContent
          : (typeof source.content === 'string' ? source.content : ''),
        error: typeof source.error === 'string' ? source.error : '',
      }))
    : [];
  const content = typeof preview.content === 'string' ? preview.content : '';
  return {
    files: Array.isArray(preview.files)
      ? preview.files.filter((filename) => typeof filename === 'string')
      : sources.filter((source) => source.status === 'success').map((source) => source.filename),
    sources,
    content,
    totalCharacters: Number.isFinite(preview.totalCharacters)
      ? preview.totalCharacters
      : content.length,
  };
}

const INDICATOR_SOURCE_IDENTITY_FIELDS = [
  'subject',
  'level',
  'strand_code',
  'sub_strand_code',
  'content_standard_code',
  'indicator_code',
];

function normalizeIndicatorSourceIdentity(identity) {
  if (!identity || typeof identity !== 'object' || Array.isArray(identity)) return null;
  const normalized = {};
  for (const field of INDICATOR_SOURCE_IDENTITY_FIELDS) {
    if (typeof identity[field] !== 'string' || !identity[field].trim()) return null;
    normalized[field] = identity[field].trim();
  }
  return normalized;
}

function getIndicatorSourceKey(identity) {
  return JSON.stringify(INDICATOR_SOURCE_IDENTITY_FIELDS.map((field) => identity[field]));
}

function normalizeIndicatorTeacherMaterial(material) {
  if (!material || typeof material !== 'object' || Array.isArray(material)) return null;
  const mode = ['not_required', 'teacher_provided', 'teacher_will_select'].includes(material.mode)
    ? material.mode
    : 'not_required';
  const type = SOURCE_MATERIAL_TYPES.includes(material.type) ? material.type : 'other';
  const title = typeof material.title === 'string' ? material.title : '';
  const content = typeof material.content === 'string' ? material.content : '';
  if (mode === 'not_required' && !content.trim() && !title.trim()) return null;
  return { mode, type, title, content };
}

function normalizeIndicatorSourceMaterials(materials) {
  if (!materials || typeof materials !== 'object' || Array.isArray(materials)) return {};
  return Object.entries(materials).reduce((normalized, [key, entry]) => {
    const identity = normalizeIndicatorSourceIdentity(entry?.identity);
    const preview = normalizeSourcePreview(entry?.preview);
    const teacherMaterial = normalizeIndicatorTeacherMaterial(entry?.teacherMaterial);
    if (!identity || (!preview && !teacherMaterial) || getIndicatorSourceKey(identity) !== key) {
      return normalized;
    }
    normalized[key] = {
      identity,
      ...(preview ? { preview } : {}),
      ...(teacherMaterial ? { teacherMaterial } : {}),
    };
    return normalized;
  }, {});
}

function buildIndicatorSourcePayload(identity, sourceEntry, { subjectName = '', poetryContext = false } = {}) {
  if (!identity || !sourceEntry) return null;
  const preview = sourceEntry.preview;
  const uploadedContent = preview?.content?.trim() || '';
  const uploadedFiles = Array.isArray(preview?.files) ? [...preview.files] : [];
  const tm = normalizeIndicatorTeacherMaterial(sourceEntry.teacherMaterial);

  if (tm?.mode === 'teacher_provided' && tm.content.trim()) {
    const resolvedType = poetryContext ? 'poem' : tm.type;
    const availableTypes = getSourceMaterialTypes(subjectName, { poetryContext });
    const typeLabel = availableTypes.find(({ value }) => value === resolvedType)?.label || 'Source material';
    const baseLabel = tm.title.trim()
      ? `${typeLabel}: ${tm.title.trim()}`
      : `Teacher-provided ${typeLabel.toLowerCase()}`;
    const pastedLabel = uploadedFiles.includes(baseLabel) ? `${baseLabel} (pasted)` : baseLabel;
    const pastedBlock = `[${pastedLabel}]\n${tm.content.trim()}`;
    const combinedContent = uploadedContent ? `${uploadedContent}\n\n${pastedBlock}` : pastedBlock;
    return {
      identity,
      content: combinedContent,
      files: [...uploadedFiles, pastedLabel],
      mode: 'teacher_provided',
      type: resolvedType,
      ...(tm.title.trim() ? { title: tm.title.trim() } : {}),
    };
  }

  if (tm?.mode === 'teacher_will_select') {
    return {
      identity,
      content: uploadedContent,
      files: uploadedFiles,
      mode: 'teacher_will_select',
      type: poetryContext ? 'poem' : tm.type,
    };
  }

  if (uploadedContent) {
    return {
      identity,
      content: uploadedContent,
      files: uploadedFiles,
    };
  }

  return null;
}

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

// Step metadata for the progress bar
import {
  getVisibleWizardSteps,
  resolveInitialWizardStep,
  resolveSearchParamWizardStep,
  resolveTargetWizardStep,
} from './CurriculumWizard/wizardSteps';

function PerformanceIndicatorItemInput({
  indicatorCode,
  index,
  value,
  isReviewTarget,
  reviewMessage,
  onClearReviewSetupTarget,
  onCommit,
  inputRefCallback,
  verbPickerInputRef,
  subject = '',
  languageVariant = '',
}) {
  const [localValue, setLocalValue] = useState(value);
  const timerRef = useRef(null);
  const textareaRef = useRef(null);

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    adjustHeight();
  }, [localValue, adjustHeight]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  const scheduleCommit = (nextVal) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      onCommit(indicatorCode, index, nextVal);
    }, 180);
  };

  return (
    <>
      <textarea
        rows={2}
        className={`pi-item-input${isReviewTarget ? ' pi-item-input--review-target' : ''}`}
        value={localValue}
        onChange={(e) => {
          const nextVal = e.target.value.replace(/[\r\n]+/g, ' ');
          setLocalValue(nextVal);
          if (isReviewTarget) onClearReviewSetupTarget?.();
          scheduleCommit(nextVal);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onBlur={() => {
          if (timerRef.current) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          if (localValue !== value) {
            onCommit(indicatorCode, index, localValue);
          }
        }}
        placeholder={getOutcomePlaceholder(subject, languageVariant, 'e.g. Learners can...')}
        aria-label={`Performance indicator ${index + 1} for ${indicatorCode}`}
        ref={(el) => {
          textareaRef.current = el;
          inputRefCallback?.(el);
        }}
      />
      {isReviewTarget && reviewMessage && (
        <p className="pi-review-target-message" role="alert">{reviewMessage}</p>
      )}
      <ActionVerbPicker
        id={`${indicatorCode}-item-${index}`}
        value={localValue}
        subject={subject}
        languageVariant={languageVariant}
        onChange={(nextVal) => {
          if (timerRef.current) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
          }
          setLocalValue(nextVal);
          onCommit(indicatorCode, index, nextVal);
        }}
        inputRef={verbPickerInputRef}
      />
    </>
  );
}

function PerformanceIndicatorAddRow({
  indicatorCode,
  atLimit,
  initialValue,
  pendingRef,
  onAdd,
  onCancel,
  inputRefCallback,
  verbPickerInputRef,
  subject = '',
  languageVariant = '',
}) {
  const [draftText, setDraftText] = useState(initialValue || '');

  useEffect(() => {
    setDraftText(initialValue || '');
    if (pendingRef) pendingRef.current = initialValue || '';
  }, [indicatorCode, initialValue, pendingRef]);

  const updateText = (nextVal) => {
    setDraftText(nextVal);
    if (pendingRef) pendingRef.current = nextVal;
  };

  return (
    <div className="pi-add-row">
      <div className="pi-add-editor">
        <input
          type="text"
          className="pi-add-input"
          value={draftText}
          disabled={atLimit}
          onChange={(e) => updateText(e.target.value)}
          placeholder={getOutcomePlaceholder(subject, languageVariant, 'e.g. Learners can describe...')}
          aria-label={`Add performance indicator for ${indicatorCode}`}
          autoFocus
          ref={inputRefCallback}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (draftText.trim() && !atLimit) {
                onAdd(indicatorCode, draftText);
                updateText('');
              }
            } else if (e.key === 'Escape') {
              updateText('');
              onCancel();
            }
          }}
        />
        <ActionVerbPicker
          id={`${indicatorCode}-new`}
          value={draftText}
          subject={subject}
          languageVariant={languageVariant}
          onChange={updateText}
          inputRef={verbPickerInputRef}
        />
      </div>
      <button
        type="button"
        className="btn-pi-confirm-add"
        disabled={!draftText.trim() || atLimit}
        onClick={() => {
          if (draftText.trim()) {
            onAdd(indicatorCode, draftText);
            updateText('');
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
          updateText('');
          onCancel();
        }}
      >
        Cancel
      </button>
    </div>
  );
}

export default function CurriculumSelector({
  initialDocType = null,
  skipMaterialTypeStep = false,
  initialDraft: providedInitialDraft = null,
  draftId,
  isPublic = false,
  onGenerate,
  onDraftUpdate,
  onStartNewDraft,
  onOpenDraftLibrary,
  draftLibraryCount = 0,
  isDraftLibraryOpen = false,
  onTreeLoaded,
  isGenerating,
  generateError,
  activeReviewError = null,
  onClearReviewError,
  reviewSetupTarget = null,
  onClearReviewSetupTarget,
  generationProgress,
  onClearError,
  rateLimitBlocked = false,
  onDraftStateChange,
  draftSaveStatus = 'saved',
  draftSaveError = '',
  onDismissDraftSaveError,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [generationHistory, setGenerationHistory] = useState(() => (
    isPublic ? getPublicGenerationHistory() : []
  ));
  const [isGenerationHistoryOpen, setIsGenerationHistoryOpen] = useState(false);
  const [appliedFixBanner, setAppliedFixBanner] = useState(null);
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
  const weekPreferences = useMemo(() => loadWeekPreferences(), []);
  const learnProfile = useLearnAuthStore((s) => s.session?.profile);
  const profileDefaultsAppliedRef = useRef(false);
  const defaultWeekDates = useMemo(() => getCurrentWeekDates(), []);
  const initialDraft = initialDocType && providedInitialDraft?.docType &&
    providedInitialDraft.docType !== initialDocType
    ? null
    : providedInitialDraft;
  const initialResolvedDocType = (() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const m = search.get('material');
      if (m && ['lesson_plan', 'learner_notes', 'coverage_plan'].includes(m)) return m;
    } catch {}
    return initialDocType || initialDraft?.docType || null;
  })();
  const startsWithLearnerNotes = initialResolvedDocType === 'learner_notes';

  // Clamp the restored draft step or URL param to the current wizard.
  const [activeStep, setActiveStep] = useState(() => {
    let rawStep = null;
    try {
      const search = new URLSearchParams(window.location.search);
      const param = Number(search.get('step'));
      if (param >= 1 && param <= 9) rawStep = param;
    } catch {}

    return resolveInitialWizardStep({
      initialDraft,
      rawSearchStep: rawStep,
      isLearnerNotes: startsWithLearnerNotes,
      skipMaterialTypeStep,
    });
  });
  const [stepDirection, setStepDirection] = useState('forward');
  const activeStepRef = useRef(activeStep);
  const handledReviewSetupRequestRef = useRef(null);
  const reviewSetupTargetRef = useRef(reviewSetupTarget);
  reviewSetupTargetRef.current = reviewSetupTarget;

  const [catalog, setCatalog] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(initialDraft?.selectedSubject || '');
  const [selectedLanguageVariant, setSelectedLanguageVariant] = useState(initialDraft?.selectedLanguageVariant || '');
  const [selectedLevel, setSelectedLevel] = useState(initialDraft?.selectedLevel || '');
  const [isChangingLevel, setIsChangingLevel] = useState(false);
  const [treeData, setTreeData] = useState(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [treeError, setTreeError] = useState(null);
  const [treeErrorAction, setTreeErrorAction] = useState(null);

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
  const [showMissingPerformanceIndicatorError, setShowMissingPerformanceIndicatorError] = useState(false);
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
  const [performanceIndicatorNotice, setPerformanceIndicatorNotice] = useState(null);
  const [performanceIndicatorErrorAction, setPerformanceIndicatorErrorAction] = useState(null);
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
  const [legacySourcePreview, setLegacySourcePreview] = useState(() => (
    normalizeSourcePreview(initialDraft?.sourcePreview)
  ));
  const [studyNotesSourcePreview, setStudyNotesSourcePreview] = useState(() => (
    normalizeSourcePreview(initialDraft?.sourcePreview)
  ));
  const [studyNotesSourceChoice, setStudyNotesSourceChoice] = useState(() => {
    const initialSource = normalizeSourcePreview(initialDraft?.sourcePreview);
    return initialSource?.content?.trim() ? 'has_material' : null;
  });
  const [indicatorSourceMaterials, setIndicatorSourceMaterials] = useState(() => (
    normalizeIndicatorSourceMaterials(initialDraft?.indicatorSourceMaterials)
  ));
  const hasLegacySourceMaterial = Boolean(
    legacySourcePreview?.content?.trim() || legacySourcePreview?.sources?.length,
  );
  const updateTeacherSourceMaterial = useCallback((updates) => {
    setTeacherSourceMaterial((current) => ({ ...current, ...updates }));
  }, []);
  const [docType, setDocType] = useState(initialResolvedDocType);
  const [aiSuggestingForCode, setAiSuggestingForCode] = useState(null);
  const [isAddingForCode, setIsAddingForCode] = useState(null);
  const [newPiText, setNewPiText] = useState('');
  const pendingNewPiTextRef = useRef('');
  const [editingIndicatorCode, setEditingIndicatorCode] = useState('');
  const [savedEditorIndicatorCode, setSavedEditorIndicatorCode] = useState('');
  const [pendingIndicatorSwitch, setPendingIndicatorSwitch] = useState(null);
  const indicatorEditorDialogRef = useRef(null);
  const indicatorSwitchDialogRef = useRef(null);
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

  useEffect(() => {
    const dialog = indicatorEditorDialogRef.current;
    if (!editingIndicatorCode || !dialog) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!dialog.open) dialog.showModal();
    const currentReviewTarget = reviewSetupTargetRef.current;
    const reviewTargetMatches = currentReviewTarget?.indicatorCode === editingIndicatorCode;
    const reviewTargetIndex = Math.max(0, Number(currentReviewTarget?.performanceIndicatorIndex || 1) - 1);
    const reviewTargetInput = reviewTargetMatches
      ? performanceIndicatorInputRefs.current.get(`${editingIndicatorCode}:item:${reviewTargetIndex}`)
      : null;
    (reviewTargetInput || dialog.querySelector('button'))?.focus();

    const desktopViewport = window.matchMedia('(min-width: 769px)');
    const handleViewportChange = (event) => {
      if (!event.matches) setEditingIndicatorCode('');
    };
    desktopViewport.addEventListener('change', handleViewportChange);

    return () => {
      desktopViewport.removeEventListener('change', handleViewportChange);
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [editingIndicatorCode]);

  useEffect(() => {
    const dialog = indicatorSwitchDialogRef.current;
    if (!dialog) return;
    if (pendingIndicatorSwitch && !dialog.open) dialog.showModal();
    else if (!pendingIndicatorSwitch && dialog.open) dialog.close();
  }, [pendingIndicatorSwitch]);

  useEffect(() => {
    if (
      editingIndicatorCode &&
      !selectedIndicatorCodes.includes(editingIndicatorCode)
    ) {
      setEditingIndicatorCode('');
    }
  }, [editingIndicatorCode, selectedIndicatorCodes]);
  const [objectiveApplied, setObjectiveApplied] = useState(Boolean(initialDraft?.performanceIndicatorsApproved));
  const [performanceIndicatorsExpanded, setPerformanceIndicatorsExpanded] = useState(
    Boolean(initialDraft?.approvedPerformanceIndicators?.length)
  );
  const isLearnerNotes = docType === 'learner_notes';
  const shouldSkipMaterialTypeStep = Boolean(skipMaterialTypeStep && isLearnerNotes);
  const defaultStep = shouldSkipMaterialTypeStep ? 2 : 1;
  const visibleSteps = getVisibleWizardSteps({
    isLearnerNotes,
    skipMaterialTypeStep: shouldSkipMaterialTypeStep,
  });
  const progressStepIndex = Math.max(0, visibleSteps.findIndex((step) => step.id === activeStep));

  const hasMeaningfulDraft = Boolean(
    activeStep > defaultStep ||
    (shouldSkipMaterialTypeStep && Boolean(selectedLevel || selectedSubject)) ||
    teacherNotes.trim() ||
    teacherSourceMaterial.mode !== 'not_required' ||
    teacherSourceMaterial.title.trim() ||
    teacherSourceMaterial.content.trim() ||
    legacySourcePreview?.content?.trim() ||
    legacySourcePreview?.sources?.length ||
    Object.keys(indicatorSourceMaterials).length > 0 ||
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
  const durationInputRef = useRef(null);

  // Navigate to a step. The active-step effect below handles scrolling after render.
  const goToStep = useCallback((step, { replace = false } = {}) => {
    const targetStep = resolveTargetWizardStep(step, {
      isLearnerNotes,
      skipMaterialTypeStep: shouldSkipMaterialTypeStep,
    });
    setStepDirection(targetStep < activeStepRef.current ? 'backward' : 'forward');
    activeStepRef.current = targetStep;
    setActiveStep(targetStep);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (targetStep === defaultStep) {
        next.delete('step');
      } else {
        next.set('step', String(targetStep));
      }
      return next;
    }, { replace });
    playSound('navigate');
  }, [isLearnerNotes, shouldSkipMaterialTypeStep, defaultStep, setSearchParams]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const stepContainer = wizardTopRef.current?.querySelector('.wizard-step-container');
      if (!stepContainer) return;

      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const stepTop = stepContainer.getBoundingClientRect().top;
      const top = stepTop + window.scrollY - 12;
      window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    });

    return () => cancelAnimationFrame(frame);
  }, [activeStep]);

  // Sync activeStep with URL searchParams (supports browser Back / Forward and mobile swipe-to-back)
  useEffect(() => {
    const safeStep = resolveSearchParamWizardStep(searchParams.get('step'), {
      isLearnerNotes,
      skipMaterialTypeStep: shouldSkipMaterialTypeStep,
    });

    if (safeStep !== activeStepRef.current) {
      setStepDirection(safeStep < activeStepRef.current ? 'backward' : 'forward');
      activeStepRef.current = safeStep;
      setActiveStep(safeStep);
    }
  }, [searchParams, isLearnerNotes, shouldSkipMaterialTypeStep]);

  const handleResetForm = () => {
    if (isGenerating || isDraftingPerformanceIndicators) return;
    const confirmed = window.confirm('Start a new draft? Your current draft will be saved in the draft library.');
    if (!confirmed) return;
    if (onStartNewDraft) {
      onStartNewDraft();
      return;
    }

    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('step');
      next.delete('material');
      return next;
    });

    const week = getCurrentWeekDates();
    activeStepRef.current = defaultStep;
    setActiveStep(defaultStep);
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
    setShowMissingPerformanceIndicatorError(false);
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
    setPerformanceIndicatorErrorAction(null);
    setPerformanceIndicatorRetryAfter(null);
    setPerformanceIndicatorRateLimited(false);
    setDurationMinutes(60);
    setClassSize(35);
    setTeacherNotes('');
    setTeacherSourceMaterial({ ...EMPTY_TEACHER_SOURCE });
    setLegacySourcePreview(null);
    setIndicatorSourceMaterials({});
    setDocType(initialDocType || null);
    setIsEditingObjective(false);
    setObjectiveApplied(false);
    if (onClearError) onClearError();
    requestAnimationFrame(() => {
      document.querySelector('.learner-plan-wizard .wizard-step-container')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  // Auto-focus primary field when step changes
  useEffect(() => {
    if (activeStep === 2 && levelSelectRef.current) {
      levelSelectRef.current.focus();
    } else if (activeStep === 6 && classSizeInputRef.current) {
      classSizeInputRef.current.focus();
    }
  }, [activeStep]);

  // If parent reports a generation error / timeout, go to review and retry.
  useEffect(() => {
    if (generateError) {
      goToStep(7);
    }
  }, [generateError, goToStep]);

  // Persist setup drafts across refreshes, tabs, and navigation until generation starts.
  useEffect(() => {
    if (isGenerating || !hasMeaningfulDraft || !draftId || !onDraftUpdate) return undefined;
    onDraftUpdate(draftId, {
      wizardStepVersion: WIZARD_STEP_VERSION,
      activeStep,
      selectedLevel,
      selectedSubject,
      selectedLanguageVariant,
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
      sourcePreview: normalizeSourcePreview(legacySourcePreview),
      indicatorSourceMaterials: normalizeIndicatorSourceMaterials(indicatorSourceMaterials),
      docType,
      term,
      dateRangeStart,
      dateRangeEnd,
      lessonCountMode,
      requestedLessonCount,
      teachingDays,
    });
    return undefined;
  }, [
    activeStep, selectedLevel, selectedSubject, selectedLanguageVariant, selectedStrandCode,
    selectedSubStrandCode, selectedContentStandardCode, selectedIndicatorCode,
    selectedIndicatorCodes,
    weekNumber, lessonNumber, totalLessons, exemplarScope,
    targetPerformanceIndicator, coverageOverrides, objectiveApplied, durationMinutes,
    classSize, teacherNotes, teacherSourceMaterial, docType, term, dateRangeStart,
    dateRangeEnd, lessonCountMode, requestedLessonCount, teachingDays,
    legacySourcePreview, indicatorSourceMaterials,
    hasMeaningfulDraft, draftId, onDraftUpdate, isGenerating,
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

  const loadCatalog = useCallback(async (isCurrent = () => true) => {
    setLoadingCatalog(true);
    setTreeError(null);
    setTreeErrorAction(null);
    try {
      const data = await fetchCurriculumCatalog();
      if (!isCurrent()) return;
      setCatalog(data);
    } catch (err) {
      console.error('Failed to load curriculum catalog:', err);
      if (isCurrent()) {
        setTreeError('Failed to load the subject catalogue. Please check your connection and try again.');
        setTreeErrorAction({ label: 'Retry loading subjects', onClick: () => loadCatalog() });
      }
    } finally {
      if (isCurrent()) setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadCatalog(() => !cancelled);
    return () => { cancelled = true; };
  }, [loadCatalog]);

  // Load Tree when subject/level changes
  const loadTree = async (subject, level) => {
    setLoadingTree(true);
    setTreeError(null);
    setTreeErrorAction(null);
    try {
      const data = await fetchCurriculumTree({ subject, level });
      setTreeData(data);
      if (onTreeLoaded) onTreeLoaded(data?.meta || null);
    } catch (err) {
      console.error('Failed to load curriculum tree:', err);
      setTreeError(err.message || 'Failed to load NaCCA curriculum data. Please check connection.');
      setTreeErrorAction({
        label: 'Retry curriculum load',
        onClick: () => loadTree(subject, level),
      });
    } finally {
      setLoadingTree(false);
    }
  };

  useEffect(() => {
    if (!selectedSubject || !selectedLevel) {
      setTreeData(null);
      setLoadingTree(false);
      setTreeError(null);
      return;
    }
    loadTree(selectedSubject, selectedLevel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, selectedLevel]);

  // One-time light auto-prefill from saved Learn profile when no draft/URL override is active.
  useEffect(() => {
    if (profileDefaultsAppliedRef.current || !learnProfile) return;
    const prefs = learnProfile.preferences && typeof learnProfile.preferences === 'object'
      ? learnProfile.preferences
      : {};
    const profileLevel = typeof learnProfile.grade_level === 'string' ? learnProfile.grade_level.trim() : '';
    const profileDialect = typeof learnProfile.preferred_dialect === 'string' ? learnProfile.preferred_dialect.trim() : '';
    const profileTerm = typeof prefs.lesson_term === 'string' ? prefs.lesson_term.trim() : '';
    const profileTemplate = typeof prefs.lesson_template === 'string' ? prefs.lesson_template.trim() : '';

    if (profileTerm && !initialDraft?.term && !term) {
      setTerm(profileTerm);
    }
    if (profileDialect && !initialDraft?.selectedLanguageVariant && !selectedLanguageVariant) {
      setSelectedLanguageVariant(profileDialect);
    }
    if (profileTemplate && !getStoredTemplateId()) {
      setStoredTemplateId(profileTemplate);
    } else if (profileTemplate) {
      try {
        if (!localStorage.getItem('genesis_lesson_plan_template')) {
          setStoredTemplateId(profileTemplate);
        }
      } catch {
        // Ignore storage errors
      }
    }
    if (profileLevel && !initialDraft?.selectedLevel && !selectedLevel) {
      const levels = Array.isArray(catalog?.levels) ? catalog.levels : [];
      if (levels.length === 0) {
        return; // Wait until catalog loads to match against available class levels.
      }
      const matchedLevel = levels.find(
        (lvl) => String(lvl).toLowerCase() === profileLevel.toLowerCase(),
      );
      if (matchedLevel) {
        setSelectedLevel(matchedLevel);
      }
    }
    profileDefaultsAppliedRef.current = true;
  }, [learnProfile, catalog, initialDraft, term, selectedLanguageVariant, selectedLevel]);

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
    setSelectedLanguageVariant('');
    setSelectedStrandCode('');
    setExpandedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setShowMissingPerformanceIndicatorError(false);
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
    if (value !== 'Ghanaian Language') setSelectedLanguageVariant('');
    setSelectedStrandCode('');
    setExpandedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setShowMissingPerformanceIndicatorError(false);
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
    if (activeStep === 2 && !isLearnerNotes && value !== 'Ghanaian Language') goToStep(3);
  };

  const handleLanguageVariantChange = (value) => {
    setSelectedLanguageVariant(value);
    if (onClearError) onClearError();
    if (activeStep === 2 && !isLearnerNotes) goToStep(3);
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

  const getIndicatorSourceIdentity = useCallback((indicator, standard) => {
    const resolvedStandard = standard?.indicators?.some((item) => item.code === indicator.code)
      ? standard
      : currentSubStrand?.content_standards?.find((item) => (
        item.indicators?.some((candidate) => candidate.code === indicator.code)
      ));
    if (
      !selectedSubject ||
      !selectedLevel ||
      !currentStrand?.code ||
      !currentSubStrand?.code ||
      !resolvedStandard?.code ||
      !indicator?.code
    ) return null;
    return {
      subject: selectedSubject,
      level: selectedLevel,
      strand_code: currentStrand.code,
      sub_strand_code: currentSubStrand.code,
      content_standard_code: resolvedStandard.code,
      indicator_code: indicator.code,
    };
  }, [selectedSubject, selectedLevel, currentStrand, currentSubStrand]);

  const handleIndicatorSourcePreviewChange = useCallback((identity, preview) => {
    const normalizedIdentity = normalizeIndicatorSourceIdentity(identity);
    if (!normalizedIdentity) return;
    const key = getIndicatorSourceKey(normalizedIdentity);
    const normalizedPreview = normalizeSourcePreview(preview);
    setIndicatorSourceMaterials((current) => {
      const existingMaterial = normalizeIndicatorTeacherMaterial(current[key]?.teacherMaterial);
      if (!normalizedPreview && !existingMaterial) {
        const remaining = { ...current };
        delete remaining[key];
        return remaining;
      }
      return {
        ...current,
        [key]: {
          identity: normalizedIdentity,
          ...(normalizedPreview ? { preview: normalizedPreview } : {}),
          ...(existingMaterial ? { teacherMaterial: existingMaterial } : {}),
        },
      };
    });
  }, []);

  const handleIndicatorTeacherMaterialChange = useCallback((identity, material) => {
    const normalizedIdentity = normalizeIndicatorSourceIdentity(identity);
    if (!normalizedIdentity) return;
    const key = getIndicatorSourceKey(normalizedIdentity);
    const normalizedMaterial = normalizeIndicatorTeacherMaterial(material);
    setIndicatorSourceMaterials((current) => {
      const existingPreview = normalizeSourcePreview(current[key]?.preview);
      if (!existingPreview && !normalizedMaterial) {
        const remaining = { ...current };
        delete remaining[key];
        return remaining;
      }
      return {
        ...current,
        [key]: {
          identity: normalizedIdentity,
          ...(existingPreview ? { preview: existingPreview } : {}),
          ...(normalizedMaterial ? { teacherMaterial: normalizedMaterial } : {}),
        },
      };
    });
    if (activeReviewError?.sourceField === 'source_material') {
      onClearReviewError?.();
    }
  }, [activeReviewError?.sourceField, onClearReviewError]);

  const handleAttachLegacySourcePreview = useCallback((identity) => {
    const normalizedIdentity = normalizeIndicatorSourceIdentity(identity);
    const preview = normalizeSourcePreview(legacySourcePreview);
    if (!normalizedIdentity || !preview) return;
    const key = getIndicatorSourceKey(normalizedIdentity);
    setIndicatorSourceMaterials((current) => ({
      ...current,
      [key]: {
        identity: normalizedIdentity,
        preview,
        ...(current[key]?.teacherMaterial ? { teacherMaterial: current[key].teacherMaterial } : {}),
      },
    }));
    setLegacySourcePreview(null);
  }, [legacySourcePreview]);

  const isIndicatorPoetryContext = useCallback((indicator) => {
    if (!indicator) return false;
    const piPrefix = `[${indicator.code}]\n`;
    const piBlock = targetPerformanceIndicator.split('\n---\n').find((item) => item.startsWith(piPrefix));
    const piLines = piBlock ? piBlock.slice(piPrefix.length) : '';
    return /\bpoem(?:s)?\b|\bpoetry\b|\bpoetic\b/i.test([
      indicator.description || '',
      ...(indicator.exemplars || []),
      piLines,
      teacherNotes,
    ].join(' '));
  }, [targetPerformanceIndicator, teacherNotes]);

  const renderIndicatorSourceUpload = (indicator, standard) => {
    const identity = getIndicatorSourceIdentity(indicator, standard);
    if (!identity) return null;
    const key = getIndicatorSourceKey(identity);
    const sourceEntry = indicatorSourceMaterials[key];
    return (
      <IndicatorSourceSection
        key={`source-${key}`}
        indicator={indicator}
        identity={identity}
        selectedSubject={selectedSubject}
        poetryContext={isIndicatorPoetryContext(indicator)}
        isPublic={isPublic}
        draftId={draftId}
        preview={sourceEntry?.preview || null}
        teacherMaterial={sourceEntry?.teacherMaterial || null}
        hasLegacySourceMaterial={hasLegacySourceMaterial}
        onPreviewChange={(preview) => handleIndicatorSourcePreviewChange(identity, preview)}
        onTeacherMaterialChange={(material) => handleIndicatorTeacherMaterialChange(identity, material)}
        onAttachLegacySourcePreview={handleAttachLegacySourcePreview}
      />
    );
  };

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
  const isSingleIndicatorMode = docType === 'learner_notes' || docType === 'coverage_plan';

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
    const outcomeCount = String(value || '').split('\n').map((item) => item.trim()).filter(Boolean).length;
    if (outcomeCount > 5) {
      setPerformanceIndicatorNotice({
        code,
        message: 'Each curriculum indicator can have at most 5 performance indicators. Remove some before adding more.',
      });
      return;
    }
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
    const nextItems = Array.isArray(items) ? items : [];
    const substantiveItems = nextItems.filter((item) => typeof item === 'string' && item.trim());
    if (substantiveItems.length > 5) {
      setPerformanceIndicatorNotice({
        code,
        message: 'Each curriculum indicator can have at most 5 performance indicators. Remove some before adding more.',
      });
      return;
    }
    setIndicatorPi(code, nextItems.join('\n'), nextItems.length > 0);
    if (!nextItems.length) {
      setCoverageOverrides((current) => {
        const next = { ...current };
        delete next[code];
        return next;
      });
    }
  }, [targetPerformanceIndicator, setPerformanceIndicatorNotice]);

  const updateCoverageOverride = (code, key, value) => {
    setCoverageOverrides((current) => ({
      ...current,
      [code]: { ...(current[code] || {}), [key]: value },
    }));
    setObjectiveApplied(false);
  };

  const addIndicatorPiItem = useCallback((code, text) => {
    const additions = String(text || '').split('\n').map((item) => item.trim()).filter(Boolean);
    if (!additions.length) return;
    const current = getIndicatorPiList(code).map((item) => item.trim()).filter(Boolean);
    if (current.length + additions.length > 5) {
      setPerformanceIndicatorNotice({
        code,
        message: 'Each curriculum indicator can have at most 5 performance indicators. Remove some before adding more.',
      });
      return;
    }
    setIndicatorPiList(code, [...current, ...additions]);
    setPerformanceIndicatorNotice(null);
  }, [getIndicatorPiList, setIndicatorPiList, setPerformanceIndicatorNotice]);

  const removeIndicatorPiItem = useCallback((code, index) => {
    const current = getIndicatorPiList(code);
    const updated = current.filter((_, i) => i !== index);
    setIndicatorPiList(code, updated);
    setPerformanceIndicatorNotice(null);
  }, [getIndicatorPiList, setIndicatorPiList, setPerformanceIndicatorNotice]);

  const updateIndicatorPiItem = useCallback((code, index, newText) => {
    const current = getIndicatorPiList(code);
    const updated = [...current];
    updated[index] = newText;
    setIndicatorPiList(code, updated);
    setPerformanceIndicatorNotice(null);
  }, [getIndicatorPiList, setIndicatorPiList, setPerformanceIndicatorNotice]);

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
    setShowMissingPerformanceIndicatorError(true);
    if (!currentSubStrand) return;
    const standards = currentSubStrand.content_standards || [];
    let incompleteStandard = null;
    let incompleteIndicator = null;

    for (const standard of standards) {
      const missing = (standard.indicators || []).find(
        (ind) => selectedIndicatorCodes.includes(ind.code) &&
          !getIndicatorPiList(ind.code).some((item) => item.trim()),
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

  const focusStepField = useCallback((target) => {
    if (!target) return;
    const step = target.step || 4;
    goToStep(step, { replace: true });

    if (step === 7) {
      window.requestAnimationFrame(() => {
        const containerSelector = target.sourceField === 'class_details'
          ? '.weekly-class-guidance-card'
          : '.teacher-source-material-card';
        const card = wizardTopRef.current?.querySelector(containerSelector)
          || document.querySelector(containerSelector);
        card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusTarget = (target.focusSubfield === 'source_type' && card?.querySelector('#teacher-source-type'))
          || card?.querySelector('#teacher-source-content, textarea, select, input, button');
        focusTarget?.focus({ preventScroll: true });
      });
      onClearReviewSetupTarget?.();
      return;
    }

    if (step !== 4) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          let focusEl = null;
          if (step === 2) {
            focusEl = target.focusSubfield === 'language_variant'
              ? document.querySelector('[aria-labelledby="curriculum-language-variant-label"] button')
              : levelSelectRef.current || wizardTopRef.current?.querySelector('.curriculum-choice-card');
          } else if (step === 5 || step === 6) {
            if (target.sourceField === 'source_material') {
              const disclosure = wizardTopRef.current?.querySelector('.teacher-source-disclosure')
                || document.querySelector('.teacher-source-disclosure');
              if (disclosure && !disclosure.open) {
                disclosure.querySelector('.teacher-source-disclosure-summary')?.click();
              }
              window.requestAnimationFrame(() => {
                const sourceCard = wizardTopRef.current?.querySelector('.teacher-source-material-card')
                  || document.querySelector('.teacher-source-material-card');
                sourceCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                const sourceFocus = (target.focusSubfield === 'source_type' && sourceCard?.querySelector('#teacher-source-type'))
                  || sourceCard?.querySelector('#teacher-source-content, #teacher-source-type, .source-material-mode input, summary');
                sourceFocus?.focus({ preventScroll: true });
              });
              onClearReviewSetupTarget?.();
              return;
            }
            if (target.focusSubfield === 'duration_minutes' || target.sourceField === 'teaching_time') {
              focusEl = durationInputRef.current
                || document.getElementById('planner-duration')
                || document.querySelector('.duration-presets-group button');
            } else if (target.focusSubfield === 'teacher_notes') {
              focusEl = document.getElementById('planner-teacher-notes');
            } else {
              focusEl = classSizeInputRef.current || document.getElementById('planner-class-size');
            }
          }
          const stepEl = wizardTopRef.current?.querySelector('.wizard-step-container');
          (focusEl || stepEl)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          focusEl?.focus({ preventScroll: true });
          stepEl?.classList.add('wizard-review-target-highlight');
          window.setTimeout(() => stepEl?.classList.remove('wizard-review-target-highlight'), 2800);
        });
      });
      onClearReviewSetupTarget?.();
      return;
    }

    // Step 4 (Indicators & Performance Indicators)
    const code = selectedIndicatorCodes.includes(target.indicatorCode)
      ? target.indicatorCode
      : selectedIndicatorCodes[0];
    const standard = (currentSubStrand?.content_standards || []).find((item) => (
      (item.indicators || []).some((indicator) => indicator.code === code)
    ));
    if (!code || !standard) return;

    setCollapsedStandardCodes((current) => ({ ...current, [standard.code]: false }));
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile) {
      setActiveStandardCode(standard.code);
    } else {
      setEditingIndicatorCode(code);
    }

    if (!isMobile) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const index = Math.max(0, Number(target.itemIndex || target.performanceIndicatorIndex || 1) - 1);
          const input = performanceIndicatorInputRefs.current.get(`${code}:item:${index}`)
            || performanceIndicatorInputRefs.current.get(`${code}:item:0`)
            || performanceIndicatorInputRefs.current.get(`${code}:new`);
          input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          input?.focus({ preventScroll: true });
        });
      });
    }
  }, [
    goToStep,
    currentSubStrand,
    selectedIndicatorCodes,
    onClearReviewSetupTarget,
  ]);

  useEffect(() => {
    if (!reviewSetupTarget || handledReviewSetupRequestRef.current === reviewSetupTarget.requestId) return;
    handledReviewSetupRequestRef.current = reviewSetupTarget.requestId;
    focusStepField(reviewSetupTarget);
  }, [reviewSetupTarget, focusStepField]);

  const handleApplySuggestedFix = useCallback((suggestedFix) => {
    if (!suggestedFix?.kind) return;
    let summary = 'Suggested fix applied.';

    switch (suggestedFix.kind) {
      case 'replace_performance_indicator': {
        const targetCode = (suggestedFix.indicatorCode && selectedIndicatorCodes.includes(suggestedFix.indicatorCode))
          ? suggestedFix.indicatorCode
          : selectedIndicatorCodes[0];
        const replacement = String(suggestedFix.previewAfter || suggestedFix.replacement_text || '').trim();
        if (targetCode && replacement) {
          const itemIdx = Math.max(0, Number(suggestedFix.itemIndex || suggestedFix.item_index || 1) - 1);
          const currentList = getIndicatorPiList(targetCode);
          if (itemIdx < currentList.length) {
            updateIndicatorPiItem(targetCode, itemIdx, replacement);
          } else if (currentList.length > 0) {
            updateIndicatorPiItem(targetCode, 0, replacement);
          } else {
            setIndicatorPiList(targetCode, [replacement]);
          }
          summary = `Updated performance indicator #${itemIdx + 1} to “${replacement}”.`;
        }
        break;
      }
      case 'set_lesson_count': {
        const nextCount = Number(suggestedFix.lesson_count);
        if (Number.isInteger(nextCount) && nextCount >= 1 && nextCount <= 5) {
          setLessonCountMode('teacher_selected');
          setRequestedLessonCount(nextCount);
          setTeachingDays((current) => (current.length && current.length !== nextCount ? [] : current));
          summary = `Updated lesson count to ${nextCount} ${nextCount === 1 ? 'lesson' : 'lessons'}.`;
        }
        break;
      }
      case 'set_duration': {
        const nextDuration = Number(suggestedFix.duration_minutes);
        if (Number.isInteger(nextDuration) && nextDuration >= 30 && nextDuration <= 120) {
          setDurationMinutes(nextDuration);
          summary = `Updated duration to ${nextDuration} minutes per lesson.`;
        }
        break;
      }
      case 'set_class_size': {
        const nextSize = Number(suggestedFix.class_size);
        if (Number.isInteger(nextSize) && nextSize >= 5 && nextSize <= 100) {
          setClassSize(nextSize);
          summary = `Updated number of learners to ${nextSize}.`;
        }
        break;
      }
      case 'trim_teacher_notes': {
        const maxLen = Number(suggestedFix.max_length) || 2000;
        setTeacherNotes((current) => String(current || '').slice(0, maxLen).trim());
        summary = `Trimmed teacher guidance to ${maxLen.toLocaleString()} characters.`;
        break;
      }
      case 'set_week_number': {
        const nextWeek = Number(suggestedFix.week_number);
        if (Number.isInteger(nextWeek) && nextWeek >= 1 && nextWeek <= 53) {
          setWeekNumber(nextWeek);
          summary = `Updated teaching week to Week ${nextWeek}.`;
        }
        break;
      }
      case 'set_source_type_poem': {
        updateTeacherSourceMaterial({ type: 'poem' });
        setIndicatorSourceMaterials((current) => {
          const updated = { ...current };
          Object.entries(updated).forEach(([key, entry]) => {
            if (entry?.teacherMaterial && entry.teacherMaterial.mode !== 'not_required') {
              updated[key] = {
                ...entry,
                teacherMaterial: { ...entry.teacherMaterial, type: 'poem' },
              };
            }
          });
          return updated;
        });
        summary = 'Switched source material type to Poem.';
        break;
      }
      case 'skip_source_material': {
        if (isLearnerNotes) {
          setStudyNotesSourceChoice('no_material');
          summary = 'Switched to generating study notes without uploaded material.';
        } else {
          updateTeacherSourceMaterial({ mode: 'not_required' });
          setIndicatorSourceMaterials((current) => {
            const updated = {};
            Object.entries(current).forEach(([key, entry]) => {
              if (entry?.preview) {
                updated[key] = { identity: entry.identity, preview: entry.preview };
              }
            });
            return updated;
          });
          summary = 'Cleared custom source material for this lesson.';
        }
        break;
      }
      default:
        return;
    }

    playSound('success');
    setAppliedFixBanner(summary);
    onClearError?.();
    onClearReviewError?.();
    onClearReviewSetupTarget?.();
  }, [
    selectedIndicatorCodes,
    getIndicatorPiList,
    updateIndicatorPiItem,
    setIndicatorPiList,
    isLearnerNotes,
    updateTeacherSourceMaterial,
    onClearError,
    onClearReviewError,
    onClearReviewSetupTarget,
  ]);

  // Clear applied-fix confirmation once a new generation starts or a new error occurs
  useEffect(() => {
    if (isGenerating || generateError || activeReviewError) {
      setAppliedFixBanner(null);
    }
  }, [isGenerating, generateError, activeReviewError]);

  const handleRemediateReviewError = useCallback((target) => {
    if (!target) return;
    onClearError?.();
    if (target.step !== 7) {
      onClearReviewError?.();
    }
    focusStepField(target);
  }, [focusStepField, onClearError, onClearReviewError]);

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

  const handleAiSuggestIndicators = useCallback(async (indicator, standard) => {
    if (aiSuggestingForCode || isGenerating) return;
    const currentList = getIndicatorPiList(indicator.code).map((item) => item.trim()).filter(Boolean);
    if (currentList.length >= 5) {
      setPerformanceIndicatorNotice({
        code: indicator.code,
        message: 'This indicator already has 5 performance indicators. Remove some before asking AI to draft more.',
      });
      return;
    }
    setAiSuggestingForCode(indicator.code);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorNotice(null);
    setPerformanceIndicatorErrorAction(null);
    playSound('select');
    try {
      const fn = isPublic ? suggestPerformanceIndicatorsPublic : suggestPerformanceIndicators;
      const identity = getIndicatorSourceIdentity(indicator, standard);
      const sourceEntry = identity
        ? indicatorSourceMaterials[getIndicatorSourceKey(identity)]
        : null;
      const sourcePayload = buildIndicatorSourcePayload(identity, sourceEntry, {
        subjectName: selectedSubject,
        poetryContext: isIndicatorPoetryContext(indicator),
      });
      const res = await fn({
        indicator_code: indicator.code,
        subject: selectedSubject,
        language_variant: selectedSubject === 'Ghanaian Language' ? selectedLanguageVariant : '',
        level: selectedLevel,
        doc_type: docType,
        existing_performance_indicators: currentList,
        max_additional_performance_indicators: Math.max(0, 5 - currentList.length),
        ...(sourcePayload?.content ? {
          indicator_source_material: sourcePayload,
        } : {}),
      });
      const suggested = Array.isArray(res?.performance_indicators) ? res.performance_indicators : [];
      if (!suggested.length) {
        if (currentList.length) {
          setPerformanceIndicatorNotice({
            code: indicator.code,
            message: res?.message || 'The existing outcomes already cover the distinct learning targets supported by this curriculum indicator.',
          });
          playSound('success');
          return;
        }
        throw new Error('No suggestions returned for this indicator. Please retry.');
      }
      const { indicators, removed } = deduplicatePerformanceIndicators(suggested, currentList);
      const removedCount = removed.length + (
        Array.isArray(res?.duplicate_indicators_removed)
          ? res.duplicate_indicators_removed.length
          : 0
      );
      setIndicatorPiList(indicator.code, indicators);
      setPerformanceIndicatorNotice({
        code: indicator.code,
        message: removedCount
          ? `Removed ${removedCount} repeated or near-repeated outcome${removedCount === 1 ? '' : 's'}. Review the remaining indicators to make sure each has a distinct learner task.`
          : 'Draft added. Check that each indicator represents a different learner task.',
      });
      playSound('success');
    } catch (err) {
      console.error('Failed to suggest performance indicators:', err);
      playSound('error');
      const msg = err?.data?.error || err?.response?.data?.error || err?.message || 'Could not draft indicators. Please retry.';
      setPerformanceIndicatorError(msg);
      setPerformanceIndicatorErrorAction({
        label: 'Retry indicator draft',
        onClick: () => handleAiSuggestIndicators(indicator, standard),
      });
    } finally {
      setAiSuggestingForCode(null);
    }
  }, [
    aiSuggestingForCode, isGenerating, isPublic, selectedSubject, selectedLanguageVariant,
    selectedLevel, docType, getIndicatorSourceIdentity, isIndicatorPoetryContext,
    indicatorSourceMaterials, getIndicatorPiList, setIndicatorPiList,
  ]);

  const handleSaveAndContinueIndicatorBasedLesson = useCallback((code) => {
    const indicators = getIndicatorPiList(code).map((item) => item.trim()).filter(Boolean);
    if (!indicators.length || indicators.length > 5) {
      setPerformanceIndicatorError(!indicators.length
        ? 'Add at least one performance indicator before continuing.'
        : 'This indicator has more than 5 outcomes. Remove some before continuing.');
      setPerformanceIndicatorErrorAction({
        label: 'Review performance indicators',
        onClick: () => {
          goToStep(4);
          requestAnimationFrame(() => {
            const target = document.querySelector('.pi-item-input, [aria-label^="Add performance indicator"]');
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
          });
        },
      });
      return;
    }
    setIndicatorPiList(code, indicators);
    setObjectiveApplied(true);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorErrorAction(null);
    setShowMissingPerformanceIndicatorError(false);
    setEditingIndicatorCode('');
    setActiveStandardCode('');
    setSavedEditorIndicatorCode('');
    goToStep(6);
  }, [getIndicatorPiList, goToStep, setIndicatorPiList]);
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

  const saveIndicatorEditor = (code) => {
    const pendingText = pendingNewPiTextRef.current || newPiText;
    if (isAddingForCode === code && pendingText.trim()) {
      if (getIndicatorPiList(code).filter((item) => item.trim()).length >= 5) {
        setPerformanceIndicatorNotice({
          code,
          message: 'This indicator already has 5 outcomes. Remove some before adding another.',
        });
        return;
      }
      addIndicatorPiItem(code, pendingText);
      pendingNewPiTextRef.current = '';
      setNewPiText('');
      setIsAddingForCode(null);
    }
    setObjectiveApplied(true);
    setSavedEditorIndicatorCode(code);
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
              const selectedIndicatorIndex = selectedIndicatorCodes.indexOf(indicator.code);
              const nextSelectedIndicatorCode = selectedIndicatorCodes[selectedIndicatorIndex + 1] || '';
              const nextSelectedIndicatorStandard = nextSelectedIndicatorCode
                ? (currentSubStrand?.content_standards || []).find((item) =>
                    (item.indicators || []).some((candidate) => candidate.code === nextSelectedIndicatorCode))
                : null;
              const piValue = getIndicatorPi(indicator.code);
              const hasPi = piValue.split('\n').some((line) => line.trim().length > 0);
              return (
                <div key={indicator.code} className={`weekly-indicator-wrapper${isChecked ? ' is-composite-open' : ''}`}>
                  <label className={`weekly-indicator-option${isChecked ? ' is-selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={isDraftingPerformanceIndicators}
                      onChange={() => handleIndicatorToggle(indicator.code)}
                    />
                    <span className="weekly-indicator-copy">
                      <strong>{indicator.code}</strong>
                      <span>{indicator.description}</span>
                    </span>
                    {isChecked ? (
                      hasPi || isLearnerNotes ? (
                        <span className="weekly-indicator-check-badge" aria-label="Completed" title={isLearnerNotes ? 'Selected indicator' : 'Performance indicators entered'}>
                          <Check size={15} strokeWidth={2.8} />
                        </span>
                      ) : (
                        <span className="weekly-indicator-guide-badge" aria-label="Objectives needed" title="Add your lesson performance indicators below">
                          <Edit3 size={13} strokeWidth={2.2} />
                        </span>
                      )
                    ) : null}
                  </label>
                  {isChecked && !isLearnerNotes && (
                    <>
                      <button
                        type="button"
                        className={`indicator-editor-trigger ${hasPi ? 'indicator-editor-trigger--secondary' : 'indicator-editor-trigger--primary'}`}
                        onClick={() => setEditingIndicatorCode(indicator.code)}
                      >
                        <Edit3 size={15} aria-hidden="true" />
                        <span>Tap to Enter Performance Indicators</span>
                      </button>
                      {editingIndicatorCode === indicator.code && createPortal(
                        <dialog
                          ref={indicatorEditorDialogRef}
                          className="indicator-editor-dialog"
                          aria-labelledby={`indicator-editor-title-${standard.code}-${indicator.code}`}
                          onCancel={(event) => {
                            event.preventDefault();
                            setEditingIndicatorCode('');
                            if (reviewSetupTarget?.indicatorCode === indicator.code) onClearReviewSetupTarget?.();
                          }}
                          onClick={(event) => {
                            if (!event.target.closest?.('.indicator-editor-save-button')) {
                              setSavedEditorIndicatorCode('');
                            }
                            if (event.target === event.currentTarget) {
                              setEditingIndicatorCode('');
                              if (reviewSetupTarget?.indicatorCode === indicator.code) onClearReviewSetupTarget?.();
                            }
                          }}
                          onInputCapture={() => setSavedEditorIndicatorCode('')}
                        >
                          <header className="indicator-editor-dialog-header">
                            <div>
                              <span>{indicator.code}</span>
                              <h2 id={`indicator-editor-title-${standard.code}-${indicator.code}`}>
                                {indicator.description}
                              </h2>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingIndicatorCode('');
                                if (reviewSetupTarget?.indicatorCode === indicator.code) onClearReviewSetupTarget?.();
                              }}
                              aria-label="Close indicator editor"
                            >
                              <X size={20} aria-hidden="true" />
                            </button>
                          </header>
                          <div className="indicator-editor-dialog-content">
                            <div className="inline-pi-card">
    <div className="pi-card-header">
      <h3 className="pi-card-title">
        Performance Indicators {docType === 'coverage_plan' && !isIndicatorBasedLesson ? '(Optional)' : '(Required)'}
      </h3>
      <p className="pi-card-subtitle">
        {isExemplarCoveragePlan
          ? 'Optional: add 1 shared performance indicator for all lessons, or 1 per exemplar using “Draft with AI” or “Add custom indicator”. Leave blank to let AI draft them automatically.'
          : isIndicatorBasedLesson
            ? 'Add 1 to 5 performance indicators describing what learners should be able to do in this lesson. Click “Draft with AI” or “Add custom indicator”, then click “Save and continue”.'
            : 'Add 1 to 5 performance indicators describing what learners should be able to do for this topic. Click “Draft with AI” to generate them or “Add custom indicator” to write your own, then click “Save”.'}
      </p>
    </div>
    {renderIndicatorSourceUpload(indicator, standard)}
    {performanceIndicatorNotice?.code === indicator.code && (
      <div className="pi-overlap-notice" role="status">{performanceIndicatorNotice.message}</div>
    )}
    {performanceIndicatorError && (
      <NetlifyErrorBar
        inline
        error={performanceIndicatorError}
        primaryAction={performanceIndicatorErrorAction || undefined}
        onDismiss={() => {
          setPerformanceIndicatorError('');
          setPerformanceIndicatorErrorAction(null);
        }}
      />
    )}
    {isExemplarCoveragePlan && !coveragePerformanceIndicatorsValid && (
      <NetlifyErrorBar
        inline
        error={`Use one shared outcome, enter one for each of the ${currentExemplars.length} exemplars, or clear the list for AI-drafted outcomes.`}
        primaryAction={{
          label: 'Edit outcomes',
          onClick: (event) => {
            const target = event.currentTarget.closest('.indicator-editor-dialog-content')?.querySelector('.pi-item-input');
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
          },
        }}
      />
    )}

    {/* List of items */}
    {getIndicatorPiList(indicator.code).length > 0 && (
      <div className="pi-list-container">
        {getIndicatorPiList(indicator.code).map((item, index) => {
          const isDragged = draggedItem?.code === indicator.code && draggedItem.index === index;
          const isDragOver = dragOverItem?.code === indicator.code && dragOverItem.index === index;
          const isReviewTarget = reviewSetupTarget?.indicatorCode === indicator.code &&
            Number(reviewSetupTarget.performanceIndicatorIndex) === index + 1;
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
                <PerformanceIndicatorItemInput
                  indicatorCode={indicator.code}
                  index={index}
                  value={item}
                  isReviewTarget={isReviewTarget}
                  reviewMessage={reviewSetupTarget?.message}
                  onClearReviewSetupTarget={onClearReviewSetupTarget}
                  onCommit={updateIndicatorPiItem}
                  inputRefCallback={setPerformanceIndicatorInputRef(`${indicator.code}:item:${index}`)}
                  verbPickerInputRef={getPerformanceIndicatorInputRef(`${indicator.code}:item:${index}`)}
                  subject={selectedSubject}
                  languageVariant={selectedLanguageVariant}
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
      <PerformanceIndicatorAddRow
        indicatorCode={indicator.code}
        atLimit={getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5}
        initialValue={newPiText}
        pendingRef={pendingNewPiTextRef}
        onAdd={(code, text) => {
          addIndicatorPiItem(code, text);
          setNewPiText('');
        }}
        onCancel={() => {
          setIsAddingForCode(null);
          setNewPiText('');
        }}
        inputRefCallback={setPerformanceIndicatorInputRef(`${indicator.code}:new`)}
        verbPickerInputRef={getPerformanceIndicatorInputRef(`${indicator.code}:new`)}
        subject={selectedSubject}
        languageVariant={selectedLanguageVariant}
      />
    ) : null}

    {/* Actions bar */}
    {(() => {
      const savedPiCount = getIndicatorPiList(indicator.code).filter((item) => item.trim()).length;
      const atPiLimit = savedPiCount >= 5;
      return (
        <div className="pi-actions-bar">
          <div className="pi-actions-group">
            <button
              type="button"
              className="btn-pi-ai-suggest"
              disabled={Boolean(aiSuggestingForCode) || isGenerating || atPiLimit}
              onClick={() => handleAiSuggestIndicators(indicator, standard)}
              title={atPiLimit
                ? 'Remove some performance indicators before asking AI to draft more.'
                : 'Suggest Bloom-aligned performance indicators with AI'}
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
                disabled={atPiLimit}
                title={atPiLimit
                  ? 'Remove a performance indicator before adding another.'
                  : undefined}
                onClick={() => {
                  setIsAddingForCode(indicator.code);
                  setNewPiText('');
                }}
              >
                <Plus size={14} />
                <span>{savedPiCount > 0 ? 'Add another' : 'Add custom indicator'}</span>
              </button>
            )}

            {savedPiCount > 0 && (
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

          {atPiLimit && (
            <span className="pi-limit-message" role="status">
              This indicator has 5 outcomes. Remove some before adding or drafting more.
            </span>
          )}
          {savedPiCount === 0 && (
            <span className="pi-empty-hint" role="status">
              {isExemplarCoveragePlan
                ? 'Optional — leave blank for AI-drafted outcomes, or add your own.'
                : docType === 'lesson_plan'
                  ? 'Add at least 1 performance indicator using Draft with AI or Add custom indicator to enable Save.'
                  : 'Add at least 1 performance indicator using Draft with AI or Add custom indicator to continue.'}
            </span>
          )}

          {isIndicatorBasedLesson && (
            <button
              type="button"
              className="btn-pi-save-continue"
              disabled={savedPiCount === 0 || isGenerating || Boolean(aiSuggestingForCode)}
              title={savedPiCount === 0 ? 'Add at least 1 performance indicator before continuing.' : 'Save and continue'}
              onClick={() => handleSaveAndContinueIndicatorBasedLesson(indicator.code)}
            >
              <span>Save and continue</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      );
    })()}
                            </div>
                          </div>
                          {docType === 'lesson_plan' && (
                            <footer className="indicator-editor-dialog-actions">
                              <span className="indicator-editor-save-status" aria-live="polite">
                                {savedEditorIndicatorCode === indicator.code ? 'Saved to your weekly lesson plan.' : ''}
                              </span>
                              <div className="indicator-editor-action-buttons">
                                <button
                                  type="button"
                                  className="indicator-editor-save-button"
                                  disabled={!hasPi || isGenerating || Boolean(aiSuggestingForCode)}
                                  title={!hasPi ? 'Add at least 1 performance indicator before saving.' : undefined}
                                  onClick={() => {
                                    if (!hasPi) return;
                                    saveIndicatorEditor(indicator.code);
                                    playSound('success');
                                  }}
                                >
                                  <Check size={16} aria-hidden="true" />
                                  <span>Save</span>
                                </button>
                                <button
                                  type="button"
                                  className="indicator-editor-next-button"
                                  disabled={!nextSelectedIndicatorCode}
                                  title={!nextSelectedIndicatorCode ? 'Select another indicator to proceed to the next one.' : undefined}
                                  onClick={() => {
                                    saveIndicatorEditor(indicator.code);
                                    setSavedEditorIndicatorCode('');
                                    if (nextSelectedIndicatorStandard) {
                                      setCollapsedStandardCodes((current) => ({
                                        ...current,
                                        [nextSelectedIndicatorStandard.code]: false,
                                      }));
                                    }
                                    if (reviewSetupTarget?.indicatorCode === indicator.code) onClearReviewSetupTarget?.();
                                    setEditingIndicatorCode(nextSelectedIndicatorCode);
                                    playSound('navigate');
                                  }}
                                >
                                  <span>Save and proceed to next indicator</span>
                                  <ArrowRight size={16} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className="indicator-editor-close-button"
                                  onClick={() => {
                                    saveIndicatorEditor(indicator.code);
                                    setSavedEditorIndicatorCode('');
                                    setEditingIndicatorCode('');
                                    if (reviewSetupTarget?.indicatorCode === indicator.code) onClearReviewSetupTarget?.();
                                    playSound('navigate');
                                  }}
                                >
                                  <span>Save and close</span>
                                </button>
                              </div>
                            </footer>
                          )}
                        </dialog>,
                        document.body,
                      )}
                    </>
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
    setEditingIndicatorCode('');
    setSelectedStrandCode(value);
    setExpandedStrandCode(value);
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setShowMissingPerformanceIndicatorError(false);
    setCollapsedStandardCodes({});
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    if (onClearError) onClearError();
  };

  const handleSubStrandChange = (value) => {
    setEditingIndicatorCode('');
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
    setShowMissingPerformanceIndicatorError(false);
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
    if (activeStep === 3) goToStep(4);
  };

  const handleIndicatorToggle = (code) => {
    if (isDraftingPerformanceIndicators) return;
    const wasSelected = selectedIndicatorCodes.includes(code);
    const next = wasSelected
      ? selectedIndicatorCodes.filter((selected) => selected !== code)
      : [...selectedIndicatorCodes, code];
    const requestedSwitchCode = wasSelected ? next[0] || '' : code;
    if (
      isSingleIndicatorMode &&
      selectedIndicatorCodes.length > 0 &&
      (!wasSelected || requestedSwitchCode !== selectedIndicatorCode)
    ) {
      setPendingIndicatorSwitch({
        currentCodes: [...selectedIndicatorCodes],
        nextCode: requestedSwitchCode || null,
      });
      return;
    }
    if (wasSelected) {
      if (editingIndicatorCode === code) setEditingIndicatorCode('');
    } else if (window.matchMedia('(min-width: 769px)').matches) {
      setEditingIndicatorCode(code);
    }
    const nextPrimary = next[0] || '';
    if (nextPrimary !== selectedIndicatorCode) {
      setTargetPerformanceIndicator('');
      setCoverageOverrides({});
      setObjectiveApplied(false);
      setIsEditingObjective(false);
      setPerformanceIndicatorError('');
    }
    setSelectedIndicatorCodes(next);
    setShowMissingPerformanceIndicatorError(false);
    setSelectedIndicatorCode(nextPrimary);
    if (next.length > 0) {
      setPerformanceIndicatorsExpanded(true);
    }
    playSound('select');
    if (onClearError) onClearError();
  };

  const confirmIndicatorSwitch = () => {
    if (!pendingIndicatorSwitch) return;
    const { nextCode } = pendingIndicatorSwitch;
    if (indicatorSwitchDialogRef.current?.open) {
      indicatorSwitchDialogRef.current.close();
    }
    setSelectedIndicatorCodes(nextCode ? [nextCode] : []);
    setShowMissingPerformanceIndicatorError(false);
    setSelectedIndicatorCode(nextCode || '');
    setTargetPerformanceIndicator('');
    setCoverageOverrides({});
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorErrorAction(null);
    setIsAddingForCode(null);
    setNewPiText('');
    setEditingIndicatorCode(
      nextCode && window.matchMedia('(min-width: 769px)').matches ? nextCode : '',
    );
    if (nextCode) setPerformanceIndicatorsExpanded(true);
    setPendingIndicatorSwitch(null);
    playSound('select');
    if (onClearError) onClearError();
  };

  const handleDocTypeChange = (nextType) => {
    playSound('select');
    if (nextType !== docType) {
      setDocType(nextType);
      setShowMissingPerformanceIndicatorError(false);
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
      setPerformanceIndicatorErrorAction({
        label: 'Edit indicators',
        onClick: () => {
          goToStep(4);
          requestAnimationFrame(() => {
            const target = document.querySelector('.pi-item-input, .pi-textarea, [aria-label^="Add performance indicator"]');
            target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            target?.focus({ preventScroll: true });
          });
        },
      });
      playSound('error');
      return;
    }
    setTargetPerformanceIndicator(indicators.join('\n'));
    setObjectiveApplied(true);
    setIsEditingObjective(false);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorErrorAction(null);
    playSound('success');
  };

  const handleDraftPerformanceIndicators = async () => {
    if (!currentIndicator || isDraftingPerformanceIndicators || performanceIndicatorRateLimited || rateLimitBlocked) return;
    const codedExisting = getIndicatorPiList(selectedIndicatorCode).map((item) => item.trim()).filter(Boolean);
    const existingIndicators = codedExisting.length
      ? codedExisting
      : targetPerformanceIndicator.trim().startsWith('[')
        ? []
        : targetPerformanceIndicator.split('\n').map((item) => item.trim()).filter(Boolean);
    if (existingIndicators.length >= 5) {
      setPerformanceIndicatorNotice({
        code: selectedIndicatorCode,
        message: 'This indicator already has 5 performance indicators. Remove some before asking AI to draft more.',
      });
      return;
    }
    setIsDraftingPerformanceIndicators(true);
    setPerformanceIndicatorError('');
    setPerformanceIndicatorNotice(null);
    setPerformanceIndicatorErrorAction(null);
    setObjectiveApplied(false);
    try {
      const draftIndicators = isIndicatorBasedLesson
        ? (isPublic ? generateIndicatorBasedLessonIndicatorsPublic : generateIndicatorBasedLessonIndicators)
        : (isPublic ? generateLearnerNotesIndicatorsPublic : generateLearnerNotesIndicators);
      const result = await draftIndicators({
        indicator_code: selectedIndicatorCode,
        subject: selectedSubject,
        language_variant: selectedSubject === 'Ghanaian Language' ? selectedLanguageVariant : '',
        level: selectedLevel,
        existing_performance_indicators: existingIndicators,
        max_additional_performance_indicators: Math.max(0, 5 - existingIndicators.length),
      });
      if (!Array.isArray(result.performance_indicators) || !result.performance_indicators.length) {
        if (existingIndicators.length && Array.isArray(result.performance_indicators)) {
          setTargetPerformanceIndicator(existingIndicators.join('\n'));
          setPerformanceIndicatorNotice({
            code: selectedIndicatorCode,
            message: result.message || 'The existing outcomes already cover the distinct learning targets supported by this curriculum indicator.',
          });
          setIsEditingObjective(true);
          return;
        }
        throw new Error('No performance indicators were returned. Please retry.');
      }
      const { indicators, removed } = deduplicatePerformanceIndicators(result.performance_indicators, existingIndicators);
      setTargetPerformanceIndicator(indicators.join('\n'));
      const removedCount = removed.length + (
        Array.isArray(result?.duplicate_indicators_removed)
          ? result.duplicate_indicators_removed.length
          : 0
      );
      setPerformanceIndicatorNotice({
        code: selectedIndicatorCode,
        message: removedCount
          ? `Removed ${removedCount} repeated or near-repeated outcome${removedCount === 1 ? '' : 's'} from the draft. Review the remaining indicators for distinct learner tasks.`
          : 'Draft ready. Check that each indicator represents a different learner task.',
      });
      setIsEditingObjective(true);
    } catch (error) {
      const data = error?.data || error?.response?.data;
      const responseStatus = error?.status || error?.response?.status;
      const isRateLimited = responseStatus === 429 || data?.rate_limited;
      if (responseStatus === 429 || data?.rate_limited) {
        const retrySeconds = Number(data?.retry_after_seconds);
        setPerformanceIndicatorRateLimited(true);
        setPerformanceIndicatorRetryAfter(Number.isFinite(retrySeconds) && retrySeconds > 0 ? Math.ceil(retrySeconds) : null);
        setPerformanceIndicatorError(data?.message || 'Groq is sharing its capacity so every teacher gets a fair turn. Please wait for the service to be ready before trying again.');
      } else {
        setPerformanceIndicatorError(data?.error || data?.detail || error?.message || 'Could not prepare indicators. Please retry.');
      }
      setPerformanceIndicatorErrorAction({
        label: 'Retry AI draft',
        onClick: () => handleDraftPerformanceIndicators(),
        disabled: isRateLimited || rateLimitBlocked,
      });
    } finally {
      setIsDraftingPerformanceIndicators(false);
    }
  };

  // Submit Handler
  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isAllValid || isGenerating || rateLimitBlocked || performanceIndicatorRateLimited) return;
    if (requiresPerformanceIndicators && !hasEnteredPerformanceIndicators) {
      goToStep(4);
      return;
    }

    if (onClearError) onClearError();
    const indicatorSourceMaterialsByCode = Object.fromEntries(
      selectedIndicators.flatMap((indicator) => {
        const identity = getIndicatorSourceIdentity(indicator);
        if (!identity) return [];
        const sourceEntry = indicatorSourceMaterials[getIndicatorSourceKey(identity)];
        const payload = buildIndicatorSourcePayload(identity, sourceEntry, {
          subjectName: selectedSubject,
          poetryContext: isIndicatorPoetryContext(indicator),
        });
        if (!payload) return [];
        return [[indicator.code, payload]];
      }),
    );
    onGenerate({
      indicator_code: selectedIndicatorCodes[0] || selectedIndicatorCode,
      subject: selectedSubject,
      language_variant: selectedSubject === 'Ghanaian Language' ? selectedLanguageVariant : '',
      level: selectedLevel,
      mode: docType === 'learner_notes' ? 'learner_notes' : 'lesson_plan',
      ...(docType === 'coverage_plan' && isIndicatorBasedLesson
        ? {
            weekly_plan: true,
            artifact_type: 'indicator_based_lesson',
            exemplar_scope: 'single',
            indicator_codes: selectedIndicatorCodes.slice(0, 1),
            lesson_count_mode: 'ai_decide',
            teaching_days: [],
            class_stream: '',
            approved_performance_indicators: selectedIndicatorCodes
              .slice(0, 1)
              .flatMap((code) => getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean)),
            approved_performance_indicators_by_code: Object.fromEntries(
              selectedIndicatorCodes.slice(0, 1).map((code) => [
                code,
                getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean),
              ])
            ),
            indicator_source_materials_by_code: indicatorSourceMaterialsByCode,
          }
        : docType === 'lesson_plan'
        ? {
            weekly_plan: true,
            indicator_codes: selectedIndicatorCodes,
            lesson_count_mode: 'ai_decide',
            teaching_days: [],
            class_stream: '',
            approved_performance_indicators_by_code: Object.fromEntries(
              selectedIndicatorCodes.map((code) => [
                code,
                getIndicatorPi(code).split('\n').map((item) => item.trim()).filter(Boolean),
              ])
            ),
            indicator_source_materials_by_code: indicatorSourceMaterialsByCode,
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
              indicator_source_materials_by_code: indicatorSourceMaterialsByCode,
            }
        : {
            lesson_number: Number(lessonNumber) || 1,
            total_lessons: Number(totalLessons) || 1,
            exemplar_scope: exemplarScope,
            indicator_source_materials_by_code: studyNotesSourceChoice === 'has_material'
              ? (Object.keys(indicatorSourceMaterialsByCode).length > 0
                ? indicatorSourceMaterialsByCode
                : (studyNotesSourcePreview?.content?.trim() && (selectedIndicatorCodes[0] || selectedIndicatorCode)
                  ? {
                      [selectedIndicatorCodes[0] || selectedIndicatorCode]: {
                        content: studyNotesSourcePreview.content.trim(),
                        files: Array.isArray(studyNotesSourcePreview.files) ? studyNotesSourcePreview.files : [],
                      },
                    }
                  : {}))
              : {},
          }),
      duration_minutes: Number(durationMinutes) || 60,
      class_size: Number(classSize) || 35,
      teacher_notes: teacherNotes.trim(),
      teacher_source_material: EMPTY_TEACHER_SOURCE,
    });
  };

  // Step validity checks
  const isStep1Valid = Boolean(docType);
  const isStep2Valid = Boolean(
    selectedLevel &&
    selectedSubject &&
    (selectedSubject !== 'Ghanaian Language' || selectedLanguageVariant)
  );
  const isStep3Valid =
    Number.isInteger(Number(weekNumber)) && Number(weekNumber) >= 1 && Number(weekNumber) <= 53 &&
    Boolean((!dateRangeStart && !dateRangeEnd) || (
      dateRangeStart && dateRangeEnd && dateRangeEnd >= dateRangeStart
    ));
  const isStep4Valid = Boolean(selectedStrandCode && selectedSubStrandCode);
  const hasEnteredPerformanceIndicators = selectedIndicatorCodes.length > 0 &&
    selectedIndicatorCodes.every((code) => hasIndicatorPi(code));
  const performanceIndicatorLimitExceededCode = selectedIndicatorCodes.find((code) => (
    getIndicatorPiList(code).filter((item) => item.trim()).length > 5
  ));
  const performanceIndicatorLimitExceeded = Boolean(performanceIndicatorLimitExceededCode);
  const canDraftWithAi = isIndicatorBasedLesson;
  const requiresPerformanceIndicators =
    docType === 'lesson_plan' ||
    (docType === 'coverage_plan' && isIndicatorBasedLesson);
  const isStep5Valid = docType === 'lesson_plan'
    ? selectedIndicatorCodes.length >= 1 && selectedIndicatorCodes.length <= 8 &&
      hasEnteredPerformanceIndicators && !performanceIndicatorLimitExceeded
    : selectedIndicatorCodes.length === 1 &&
      (!requiresPerformanceIndicators || hasEnteredPerformanceIndicators) &&
      coveragePerformanceIndicatorsValid && !performanceIndicatorLimitExceeded;
  const rawDurationValue = String(durationMinutes ?? '').trim();
  const parsedDurationValue = rawDurationValue === '' ? NaN : Number(rawDurationValue);
  const isDurationValid = Number.isInteger(parsedDurationValue) && parsedDurationValue >= 30 && parsedDurationValue <= 120;
  const rawClassSizeValue = String(classSize ?? '').trim();
  const parsedClassSizeValue = rawClassSizeValue === '' ? NaN : Number(rawClassSizeValue);
  const isClassSizeValid = Number.isInteger(parsedClassSizeValue) && parsedClassSizeValue >= 5 && parsedClassSizeValue <= 100;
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
  const isStep7Valid = isClassSizeValid && isDurationValid;
  const indicatorSourceSummaries = useMemo(() => (
    selectedIndicators.flatMap((indicator) => {
      const identity = getIndicatorSourceIdentity(indicator);
      if (!identity) return [];
      const entry = indicatorSourceMaterials[getIndicatorSourceKey(identity)];
      if (!entry) return [];
      const preview = entry.preview;
      const uploadedFiles = Array.isArray(preview?.files) ? preview.files : [];
      const fileCount = preview?.sources?.length || uploadedFiles.length;
      const hasUploadedText = Boolean(preview?.content?.trim() || fileCount > 0);
      const tm = normalizeIndicatorTeacherMaterial(entry.teacherMaterial);
      const poetryContext = isIndicatorPoetryContext(indicator);
      const availableTypes = getSourceMaterialTypes(selectedSubject, { poetryContext });
      const resolvedType = poetryContext ? 'poem' : tm?.type;
      const typeLabel = availableTypes.find(({ value }) => value === resolvedType)?.label || 'Material';
      const hasPasted = Boolean(tm?.mode === 'teacher_provided' && tm.content.trim());
      const hasWillSelect = tm?.mode === 'teacher_will_select';
      if (!hasUploadedText && !hasPasted && !hasWillSelect) return [];

      const parts = [];
      if (fileCount > 0) {
        parts.push(`${fileCount} uploaded ${fileCount === 1 ? 'file' : 'files'}`);
      } else if (hasUploadedText) {
        parts.push('Uploaded source text');
      }
      if (hasPasted) {
        parts.push(tm.title.trim() ? `${typeLabel}: ${tm.title.trim()}` : `${typeLabel} provided`);
      } else if (hasWillSelect) {
        parts.push(`Teacher will bring: ${typeLabel} (adaptable)`);
      }
      return [{ code: indicator.code, summary: parts.join(' · ') }];
    })
  ), [selectedIndicators, getIndicatorSourceIdentity, indicatorSourceMaterials, isIndicatorPoetryContext, selectedSubject]);
  const activeStudyNotesIdentity = currentIndicator && currentContentStandard
    ? getIndicatorSourceIdentity(currentIndicator, currentContentStandard)
    : null;
  const activeStudyNotesKey = activeStudyNotesIdentity ? getIndicatorSourceKey(activeStudyNotesIdentity) : null;
  const activeStudyNotesPreview = (activeStudyNotesKey && indicatorSourceMaterials[activeStudyNotesKey]?.preview) || studyNotesSourcePreview || null;
  const hasStudyNotesUploadedContent = Boolean(activeStudyNotesPreview?.content?.trim());
  const isAllValid = isLearnerNotes
    ? isStep1Valid && isStep2Valid && isStep4Valid && isStep5Valid && (
      studyNotesSourceChoice === 'no_material' ||
      (studyNotesSourceChoice === 'has_material' && hasStudyNotesUploadedContent)
    )
    : isStep1Valid && isStep2Valid && isStep4Valid && isStep5Valid && isStep7Valid;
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
      ? ({ 3: 2, 4: 2, 5: 2, 7: 9, 8: 9 }[step] || step)
      : (step === 5 ? 6 : step);
    const hasTopic = Boolean(docType && selectedLevel && selectedSubject && selectedStrandCode && selectedSubStrandCode);
    const prerequisites = {
      1: true,
      2: Boolean(docType),
      3: Boolean(docType && selectedLevel && selectedSubject),
      4: hasTopic,
      6: hasTopic && isStep5Valid,
      7: hasTopic && isStep5Valid && isStep7Valid,
    };
    return Boolean(prerequisites[targetStep]);
  }, [isLearnerNotes, docType, selectedLevel, selectedSubject, selectedStrandCode, selectedSubStrandCode, isStep5Valid, isStep7Valid]);

  const validByStep = useMemo(() => ({
    1: isStep1Valid,
    2: isLearnerNotes ? (isStep2Valid && isStep4Valid) : isStep2Valid,
    3: isStep4Valid,
    4: isStep5Valid,
    6: isStep7Valid,
    7: isAllValid,
  }), [isLearnerNotes, isStep1Valid, isStep2Valid, isStep4Valid, isStep5Valid, isStep7Valid, isAllValid]);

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
  const draftLibraryControl = isPublic && onOpenDraftLibrary ? (
    <button
      type="button"
      className="lesson-generation-history-toggle"
      onClick={onOpenDraftLibrary}
    >
      <FileText size={15} aria-hidden="true" />
      <span>Draft library</span>
    </button>
  ) : null;

  return (
    <div className="learner-plan-wizard" ref={wizardTopRef} data-step-direction={stepDirection} data-active-step={activeStep}>
      <dialog
        ref={indicatorSwitchDialogRef}
        className="indicator-switch-dialog"
        aria-labelledby="indicator-switch-title"
        aria-describedby="indicator-switch-loss indicator-switch-sources"
        onCancel={(event) => {
          event.preventDefault();
          setPendingIndicatorSwitch(null);
        }}
      >
        {pendingIndicatorSwitch && (
          <>
            <div className="indicator-switch-dialog-heading">
              <span className="indicator-switch-dialog-icon" aria-hidden="true">
                <AlertCircle size={20} />
              </span>
              <div>
                <span className="indicator-switch-dialog-eyebrow">Single-indicator lesson</span>
                <h2 id="indicator-switch-title">
                  {pendingIndicatorSwitch.nextCode ? 'Switch indicator?' : 'Remove selected indicator?'}
                </h2>
              </div>
            </div>
            <p className="indicator-switch-dialog-selection">
              {pendingIndicatorSwitch.currentCodes.join(', ')}
              {pendingIndicatorSwitch.nextCode
                ? ` will be replaced by ${pendingIndicatorSwitch.nextCode}.`
                : ' will be removed.'}
            </p>
            <p id="indicator-switch-loss" className="indicator-switch-dialog-copy">
              Any performance indicators or exemplar outcomes you entered or generated for the current selection, plus unfinished text in its add field, will be cleared.
            </p>
            <p id="indicator-switch-sources" className="indicator-switch-dialog-preserved">
              Uploaded source files and extracted text will remain saved with their current indicator; they will not be transferred or deleted.
            </p>
            <div className="indicator-switch-dialog-actions">
              <button
                type="button"
                className="indicator-switch-dialog-cancel"
                autoFocus
                onClick={() => setPendingIndicatorSwitch(null)}
              >
                Keep current selection
              </button>
              <button
                type="button"
                className="indicator-switch-dialog-confirm"
                onClick={confirmIndicatorSwitch}
              >
                {pendingIndicatorSwitch.nextCode ? 'Switch indicator' : 'Remove indicator'}
              </button>
            </div>
          </>
        )}
      </dialog>
      <div className="wizard-main">
        {(draftLibraryControl || historyControl) && (
          <div className="wizard-utility-actions">
            {draftLibraryControl}
            {historyControl}
          </div>
        )}
        {draftId && draftSaveStatus === 'error' && (
          <NetlifyErrorBar
            inline
            error={draftSaveError || 'Draft could not be saved.'}
            primaryAction={onOpenDraftLibrary
              ? { label: 'Open draft library', onClick: onOpenDraftLibrary }
              : { label: 'Dismiss', onClick: onDismissDraftSaveError }}
            onDismiss={onDismissDraftSaveError}
          />
        )}
        {treeError && (
          <NetlifyErrorBar
            inline
            error={treeError}
            primaryAction={treeErrorAction || {
              label: 'Review class and subject',
              onClick: () => goToStep(2),
            }}
          />
        )}
        {!editingIndicatorCode && performanceIndicatorError && (
          <NetlifyErrorBar
            inline
            error={performanceIndicatorError}
            primaryAction={performanceIndicatorErrorAction || {
              label: 'Review indicators',
              onClick: () => goToStep(4),
            }}
            onDismiss={() => {
              setPerformanceIndicatorError('');
              setPerformanceIndicatorErrorAction(null);
            }}
          />
        )}
        {activeStep > 4 && showMissingPerformanceIndicatorError && requiresPerformanceIndicators && !hasEnteredPerformanceIndicators && (
          <NetlifyErrorBar
            inline
            error="Add at least one performance indicator for each selected NaCCA indicator before continuing."
            primaryAction={{ label: 'Add performance indicators', onClick: () => goToStep(4) }}
          />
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
          <>
            <Step2ClassSubject
              selectedLevel={selectedLevel}
              selectedSubject={selectedSubject}
              selectedLanguageVariant={selectedLanguageVariant}
              handleLanguageVariantChange={handleLanguageVariantChange}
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
            {isLearnerNotes && selectedLevel && selectedSubject && (
              <Step4TopicCascade
                selectedSubject={selectedSubject}
                selectedLevel={selectedLevel}
                isLearnerNotes={isLearnerNotes}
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
          </>
        )}

        {!isLearnerNotes && activeStep === 3 && (
          <Step4TopicCascade
            selectedSubject={selectedSubject}
            selectedLevel={selectedLevel}
            isLearnerNotes={isLearnerNotes}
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
        {activeStep === 4 && (
          <Step5Indicators
            selectedSubject={selectedSubject}
            selectedLanguageVariant={selectedLanguageVariant}
            renderIndicatorSourceUpload={renderIndicatorSourceUpload}
            renderStudyNotesSourceUpload={() => {
              const identity = currentIndicator && currentContentStandard
                ? getIndicatorSourceIdentity(currentIndicator, currentContentStandard)
                : null;
              const key = identity ? getIndicatorSourceKey(identity) : null;
              const activePreview = (key && indicatorSourceMaterials[key]?.preview) || studyNotesSourcePreview || null;
              const fileCount = activePreview?.sources?.length || 0;
              return (
                <div className="compact-field-card teacher-source-material-card">
                  <div className="field-card-label-row">
                    <h3 className="field-card-title">1. Upload source material</h3>
                    <span className="source-material-optional">
                      {fileCount > 0 ? `${fileCount} file${fileCount === 1 ? '' : 's'} attached` : 'Optional'}
                    </span>
                  </div>
                  <p className="selector-hint">
                    Upload PDFs, Word documents, or images (notes, textbook pages, diagrams) before generating, then choose 1 NaCCA indicator below.
                  </p>
                  <TeacherSourceUpload
                    isPublic={isPublic}
                    draftId={draftId}
                    preview={activePreview}
                    onPreviewChange={(preview) => {
                      setStudyNotesSourcePreview(preview);
                      if (identity) {
                        handleIndicatorSourcePreviewChange(identity, preview);
                      }
                    }}
                  />
                </div>
              );
            }}
            teacherNotes={teacherNotes}
            setTeacherNotes={setTeacherNotes}
            isAllValid={isAllValid}
            isGenerating={isGenerating}
            rateLimitBlocked={rateLimitBlocked}
            handleSubmit={handleSubmit}
            hasUnassignedSourceMaterial={hasLegacySourceMaterial}
            docType={docType}
            selectedIndicatorCodes={selectedIndicatorCodes}
            hasEnteredPerformanceIndicators={hasEnteredPerformanceIndicators}
            showMissingPerformanceIndicatorError={showMissingPerformanceIndicatorError}
            requiresPerformanceIndicators={requiresPerformanceIndicators}
            isDraftingPerformanceIndicators={isDraftingPerformanceIndicators}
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
            onSaveIndicatorAndContinue={handleSaveAndContinueIndicatorBasedLesson}
            performanceIndicatorNotice={performanceIndicatorNotice}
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
            performanceIndicatorLimitExceeded={performanceIndicatorLimitExceeded}
            performanceIndicatorLimitExceededCode={performanceIndicatorLimitExceededCode}
            isLearnerNotes={isLearnerNotes}
            reviewSetupTarget={reviewSetupTarget}
            onClearReviewSetupTarget={onClearReviewSetupTarget}
            goToStep={goToStep}
          />
        )}
        {!isLearnerNotes && activeStep === 6 && (
          <Step7ClassDetails
            classSize={classSize}
            setClassSize={(value) => {
              setClassSize(value);
              if (activeReviewError?.sourceField === 'class_details') {
                onClearReviewError?.();
              }
            }}
            classSizeInputRef={classSizeInputRef}
            durationMinutes={durationMinutes}
            setDurationMinutes={(value) => {
              setDurationMinutes(value);
              if (activeReviewError?.sourceField === 'teaching_time' || activeReviewError?.sourceField === 'class_details') {
                onClearReviewError?.();
              }
            }}
            durationInputRef={durationInputRef}
            teacherNotes={teacherNotes}
            setTeacherNotes={(value) => {
              setTeacherNotes(value);
              if (activeReviewError?.sourceField === 'class_details') {
                onClearReviewError?.();
              }
            }}
            activeReviewError={activeReviewError}
            isStep7Valid={isStep7Valid}
            goToStep={goToStep}
          />
        )}
        {activeStep === 7 && (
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
            performanceIndicatorEntries={selectedIndicatorCodes.flatMap((code) => (
              getIndicatorPiList(code)
                .map((item, idx) => ({ code, itemIndex: idx + 1, text: String(item || '').trim() }))
                .filter((entry) => entry.text)
            ))}
            selectedLanguageVariant={selectedLanguageVariant}
            activeReviewError={activeReviewError}
            appliedFixBanner={appliedFixBanner}
            onDismissAppliedFixBanner={() => setAppliedFixBanner(null)}
            onApplySuggestedFix={handleApplySuggestedFix}
            onRemediateReviewError={handleRemediateReviewError}
            coverageOutcomes={isExemplarCoveragePlan && currentLessonPerformanceIndicators.length === 1
              ? resolveCoverageOutcomes(currentLessonPerformanceIndicators, currentExemplars, coverageOverrides[currentIndicator.code])
              : null}
            coverageExemplars={currentExemplars}
            isExemplarCoveragePlan={isExemplarCoveragePlan}
            durationMinutes={durationMinutes}
            classSize={classSize}
            teacherNotes={teacherNotes}
            setTeacherNotes={(value) => {
              setTeacherNotes(value);
              if (activeReviewError?.sourceField === 'class_details') {
                onClearReviewError?.();
              }
            }}
            indicatorSourceSummaries={indicatorSourceSummaries}
            studyNotesSourceChoice={studyNotesSourceChoice}
            setStudyNotesSourceChoice={(choice) => {
              setStudyNotesSourceChoice(choice);
              if (activeReviewError?.sourceField === 'source_material') {
                onClearReviewError?.();
              }
            }}
            hasStudyNotesUploadedContent={hasStudyNotesUploadedContent}
            renderStudyNotesSourceUpload={() => (
              <TeacherSourceUpload
                isPublic={isPublic}
                draftId={draftId}
                preview={activeStudyNotesPreview}
                onPreviewChange={(preview) => {
                  setStudyNotesSourcePreview(preview);
                  if (activeStudyNotesIdentity) {
                    handleIndicatorSourcePreviewChange(activeStudyNotesIdentity, preview);
                  }
                }}
              />
            )}
            poetrySourceContext={poetrySourceContext}
            goToStep={goToStep}
            handleSubmit={handleSubmit}
            isGenerating={isGenerating}
            rateLimitBlocked={rateLimitBlocked}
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
        activeReviewError={activeReviewError}
        onRemediateReviewError={handleRemediateReviewError}
        handleSubmit={handleSubmit}
        isAllValid={isAllValid}
        rateLimitBlocked={rateLimitBlocked}
        performanceIndicatorRateLimited={performanceIndicatorRateLimited}
        needsPerformanceIndicators={requiresPerformanceIndicators && selectedIndicatorCodes.length > 0 && !hasEnteredPerformanceIndicators}
        showMissingPerformanceIndicatorError={showMissingPerformanceIndicatorError}
        onAddIndicatorsClick={handleAddIndicatorsClick}
        isPublic={isPublic}
        onOpenDraftLibrary={onOpenDraftLibrary}
        draftLibraryCount={draftLibraryCount}
        isDraftLibraryOpen={isDraftLibraryOpen}
      />
    </div>
  );
}
