import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BookOpen,
  Layers,
  Target,
  Sparkles,
  Clock,
  Users,
  FileText,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Check,
  Edit3,
  ArrowRight,
  ArrowLeft,
  GraduationCap,
} from 'lucide-react';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../../api/staff/lessons';
import FullTextSelect from './components/FullTextSelect';
import './CurriculumSelector.css';

const DRAFT_STORAGE_KEY = 'genesis_learner_plan_draft';
const TOTAL_STEPS = 5;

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
const STEPS = [
  { id: 1, label: 'Class & Subject' },
  { id: 2, label: 'Topic' },
  { id: 3, label: 'Indicators' },
  { id: 4, label: 'Format & Pacing' },
  { id: 5, label: 'Generate' },
];

export default function CurriculumSelector({
  onGenerate,
  onTreeLoaded,
  isGenerating,
  generateError,
  generationProgress,
  onClearError,
  onRetry
}) {
  const initialDraft = useMemo(() => loadSavedDraft(), []);

  // Clamp to valid 5-step range
  const [activeStep, setActiveStep] = useState(() => {
    const s = initialDraft?.activeStep;
    return (s >= 1 && s <= TOTAL_STEPS) ? s : 1;
  });

  const [catalog, setCatalog] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(initialDraft?.selectedSubject || '');
  const [selectedLevel, setSelectedLevel] = useState(initialDraft?.selectedLevel || '');
  const [treeData, setTreeData] = useState(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [treeError, setTreeError] = useState(null);

  // Cascading Selection State
  const [selectedStrandCode, setSelectedStrandCode] = useState(initialDraft?.selectedStrandCode || '');
  const [selectedSubStrandCode, setSelectedSubStrandCode] = useState(initialDraft?.selectedSubStrandCode || '');
  const [selectedContentStandardCode, setSelectedContentStandardCode] = useState(initialDraft?.selectedContentStandardCode || '');
  const [selectedIndicatorCode, setSelectedIndicatorCode] = useState(initialDraft?.selectedIndicatorCode || '');
  const [selectedIndicatorCodes, setSelectedIndicatorCodes] = useState(() => (
    Array.isArray(initialDraft?.selectedIndicatorCodes)
      ? initialDraft.selectedIndicatorCodes
      : (initialDraft?.selectedIndicatorCode ? [initialDraft.selectedIndicatorCode] : [])
  ));

  // Lesson Configuration State
  const [weekNumber, setWeekNumber] = useState(initialDraft?.weekNumber || 1);
  const [lessonNumber, setLessonNumber] = useState(initialDraft?.lessonNumber || 1);
  const [totalLessons, setTotalLessons] = useState(initialDraft?.totalLessons || 1);
  const [exemplarScope, setExemplarScope] = useState(initialDraft?.exemplarScope || 'single');
  const [targetPerformanceIndicator, setTargetPerformanceIndicator] = useState(initialDraft?.targetPerformanceIndicator || '');
  const [durationMinutes, setDurationMinutes] = useState(initialDraft?.durationMinutes || 60);
  const [classSize, setClassSize] = useState(initialDraft?.classSize || 35);
  const [teacherNotes, setTeacherNotes] = useState(initialDraft?.teacherNotes || '');
  const [docType, setDocType] = useState(initialDraft?.docType || 'lesson_plan');

  const [isEditingObjective, setIsEditingObjective] = useState(false);
  const [objectiveApplied, setObjectiveApplied] = useState(Boolean(initialDraft?.objectiveApplied));

  // Scroll-into-view ref — the entire wizard wrapper
  const wizardTopRef = useRef(null);
  const levelSelectRef = useRef(null);
  const classSizeInputRef = useRef(null);

  // Navigate to a step and always scroll wizard top into view
  const goToStep = useCallback((step) => {
    setActiveStep(step);
    // Allow React to paint the new step before scrolling
    requestAnimationFrame(() => {
      if (wizardTopRef.current) {
        wizardTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }, []);

  // Auto-focus primary field when step changes
  useEffect(() => {
    if (activeStep === 1 && levelSelectRef.current) {
      levelSelectRef.current.focus();
    } else if (activeStep === 5 && classSizeInputRef.current) {
      classSizeInputRef.current.focus();
    }
  }, [activeStep]);

  // If parent reports a generation error / timeout, go to Step 5 to retry
  useEffect(() => {
    if (generateError) {
      goToStep(5);
    }
  }, [generateError, goToStep]);

  // Persist draft to sessionStorage
  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({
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
        objectiveApplied,
        durationMinutes,
        classSize,
        teacherNotes,
        docType,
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
    classSize, teacherNotes, docType,
  ]);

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
    setSelectedSubject('');
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    if (onClearError) onClearError();
  };

  const handleSubjectChange = (value) => {
    setSelectedSubject(value);
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    if (onClearError) onClearError();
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

  // AI suggested objective
  const aiSuggestedObjective = useMemo(() => {
    if (!currentIndicator) return '';
    if (currentIndicator.exemplars && currentIndicator.exemplars.length > 0) {
      const topEx = currentIndicator.exemplars[0].replace(/^[-•*]\s*/, '');
      return `By the end of this lesson, the learner will be able to ${topEx.charAt(0).toLowerCase() + topEx.slice(1)}`;
    }
    return `By the end of this lesson, the learner will be able to demonstrate mastery of: ${currentIndicator.description}`;
  }, [currentIndicator]);

  // When indicator chosen, initialise objective
  useEffect(() => {
    if (currentIndicator && !targetPerformanceIndicator) {
      setTargetPerformanceIndicator(aiSuggestedObjective);
      setObjectiveApplied(false);
    }
  }, [currentIndicator, aiSuggestedObjective, targetPerformanceIndicator]);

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

  const handleStrandChange = (value) => {
    setSelectedStrandCode(value);
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setSelectedIndicatorCodes([]);
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
  };

  const handleSubStrandChange = (value) => {
    setSelectedSubStrandCode(value);
    setSelectedContentStandardCode('');
    const nextSubStrand = currentStrand?.sub_strands?.find((item) => item.code === value);
    const availableCodes = (nextSubStrand?.content_standards || [])
      .flatMap((standard) => standard.indicators || [])
      .map((indicator) => indicator.code);
    const codes = docType === 'learner_notes' ? availableCodes.slice(0, 1) : availableCodes;
    setSelectedIndicatorCodes(codes);
    setSelectedIndicatorCode(codes[0] || '');
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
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
    }
    setSelectedIndicatorCodes(next);
    setSelectedIndicatorCode(nextPrimary);
    if (onClearError) onClearError();
  };

  const handleDocTypeChange = (nextType) => {
    setDocType(nextType);
    if (nextType === 'learner_notes' && selectedIndicatorCodes.length > 1) {
      const [firstCode] = selectedIndicatorCodes;
      setSelectedIndicatorCodes([firstCode]);
      setSelectedIndicatorCode(firstCode);
      setTargetPerformanceIndicator('');
      setObjectiveApplied(false);
    }
  };

  const handleAcceptObjective = () => {
    const finalObjective = (targetPerformanceIndicator.trim() || aiSuggestedObjective.trim());
    if (!finalObjective) return;
    setTargetPerformanceIndicator(finalObjective);
    setObjectiveApplied(true);
    setIsEditingObjective(false);
  };

  // Submit Handler
  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (!isAllValid || isGenerating) return;

    if (onClearError) onClearError();

    onGenerate({
      indicator_code: selectedIndicatorCodes[0] || selectedIndicatorCode,
      subject: selectedSubject,
      level: selectedLevel,
      mode: docType,
      week_number: Number(weekNumber) || 1,
      ...(docType === 'lesson_plan'
        ? { weekly_plan: true, indicator_codes: selectedIndicatorCodes }
        : {
            lesson_number: Number(lessonNumber) || 1,
            total_lessons: Number(totalLessons) || 1,
            exemplar_scope: exemplarScope,
            target_performance_indicator: (targetPerformanceIndicator || aiSuggestedObjective).trim(),
          }),
      duration_minutes: Number(durationMinutes) || 60,
      class_size: Number(classSize) || 35,
      teacher_notes: teacherNotes.trim(),
    });
  };

  // Step validity checks
  const isStep1Valid = Boolean(selectedLevel && selectedSubject);
  const isStep2Valid = Boolean(selectedStrandCode && selectedSubStrandCode);
  const isStep3Valid = docType === 'lesson_plan'
    ? selectedIndicatorCodes.length >= 1 && selectedIndicatorCodes.length <= 8
    : selectedIndicatorCodes.length === 1 &&
      Boolean(objectiveApplied && (targetPerformanceIndicator.trim() || aiSuggestedObjective.trim()));
  const isStep4Valid = Boolean(docType && Number(durationMinutes) > 0);
  const isStep5Valid = Boolean(Number(classSize) > 0);
  const isAllValid = isStep1Valid && isStep2Valid && isStep3Valid && isStep4Valid && isStep5Valid;

  const stepCompleted = (id) => {
    if (id === 1) return isStep1Valid;
    if (id === 2) return isStep2Valid;
    if (id === 3) return isStep3Valid;
    if (id === 4) return isStep4Valid;
    if (id === 5) return isStep5Valid && !isGenerating;
    return false;
  };

  const canGoToStep = (step) => {
    if (step === 1) return true;
    if (step === 2) return isStep1Valid;
    if (step === 3) return isStep1Valid && isStep2Valid;
    if (step === 4) return isStep1Valid && isStep2Valid && isStep3Valid;
    if (step === 5) return isStep1Valid && isStep2Valid && isStep3Valid && isStep4Valid;
    return false;
  };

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
    <div className="learner-plan-wizard" ref={wizardTopRef}>
      <div className="wizard-main">

        {/* ── 4-STEP PROGRESS BAR ─────────────────────────────────── */}
        <div className="wizard-stepper" role="navigation" aria-label="Wizard Steps">
          {STEPS.map((step, idx) => {
            const isActive = activeStep === step.id;
            const isCompleted = stepCompleted(step.id);
            const canClick = canGoToStep(step.id);

            return (
              <React.Fragment key={step.id}>
                <button
                  type="button"
                  className={`stepper-step ${isActive ? 'is-active' : ''} ${isCompleted ? 'is-completed' : ''}`}
                  onClick={() => canClick && goToStep(step.id)}
                  disabled={!canClick}
                  aria-current={isActive ? 'step' : undefined}
                >
                  <div className="step-circle">
                    {isCompleted && !isActive ? <Check size={14} /> : step.id}
                  </div>
                  <span className="step-label">{step.label}</span>
                </button>
                {idx < STEPS.length - 1 && (
                  <div className={`stepper-connector ${isCompleted ? 'is-completed' : ''}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* ── STEP 1: CLASS & SUBJECT ──────────────────────────────── */}
        {activeStep === 1 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Which class and subject?</h2>
              <p className="step-section-desc">Select the class level and subject you are planning for.</p>
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--blue">
                    <BookOpen size={18} />
                  </div>
                  <span className="field-card-title">Subject & Class Level</span>
                  {selectedLevel && selectedSubject && (
                    <span className="field-card-pill">{selectedLevel} &bull; {selectedSubject}</span>
                  )}
                </div>

                <div className="selector-grid">
                  <div className="selector-field">
                    <label className="selector-label" htmlFor="curriculum-level">
                      Class Level
                    </label>
                    <div className="select-wrapper">
                      <FullTextSelect
                        ref={levelSelectRef}
                        id="curriculum-level"
                        className="curriculum-level-select"
                        value={selectedLevel}
                        options={levelOptions.map((name) => ({ value: name, label: name }))}
                        onChange={handleLevelChange}
                        placeholder="-- Choose Class --"
                        required
                      />
                    </div>
                    {currentStrand && (
                      <p className="curriculum-selection-detail">
                        <strong>Selected strand:</strong> {currentStrand.code} — {currentStrand.name}
                      </p>
                    )}
                  </div>

                  <div className="selector-field">
                    <label className="selector-label" htmlFor="curriculum-subject">
                      Subject
                    </label>
                    <div className="select-wrapper">
                      <FullTextSelect
                        id="curriculum-subject"
                        className="curriculum-subject-select"
                        value={selectedSubject}
                        options={subjectOptions.map((name) => ({ value: name, label: name }))}
                        onChange={handleSubjectChange}
                        disabled={!selectedLevel}
                        placeholder={selectedLevel ? '-- Choose Subject --' : 'Select a class first'}
                        required
                      />
                    </div>
                    {currentSubStrand && (
                      <p className="curriculum-selection-detail">
                        <strong>Selected sub-strand:</strong> {currentSubStrand.code} — {currentSubStrand.name}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Step 1 Footer */}
            <div className="wizard-step-footer mt-4">
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep1Valid || loadingTree}
                onClick={() => goToStep(2)}
              >
                <span>Next: Choose Topic</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 2: TOPIC (STRAND & SUB-STRAND) ─────────────────── */}
        {activeStep === 2 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">What topic or skill?</h2>
              <p className="step-section-desc">
                {selectedSubject && selectedLevel
                  ? `${selectedSubject} \u2014 ${selectedLevel}: select the strand and sub-strand.`
                  : 'Select the strand and sub-strand for this lesson.'}
              </p>
            </div>

            {treeError && (
              <div className="wizard-retry-banner" role="alert">
                <AlertCircle className="retry-banner-icon" size={20} />
                <div className="retry-banner-text">
                  <p className="retry-banner-desc">{treeError}</p>
                </div>
              </div>
            )}

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--teal">
                    <Layers size={18} />
                  </div>
                  <span className="field-card-title">Topic or Skill (Strand & Sub-strand)</span>
                  {currentSubStrand && (
                    <span className="field-card-pill">{currentSubStrand.code}</span>
                  )}
                </div>

                <div className="selector-grid">
                  <div className="selector-field">
                    <label className="selector-label" htmlFor="planner-strand">
                      Curriculum Strand
                    </label>
                    <div className="select-wrapper">
                      <FullTextSelect
                        id="planner-strand"
                        value={selectedStrandCode}
                        onChange={handleStrandChange}
                        options={(treeData?.strands || []).map((strand) => ({
                          value: strand.code,
                          label: `${strand.code} — ${strand.name}`,
                        }))}
                        disabled={!treeData || loadingTree}
                        className="curriculum-strand-select"
                        placeholder={loadingTree
                          ? 'Loading syllabus tree...'
                          : treeData
                            ? '-- Choose Strand --'
                            : 'Select class & subject first'}
                        required
                      />
                    </div>
                    {currentStrand && (
                      <p className="curriculum-selection-detail">
                        <strong>Selected strand:</strong> {currentStrand.code} — {currentStrand.name}
                      </p>
                    )}
                  </div>

                  <div className="selector-field">
                    <label className="selector-label" htmlFor="planner-sub-strand">
                      Sub-Strand
                    </label>
                    <div className="select-wrapper">
                      <FullTextSelect
                        id="planner-sub-strand"
                        value={selectedSubStrandCode}
                        onChange={handleSubStrandChange}
                        options={(currentStrand?.sub_strands || []).map((sub) => ({
                          value: sub.code,
                          label: `${sub.code} — ${sub.name}`,
                        }))}
                        disabled={!selectedStrandCode}
                        className="curriculum-sub-strand-select"
                        placeholder={selectedStrandCode ? '-- Choose Sub-Strand --' : 'Select strand first'}
                        required
                      />
                    </div>
                    {currentSubStrand && (
                      <p className="curriculum-selection-detail">
                        <strong>Selected sub-strand:</strong> {currentSubStrand.code} — {currentSubStrand.name}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Step 2 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(1)}>
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep2Valid}
                onClick={() => goToStep(3)}
              >
                <span>Next: Choose Indicators</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: INDICATORS FOR THE WEEK ─────────────────────── */}
        {activeStep === 3 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">
                {docType === 'lesson_plan' ? 'What should learners cover this week?' : 'Choose the learning indicator'}
              </h2>
              <p className="step-section-desc">
                {docType === 'lesson_plan'
                  ? 'Select the NaCCA indicators for this subject and sub-strand. Related indicators can be taught together; the AI will propose a sensible number of complete lessons.'
                  : 'Choose one NaCCA indicator for learner-facing study notes.'}
              </p>
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--purple">
                    <Target size={18} />
                  </div>
                  <span className="field-card-title">
                    {docType === 'lesson_plan' ? 'Indicators included in this weekly plan' : 'Indicator for these learner notes'}
                  </span>
                  <span className="field-card-pill field-card-pill--gold">
                    {selectedIndicatorCodes.length} selected
                  </span>
                </div>

                <div className="weekly-indicator-list">
                  {(currentSubStrand?.content_standards || []).flatMap((standard) => (
                    (standard.indicators || []).map((indicator) => (
                      <label key={indicator.code} className="weekly-indicator-option">
                        <input
                          type="checkbox"
                          checked={selectedIndicatorCodes.includes(indicator.code)}
                          onChange={() => handleIndicatorToggle(indicator.code)}
                        />
                        <span className="weekly-indicator-copy">
                          <strong>{indicator.code}</strong>
                          <span>{indicator.description}</span>
                          <small>{standard.code}: {standard.description}</small>
                        </span>
                      </label>
                    ))
                  ))}
                  {!currentSubStrand && (
                    <p className="selector-hint">Choose a sub-strand first to see its indicators.</p>
                  )}
                </div>

                {selectedIndicatorCodes.length > 8 && (
                  <p className="weekly-indicator-warning" role="alert">
                    A weekly plan can include up to 8 indicators at a time. Unselect at least {selectedIndicatorCodes.length - 8}.
                  </p>
                )}
                {docType === 'learner_notes' && selectedIndicatorCodes.length !== 1 && (
                  <p className="weekly-indicator-warning" role="alert">
                    Learner notes cover one indicator. Select exactly one indicator to continue.
                  </p>
                )}

                {docType === 'learner_notes' && currentIndicator && (
                  <div className={`ai-suggestion-box compact-ai-box ${objectiveApplied ? 'is-accepted' : 'is-pending-acceptance'}`}>
                    <div className="ai-suggestion-header">
                      <div className="ai-suggestion-badge">
                        <Sparkles size={15} />
                        <span>Learning Objective Suggestion</span>
                      </div>
                      {objectiveApplied ? (
                        <span className="objective-status-badge accepted"><Check size={12} /> Accepted</span>
                      ) : (
                        <span className="objective-status-badge pending"><AlertCircle size={12} /> Review &amp; accept</span>
                      )}
                    </div>
                    {!isEditingObjective ? (
                      <p className="ai-suggestion-text">&ldquo;{targetPerformanceIndicator || aiSuggestedObjective}&rdquo;</p>
                    ) : (
                      <textarea
                        className="inline-objective-input"
                        value={targetPerformanceIndicator}
                        onChange={(event) => {
                          setTargetPerformanceIndicator(event.target.value);
                          setObjectiveApplied(false);
                        }}
                        placeholder="Type a learning objective..."
                        rows={2}
                      />
                    )}
                    <div className="ai-suggestion-actions">
                      <button type="button" className={`btn-use-objective ${objectiveApplied ? 'is-used' : 'is-pending'}`} onClick={handleAcceptObjective}>
                        {objectiveApplied ? <CheckCircle2 size={14} /> : <Check size={14} />}
                        <span>{objectiveApplied ? 'Objective accepted' : 'Accept objective'}</span>
                      </button>
                      <button
                        type="button"
                        className="btn-edit-objective"
                        onClick={() => {
                          if (!isEditingObjective && !targetPerformanceIndicator) {
                            setTargetPerformanceIndicator(aiSuggestedObjective);
                          }
                          setIsEditingObjective((current) => !current);
                        }}
                      >
                        <Edit3 size={13} />
                        <span>{isEditingObjective ? 'Close editor' : 'Edit objective'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Step 3 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(2)}>
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep3Valid}
                onClick={() => goToStep(4)}
              >
                <span>Next: Format & Generate</span>
                <ArrowRight size={17} />
              </button>
            </div>

            {!isStep3Valid && docType === 'learner_notes' && selectedIndicatorCode && !objectiveApplied && (
              <div className="step-action-hint">
                <AlertCircle size={14} />
                <span>Accept the <strong>Lesson Objective</strong> above to proceed to Step 4.</span>
              </div>
            )}
          </div>
        )}

        {/* ── STEP 4: FORMAT & PACING ───────────────────────────────── */}
        {activeStep === 4 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">How should the lesson be structured?</h2>
              <p className="step-section-desc">Choose the document type and set the lesson pacing before generation.</p>
            </div>

            {/* Document Type Cards */}
            <div className="experience-types-grid">
              <div
                className={`experience-type-card ${docType === 'lesson_plan' ? 'is-active' : ''}`}
                onClick={() => handleDocTypeChange('lesson_plan')}
              >
                <div className="experience-type-icon">
                  <FileText size={22} />
                </div>
                <h3 className="experience-type-title">GES 3-Phase Lesson Plan</h3>
                <p className="experience-type-desc">
                  Official teacher-facing pedagogical plan with Starter (Phase 1), Main Teaching &amp; Group Scaffolding (Phase 2), and Plenary/Assessment (Phase 3).
                </p>
              </div>

              <div
                className={`experience-type-card ${docType === 'learner_notes' ? 'is-active' : ''}`}
                onClick={() => handleDocTypeChange('learner_notes')}
              >
                <div className="experience-type-icon">
                  <GraduationCap size={22} />
                </div>
                <h3 className="experience-type-title">Learner Notes &amp; Exercises</h3>
                <p className="experience-type-desc">
                  Revision notes for students' exercise books, including core definitions, worked examples, and comprehension questions.
                </p>
              </div>
            </div>

            {/* Timing & Pacing Card */}
            <div className="compact-field-card mt-3">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--amber">
                  <Clock size={18} />
                </div>
                <span className="field-card-title">Weekly Plan Pacing</span>
              </div>

              <div className="selector-grid">
                {docType === 'learner_notes' ? (
                  <div className="selector-field">
                    <label className="selector-label" htmlFor="planner-lesson-scheme">
                      Learner note scope
                    </label>
                    <div className="select-wrapper">
                      <FullTextSelect
                        id="planner-lesson-scheme"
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
                        className="curriculum-series-select"
                      />
                    </div>
                    {selectedLessonOption && (
                      <p className="curriculum-selection-detail" aria-live="polite">
                        {selectedLessonOption.label}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="weekly-plan-pacing-hint">
                    The AI will decide how many complete lessons the selected indicators need. You can assign weekdays and adjust the proposed plan afterward.
                  </p>
                )}

                <div className="selector-field">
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
                  {docType === 'lesson_plan' && (
                    <p className="selector-hint">
                      Planned activities may use less than this time. Unused minutes will be shown rather than filled with unnecessary work.
                    </p>
                  )}
                </div>

                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-week">
                    Academic Week #
                  </label>
                  <input
                    id="planner-week"
                    type="number"
                    min="1"
                    max="16"
                    value={weekNumber}
                    onChange={(e) => setWeekNumber(e.target.value)}
                    className="logistics-input"
                  />
                </div>
              </div>
            </div>

            {/* Step 4 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => goToStep(3)}>
                <ArrowLeft size={16} />
                <span>Back to Indicators</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!isStep4Valid}
                onClick={() => goToStep(5)}
              >
                <span>Next: Class Details</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 5: CLASS DETAILS & GENERATE ─────────────────────── */}
        {activeStep === 5 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Who are you teaching?</h2>
              <p className="step-section-desc">Enter class size and any optional guidance notes for the AI before generating.</p>
            </div>

            {/* Error / Retry Banner */}
            {generateError && (
              <div className="wizard-retry-banner" role="alert">
                <AlertCircle className="retry-banner-icon" size={24} />
                <div className="retry-banner-text">
                  <h4 className="retry-banner-title">Generation Paused</h4>
                  <p className="retry-banner-desc">
                    {generateError}. Your configuration and completed generation steps are saved. Retry to continue.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-retry-now"
                  onClick={handleSubmit}
                  disabled={isGenerating}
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

            {/* Class Dynamics & Guidance */}
            <div className="compact-field-card">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--blue">
                  <Users size={18} />
                </div>
                <span className="field-card-title">Class Dynamics &amp; Guidance</span>
              </div>

              <div className="selector-grid mb-3">
                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-class-size">
                    Number of Learners
                  </label>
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
                </div>
              </div>

              <label className="selector-label" htmlFor="planner-teacher-notes">
                Teacher Focus &amp; Scaffolding (Optional)
              </label>
              <textarea
                id="planner-teacher-notes"
                rows={3}
                placeholder="e.g. Focus on hands-on practical activities, extra scaffolding for slow learners..."
                value={teacherNotes}
                onChange={(e) => setTeacherNotes(e.target.value)}
                className="logistics-input"
                style={{ width: '100%', resize: 'vertical' }}
              />

              <div className="exemplar-chips-row mt-2">
                <span className="chips-label">Quick guidance:</span>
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
            </div>

            {/* Step 5 Footer – Generate */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button
                type="button"
                className="btn-wizard-back"
                onClick={() => goToStep(4)}
              >
                <ArrowLeft size={16} />
                <span>Back to Format</span>
              </button>

              {generateError ? (
                <button
                  type="button"
                  className="btn-wizard-next btn-wizard-retry"
                  disabled={!isAllValid || isGenerating}
                  onClick={handleSubmit}
                >
                  <RefreshCw className={isGenerating ? 'spin-icon' : ''} size={17} />
                  <span>{isGenerating ? 'Retrying...' : 'Retry Generation'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-wizard-next btn-generate-primary"
                  disabled={!isAllValid || isGenerating}
                  onClick={handleSubmit}
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="spin-icon" size={17} />
                      <span>Synthesizing Plan...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} />
                      <span>Generate Learner Plan</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
