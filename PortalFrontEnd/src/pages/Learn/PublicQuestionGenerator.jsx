import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { AlertCircle } from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../api/staff/lessons';
import { useSound } from '../../hooks/useSound';
import QuestionProjection from './QuestionProjection';
import CurriculumSearchEngine from './CurriculumSearchEngine';
import { summarizeIndicatorCoverage, suggestedQuestionCount } from './questionCoverage';
import { getPublicQuestionVisitorId, recordQuestionEvent } from '../../utils/publicQuestionAnalytics';
import {
  getRecentClasses, recordClassContext, recordLastBatch, getLastBatch, syncRecentGenerationsFromServer,
} from '../../utils/publicQuestionMemory';

import {
  CORE_SUBJECTS, DEPARTMENTS, SINGLE_STAGES, STORAGE_KEY,
  SAMPLE_TOPIC_TARGET, QUICK_START_STORAGE_KEY,
} from './QuestionGenerator/constants';
import { useQuestionGeneratorNav } from './QuestionGenerator/useQuestionGeneratorNav';
import { useChoiceFlashObserver } from './QuestionGenerator/useChoiceFlashObserver';
import QuestionProgressNav from './QuestionGenerator/QuestionProgressNav';
import QuestionGeneratorLanding from './QuestionGenerator/QuestionGeneratorLanding';
import SingleIndicatorDrilldown from './QuestionGenerator/SingleIndicatorDrilldown';
import MockCurriculumPicker from './QuestionGenerator/MockCurriculumPicker';
import QuestionOptionsStep from './QuestionGenerator/QuestionOptionsStep';
import PreGenerationReviewStep from './QuestionGenerator/PreGenerationReviewStep';
import QuestionReviewStep from './QuestionGenerator/QuestionReviewStep';
import QuestionActionBar from './QuestionGenerator/QuestionActionBar';
import GenerationDialog from './QuestionGenerator/GenerationDialog';

import './PublicQuestionGenerator.css';
import '../../styles/shared-components.css';

const API = `${API_BASE_URL}/ai-coach/question-generator/public`;

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 429) {
      const waitTime = data.retry_after_seconds ? ` Please wait ${Math.ceil(data.retry_after_seconds)} seconds before retrying.` : '';
      const message = (data.message || data.error || 'AI rate limit reached.') + waitTime;
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    const message = data.error || data.detail || Object.values(data).flat().join(' ') || 'Request failed.';
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return data;
}

export default function PublicQuestionGenerator({ onWorkflowStateChange, onGenerationStateChange }) {
  const { playNavigate, playSelect, playGenerate, playSuccess, playError, playClick } = useSound();
  useChoiceFlashObserver();

  const [step, setStep] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramStep = Number(search.get('step'));
      if (paramStep >= 2 && paramStep <= 4) return paramStep;
    } catch {}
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
    } catch {}
    return '';
  });
  const [subject, setSubject] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('subject') || '';
    } catch {}
    return '';
  });
  const [mode, setMode] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramMode = search.get('mode');
      if (paramMode === 'single' || paramMode === 'mock') return paramMode;
    } catch {}
    return null;
  });
  const [singleStage, setSingleStage] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramStage = search.get('stage');
      if (paramStage && SINGLE_STAGES.includes(paramStage)) return paramStage;
    } catch {}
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
    } catch {}
    return '';
  });
  const [scope, setScope] = useState('all');
  const [coverageMode, setCoverageMode] = useState(null);
  const [wholeStrandIds, setWholeStrandIds] = useState([]);
  const [tree, setTree] = useState(null);
  const [treeError, setTreeError] = useState('');
  const [treeAttempt, setTreeAttempt] = useState(0);
  const [strandId, setStrandId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('strand') || '';
    } catch {}
    return '';
  });
  const [subStrandId, setSubStrandId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('sub_strand') || '';
    } catch {}
    return '';
  });
  const [standardId, setStandardId] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      return search.get('standard') || '';
    } catch {}
    return '';
  });
  const [selectedIds, setSelectedIds] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [indicator, setIndicator] = useState(null);
  const [quantity, setQuantity] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('format') === 'subjective' ? 4 : 5;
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
  const [bloom, setBloom] = useState(4);
  const [difficulty, setDifficulty] = useState('core');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [editingIndex, setEditingIndex] = useState(null);
  const [draft, setDraft] = useState(null);
  const [projecting, setProjecting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [showGenerationConfirm, setShowGenerationConfirm] = useState(false);
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false);
  const [formattingOptionsOpen, setFormattingOptionsOpen] = useState(false);

  const headingRef = useRef(null);
  const errorRef = useRef(null);
  const generationDialogRef = useRef(null);
  const generationConfirmDialogRef = useRef(null);
  const generationInFlightRef = useRef(false);
  const editTextRef = useRef(null);
  const editButtonRefs = useRef([]);
  const restoreEditFocus = useRef(null);
  const optionFocusRef = useRef(null);
  const previousStep = useRef(step);
  const previousMode = useRef(mode);

  const [recentClasses, setRecentClasses] = useState(() => getRecentClasses());
  const [lastBatch, setLastBatch] = useState(() => getLastBatch());
  const [batch, setBatch] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(saved?.questions) ? saved : null;
    } catch (err) {
      console.warn('Could not read saved questions from this browser.', err);
      return null;
    }
  });

  const [showQuickStart, setShowQuickStart] = useState(() => {
    try {
      return localStorage.getItem(QUICK_START_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState(null);
  const [isSampleActive, setIsSampleActive] = useState(false);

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
      .map((entry) => ({ id: entry.id, code: entry.code, description: entry.description, strand: item.name, sub_strand: sub.name, subject, level }))))), [tree, subject, level]);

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

  const selectionValid = selectedIndicators.length > 0
    && (mode !== 'mock' || (subject && level && coverageMode
      && (coverageMode !== 'strand' || wholeStrands.length > 0)
      && selectedIndicators.length <= 40));

  const suggestedQuantity = suggestedQuestionCount(selectedIndicators.length);
  const navigationSuggestedQuantity = suggestedQuantity;
  const target = mode === 'single' ? indicator : mode === 'mock' && level && subject ? {
    code: 'Multi-topic assessment',
    description: 'Questions from your selected curriculum indicators',
    level,
    subject,
  } : null;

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
  const subjectiveAllowed = ['mathematics', 'maths', 'math'].includes(String(subject || target?.subject || '').trim().toLowerCase())
    && /^Basic [1-6]$/i.test(String(level || target?.level || '').trim());
  const hasCompleteClassContext = Boolean((subject || target?.subject) && (level || target?.level));
  const generationOptionsValid = quantityValid && (questionFormat !== 'subjective' || (subjectiveAllowed && subquestionPatternValid));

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

  // Next sibling indicator resolution
  const nextIndicator = useMemo(() => {
    if (!batch?.indicator?.code || !tree) return null;
    const batchCode = batch.indicator.code;
    for (const st of tree.strands || []) {
      for (const sub of st.sub_strands || []) {
        for (const cs of sub.content_standards || []) {
          const idx = cs.indicators.findIndex((ind) => ind.code === batchCode);
          if (idx !== -1 && idx < cs.indicators.length - 1) {
            const next = cs.indicators[idx + 1];
            return {
              id: next.id,
              code: next.code,
              description: next.description,
              strand: st.name,
              sub_strand: sub.name,
              standard: cs.code,
              subject: batch.indicator.subject || subject,
              level: batch.indicator.level || level,
            };
          }
        }
      }
    }
    return null;
  }, [batch?.indicator?.code, tree, subject, level]);

  const hasDraft = loading || editingIndex !== null || Boolean(storageError) || (step !== 4 && (Boolean(indicator) || selectedIds.length > 0 || (mode === 'single' && singleStage !== 'subject')));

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
    projecting,
    setProjecting,
    step,
    setStep,
    mode,
    setMode,
    singleStage,
    setSingleStage,
    subject,
    setSubject,
    level,
    setLevel,
    department,
    setDepartment,
    strandId,
    setStrandId,
    subStrandId,
    setSubStrandId,
    standardId,
    setStandardId,
    indicator,
    setIndicator,
    playNavigate,
    setError,
    suggestedQuantity: navigationSuggestedQuantity,
    quantityEdited,
    setQuantity,
    recordQuestionEvent,
  });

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
            if (!currentStepParam || currentStepParam === '1') {
              moveTo(2, { replace: true });
            }
            return;
          }
        }
      }
    }
  }, [tree, searchParams, indicator, subject, level, moveTo]);

  useEffect(() => {
    onWorkflowStateChange?.(hasDraft);
  }, [hasDraft, onWorkflowStateChange]);

  useEffect(() => () => onWorkflowStateChange?.(false), [onWorkflowStateChange]);

  useEffect(() => {
    onGenerationStateChange?.(loading);
  }, [loading, onGenerationStateChange]);

  useEffect(() => () => onGenerationStateChange?.(false), [onGenerationStateChange]);

  useEffect(() => {
    if (!loading) return undefined;
    const dialog = generationDialogRef.current;
    dialog?.showModal();
    dialog?.focus();
    return () => dialog?.close();
  }, [loading]);

  useEffect(() => {
    const dialog = generationConfirmDialogRef.current;
    if (!showGenerationConfirm) {
      dialog?.close();
      return undefined;
    }
    dialog?.showModal();
    dialog?.querySelector('button')?.focus();
    return () => dialog?.close();
  }, [showGenerationConfirm]);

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
    } else if (restoreEditFocus.current !== null) {
      editButtonRefs.current[restoreEditFocus.current]?.focus();
      restoreEditFocus.current = null;
    }
  }, [editingIndex]);

  useEffect(() => {
    let active = true;
    fetchCurriculumCatalog().then((data) => {
      if (active) {
        setCatalog(data);
        setCatalogError('');
      }
    }).catch((err) => {
      console.error('Could not load curriculum classes and subjects.', err);
      if (active) setCatalogError('Could not load classes and subjects. Check your connection and try again.');
    });
    return () => { active = false; };
  }, [catalogAttempt]);

  useEffect(() => {
    if (!mode || !level || !subject) return undefined;
    let active = true;
    fetchCurriculumTree({ level, subject }).then((data) => {
      if (active) {
        setTree(data);
        setTreeError('');
      }
    }).catch((err) => {
      console.error('Could not load the curriculum tree.', err);
      if (active) setTreeError('Could not load this curriculum. Check your connection and try again.');
    });
    return () => { active = false; };
  }, [mode, level, subject, treeAttempt]);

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
    setIsSampleActive(false);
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
    setBloom(4);
    setDifficulty('core');
    setError('');
    playNavigate();
  }

  function goToSingleStage(stage) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', stage);
      next.delete('step');
      const stageIdx = SINGLE_STAGES.indexOf(stage);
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
    playNavigate();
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
    if (rc.bloom) setBloom(rc.bloom);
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
    if (lb.bloom) setBloom(lb.bloom);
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
    setSingleStage(nextStage);
    playSelect();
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

  function handleDismissQuickStart() {
    setShowQuickStart(false);
    try {
      localStorage.setItem(QUICK_START_STORAGE_KEY, 'true');
    } catch (e) {
      console.warn('Could not save quick start dismissal preference.', e);
    }
  }

  function handleRestoreQuickStart() {
    setShowQuickStart(true);
    setSampleError(null);
    try {
      localStorage.removeItem(QUICK_START_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset quick start dismissal preference.', e);
    }
  }

  async function handleApplySampleTopic() {
    setSampleLoading(true);
    setSampleError(null);
    try {
      const treeData = await fetchCurriculumTree({
        level: SAMPLE_TOPIC_TARGET.level,
        subject: SAMPLE_TOPIC_TARGET.subject,
      });

      let foundIndicator = null;
      let foundStrand = null;
      let foundSubStrand = null;
      let foundStandard = null;

      for (const st of treeData?.strands || []) {
        for (const sub of st.sub_strands || []) {
          for (const cs of sub.content_standards || []) {
            for (const ind of cs.indicators || []) {
              if (
                ind.code === SAMPLE_TOPIC_TARGET.code ||
                ind.description?.toLowerCase().includes('water pollution')
              ) {
                foundIndicator = ind;
                foundStrand = st;
                foundSubStrand = sub;
                foundStandard = cs;
                break;
              }
            }
            if (foundIndicator) break;
          }
          if (foundIndicator) break;
        }
        if (foundIndicator) break;
      }

      if (!foundIndicator) {
        setSampleError(
          'The sample topic could not be located in the current curriculum index. Please select a topic from the list below.'
        );
        return;
      }

      const indObj = {
        id: foundIndicator.id,
        code: foundIndicator.code,
        description: foundIndicator.description,
        strand: foundStrand.name,
        sub_strand: foundSubStrand.name,
        standard: foundStandard.code,
        subject: SAMPLE_TOPIC_TARGET.subject,
        level: SAMPLE_TOPIC_TARGET.level,
      };

      setMode('single');
      setSingleStage('indicator');
      setSubject(SAMPLE_TOPIC_TARGET.subject);
      setLevel(SAMPLE_TOPIC_TARGET.level);
      setDepartment('JHS');
      setStrandId(String(foundStrand.id));
      setSubStrandId(String(foundSubStrand.id));
      setStandardId(String(foundStandard.id));
      setIndicator(indObj);
      setQuantity(String(SAMPLE_TOPIC_TARGET.defaults.quantity));
      setBloom(SAMPLE_TOPIC_TARGET.defaults.bloom);
      setDifficulty(SAMPLE_TOPIC_TARGET.defaults.difficulty);
      setIsSampleActive(true);
      setTree(treeData);
      setError('');
      moveTo(2, {
        params: {
          mode: 'single',
          stage: 'indicator',
          subject: SAMPLE_TOPIC_TARGET.subject,
          level: SAMPLE_TOPIC_TARGET.level,
          indicator: indObj.code,
        },
      });
      playSelect();
    } catch (err) {
      console.error('Failed to resolve sample curriculum topic:', err);
      setSampleError('Could not connect to the curriculum service. Please check your internet connection.');
    } finally {
      setSampleLoading(false);
    }
  }

  function handleResetSampleTopic() {
    setIsSampleActive(false);
    resetSetup();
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

  function saveBatch(result) {
    setBatch(result);
    setStorageError('');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
    } catch (err) {
      console.error('Could not save questions in this browser.', err);
      setStorageError('Your questions could not be saved in this browser. Keep this page open or copy them before leaving.');
    }
  }

  async function generate() {
    if (generationInFlightRef.current || !target || !selectionValid || !generationOptionsValid) return;
    generationInFlightRef.current = true;
    playGenerate();
    setLoading(true);
    setError('');
    try {
      const safeQuantity = Math.min(Math.max(1, Number(quantity) || 1), 40);
      const visitorId = getPublicQuestionVisitorId();
      const isRegeneration = Boolean(batch && batch.questions?.length);
      const data = await request(`${API}/generate/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(mode === 'single' ? { indicator: indicator.id } : { indicators: selectedIndicators.map((item) => item.id) }),
          quantity: safeQuantity, bloom_level: bloom, difficulty_level: difficulty,
          question_format: questionFormat,
          ...(questionFormat === 'subjective' ? {
            part_layout: partLayout,
            ...(resolvedSubquestionCount ? { subquestion_count: resolvedSubquestionCount } : {}),
          } : {}),
          visitor_id: visitorId,
          is_regeneration: isRegeneration,
        }),
      });
      saveBatch({
        ...data,
        indicator: target,
        scope: mode === 'single' ? 'indicator' : 'mock',
        question_format: questionFormat,
        ...(questionFormat === 'subjective' ? {
          part_layout: partLayout,
          subquestion_count: resolvedSubquestionCount,
          exam_metadata: data.exam_metadata,
        } : {}),
        selectedIndicators,
        subject,
        level,
        quantity: safeQuantity,
        bloom_level: bloom,
        difficulty_level: difficulty,
        timestamp: new Date().toISOString(),
      });
      recordClassContext({ subject, level, department, quantity: safeQuantity, bloom, difficulty });
      setRecentClasses(getRecentClasses());
      recordLastBatch({
        subject, level, department, indicator: target, quantity: safeQuantity, bloom, difficulty, timestamp: new Date().toISOString(),
      });
      setLastBatch(getLastBatch());
      if (data.generation_id) {
        recordQuestionEvent(data.generation_id, isRegeneration ? 'regenerated_batch' : 'generated_batch', {
          quantity: safeQuantity, question_format: questionFormat,
          ...(questionFormat === 'subjective' ? {
            part_layout: partLayout,
            subquestion_count: resolvedSubquestionCount,
          } : {}),
          bloom_level: bloom, difficulty_level: difficulty, scope: mode === 'single' ? 'indicator' : 'mock',
        });
      }
      playSuccess();
      moveTo(4);
    } catch (err) {
      console.error('Could not create questions.', err);
      const retryNote = err.status === 503
        ? ' A retry may use additional AI provider capacity; review the question count and scope before trying again.'
        : '';
      setError((err.message || 'Could not generate questions. Check your connection and try again.') + retryNote);
      playError();
    } finally {
      setLoading(false);
      generationInFlightRef.current = false;
    }
  }

  function requestGeneration() {
    if (selectedIndicators.length >= 20 || Number(quantity) >= 20 || (batch && batch.questions?.length)) {
      setShowGenerationConfirm(true);
      return;
    }
    generate();
  }

  function confirmGeneration() {
    setShowGenerationConfirm(false);
    generate();
  }

  function focusSelectionSummary() {
    window.requestAnimationFrame(() => {
      const summary = document.querySelector('.public-questions-impact-summary');
      summary?.focus();
      summary?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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

  return (
    <section className="public-questions" aria-labelledby="questions-title">
      <div className="public-questions-panel">
        <QuestionProgressNav
          mode={mode}
          step={step}
          questionFormat={questionFormat}
          visiblePath={visiblePath}
          goToSingleStage={goToSingleStage}
        />

        {step === 1 && !mode && (
          <QuestionGeneratorLanding
            questionFormat={questionFormat}
            headingRef={headingRef}
            lastBatch={lastBatch}
            batch={batch}
            recentClasses={recentClasses}
            handleResumeRepeat={handleResumeRepeat}
            handleResumeExplore={handleResumeExplore}
            jumpToRecentClass={jumpToRecentClass}
            switchMode={switchMode}
            advanceSingleStage={advanceSingleStage}
            setScope={setScope}
            setSearch={setSearch}
            setPage={setPage}
            playNavigate={playNavigate}
            moveTo={moveTo}
            sampleInfo={{
              subject: SAMPLE_TOPIC_TARGET.subject,
              level: SAMPLE_TOPIC_TARGET.level,
              code: SAMPLE_TOPIC_TARGET.code,
              description: SAMPLE_TOPIC_TARGET.fallbackDescription,
              loading: sampleLoading,
              error: sampleError,
              onRetry: handleApplySampleTopic,
            }}
            showQuickStart={showQuickStart}
            onApplySample={handleApplySampleTopic}
            onDismissQuickStart={handleDismissQuickStart}
            onRestoreQuickStart={handleRestoreQuickStart}
          />
        )}

        {step === 1 && mode === 'single' && (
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

        {step === 1 && mode === 'mock' && !searchParams.get('coverage_step') && (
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

        {step === 1 && mode === 'single' && (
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

        {step === 1 && mode === 'mock' && (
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
          />
        )}

        {step === 2 && (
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
            bloom={bloom}
            setBloom={setBloom}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            playSelect={playSelect}
            isSampleActive={isSampleActive}
            onResetTopic={handleResetSampleTopic}
          />
        )}

        {step === 3 && (
          <PreGenerationReviewStep
            headingRef={headingRef}
            target={target}
            mode={mode}
            selectedIndicators={selectedIndicators}
            selectedCoverage={selectedCoverage}
            quantity={quantity}
            questionFormat={questionFormat}
            partLayout={partLayout}
            subquestionPattern={subquestionPattern}
            resolvedSubquestionCount={resolvedSubquestionCount}
            estimatedDurationMinutes={estimatedDurationMinutes}
            bloom={bloom}
            difficulty={difficulty}
            batch={batch}
            moveTo={moveTo}
            editOption={editOption}
          />
        )}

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

        <QuestionActionBar
          step={step}
          mode={mode}
          singleStage={singleStage}
          singleStageIndex={singleStageIndex}
          selectionValid={selectionValid}
          quantityValid={generationOptionsValid}
          selectedIndicators={selectedIndicators}
          selectedCoverage={selectedCoverage}
          quantity={quantity}
          questionFormat={questionFormat}
          suggestedQuantity={suggestedQuantity}
          subject={subject}
          level={level}
          coverageMode={coverageMode}
          wholeStrands={wholeStrands}
          loading={loading}
          switchMode={switchMode}
          goToSingleStage={goToSingleStage}
          moveTo={moveTo}
          requestStepValidation={requestStepValidation}
          resetSetup={resetSetup}
          generate={requestGeneration}
          playNavigate={playNavigate}
        />

        {step === 4 && batch && (
          <QuestionReviewStep
            headingRef={headingRef}
            batch={batch}
            editingIndex={editingIndex}
            setEditingIndex={setEditingIndex}
            draft={draft}
            setDraft={setDraft}
            editTextRef={editTextRef}
            editButtonRefs={editButtonRefs}
            restoreEditFocus={restoreEditFocus}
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
          />
        )}

        {projecting && (
          <QuestionProjection
            batch={batch}
            nextIndicator={nextIndicator}
            onClose={handleCloseProjection}
            onNextIndicator={prepareNextIndicator}
            playNavigate={playNavigate}
            playClick={playClick}
          />
        )}
      </div>

      {((step === 1 && !mode) || (step === 4 && Boolean(batch) && !storageError)) && (
        <footer className="public-questions-footer">
          <span>Generated questions are saved only in this browser.</span>
          {step === 1 && !mode && batch && (
            <button type="button" className="public-questions-saved" onClick={() => moveTo(4)}>
              View last saved batch
            </button>
          )}
        </footer>
      )}

      <GenerationDialog
        dialogRef={generationDialogRef}
        quantity={quantity}
      />
      <dialog
        ref={generationConfirmDialogRef}
        className="public-questions-bulk-dialog public-questions-generation-confirm"
        aria-labelledby="generation-confirm-title"
        aria-describedby="generation-confirm-description"
        onCancel={(event) => {
          event.preventDefault();
          setShowGenerationConfirm(false);
        }}
      >
        <p className="public-questions-kicker">FINAL GENERATION CHECK</p>
        <h2 id="generation-confirm-title">Generate this question set?</h2>
        <div id="generation-confirm-description" className="public-questions-bulk-summary">
          <strong>{questionFormat === 'subjective' ? `Questions 1–${quantity}` : `${quantity} questions`} across {selectedIndicators.length} indicators</strong>
          <p>Larger batches use more AI generation capacity. An exact cost is not available in this flow.</p>
          {batch?.questions?.length > 0 && (
            <p className="public-questions-replacement-warning">
              This will replace your saved batch of {batch.questions.length} question{batch.questions.length === 1 ? '' : 's'} on this device.
            </p>
          )}
          <ul className="public-questions-confirm-coverage">
            {selectedCoverage.map((group) => (
              <li key={group.strand}>
                <strong>{group.strand}</strong>
                <span>{group.subStrands.map((sub) => `${sub.name} (${sub.count})`).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="public-questions-bulk-actions">
          <button type="button" onClick={() => setShowGenerationConfirm(false)}>Go back</button>
          <button type="button" className="primary" onClick={confirmGeneration}>
            {questionFormat === 'subjective' ? `Generate ${quantity}-question paper` : `Generate ${quantity} questions`}
          </button>
        </div>
      </dialog>
    </section>
  );
}
