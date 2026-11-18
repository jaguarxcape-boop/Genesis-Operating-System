


import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, BookOpenCheck, Check, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, Download, FileText, Lightbulb, LoaderCircle, Pencil, Presentation, RefreshCw, RotateCcw, Search, Sparkles, Target,
} from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../api/staff/lessons';
import { useSound } from '../../hooks/useSound';
import QuestionProjection from './QuestionProjection';
import { indicatorIdsForStrand, indicatorIdsForSubStrand, suggestedQuestionCount, updateIndicatorsForStrand } from './questionCoverage';
import CurriculumSearchEngine from './CurriculumSearchEngine';
import { getPublicQuestionVisitorId, recordQuestionEvent } from '../../utils/publicQuestionAnalytics';
import { getRecentClasses, recordClassContext, recordLastBatch, getLastBatch, formatRelativeTime, syncRecentGenerationsFromServer } from '../../utils/publicQuestionMemory';
import './PublicQuestionGenerator.css';
import '../../styles/shared-components.css';

const API = `${API_BASE_URL}/ai-coach/question-generator/public`;
const STORAGE_KEY = 'genesis_public_question_batch';
const STEPS = ['Choose topic', 'Set options', 'Review'];
const BLOOM_LABELS = { 3: 'Apply', 4: 'Analyze', 5: 'Evaluate', 6: 'Create' };
const DIFFICULTY_LABELS = { foundation: 'Foundation', core: 'Core', extended: 'Extended' };
const DIFFICULTY_HELP = {
  foundation: 'Introductory questions with less challenge.',
  core: 'Questions with a standard level of challenge.',
  extended: 'More challenging questions.',
};
const SCOPES = [
  { value: 'all', label: 'All topics' },
  { value: 'strand', label: 'Strand' },
  { value: 'sub_strand', label: 'Sub-strand' },
  { value: 'content_standard', label: 'Content standard' },
];
const DEPARTMENTS = [
  { name: 'Lower Primary', levels: ['Basic 1', 'Basic 2', 'Basic 3'] },
  { name: 'Upper Primary', levels: ['Basic 4', 'Basic 5', 'Basic 6'] },
  { name: 'JHS', levels: ['JHS 1', 'JHS 2', 'JHS 3'] },
];
const SINGLE_STAGES = ['subject', 'department', 'class', 'strand', 'sub-strand', 'content standard', 'indicator'];
const CORE_SUBJECTS = new Set(['english', 'english language', 'mathematics', 'maths', 'math', 'science', 'integrated science', 'social studies']);

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 429) {
      const waitTime = data.retry_after_seconds ? ` Please wait ${Math.ceil(data.retry_after_seconds)} seconds before retrying.` : '';
      const message = (data.message || data.error || 'AI rate limit reached.') + waitTime;
      throw new Error(message);
    }
    const message = data.error || data.detail || Object.values(data).flat().join(' ') || 'Request failed.';
    throw new Error(message);
  }
  return data;
}

export default function PublicQuestionGenerator({ onWorkflowStateChange, onGenerationStateChange }) {
  const { playNavigate, playSelect, playGenerate, playSuccess, playError, playClick } = useSound();
  const [searchParams, setSearchParams] = useSearchParams();
  const [step, setStep] = useState(() => {
    try {
      const search = new URLSearchParams(window.location.search);
      const paramStep = Number(search.get('step'));
      if (paramStep >= 2 && paramStep <= 4) return paramStep;
    } catch {
      // fallback
    }
    return 1;
  });
  const [search, setSearch] = useState('');
  const [singleSearch, setSingleSearch] = useState('');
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
  const [quantity, setQuantity] = useState(5);
  const [quantityEdited, setQuantityEdited] = useState(false);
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
  const headingRef = useRef(null);
  const generationDialogRef = useRef(null);
  const editTextRef = useRef(null);
  const editButtonRefs = useRef([]);
  const restoreEditFocus = useRef(null);
  const optionFocusRef = useRef(null);
  const previousStep = useRef(step);
  const previousMode = useRef(mode);
  const [singleSearchMode, setSingleSearchMode] = useState(false);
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

  // Bit 4: Background sync recent classes from backend if local storage has none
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

  // Phase 1 (Navigation): Sync projection modal with URL searchParams & browser history
  const isProjectionRequested = searchParams.get('view') === 'projection';

  useEffect(() => {
    if (isProjectionRequested && batch && !projecting) {
      setProjecting(true);
    } else if (!isProjectionRequested && projecting) {
      setProjecting(false);
    }
  }, [isProjectionRequested, batch, projecting]);

  const handleOpenProjection = useCallback(() => {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    if (batch?.generation_id) {
      recordQuestionEvent(batch.generation_id, 'launched_projection');
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('view', 'projection');
      return next;
    });
    setProjecting(true);
    playNavigate();
  }, [batch, setSearchParams, playNavigate]);

  const handleCloseProjection = useCallback(() => {
    if (searchParams.get('view') === 'projection') {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('view');
        return next;
      });
    }
    setProjecting(false);
    playNavigate();
  }, [searchParams, setSearchParams, playNavigate]);

  // Phase 2 (Navigation): Sync step with URL searchParams (browser Back / Forward support)
  useEffect(() => {
    const rawStep = searchParams.get('step');
    const paramStep = rawStep ? Number(rawStep) : 1;
    const targetStep = paramStep >= 1 && paramStep <= 4 ? paramStep : 1;
    // Step 4 is only safe if a batch exists in state or localStorage
    const safeStep = targetStep === 4 && !batch ? 1 : targetStep;
    if (safeStep !== step) {
      setStep(safeStep);
    }
  }, [searchParams, batch, step]);

  // Phase 3 (Navigation): Sync mode and singleStage with URL searchParams (browser Back/Forward in Step 1)
  useEffect(() => {
    const paramMode = searchParams.get('mode');
    const safeMode = paramMode === 'single' || paramMode === 'mock' ? paramMode : null;
    if (safeMode !== mode) {
      setMode(safeMode);
    }

    const paramStage = searchParams.get('stage');
    if (safeMode === 'single') {
      const safeStage = paramStage && SINGLE_STAGES.includes(paramStage) ? paramStage : 'subject';
      if (safeStage !== singleStage) {
        setSingleStage(safeStage);
      }
    }
  }, [searchParams, mode, singleStage]);

  const switchMode = useCallback((newMode, { replace = false } = {}) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (newMode) {
        next.set('mode', newMode);
        if (newMode === 'single') {
          next.set('stage', singleStage || 'subject');
        } else {
          next.delete('stage');
        }
      } else {
        next.delete('mode');
        next.delete('stage');
      }
      return next;
    }, { replace });
    setMode(newMode);
  }, [singleStage, setSearchParams]);

  const advanceSingleStage = useCallback((nextStage, { replace = false } = {}) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', nextStage);
      return next;
    }, { replace });
    setSingleStage(nextStage);
  }, [setSearchParams]);

  // Phase 4 (Navigation): Sync curriculum parameters with URL searchParams (browser Back / Forward support)
  useEffect(() => {
    const paramSubject = searchParams.get('subject') || '';
    if (paramSubject !== subject) {
      setSubject(paramSubject);
    }

    const paramLevel = searchParams.get('level') || '';
    if (paramLevel !== level) {
      setLevel(paramLevel);
    }

    const paramDept = searchParams.get('department') || '';
    if (paramDept !== department) {
      if (paramDept) {
        setDepartment(paramDept);
      } else if (paramLevel) {
        const autoDept = DEPARTMENTS.find((item) => item.levels.includes(paramLevel))?.name || '';
        setDepartment(autoDept);
      } else {
        setDepartment('');
      }
    }

    const paramStrand = searchParams.get('strand') || '';
    if (paramStrand !== strandId) {
      setStrandId(paramStrand);
    }

    const paramSubStrand = searchParams.get('sub_strand') || '';
    if (paramSubStrand !== subStrandId) {
      setSubStrandId(paramSubStrand);
    }

    const paramStandard = searchParams.get('standard') || '';
    if (paramStandard !== standardId) {
      setStandardId(paramStandard);
    }

    const paramIndicator = searchParams.get('indicator');
    if (!paramIndicator && indicator && step === 1) {
      setIndicator(null);
    }
  }, [searchParams, subject, level, department, strandId, subStrandId, standardId, indicator, step]);

  // Phase 4 (Navigation): URL Deep-Linking & Hydration: locate indicator in tree when tree loads or changes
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
            // If the teacher arrived with an indicator param and step is 1, auto-advance to step 2 options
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





  const strand = tree?.strands.find((item) => String(item.id) === strandId);
  const wholeStrands = (tree?.strands || []).filter((item) => wholeStrandIds.includes(String(item.id)));
  const subStrand = strand?.sub_strands.find((item) => String(item.id) === subStrandId);
  const standard = subStrand?.content_standards.find((item) => String(item.id) === standardId);
  const allIndicators = (tree?.strands || []).flatMap((item) => item.sub_strands
    .flatMap((sub) => sub.content_standards.flatMap((itemStandard) => itemStandard.indicators
      .map((entry) => ({ id: entry.id, code: entry.code, description: entry.description, strand: item.name, subject, level })))));
  const standards = scope === 'all'
    ? (tree?.strands || []).flatMap((item) => item.sub_strands.flatMap((sub) => sub.content_standards))
    : scope === 'strand' ? (strand?.sub_strands || []).flatMap((item) => item.content_standards)
      : scope === 'sub_strand' ? (subStrand?.content_standards || []) : standard ? [standard] : [];
  const availableIds = new Set(standards.flatMap((item) => item.indicators.map((entry) => entry.id)));
  const availableIndicators = allIndicators.filter((item) => availableIds.has(item.id)
    && `${item.code} ${item.description} ${item.strand}`.toLowerCase().includes(search.trim().toLowerCase()));
  const visibleIndicators = availableIndicators.slice((page - 1) * 25, page * 25);
  const unselectedVisibleCount = visibleIndicators.filter((item) => !selectedIds.includes(item.id)).length;
  const selectedIndicators = mode === 'single'
    ? (indicator ? [indicator] : [])
    : allIndicators.filter((item) => selectedIds.includes(item.id));
  const selectionValid = selectedIndicators.length > 0
    && (mode !== 'mock' || (coverageMode && (coverageMode !== 'strand' || wholeStrands.length > 0) && selectedIndicators.length <= 40));
  const suggestedQuantity = suggestedQuestionCount(selectedIndicators.length);
  const target = mode === 'single' ? indicator : mode === 'mock' && level && subject ? {
    code: 'Multi-topic assessment',
    description: 'Questions from your selected curriculum indicators',
    level,
    subject,
  } : null;
  const quantityInRange = quantity !== '' && Number.isInteger(Number(quantity))
    && Number(quantity) >= 1 && Number(quantity) <= 40;
  const quantityValid = quantityInRange && Number(quantity) >= selectedIndicators.length;

  // ── Bit 3: Resolve the next sibling indicator within the same Content Standard ──
  const nextIndicator = React.useMemo(() => {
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
  const subjects = [...new Set((catalog?.pairs || []).map((pair) => pair.subject))].sort();
  const levels = [...new Set((catalog?.pairs || [])
    .filter((pair) => pair.subject === subject)
    .map((pair) => pair.level))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const singleSubjects = [...new Set((catalog?.pairs || [])
    .filter((pair) => DEPARTMENTS.some((item) => item.levels.includes(pair.level)))
    .map((pair) => pair.subject))].sort();
  const subjectLevels = (catalog?.pairs || []).filter((pair) => pair.subject === subject).map((pair) => pair.level);
  const availableDepartments = DEPARTMENTS.filter((item) => item.levels.some((itemLevel) => subjectLevels.includes(itemLevel)));
  const departmentLevels = (DEPARTMENTS.find((item) => item.name === department)?.levels || [])
    .filter((item) => subjectLevels.includes(item));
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
  const searchableStage = singleStage === 'subject' || singleStage === 'strand';
  const filteredChoices = searchableStage
    ? singleChoices.filter((item) => `${item.title} ${item.detail || ''}`.toLowerCase().includes(singleSearch.trim().toLowerCase()))
    : singleChoices;
  const subjectGroups = [
    { label: 'Core subjects', choices: filteredChoices.filter((item) => CORE_SUBJECTS.has(item.value.trim().toLowerCase())) },
    { label: 'Other subjects', choices: filteredChoices.filter((item) => !CORE_SUBJECTS.has(item.value.trim().toLowerCase())) },
  ].filter((group) => group.choices.length > 0);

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
    dialog.showModal();
    dialog.focus();
    return () => dialog.close();
  }, [loading]);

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

  const moveTo = useCallback((nextStep, { replace = false } = {}) => {
    playNavigate();
    setError('');
    if (nextStep === 2 && mode === 'mock' && !quantityEdited) setQuantity(suggestedQuantity);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (nextStep === 1) {
        next.delete('step');
      } else {
        next.set('step', String(nextStep));
      }
      return next;
    }, { replace });
    setStep(nextStep);
  }, [mode, quantityEdited, suggestedQuantity, setSearchParams, playNavigate]);

  function editOption(fieldId) {
    optionFocusRef.current = fieldId;
    moveTo(2);
  }

  function resetSetup() {
    setSearchParams((prev) => {
      const next = new URLSearchParams();
      return next;
    });
    setStep(1);
    setMode(null);
    setSingleStage('subject');
    setSingleSearchMode(false);
    setSearch('');
    setSingleSearch('');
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
    setBloom(4);
    setDifficulty('core');
    setError('');
    playNavigate();
  }

  function goToSingleStage(stage) {
    setSingleSearch('');
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('mode', 'single');
      next.set('stage', stage);
      next.delete('step');
      const stageIdx = SINGLE_STAGES.indexOf(stage);
      if (stageIdx <= 0) {
        next.delete('department');
        next.delete('level');
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stageIdx <= 1) {
        next.delete('level');
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stageIdx <= 2) {
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stageIdx <= 3) {
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stageIdx <= 4) {
        next.delete('standard');
        next.delete('indicator');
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
      next.delete('step');
      next.delete('strand');
      next.delete('sub_strand');
      next.delete('standard');
      next.delete('indicator');
      return next;
    });
    setSingleStage('strand');
    setSubject(rc.subject);
    setDepartment(rc.department || '');
    setLevel(rc.level);
    setStep(1);
    setSingleSearch('');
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
      next.delete('step');
      next.delete('strand');
      next.delete('sub_strand');
      next.delete('standard');
      next.delete('indicator');
      return next;
    });
    setSingleStage('strand');
    setSubject(lb.subject);
    setDepartment(lb.department || '');
    setLevel(lb.level);
    setStep(1);
    setSingleSearch('');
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
        next.delete('department');
        next.delete('level');
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stage === 'department') {
        next.set('department', value);
        next.delete('level');
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stage === 'class') {
        next.set('level', value);
        next.delete('strand');
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stage === 'strand') {
        next.set('strand', value);
        next.delete('sub_strand');
        next.delete('standard');
        next.delete('indicator');
      } else if (stage === 'sub-strand') {
        next.set('sub_strand', value);
        next.delete('standard');
        next.delete('indicator');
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
    setSingleSearch('');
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

  /** Bit 3: Advance to the next indicator in the same Content Standard, keeping preferences. */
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
    if (loading || !target || !selectionValid || !quantityValid) return;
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
          visitor_id: visitorId,
          is_regeneration: isRegeneration,
        }),
      });
      saveBatch({
        indicator: target,
        scope: mode === 'single' ? 'indicator' : 'mock',
        selectedIndicators,
        quantity: safeQuantity,
        bloom,
        difficulty,
        questions: data.questions,
        generation_id: data.generation_id,
      });
      recordLastBatch({
        generation_id: data.generation_id,
        subject: target?.subject || subject,
        level: target?.level || level,
        department,
        indicator: target,
        quantity: safeQuantity,
        bloom,
        difficulty,
      });
      setRecentClasses(getRecentClasses());
      setLastBatch(getLastBatch());
      playSuccess();
      moveTo(4);
    } catch (err) {
      console.error('Question generation failed.', err);
      playError();
      setError(err.message === 'Failed to fetch'
        ? 'Could not connect. Check your connection and try again.'
        : err.message);
    } finally {
      setLoading(false);
    }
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
      console.error('Could not export questions to Word.', err);
      setExportError('Could not export the Word document. Please try again.');
      playError();
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="public-questions" aria-labelledby="questions-title">

      <div className="public-questions-panel">
        {mode && step < 4 && <nav aria-label="Question creation progress" className="public-questions-progress">
          {STEPS.map((label, index) => <div key={label} className={`public-questions-progress-item${step === index + 1 ? ' active' : ''}${step > index + 1 ? ' complete' : ''}`} aria-current={step === index + 1 ? 'step' : undefined}>
            <span className="public-questions-progress-number">{step > index + 1 ? <Check size={16} aria-hidden="true" /> : index + 1}</span>
            <span>{label}</span>
          </div>)}
        </nav>}

        {mode === 'single' && step < 4 && visiblePath.length > 0 && <nav className="public-questions-path" aria-label="Curriculum selection">
          <span className="public-questions-path-label">Your selection{visiblePath.length > 1 && <span className="public-questions-path-hint">Scroll to see all</span>}</span>
          <ol>
            {visiblePath.map((item) => <li key={item.stage}>
              <button type="button" aria-label={`Change ${item.stage}: ${item.label}`} onClick={() => goToSingleStage(item.stage)}>{item.label}</button>
            </li>)}
          </ol>
        </nav>}

        {step === 1 && !mode && <>
          <div className="public-questions-section-heading public-questions-mode-heading">
            <div><h2 ref={headingRef} tabIndex={-1}>What would you like to assess?</h2></div>
            <p>Search any topic across the Ghana NaCCA curriculum or choose an assessment mode below.</p>
          </div>

          {lastBatch?.indicator && (
            <section className="public-questions-resume-card" aria-label="Resume previous session">
              <div className="public-questions-resume-head">
                <div className="public-questions-resume-badge">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>JUMP BACK IN</span>
                </div>
                {lastBatch.timestamp && (
                  <span className="public-questions-resume-time">{formatRelativeTime(lastBatch.timestamp)}</span>
                )}
              </div>

              <div className="public-questions-resume-body">
                <h3 className="public-questions-resume-title">
                  {lastBatch.subject} · {lastBatch.level} · {lastBatch.indicator.code}
                </h3>
                <p className="public-questions-resume-desc">
                  {lastBatch.indicator.description}
                </p>
              </div>

              <div className="public-questions-resume-actions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => handleResumeRepeat(lastBatch)}
                  title="Prepare questions for this indicator"
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Generate Questions ({lastBatch.quantity || 5} Qs)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleResumeExplore(lastBatch)}
                  title="Explore siblings and other topics in this curriculum"
                >
                  <BookOpenCheck size={15} aria-hidden="true" />
                  <span>Explore Sibling Topics</span>
                </button>

                {batch?.questions?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => moveTo(4)}
                    title="View last saved questions in this browser"
                  >
                    <FileText size={15} aria-hidden="true" />
                    <span>View Saved Batch</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {recentClasses.length > 0 && (
            <div className="public-questions-recent-strip" aria-label="Recent Teaching Classes">
              <span className="public-questions-recent-label">
                <RotateCcw size={13} aria-hidden="true" />
                <span>Recent classes:</span>
              </span>
              <div className="public-questions-recent-pills">
                {recentClasses.map((rc, idx) => (
                  <button
                    key={`${rc.subject}-${rc.level}-${idx}`}
                    type="button"
                    className="public-questions-recent-pill"
                    onClick={() => jumpToRecentClass(rc)}
                    title={`Fast-track to ${rc.subject} for ${rc.level}`}
                  >
                    <strong>{rc.subject}</strong>
                    <span>·</span>
                    <span>{rc.level}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <CurriculumSearchEngine
            mode="single"
            onSelectIndicator={handleSelectIndicatorFromSearch}
            placeholder="Search topic or code..."
          />

          <div className="public-questions-or-divider" role="separator" aria-label="Or browse by assessment mode">
            <span className="public-questions-or-line" />
            <span className="public-questions-or-text">Or browse by assessment mode</span>
            <span className="public-questions-or-line" />
          </div>

          <div className="learn-create-page">
            <div className="learn-choice-grid learn-choice-grid--two">
              <button type="button" className="learn-choice-card" onClick={() => { switchMode('single'); advanceSingleStage('subject'); setScope('all'); setSearch(''); setPage(1); setSingleSearchMode(false); playNavigate(); }}>
                <span className="learn-choice-card-heading"><span className="learn-choice-icon"><Target size={28} aria-hidden="true" /></span></span>
                <strong className="learn-choice-title">Single-indicator practice</strong>
                <span className="learn-choice-description">Create questions focused on <strong>one curriculum indicator</strong>.</span>
                <span className="learn-choice-details">Useful for: lesson checks, homework, and focused revision.</span>
                <span className="learn-choice-action">Choose an indicator <ArrowRight size={18} aria-hidden="true" /></span>
              </button>
              <button type="button" className="learn-choice-card" onClick={() => { switchMode('mock'); setScope('all'); setSearch(''); setPage(1); playNavigate(); }}>
                <span className="learn-choice-card-heading"><span className="learn-choice-icon"><FileText size={28} aria-hidden="true" /></span></span>
                <strong className="learn-choice-title">Multi-topic assessment</strong>
                <span className="learn-choice-description">Choose indicators from <strong>one or more topics</strong> in the same class and subject.</span>
                <span className="learn-choice-details">Useful for: end-of-topic tests, mock exams, and end-of-term revision.</span>
                <span className="learn-choice-action">Choose indicators <ArrowRight size={18} aria-hidden="true" /></span>
              </button>
            </div>
          </div>
        </>}

        {step === 1 && mode === 'single' && <>
          <div className="public-questions-section-heading public-questions-heading-with-action public-questions-single-heading">
            <div>
              <p className="public-questions-kicker public-questions-stage-label"><Target size={15} aria-hidden="true" /><span>Indicator selection</span><span>{singleSearchMode ? 'Direct Search' : `${singleStageIndex + 1} of ${SINGLE_STAGES.length}`}</span></p>
              {!singleSearchMode && <div className="public-questions-stage-progress" role="progressbar" aria-label="Indicator selection progress" aria-valuemin={1} aria-valuemax={SINGLE_STAGES.length} aria-valuenow={singleStageIndex + 1}>
                <span style={{ width: `${((singleStageIndex + 1) / SINGLE_STAGES.length) * 100}%` }} />
              </div>}
              <h2 ref={headingRef} tabIndex={-1}>{singleSearchMode ? 'Search any curriculum indicator' : `Choose ${singleStage === 'indicator' ? 'an' : singleStage === 'department' ? 'your' : 'a'} ${singleStage === 'department' ? 'school section' : singleStage}`}</h2>
              <p>{singleSearchMode ? 'Find and select any indicator across all classes and subjects instantly.' : singleStage === 'department' ? 'Choose the school section for your learners.' : singleStage === 'class' ? 'Choose the class you are preparing questions for.' : ''}</p>
            </div>
            <div className="public-questions-heading-actions">
              <button type="button" className="public-questions-text-button" onClick={() => { setSingleSearchMode(!singleSearchMode); playClick(); }}>
                {singleSearchMode ? 'Step-by-step browse' : 'Quick topic search'}
              </button>
              <button type="button" className="public-questions-text-button public-questions-change-type" aria-label="Change question type" onClick={() => { switchMode(null); playNavigate(); }}><span className="public-questions-change-type-full">Change question type</span><span className="public-questions-change-type-short" aria-hidden="true">Change type</span></button>
            </div>
          </div>
          {singleSearchMode ? (
            <CurriculumSearchEngine
              mode="single"
              onSelectIndicator={handleSelectIndicatorFromSearch}
              autoFocus={true}
            />
          ) : (
            <>
              {catalogError && <div className="public-questions-notice" role="alert">{catalogError}<button type="button" onClick={() => setCatalogAttempt((value) => value + 1)}><RefreshCw size={16} aria-hidden="true" /> Retry</button></div>}
              {!catalog && !catalogError && <p className="public-questions-state" role="status"><LoaderCircle size={18} className="public-questions-spinner" aria-hidden="true" /> Loading subjects…</p>}
              {singleStageIndex >= 3 && !tree && !treeError && <p className="public-questions-state" role="status"><LoaderCircle size={18} className="public-questions-spinner" aria-hidden="true" /> Loading curriculum…</p>}
              {singleStageIndex >= 3 && treeError && <div className="public-questions-notice" role="alert"><AlertCircle size={19} aria-hidden="true" /><span>{treeError}</span><button type="button" onClick={() => { setTreeError(''); setTree(null); setTreeAttempt((value) => value + 1); }}><RefreshCw size={16} aria-hidden="true" /> Retry</button></div>}
              {catalog && singleStage !== 'indicator' && (singleStageIndex < 3 || tree) && <>
                {recentClasses.length > 0 && singleStage === 'subject' && (
                  <div className="public-questions-recent-strip" aria-label="Recent Teaching Classes">
                    <span className="public-questions-recent-label">
                      <RotateCcw size={13} aria-hidden="true" />
                      <span>Recent classes:</span>
                    </span>
                    <div className="public-questions-recent-pills">
                      {recentClasses.map((rc, idx) => (
                        <button
                          key={`${rc.subject}-${rc.level}-${idx}`}
                          type="button"
                          className="public-questions-recent-pill"
                          onClick={() => jumpToRecentClass(rc)}
                          title={`Fast-track to ${rc.subject} for ${rc.level}`}
                        >
                          <strong>{rc.subject}</strong>
                          <span>·</span>
                          <span>{rc.level}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {searchableStage && <div className="public-questions-search public-questions-single-search">
                  <div className="public-questions-search-input"><Search size={19} aria-hidden="true" /><input id="question-single-search" aria-label={singleStage === 'subject' ? 'Search subjects' : 'Search strands'} value={singleSearch} onChange={(event) => setSingleSearch(event.target.value)} placeholder={singleStage === 'subject' ? 'Choose or search subjects' : 'Search strands or codes'} /></div>
                </div>}
                {filteredChoices.length > 0 && singleStage === 'subject' ? <div className="public-questions-subject-groups">
                  {subjectGroups.map((group) => <section key={group.label} className="public-questions-subject-group" aria-label={group.label}>
                    <h3>{group.label}</h3>
                    <div className="public-questions-single-choices public-questions-single-choices--subject">
                      {group.choices.map((item) => <button type="button" key={item.value} onClick={() => chooseSingleStage(singleStage, item.value)}>
                        <span>{item.title}</span><ArrowRight size={17} aria-hidden="true" />
                      </button>)}
                    </div>
                  </section>)}
                </div> : filteredChoices.length > 0 ? <div className={`public-questions-single-choices public-questions-single-choices--${singleStage.replace(' ', '-')}`}>
                  {filteredChoices.map((item) => <button type="button" key={item.value} onClick={() => chooseSingleStage(singleStage, item.value)}>
                    <span><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span><ArrowRight size={20} aria-hidden="true" />
                  </button>)}
                </div> : <div className="public-questions-empty"><strong>{singleSearch.trim() ? `No matching ${singleStage}s` : `No ${singleStage} available`}</strong><p>{singleSearch.trim() ? 'Try another search.' : 'Go back and choose another option.'}</p></div>}
              </>}
              {singleStage === 'indicator' && tree && <>
                {standard?.indicators.length ? <div className="public-questions-single-indicators">
                  {standard.indicators.map((item) => <button type="button" className={`public-questions-indicator${indicator?.id === item.id ? ' selected' : ''}`} key={item.id} onClick={() => {
                    const fullInd = allIndicators.find((entry) => entry.id === item.id);
                    setIndicator(fullInd);
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      if (item.code) next.set('indicator', item.code);
                      return next;
                    });
                    playSelect();
                  }} aria-pressed={indicator?.id === item.id}>
                    <span className="public-questions-indicator-copy"><strong>{item.code}</strong><span>{item.description}</span></span>
                    <span className="public-questions-select-mark" aria-hidden="true">{indicator?.id === item.id && <Check size={16} />}</span>
                  </button>)}
                </div> : <div className="public-questions-empty"><strong>No indicators available</strong><p>Go back and choose another content standard.</p></div>}
              </>}
            </>
          )}
        </>}

        {step === 1 && mode === 'mock' && <>
          <div className="public-questions-section-heading public-questions-heading-with-action">
            <div><p className="public-questions-kicker">STEP 1 OF 3</p><h2 ref={headingRef} tabIndex={-1}>Choose what to assess</h2><p>Choose your subject, then your class, and select indicators from one or more topics.</p></div>
            <button type="button" className="public-questions-text-button" onClick={() => { switchMode(null); playNavigate(); }}>Change question type</button>
          </div>
          <div className="public-questions-fields">
            <div><label htmlFor="question-subject">Subject</label><select id="question-subject" value={subject} disabled={!catalog} onChange={(event) => {
              const val = event.target.value;
              setSubject(val); setLevel(''); setCoverageMode(null); setWholeStrandIds([]); setIndicator(null); setTree(null); setTreeError(''); setStrandId(''); setSubStrandId(''); setStandardId(''); setSelectedIds([]); setPage(1);
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('subject', val); else next.delete('subject');
                next.delete('level');
                return next;
              });
              playSelect();
            }}><option value="">Choose a subject</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
            <div><label htmlFor="question-level">Class level</label><select id="question-level" value={level} disabled={!catalog || !subject} onChange={(event) => {
              const val = event.target.value;
              setLevel(val); setCoverageMode(null); setWholeStrandIds([]); setIndicator(null); setTree(null); setTreeError(''); setStrandId(''); setSubStrandId(''); setStandardId(''); setSelectedIds([]); setPage(1);
              setSearchParams((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('level', val); else next.delete('level');
                return next;
              });
              playSelect();
            }}><option value="">Choose a class</option>{levels.map((item) => <option key={item} value={item}>{item}</option>)}</select></div>
          </div>
          {(indicator || selectedIds.length > 0) && <p className="public-questions-helper">Changing the class or subject clears your indicator choices.</p>}
          {catalogError && <p className="public-questions-notice" role="status">{catalogError} <button type="button" className="public-questions-text-button" onClick={() => setCatalogAttempt((value) => value + 1)}>Retry</button></p>}
          {!level || !subject ? <div className="public-questions-tip"><Lightbulb size={20} aria-hidden="true" /><p>Choose a subject and class first to browse the curriculum.</p></div> : null}
          <>
            {level && subject && !tree && !treeError && <p className="public-questions-state" role="status"><LoaderCircle size={18} aria-hidden="true" /> Loading curriculum…</p>}
            {treeError && <div className="public-questions-notice" role="alert"><AlertCircle size={19} aria-hidden="true" /><span>{treeError}</span><button type="button" onClick={() => { setTreeError(''); setTree(null); setTreeAttempt((value) => value + 1); }}><RefreshCw size={16} aria-hidden="true" /> Retry</button></div>}
            {tree && level && subject && <>
              {tree.strands.length === 0 ? <div className="public-questions-empty"><strong>No curriculum found</strong><p>Try another class or subject.</p></div> : <>
              <div className="public-questions-coverage">
                <strong>How would you like to choose coverage?</strong>
                <div className="public-questions-coverage-modes" role="group" aria-label="Choose assessment coverage">
                  <button type="button" className={coverageMode === 'strand' ? 'selected' : ''} aria-pressed={coverageMode === 'strand'} onClick={() => { if (coverageMode !== 'strand') { setCoverageMode('strand'); setWholeStrandIds([]); } playSelect(); }}>
                    <span><strong>Whole strands</strong><small>Include every indicator, then remove any you do not need.</small></span><Check size={18} aria-hidden="true" />
                  </button>
                  <button type="button" className={coverageMode === 'topics' ? 'selected' : ''} aria-pressed={coverageMode === 'topics'} onClick={() => { setCoverageMode('topics'); setWholeStrandIds([]); playSelect(); }}>
                    <span><strong>Choose specific topics</strong><small>Pick indicators across one or more areas.</small></span><Check size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
              {coverageMode === 'strand' && <div className="public-questions-coverage">
                <fieldset className="public-questions-strand-picker">
                  <legend>Choose one or more strands</legend>
                  {tree.strands.map((item) => {
                    const id = String(item.id);
                    const ids = indicatorIdsForStrand(item);
                    return <label key={item.id} className={`public-questions-coverage-item${wholeStrandIds.includes(id) ? ' selected' : ''}`}>
                      <input type="checkbox" checked={wholeStrandIds.includes(id)} onChange={(event) => {
                        const checked = event.target.checked;
                        setWholeStrandIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
                        setSelectedIds((current) => updateIndicatorsForStrand(current, ids, checked, wholeStrandIds.length === 0));
                        playSelect();
                      }} />
                      <span><strong>{item.code} · {item.name}</strong><small>{ids.length} indicator{ids.length === 1 ? '' : 's'}</small></span>
                    </label>;
                  })}
                </fieldset>
                {wholeStrands.length === 0 && selectedIds.length > 0 && <p>Choosing the first strand replaces your current indicator selection. Your selection is retained if you return to specific topics.</p>}
                {wholeStrands.length > 0 && <>
                  <div className="public-questions-results-heading" aria-live="polite"><div><strong>Refine your strands</strong><p>Expand a sub-strand to remove or restore indicators.</p></div><span>{selectedIndicators.length} selected</span></div>
                  {selectedIndicators.length > 40 && <div className="public-questions-notice" role="status"><AlertCircle size={19} aria-hidden="true" /><span>Remove {selectedIndicators.length - 40} indicator{selectedIndicators.length - 40 === 1 ? '' : 's'} to reach the 40-indicator limit.</span></div>}
                  <div className="public-questions-strand-groups">
                    {wholeStrands.map((selectedStrand) => <section key={selectedStrand.id} className="public-questions-strand-section">
                    <h3>{selectedStrand.code} · {selectedStrand.name}</h3>
                    {selectedStrand.sub_strands.map((sub) => {
                      const ids = indicatorIdsForSubStrand(sub);
                      const selectedCount = ids.filter((id) => selectedIds.includes(id)).length;
                      return <details key={sub.id} className="public-questions-strand-group">
                        <summary><span><strong>{sub.code} · {sub.name}</strong><small>{selectedCount} of {ids.length} selected</small></span><ChevronDown size={20} aria-hidden="true" /></summary>
                        <div className="public-questions-strand-group-content">
                          {ids.length > 0 && <button type="button" onClick={() => {
                            setSelectedIds((current) => selectedCount === ids.length ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]);
                            playSelect();
                          }}>{selectedCount === ids.length ? 'Remove sub-strand' : 'Include entire sub-strand'}</button>}
                          {sub.content_standards.map((itemStandard) => <div key={itemStandard.id} className="public-questions-strand-standard">
                            <strong>{itemStandard.code} · {itemStandard.description}</strong>
                            {itemStandard.indicators.map((item) => <label key={item.id} className={`public-questions-coverage-item${selectedIds.includes(item.id) ? ' selected' : ''}`}>
                              <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={(event) => { setSelectedIds((current) => event.target.checked ? [...new Set([...current, item.id])] : current.filter((id) => id !== item.id)); playSelect(); }} />
                              <span><strong>{item.code}</strong><span>{item.description}</span></span>
                            </label>)}
                          </div>)}
                          {ids.length === 0 && <p>No indicators available in this sub-strand.</p>}
                        </div>
                      </details>;
                    })}
                    </section>)}
                  </div>
                </>}
              </div>}
              {coverageMode === 'topics' && <>
              {selectedIndicators.length > 40 && <div className="public-questions-notice" role="status"><AlertCircle size={19} aria-hidden="true" /><span>Remove {selectedIndicators.length - 40} indicator{selectedIndicators.length - 40 === 1 ? '' : 's'} to reach the 40-indicator limit.</span></div>}
              <div className="public-questions-coverage">
                <strong>Browse by curriculum area</strong>
                <div className="public-questions-scope" role="group" aria-label="Browse curriculum">
                  {SCOPES.map((item) => <button key={item.value} type="button" aria-pressed={scope === item.value} className={scope === item.value ? 'selected' : ''} onClick={() => { setScope(item.value); setPage(1); playSelect(); }}>{item.label}{scope === item.value && <Check size={16} aria-hidden="true" />}</button>)}
                </div>
              </div>
              {scope !== 'all' && <div className="public-questions-hierarchy">
                <div><label htmlFor="question-strand">Strand</label><select id="question-strand" value={strandId} onChange={(event) => { setStrandId(event.target.value); setSubStrandId(''); setStandardId(''); setPage(1); playSelect(); }}><option value="">Select a strand</option>{tree.strands.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></div>
                {scope !== 'strand' && strand && <div><label htmlFor="question-sub-strand">Sub-strand</label><select id="question-sub-strand" value={subStrandId} onChange={(event) => { setSubStrandId(event.target.value); setStandardId(''); setPage(1); playSelect(); }}><option value="">Select a sub-strand</option>{strand.sub_strands.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></div>}
                {scope === 'content_standard' && subStrand && <div><label htmlFor="question-standard">Content standard</label><select id="question-standard" value={standardId} onChange={(event) => { setStandardId(event.target.value); setPage(1); playSelect(); }}><option value="">Select a content standard</option>{subStrand.content_standards.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.description}</option>)}</select></div>}
              </div>}
              <div className="public-questions-coverage">
                <div className="public-questions-search"><label htmlFor="question-indicator-search">Search indicators</label><div className="public-questions-search-input"><Search size={19} aria-hidden="true" /><input id="question-indicator-search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Try a topic or indicator code" /></div></div>
                <div className="public-questions-results-heading"><div><strong>Choose indicators to include</strong><p>Select what you want the questions to cover.</p></div><span>{selectedIndicators.length} selected</span></div>
                {selectedIndicators.length > 0 && <details className="public-questions-selected-list"><summary>View selected indicators ({selectedIndicators.length})</summary><ul>{selectedIndicators.map((item) => <li key={item.id}><span>{item.code} · {item.description}</span><button type="button" aria-label={`Remove ${item.code}`} onClick={() => { setSelectedIds((current) => current.filter((id) => id !== item.id)); playSelect(); }}>Remove</button></li>)}</ul></details>}
                <div className="public-questions-coverage-actions"><button type="button" disabled={!unselectedVisibleCount || selectedIds.length + unselectedVisibleCount > 40} onClick={() => { setSelectedIds([...new Set([...selectedIds, ...visibleIndicators.map((item) => item.id)])]); playSelect(); }}>Select shown</button><button type="button" disabled={!selectedIds.length} onClick={() => { setSelectedIds([]); playClick(); }}>Clear selection</button></div>
                <p>Choose up to 40 indicators. Your choices stay selected when you browse another topic.</p>
                {selectedIds.length + unselectedVisibleCount > 40 && <p>Narrow the topic or search to select all shown, or select indicators individually.</p>}
                {availableIndicators.length === 0 ? <p>No indicators match. Choose a curriculum area or try another search.</p> : <>
                  <div className="public-questions-indicators">
                    {visibleIndicators.map((item) => <label key={item.id} className={`public-questions-coverage-item${selectedIds.includes(item.id) ? ' selected' : ''}`}>
                      <input type="checkbox" checked={selectedIds.includes(item.id)} disabled={!selectedIds.includes(item.id) && selectedIds.length >= 40} onChange={(event) => { setSelectedIds(event.target.checked ? [...selectedIds, item.id] : selectedIds.filter((id) => id !== item.id)); playSelect(); }} />
                      <span><strong>{item.code}</strong><span>{item.description}</span><small>{item.strand}</small></span>
                    </label>)}
                  </div>
                  <div className="public-questions-pagination">
                    <button type="button" disabled={page === 1} onClick={() => { setPage(page - 1); playClick(); }}><ChevronLeft size={17} aria-hidden="true" /> Previous</button>
                    <span>Page {page} of {Math.ceil(availableIndicators.length / 25)}</span>
                    <button type="button" disabled={page * 25 >= availableIndicators.length} onClick={() => { setPage(page + 1); playClick(); }}>Next <ChevronRight size={17} aria-hidden="true" /></button>
                  </div>
                </>}
              </div>
              </>}
              </>}
            </>}
          </>
        </>}

        {step === 2 && <>
          <div className="public-questions-section-heading"><div><p className="public-questions-kicker">STEP 2 OF 3</p><h2 ref={headingRef} tabIndex={-1}>Set your question options</h2><p>Choose how many questions you need and the level of challenge for your learners.</p></div></div>
          <div className="public-questions-context"><ClipboardList size={20} aria-hidden="true" /><div><strong>{target.code} · {target.subject} · {target.level}</strong><span>{target.description}</span>{mode === 'mock' && <span>{selectedIndicators.length} indicator{selectedIndicators.length === 1 ? '' : 's'} selected</span>}</div></div>
          <div className="public-questions-fields">
            <div>
              <label htmlFor="question-count">Number of questions</label>
              <div className="public-questions-count-field">
                <input
                  id="question-count"
                  type="number"
                  min="1"
                  max="40"
                  step="1"
                  value={quantity}
                  aria-invalid={!quantityValid}
                  aria-describedby="question-count-hint"
                  onChange={(event) => {
                    let val = event.target.value;
                    if (val !== '') {
                      const num = parseInt(val, 10);
                      if (!isNaN(num) && num > 40) val = 40;
                    }
                    setQuantity(val);
                    setQuantityEdited(true);
                  }}
                />
                <div className="public-questions-presets" role="group" aria-label="Quick question counts">
                  {[5, 10, 20, 40].map((value) => <button type="button" key={value} aria-label={`${value} questions`} aria-pressed={Number(quantity) === value} className={Number(quantity) === value ? 'selected' : ''} onClick={() => { setQuantity(value); setQuantityEdited(true); playSelect(); }}>{value}</button>)}
                </div>
              </div>
              <small id="question-count-hint" className={!quantityValid ? 'public-questions-field-error' : ''}>{!quantityInRange ? 'Enter a whole number between 1 and 40.' : !quantityValid ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.` : mode === 'mock' ? `Suggested: ${suggestedQuantity} questions for ${selectedIndicators.length} selected indicator${selectedIndicators.length === 1 ? '' : 's'}. You can change this.` : 'Choose between 1 and 40.'}</small>
            </div>
            <div><label htmlFor="question-bloom">Thinking skill</label><select id="question-bloom" value={bloom} onChange={(event) => { setBloom(Number(event.target.value)); playSelect(); }}>{Object.entries(BLOOM_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><small>Application and higher-order skills.</small></div>
            <div><label htmlFor="question-difficulty">Difficulty</label><select id="question-difficulty" value={difficulty} aria-describedby="question-difficulty-hint" onChange={(event) => { setDifficulty(event.target.value); playSelect(); }}>{Object.entries(DIFFICULTY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><small id="question-difficulty-hint">{DIFFICULTY_HELP[difficulty]}</small></div>
          </div>
          <div className="public-questions-tip"><BookOpenCheck size={20} aria-hidden="true" /><p>Each question has four answer options. You can review and edit the results before using them.</p></div>
        </>}

        {step === 3 && <>
          <div className="public-questions-section-heading"><div><p className="public-questions-kicker">STEP 3 OF 3</p><h2 ref={headingRef} tabIndex={-1}>Review before generating</h2><p>Check that these settings are right for your class. Nothing is generated until you confirm.</p></div></div>
          <div className="public-questions-context"><ClipboardList size={20} aria-hidden="true" /><div><strong>{target.code} · {target.subject} · {target.level}</strong><span>{target.description}</span></div><button type="button" aria-label="Change curriculum selection" onClick={() => moveTo(1)}>Change</button></div>
          {mode === 'mock' && <div className="public-questions-review-coverage"><strong>Indicators to cover</strong><ul>{selectedIndicators.map((item) => <li key={item.id}><strong>{item.code}</strong> {item.description}</li>)}</ul><p>At least one question will be assigned to each indicator. Check its alignment during review.</p></div>}
          <dl className="public-questions-review">
            <div><dt>Questions</dt><dd><span>{quantity}</span><button type="button" className="public-questions-text-button" aria-label="Change number of questions" onClick={() => editOption('question-count')}>Change</button></dd></div>
            <div><dt>Thinking skill</dt><dd><span>{BLOOM_LABELS[bloom]}</span><button type="button" className="public-questions-text-button" aria-label="Change thinking skill" onClick={() => editOption('question-bloom')}>Change</button></dd></div>
            <div><dt>Difficulty</dt><dd><span>{DIFFICULTY_LABELS[difficulty]}</span><button type="button" className="public-questions-text-button" aria-label="Change difficulty" onClick={() => editOption('question-difficulty')}>Change</button></dd></div>
          </dl>
          <div className="public-questions-ai-notice" role="note">
            <AlertCircle size={16} aria-hidden="true" />
            <p><strong>AI Notice:</strong> Check that each question has only one correct answer before using it.{batch && ' A successful new generation replaces your previous saved batch on this device.'}</p>
          </div>
        </>}

        {error && <div className="public-questions-notice" role="alert"><AlertCircle size={19} aria-hidden="true" /><span>{error}</span></div>}
        {storageError && <div className="public-questions-notice" role="alert">{storageError}</div>}
        {mode && step < 4 && <div className="public-questions-actions public-questions-workflow-actions">
          {step === 1 && (mode !== 'single' || singleStage === 'indicator') && !selectionValid && <p id="question-selection-hint" className="public-questions-action-hint">{mode === 'mock' && selectedIndicators.length > 40 ? `Remove ${selectedIndicators.length - 40} indicator${selectedIndicators.length - 40 === 1 ? '' : 's'} to continue.` : mode === 'mock' && (!coverageMode || (coverageMode === 'strand' && !wholeStrands.length)) ? 'Choose how to select your coverage to continue.' : 'Select at least one indicator to continue.'}</p>}
          <div className="public-questions-action-row">
            {step === 1 && <button type="button" aria-label={`Back to ${mode === 'mock' || singleStageIndex === 0 ? 'question type' : SINGLE_STAGES[singleStageIndex - 1]}`} onClick={() => { if (mode === 'mock' || singleStageIndex === 0) { setSingleSearch(''); switchMode(null); playNavigate(); } else goToSingleStage(SINGLE_STAGES[singleStageIndex - 1]); }}><ArrowLeft size={18} aria-hidden="true" /> Back</button>}
            {step > 1 && <button type="button" aria-label={`Back to ${step === 2 ? 'indicator selection' : 'question options'}`} onClick={() => moveTo(step - 1)} disabled={loading}><ArrowLeft size={18} aria-hidden="true" /> Back</button>}
            <button type="button" onClick={resetSetup} disabled={loading} aria-label="Reset current setup"><RefreshCw size={16} aria-hidden="true" /> Reset</button>
            {(step !== 1 || mode !== 'single' || singleStage === 'indicator') && (step < 3 ? <button className="primary" type="button" aria-label={`Continue to ${step === 1 ? 'question options' : 'review'}`} aria-describedby={step === 1 && !selectionValid ? 'question-selection-hint' : step === 2 && !quantityValid ? 'question-count-hint' : undefined} disabled={step === 1 ? !selectionValid : !quantityValid} onClick={() => moveTo(step + 1)}>Continue <ArrowRight size={18} aria-hidden="true" /></button>
              : <button className="primary" type="button" onClick={generate} disabled={loading}>{loading ? <><LoaderCircle size={18} className="public-questions-spinner" aria-hidden="true" /> Generating…</> : <>Generate questions <Sparkles size={18} aria-hidden="true" /></>}</button>
            )}
          </div>
        </div>}
        {step === 4 && batch && <>
          <div className="public-questions-section-heading"><div><p className="public-questions-kicker">READY TO REVIEW</p><h2 ref={headingRef} tabIndex={-1}>Your questions</h2><p>{batch.questions.length} of {batch.quantity} requested · {batch.indicator.code} · {batch.indicator.subject}</p></div></div>
          <div className="public-questions-share">
            <div><strong>Ready to use your questions?</strong><p>Download a Word document with a separate answer key, or present one question at a time.</p></div>
            <div className="public-questions-share-actions">
              <button type="button" disabled={!batch.questions.length || editingIndex !== null || exporting} onClick={exportQuestions}><Download size={18} aria-hidden="true" />{exporting ? 'Exporting…' : 'Export to Word'}</button>
              <button type="button" className="primary" disabled={!batch.questions.length || editingIndex !== null} onClick={handleOpenProjection}><Presentation size={18} aria-hidden="true" /> Project questions</button>
            </div>
          </div>
          {editingIndex !== null && <p role="status">Save or cancel your edit before exporting or projecting.</p>}
          {exportError && <div className="public-questions-notice" role="alert">{exportError}</div>}
          <div className="public-questions-ai-notice" role="note">
            <AlertCircle size={16} aria-hidden="true" />
            <p><strong>Review notice:</strong> Check the wording, options, and answer for every question before exporting or presenting.</p>
          </div>
          {batch.questions.length < batch.quantity && <div className="public-questions-notice" role="status">Fewer questions were returned than requested. Review these or generate another batch.</div>}
          <ol className="public-questions-results">{batch.questions.map((question, index) => <li key={index}>
            {editingIndex === index ? <div className="public-questions-edit">
              <h3>Editing question {index + 1}</h3>
              <label htmlFor={`question-text-${index}`}>Question</label>
              <textarea ref={editTextRef} id={`question-text-${index}`} value={draft.question_text} onChange={(event) => setDraft({ ...draft, question_text: event.target.value })} />
              {Object.keys(question.options).map((key) => <div key={key}><label htmlFor={`question-option-${index}-${key}`}>Option {key}</label><input id={`question-option-${index}-${key}`} value={draft.options[key]} onChange={(event) => setDraft({ ...draft, options: { ...draft.options, [key]: event.target.value } })} /></div>)}
              <label htmlFor={`question-answer-${index}`}>Correct answer</label>
              <select id={`question-answer-${index}`} value={draft.correct_answer} onChange={(event) => setDraft({ ...draft, correct_answer: event.target.value })}>{Object.keys(question.options).map((key) => <option key={key} value={key}>{key}</option>)}</select>
              <label htmlFor={`question-explanation-${index}`}>Explanation</label>
              <textarea id={`question-explanation-${index}`} value={draft.explanation} onChange={(event) => setDraft({ ...draft, explanation: event.target.value })} />
              {(!draft.question_text.trim() || Object.values(draft.options).some((value) => !value.trim())) && <p className="public-questions-field-error" role="status">A question and all four options are required.</p>}
              <div className="public-questions-actions"><button type="button" onClick={() => { restoreEditFocus.current = index; setEditingIndex(null); setDraft(null); playClick(); }}>Cancel</button><button className="primary" type="button" disabled={!draft.question_text.trim() || Object.values(draft.options).some((value) => !value.trim())} onClick={() => {
                const questions = batch.questions.map((item, i) => i === index ? { ...draft, edited: true } : item);
                saveBatch({ ...batch, questions }); restoreEditFocus.current = index; setEditingIndex(null); setDraft(null); playSuccess();
              }}>Save changes</button></div>
            </div> : <>
              <div className="public-questions-question-head"><span>QUESTION {index + 1}</span><button ref={(element) => { editButtonRefs.current[index] = element; }} type="button" disabled={editingIndex !== null} onClick={() => { setEditingIndex(index); setDraft({ ...question, options: { ...question.options } }); playClick(); }}><Pencil size={16} aria-hidden="true" /> Edit<span className="public-questions-sr-only"> question {index + 1}</span></button></div>
              {batch.scope !== 'indicator' && question.indicator_code && <p className="public-questions-question-indicator">Indicator {question.indicator_code}</p>}
              <strong className="public-questions-question-text">{question.question_text}</strong>
              <ul className="public-questions-options">{Object.entries(question.options).map(([key, value]) => <li key={key}><span>{key}</span>{value}</li>)}</ul>
              <div className="public-questions-answer"><strong>Answer: {question.correct_answer}</strong>{question.explanation && <p>{question.explanation}</p>}</div>
              {question.edited && <p>Edited in this browser. Review the answer and wording before use.</p>}
              {(question.validation_issues?.length > 0 || question.validation_warnings?.length > 0) && <details><summary>{question.edited ? 'Review notes from original question' : 'Review notes'}</summary><ul>{[...(question.validation_issues || []), ...(question.validation_warnings || [])].map((note, i) => <li key={i}>{note}</li>)}</ul></details>}
            </>}
          </li>)}</ol>
          {/* ── Bit 3: Next in Syllabus Card ── */}
          {nextIndicator && editingIndex === null && <div className="public-questions-next-indicator-card">
            <span className="public-questions-next-kicker">NEXT IN SYLLABUS</span>
            <h3 className="public-questions-next-title">{nextIndicator.code}</h3>
            <p className="public-questions-next-desc">{nextIndicator.description}</p>
            <button type="button" className="primary" onClick={() => prepareNextIndicator(nextIndicator)}>
              Prepare questions for next indicator <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>}
          {editingIndex !== null && <p role="status">Save or cancel your edit before starting another batch.</p>}
          <button type="button" className="primary" disabled={editingIndex !== null} onClick={() => moveTo(1)}>Create another batch</button>
        </>}
        {projecting && <QuestionProjection batch={batch} nextIndicator={nextIndicator} onClose={handleCloseProjection} onNextIndicator={prepareNextIndicator} playNavigate={playNavigate} playClick={playClick} />}
      </div>
      <footer className="public-questions-footer">
        <span>Questions are saved only in this browser.</span>
        {step === 1 && batch && <button type="button" className="public-questions-saved" onClick={() => moveTo(4)}>View last saved batch</button>}
      </footer>
      <dialog ref={generationDialogRef} className="public-questions-generation-dialog" aria-labelledby="question-generation-title" aria-describedby="question-generation-description" tabIndex={-1} onCancel={(event) => event.preventDefault()}>
        <div className="public-questions-generation-icon"><Sparkles size={24} aria-hidden="true" /></div>
        <h2 id="question-generation-title">Generating your questions</h2>
        <p id="question-generation-description">This may take a little while. Please keep this page open until your questions are ready.</p>
        <div className="public-questions-generation-progress" role="progressbar" aria-label="Question generation in progress"><span /></div>
        <p className="public-questions-generation-status" role="status">Creating {quantity} question{Number(quantity) === 1 ? '' : 's'}...</p>
      </dialog>
    </section>
  );
}
