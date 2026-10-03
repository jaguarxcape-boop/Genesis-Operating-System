import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Layers,
  Target,
  Award,
  Sparkles,
  Clock,
  Users,
  FileText,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  RefreshCw,
  Bot,
  Check,
  Edit3,
  ClipboardList,
  ArrowRight,
  ArrowLeft,
  GraduationCap
} from 'lucide-react';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../../api/staff/lessons';
import './CurriculumSelector.css';

const DRAFT_STORAGE_KEY = 'genesis_learner_plan_draft';

const loadSavedDraft = () => {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('Failed to parse learner plan draft:', err);
    return null;
  }
};

export default function CurriculumSelector({
  onGenerate,
  onTreeLoaded,
  isGenerating,
  generateError,
  onClearError,
  onRetry
}) {
  const initialDraft = useMemo(() => loadSavedDraft(), []);

  // Wizard Step: 1 (Goal) -> 2 (Experience) -> 3 (Preferences) -> 4 (Review)
  const [activeStep, setActiveStep] = useState(initialDraft?.activeStep || 1);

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

  // Lesson Configuration State
  const [weekNumber, setWeekNumber] = useState(initialDraft?.weekNumber || 1);
  const [lessonNumber, setLessonNumber] = useState(initialDraft?.lessonNumber || 1);
  const [totalLessons, setTotalLessons] = useState(initialDraft?.totalLessons || 1);
  // Which slice of the exemplar set the chosen lesson option covers. Derived from
  // the selected option (see dynamicLessonOptions) rather than typed, so the
  // dropdown and the request can never disagree about what was asked for.
  const [exemplarScope, setExemplarScope] = useState(initialDraft?.exemplarScope || 'single');
  const [targetPerformanceIndicator, setTargetPerformanceIndicator] = useState(initialDraft?.targetPerformanceIndicator || '');
  const [durationMinutes, setDurationMinutes] = useState(initialDraft?.durationMinutes || 60);
  const [classSize, setClassSize] = useState(initialDraft?.classSize || 35);
  const [teacherNotes, setTeacherNotes] = useState(initialDraft?.teacherNotes || '');
  const [docType, setDocType] = useState(initialDraft?.docType || 'lesson_plan');

  const [isEditingObjective, setIsEditingObjective] = useState(false);
  const [objectiveApplied, setObjectiveApplied] = useState(Boolean(initialDraft?.objectiveApplied));

  // Focus refs for mobile auto-focus management
  const levelSelectRef = React.useRef(null);
  const classSizeInputRef = React.useRef(null);

  useEffect(() => {
    // Auto focus primary element when step changes
    if (activeStep === 1 && levelSelectRef.current) {
      levelSelectRef.current.focus();
    } else if (activeStep === 3 && classSizeInputRef.current) {
      classSizeInputRef.current.focus();
    }
  }, [activeStep]);

  // If parent reports a generation error / timeout, ensure user is on Step 4 to review and retry
  useEffect(() => {
    if (generateError) {
      setActiveStep(4);
    }
  }, [generateError]);

  // Persist draft to sessionStorage so no data is ever lost on timeout, reload, or crash
  useEffect(() => {
    try {
      const draft = {
        activeStep,
        selectedLevel,
        selectedSubject,
        selectedStrandCode,
        selectedSubStrandCode,
        selectedContentStandardCode,
        selectedIndicatorCode,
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
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch (e) {
      // storage quota or private mode fail-safe
    }
  }, [
    activeStep,
    selectedLevel,
    selectedSubject,
    selectedStrandCode,
    selectedSubStrandCode,
    selectedContentStandardCode,
    selectedIndicatorCode,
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

  const handleLevelChange = (e) => {
    setSelectedLevel(e.target.value);
    setSelectedSubject('');
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    if (onClearError) onClearError();
  };

  const handleSubjectChange = (e) => {
    setSelectedSubject(e.target.value);
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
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

  // The indicator dropdown lists every indicator grouped by content standard
  // (via <optgroup>), so the user selects an indicator directly. There is no
  // separate content-standard picker in the UI, so derive the parent content
  // standard from the selected indicator rather than requiring a
  // selectedContentStandardCode that is never set.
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

  // Formulate AI suggested objective
  const aiSuggestedObjective = useMemo(() => {
    if (!currentIndicator) return '';
    if (currentIndicator.exemplars && currentIndicator.exemplars.length > 0) {
      const topEx = currentIndicator.exemplars[0].replace(/^[-•*]\s*/, '');
      return `By the end of this lesson, the learner will be able to ${topEx.charAt(0).toLowerCase() + topEx.slice(1)}`;
    }
    return `By the end of this lesson, the learner will be able to demonstrate mastery of: ${currentIndicator.description}`;
  }, [currentIndicator]);

  // When an indicator is chosen, initialize suggested objective text (explicit acceptance required)
  useEffect(() => {
    if (currentIndicator && !targetPerformanceIndicator) {
      setTargetPerformanceIndicator(aiSuggestedObjective);
      setObjectiveApplied(false);
    }
  }, [currentIndicator, aiSuggestedObjective, targetPerformanceIndicator]);

  // How much of the exemplar set an option covers, in the words the engine also
  // understands: 'all' asks for one complete lesson PER EXEMPLAR inside a single
  // document (a week-long plan), 'single' asks for this exemplar only.
  const EXEMPLAR_SCOPE_LABELS = {
    all: 'Every exemplar as its own lesson',
    single: 'This exemplar only',
  };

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
        // The label says what the document now CONTAINS rather than how the engine
        // handles it internally: one complete lesson per exemplar, one period each.
        label: `Single Lesson (all ${count} exemplars → ${count} lesson sections)`,
        performanceIndicator: '',
      },
    ];

    exemplars.forEach((ex, idx) => {
      const lNum = idx + 1;
      const truncatedEx = ex.length > 55 ? ex.slice(0, 55) + '…' : ex;
      options.push({
        value: `${lNum}/${count}`,
        lessonNumber: lNum,
        totalLessons: count,
        exemplarScope: 'single',
        label: `Lesson ${lNum} of ${count}: ${truncatedEx}`,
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

  const handleStrandChange = (e) => {
    setSelectedStrandCode(e.target.value);
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
  };

  const handleSubStrandChange = (e) => {
    setSelectedSubStrandCode(e.target.value);
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
  };

  const handleContentStandardChange = (e) => {
    setSelectedContentStandardCode(e.target.value);
    setSelectedIndicatorCode('');
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
  };

  const handleIndicatorChange = (e) => {
    const code = e.target.value;
    setSelectedIndicatorCode(code);
    setLessonNumber(1);
    setTotalLessons(1);
    setTargetPerformanceIndicator('');
    setObjectiveApplied(false);
    setIsEditingObjective(false);
    if (onClearError) onClearError();
  };

  // Explicitly accepts the suggested or user-edited objective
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
    if (!isStep1Valid || !selectedIndicatorCode || isGenerating) return;

    if (onClearError) onClearError();

    onGenerate({
      indicator_code: selectedIndicatorCode,
      subject: selectedSubject,
      level: selectedLevel,
      mode: docType,
      week_number: Number(weekNumber) || 1,
      lesson_number: Number(lessonNumber) || 1,
      total_lessons: Number(totalLessons) || 1,
      // 'all' means: plan every exemplar as its own lesson inside this one
      // document. 'single' keeps the ordinary single-exemplar behaviour.
      exemplar_scope: exemplarScope,
      target_performance_indicator: (targetPerformanceIndicator || aiSuggestedObjective).trim(),
      duration_minutes: Number(durationMinutes) || 60,
      class_size: Number(classSize) || 35,
      teacher_notes: teacherNotes.trim(),
    });
  };

  const isStep1Valid = Boolean(
    selectedLevel &&
    selectedSubject &&
    selectedIndicatorCode &&
    objectiveApplied &&
    (targetPerformanceIndicator.trim() || aiSuggestedObjective.trim())
  );
  const isStep2Valid = Boolean(docType && durationMinutes > 0);
  const isStep3Valid = Boolean(classSize > 0);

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
    <div className="learner-plan-wizard">
      {/* ────────────────────────────────────────────────────────────────────────
          LEFT COLUMN: COMPACT VIEWPORT-FRIENDLY WIZARD FLOW
          ──────────────────────────────────────────────────────────────────────── */}
      <div className="wizard-main">
        {/* Stepper Progress Bar */}
        <div className="wizard-stepper" role="navigation" aria-label="Wizard Steps">
          {/* Step 1: Goal */}
          <button
            type="button"
            className={`stepper-step ${activeStep === 1 ? 'is-active' : ''} ${isStep1Valid ? 'is-completed' : ''}`}
            onClick={() => setActiveStep(1)}
          >
            <div className="step-circle">
              {isStep1Valid && activeStep !== 1 ? <Check size={15} /> : 1}
            </div>
            <span className="step-label">Goal</span>
          </button>

          <div className={`stepper-connector ${isStep1Valid ? 'is-completed' : ''}`} />

          {/* Step 2: Experience */}
          <button
            type="button"
            className={`stepper-step ${activeStep === 2 ? 'is-active' : ''} ${isStep2Valid && activeStep > 2 ? 'is-completed' : ''}`}
            onClick={() => isStep1Valid && setActiveStep(2)}
            disabled={!isStep1Valid}
          >
            <div className="step-circle">
              {isStep2Valid && activeStep > 2 ? <Check size={15} /> : 2}
            </div>
            <span className="step-label">Experience</span>
          </button>

          <div className={`stepper-connector ${isStep2Valid && activeStep > 2 ? 'is-completed' : ''}`} />

          {/* Step 3: Preferences */}
          <button
            type="button"
            className={`stepper-step ${activeStep === 3 ? 'is-active' : ''} ${activeStep > 3 ? 'is-completed' : ''}`}
            onClick={() => isStep1Valid && isStep2Valid && setActiveStep(3)}
            disabled={!isStep1Valid || !isStep2Valid}
          >
            <div className="step-circle">
              {activeStep > 3 ? <Check size={15} /> : 3}
            </div>
            <span className="step-label">Preferences</span>
          </button>

          <div className={`stepper-connector ${activeStep > 3 ? 'is-completed' : ''}`} />

          {/* Step 4: Review */}
          <button
            type="button"
            className={`stepper-step ${activeStep === 4 ? 'is-active' : ''}`}
            onClick={() => isStep1Valid && isStep2Valid && setActiveStep(4)}
            disabled={!isStep1Valid || !isStep2Valid}
          >
            <div className="step-circle">4</div>
            <span className="step-label">Review</span>
          </button>
        </div>

        {/* ── STEP 1: GOAL (NO-SCROLL STRUCTURED LAYOUT) ────────────────────── */}
        {activeStep === 1 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">What would you like the learner to achieve?</h2>
              <p className="step-section-desc">Select your target curriculum strand and official learning indicator.</p>
            </div>

            <div className="compact-form-stack">
              {/* Row 1: Subject & Class */}
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--blue">
                    <BookOpen size={18} />
                  </div>
                  <span className="field-card-title">Subject & Class Level</span>
                  {selectedLevel && selectedSubject && (
                    <span className="field-card-pill">{selectedLevel} • {selectedSubject}</span>
                  )}
                </div>

                <div className="selector-grid">
                  <div className="selector-field">
                    <label className="selector-label" htmlFor="curriculum-level">
                      Class Level
                    </label>
                    <div className="select-wrapper">
                      <select
                        ref={levelSelectRef}
                        id="curriculum-level"
                        className="custom-select"
                        value={selectedLevel}
                        onChange={handleLevelChange}
                        required
                      >
                        <option value="">-- Choose Class --</option>
                        {levelOptions.map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                      <ChevronDown className="select-arrow" size={15} />
                    </div>
                  </div>

                  <div className="selector-field">
                    <label className="selector-label" htmlFor="curriculum-subject">
                      Subject
                    </label>
                    <div className="select-wrapper">
                      <select
                        id="curriculum-subject"
                        className="custom-select"
                        value={selectedSubject}
                        onChange={handleSubjectChange}
                        disabled={!selectedLevel}
                        required
                      >
                        <option value="">
                          {selectedLevel ? '-- Choose Subject --' : 'Select a class first'}
                        </option>
                        {subjectOptions.map((name) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                      <ChevronDown className="select-arrow" size={15} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Strand & Sub-strand */}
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
                      <select
                        id="planner-strand"
                        value={selectedStrandCode}
                        onChange={handleStrandChange}
                        disabled={!treeData}
                        className="custom-select"
                        required
                      >
                        <option value="">
                          {loadingTree
                            ? 'Loading syllabus tree...'
                            : treeData
                              ? '-- Choose Strand --'
                              : 'Select class & subject first'}
                        </option>
                        {treeData?.strands?.map((strand) => (
                          <option key={strand.code} value={strand.code}>
                            {strand.code} - {strand.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="select-arrow" size={15} />
                    </div>
                  </div>

                  <div className="selector-field">
                    <label className="selector-label" htmlFor="planner-sub-strand">
                      Sub-Strand
                    </label>
                    <div className="select-wrapper">
                      <select
                        id="planner-sub-strand"
                        value={selectedSubStrandCode}
                        onChange={handleSubStrandChange}
                        disabled={!selectedStrandCode}
                        className="custom-select"
                        required
                      >
                        <option value="">
                          {selectedStrandCode ? '-- Choose Sub-Strand --' : 'Select strand first'}
                        </option>
                        {currentStrand?.sub_strands?.map((sub) => (
                          <option key={sub.code} value={sub.code}>
                            {sub.code} - {sub.name}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="select-arrow" size={15} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 3: Content Standard & Official Indicator */}
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--purple">
                    <Target size={18} />
                  </div>
                  <span className="field-card-title">Learning Objective & Official Indicator</span>
                  {currentIndicator && (
                    <span className="field-card-pill field-card-pill--gold">{currentIndicator.code}</span>
                  )}
                </div>

                <div className="selector-grid">
                  <div className="selector-field selector-field--full">
                    <div className="select-wrapper">
                      <select
                        id="planner-indicator"
                        value={selectedIndicatorCode}
                        onChange={handleIndicatorChange}
                        disabled={!selectedSubStrandCode}
                        className="custom-select select-indicator"
                        required
                      >
                        <option value="">
                          {selectedSubStrandCode ? '-- Select Authoritative GES/NaCCA Indicator --' : 'Select sub-strand first'}
                        </option>
                        {currentSubStrand?.content_standards?.map((cs) => (
                          <optgroup key={cs.code} label={`${cs.code}: ${cs.description}`}>
                            {cs.indicators?.map((ind) => (
                              <option key={ind.code} value={ind.code}>
                                {ind.code} — {ind.description}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <ChevronDown className="select-arrow" size={15} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Canva AI Suggestion Card */}
              {currentIndicator && (
                <div className={`ai-suggestion-box compact-ai-box ${objectiveApplied ? 'is-accepted' : 'is-pending-acceptance'}`}>
                  <div className="ai-suggestion-header">
                    <div className="ai-suggestion-badge">
                      <Sparkles size={15} />
                      <span>Learning Objective Suggestion</span>
                    </div>
                    {objectiveApplied ? (
                      <span className="objective-status-badge accepted">
                        <Check size={12} /> Accepted
                      </span>
                    ) : (
                      <span className="objective-status-badge pending">
                        <AlertCircle size={12} /> Compulsory: Review & Accept
                      </span>
                    )}
                  </div>

                  <div className="ai-suggestion-content">
                    <div className="bot-avatar-wrap">
                      <Bot size={26} />
                    </div>

                    <div className="ai-suggestion-text-box">
                      {!isEditingObjective ? (
                        <p className="ai-suggestion-text">
                          "{targetPerformanceIndicator || aiSuggestedObjective}"
                        </p>
                      ) : (
                        <div className="inline-objective-editor">
                          <textarea
                            className="inline-objective-input"
                            value={targetPerformanceIndicator}
                            onChange={(e) => {
                              setTargetPerformanceIndicator(e.target.value);
                              setObjectiveApplied(false);
                            }}
                            placeholder="Type tailored objective for this lesson..."
                            rows={2}
                          />
                          <span className="editor-subtext">Edits must be accepted before you can continue.</span>
                        </div>
                      )}

                      <div className="ai-suggestion-actions">
                        <button
                          type="button"
                          className={`btn-use-objective ${objectiveApplied ? 'is-used' : 'is-pending'}`}
                          onClick={handleAcceptObjective}
                        >
                          {objectiveApplied ? <CheckCircle2 size={14} /> : <Check size={14} />}
                          <span>
                            {objectiveApplied
                              ? 'Lesson Objective Accepted ✓'
                              : (isEditingObjective ? 'Save & Accept Lesson Objective' : 'Accept Lesson Objective')}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="btn-edit-objective"
                          onClick={() => {
                            if (!isEditingObjective) {
                              if (!targetPerformanceIndicator) {
                                setTargetPerformanceIndicator(aiSuggestedObjective);
                              }
                              setIsEditingObjective(true);
                            } else {
                              setIsEditingObjective(false);
                            }
                          }}
                        >
                          <Edit3 size={13} />
                          <span>{isEditingObjective ? 'Close Editor' : 'Edit Objective'}</span>
                        </button>
                      </div>

                      {!objectiveApplied && (
                        <div className="objective-compulsory-notice">
                          <AlertCircle size={14} />
                          <span>
                            Please review the learning objective above and click <strong>"Accept Lesson Objective"</strong> to unlock the next steps.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── STEP 2: EXPERIENCE (COMPACT FORMAT & TIMING) ──────────────────── */}
        {activeStep === 2 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">How should this learning experience be structured?</h2>
              <p className="step-section-desc">Choose your lesson format and delivery parameters.</p>
            </div>

            {/* Document Type Cards */}
            <div className="experience-types-grid">
              <div
                className={`experience-type-card ${docType === 'lesson_plan' ? 'is-active' : ''}`}
                onClick={() => setDocType('lesson_plan')}
              >
                <div className="experience-type-icon">
                  <FileText size={22} />
                </div>
                <h3 className="experience-type-title">GES 3-Phase Lesson Plan</h3>
                <p className="experience-type-desc">
                  Official teacher-facing pedagogical plan with Starter (Phase 1), Main Teaching & Group Scaffolding (Phase 2), and Plenary/Assessment (Phase 3).
                </p>
              </div>

              <div
                className={`experience-type-card ${docType === 'learner_notes' ? 'is-active' : ''}`}
                onClick={() => setDocType('learner_notes')}
              >
                <div className="experience-type-icon">
                  <GraduationCap size={22} />
                </div>
                <h3 className="experience-type-title">Learner Notes & Exercises</h3>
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
                <span className="field-card-title">Lesson Pacing & Series</span>
              </div>

              <div className="selector-grid">
                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-lesson-scheme">
                    Lesson in Series
                  </label>
                  <div className="select-wrapper">
                    <select
                      id="planner-lesson-scheme"
                      value={`${lessonNumber}/${totalLessons}`}
                      onChange={(e) => {
                        const val = e.target.value;
                        const matched = dynamicLessonOptions.find((opt) => opt.value === val);
                        if (matched) {
                          setLessonNumber(matched.lessonNumber);
                          setTotalLessons(matched.totalLessons);
                          // The scope travels WITH the option, so switching between
                          // "one lesson per exemplar" and "this exemplar only" can
                          // never leave the engine planning the wrong thing.
                          setExemplarScope(matched.exemplarScope || 'single');
                        } else {
                          const [lNum, tNum] = val.split('/').map(Number);
                          setLessonNumber(lNum || 1);
                          setTotalLessons(tNum || 1);
                        }
                      }}
                      className="custom-select"
                    >
                      {dynamicLessonOptions.map((opt, idx) => (
                        <option key={idx} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="select-arrow" size={15} />
                  </div>
                </div>

                <div className="selector-field">
                  <label className="selector-label" htmlFor="planner-duration">
                    Duration (Minutes)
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
                  {/* In coverage mode this number means one exemplar's lesson, so
                      say so rather than leaving the teacher to guess. */}
                  {exemplarScope === 'all' && (
                    <p className="selector-hint">
                      Minutes for EACH exemplar lesson — the document will run to{' '}
                      {(currentIndicator?.exemplars?.length || 0) * (Number(durationMinutes) || 60)} minutes in total.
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
          </div>
        )}

        {/* ── STEP 3: PREFERENCES (CLASS DYNAMICS & GUIDANCE) ──────────────── */}
        {activeStep === 3 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Class dynamics & teaching preferences</h2>
              <p className="step-section-desc">Tailor the plan to your specific classroom context.</p>
            </div>

            <div className="compact-field-card">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--blue">
                  <Users size={18} />
                </div>
                <span className="field-card-title">Classroom Size</span>
              </div>

              <div className="selector-grid">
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
                      −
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
            </div>

            <div className="compact-field-card mt-3">
              <div className="field-card-label-row">
                <div className="field-card-icon field-card-icon--teal">
                  <HelpCircle size={18} />
                </div>
                <span className="field-card-title">Teacher Focus & Differentiated Support (Optional)</span>
              </div>

              <textarea
                id="planner-teacher-notes"
                rows={3}
                placeholder="e.g. Focus on hands-on practical activities, extra scaffolding for slow learners, use improvised local materials..."
                value={teacherNotes}
                onChange={(e) => setTeacherNotes(e.target.value)}
                className="logistics-input"
                style={{ width: '100%', resize: 'vertical' }}
              />

              <div className="exemplar-chips-row mt-2">
                <span className="chips-label">Quick guidance chips:</span>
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
          </div>
        )}

        {/* ── STEP 4: REVIEW & RETRY MECHANISM ──────────────────────────────── */}
        {activeStep === 4 && (
          <div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">Review your learner plan</h2>
              <p className="step-section-desc">Review your syllabus indicators and configurations before generating.</p>
            </div>

            {/* Error / Timeout Banner with Instant Retry Button */}
            {generateError && (
              <div className="wizard-retry-banner" role="alert">
                <AlertCircle className="retry-banner-icon" size={24} />
                <div className="retry-banner-text">
                  <h4 className="retry-banner-title">Generation Timed Out</h4>
                  <p className="retry-banner-desc">
                    {generateError}. All your configuration, indicator selections, and custom notes below are <strong>100% saved</strong>. Click below to retry immediately.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-retry-now"
                  onClick={handleSubmit}
                  disabled={isGenerating}
                >
                  <RefreshCw className={isGenerating ? 'spin-icon' : ''} size={16} />
                  <span>{isGenerating ? 'Retrying...' : 'Retry Generation'}</span>
                </button>
              </div>
            )}

            <div className="compact-field-card">
              <div className="review-summary-table">
                <div className="review-row">
                  <span className="review-key">Class & Subject:</span>
                  <span className="review-val">{selectedLevel} • {selectedSubject}</span>
                </div>
                <div className="review-row">
                  <span className="review-key">Strand & Sub-strand:</span>
                  <span className="review-val">{currentStrand?.name} / {currentSubStrand?.name}</span>
                </div>
                <div className="review-row">
                  <span className="review-key">Official NaCCA Indicator:</span>
                  <span className="review-val">{currentIndicator?.code} — {currentIndicator?.description}</span>
                </div>
                <div className="review-row">
                  <span className="review-key">Target Performance Objective:</span>
                  <span className="review-val" style={{ color: '#0d9488' }}>
                    {targetPerformanceIndicator || aiSuggestedObjective}
                  </span>
                </div>
                <div className="review-row">
                  <span className="review-key">Document Format:</span>
                  <span className="review-val">
                    {docType === 'lesson_plan' ? 'Official GES 3-Phase Plan' : 'Learner Study Notes'}
                  </span>
                </div>
                <div className="review-row">
                  <span className="review-key">Pacing & Dynamics:</span>
                  <span className="review-val">
                    Week {weekNumber} • Lesson {lessonNumber} of {totalLessons} • {durationMinutes} mins • {classSize} learners
                  </span>
                </div>
                <div className="review-row">
                  <span className="review-key">Exemplar Coverage:</span>
                  <span className="review-val" style={{ color: exemplarScope === 'all' ? '#0d9488' : undefined }}>
                    {exemplarScope === 'all'
                      ? `All ${currentIndicator?.exemplars?.length || 0} exemplars — one complete lesson each (${(currentIndicator?.exemplars?.length || 0) * (Number(durationMinutes) || 60)} mins total)`
                      : `${EXEMPLAR_SCOPE_LABELS.single}`}
                  </span>
                </div>
                {teacherNotes && (
                  <div className="review-row">
                    <span className="review-key">Teacher Guidance:</span>
                    <span className="review-val">{teacherNotes}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ────────────────────────────────────────────────────────────────────────
          RIGHT RAIL: "YOUR LEARNER PLAN" SUMMARY (Canva style)
          ──────────────────────────────────────────────────────────────────────── */}
      <aside className="wizard-summary-rail">
        <div className="summary-card">
          <div className="summary-header">
            <div className="summary-header-icon">
              <ClipboardList size={20} />
            </div>
            <h3 className="summary-title">Your learner plan</h3>
          </div>

          <div className="summary-items-list">
            {/* Goal Item */}
            <div className={`summary-item ${isStep1Valid ? 'is-completed' : 'is-active'}`}>
              <div className="summary-item-icon">
                <Target size={18} />
              </div>
              <div className="summary-item-content">
                <span className="summary-item-label">Goal</span>
                <span className="summary-item-value">
                  {selectedLevel && selectedSubject
                    ? `${selectedLevel} ${selectedSubject} • ${
                        currentIndicator
                          ? objectiveApplied
                            ? currentIndicator.code
                            : `${currentIndicator.code} (Objective Pending)`
                          : 'Selecting indicator'
                      }`
                    : 'In progress'}
                </span>
              </div>
            </div>

            {/* Learning Approach Item */}
            <div className={`summary-item ${docType ? 'is-completed' : ''}`}>
              <div className="summary-item-icon">
                <Users size={18} />
              </div>
              <div className="summary-item-content">
                <span className="summary-item-label">Learning approach</span>
                <span className="summary-item-value">
                  {activeStep >= 2
                    ? (docType === 'lesson_plan' ? 'GES 3-Phase Plan' : 'Learner Study Notes')
                    : 'Not selected yet'}
                </span>
              </div>
            </div>

            {/* Plan Structure Item */}
            <div className={`summary-item ${activeStep >= 2 ? 'is-completed' : ''}`}>
              <div className="summary-item-icon">
                <Layers size={18} />
              </div>
              <div className="summary-item-content">
                <span className="summary-item-label">Plan structure</span>
                <span className="summary-item-value">
                  {activeStep >= 2
                    ? exemplarScope === 'all'
                      ? `Week ${weekNumber} • one lesson per exemplar • ${durationMinutes} mins each • ${classSize} learners`
                      : `Week ${weekNumber} • ${durationMinutes} mins • ${classSize} learners`
                    : 'Not selected yet'}
                </span>
              </div>
            </div>
          </div>

          {/* AI Will Include Checklist */}
          <div className="summary-features-box">
            <h4 className="summary-features-title">AI will include</h4>
            <ul className="features-checklist">
              <li className="feature-check-item">
                <CheckCircle2 className="feature-check-icon" size={15} />
                <span>NaCCA learning objectives</span>
              </li>
              <li className="feature-check-item">
                <CheckCircle2 className="feature-check-icon" size={15} />
                <span>Step-by-step 3-phase activities</span>
              </li>
              <li className="feature-check-item">
                <CheckCircle2 className="feature-check-icon" size={15} />
                <span>Differentiated support</span>
              </li>
              <li className="feature-check-item">
                <CheckCircle2 className="feature-check-icon" size={15} />
                <span>Formative assessment</span>
              </li>
              <li className="feature-check-item">
                <CheckCircle2 className="feature-check-icon" size={15} />
                <span>Reflection & core competencies</span>
              </li>
            </ul>
          </div>

          {/* Wizard Action Buttons */}
          <div className="summary-actions">
            {activeStep === 1 && (
              <div className="step-action-wrapper">
                <button
                  type="button"
                  className="btn-wizard-next"
                  disabled={!isStep1Valid}
                  onClick={() => setActiveStep(2)}
                >
                  <span>Continue to experience</span>
                  <ArrowRight size={17} />
                </button>
                {!isStep1Valid && selectedIndicatorCode && !objectiveApplied && (
                  <p className="step-action-hint">
                    <AlertCircle size={13} />
                    <span>Click <strong>"Accept Lesson Objective"</strong> above to continue</span>
                  </p>
                )}
              </div>
            )}

            {activeStep === 2 && (
              <>
                <button
                  type="button"
                  className="btn-wizard-next"
                  disabled={!isStep2Valid}
                  onClick={() => setActiveStep(3)}
                >
                  <span>Continue to preferences</span>
                  <ArrowRight size={17} />
                </button>
                <button
                  type="button"
                  className="btn-wizard-back"
                  onClick={() => setActiveStep(1)}
                >
                  <ArrowLeft size={15} />
                  <span>Back to goal</span>
                </button>
              </>
            )}

            {activeStep === 3 && (
              <>
                <button
                  type="button"
                  className="btn-wizard-next"
                  disabled={!isStep3Valid}
                  onClick={() => setActiveStep(4)}
                >
                  <span>Review learner plan</span>
                  <ArrowRight size={17} />
                </button>
                <button
                  type="button"
                  className="btn-wizard-back"
                  onClick={() => setActiveStep(2)}
                >
                  <ArrowLeft size={15} />
                  <span>Back to experience</span>
                </button>
              </>
            )}

            {activeStep === 4 && (
              <>
                {generateError ? (
                  <button
                    type="button"
                    className="btn-wizard-next btn-wizard-retry"
                    disabled={!isStep1Valid || isGenerating}
                    onClick={handleSubmit}
                  >
                    <RefreshCw className={isGenerating ? 'spin-icon' : ''} size={17} />
                    <span>{isGenerating ? 'Retrying generation...' : 'Retry Generation'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-wizard-next"
                    disabled={!isStep1Valid || isGenerating}
                    onClick={handleSubmit}
                    style={{ background: 'linear-gradient(135deg, #0d9488 0%, #059669 100%)' }}
                  >
                    {isGenerating ? (
                      <>
                        <RefreshCw className="spin-icon" size={17} />
                        <span>Synthesizing plan...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={17} />
                        <span>Generate Learner Plan</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-wizard-back"
                  onClick={() => setActiveStep(3)}
                >
                  <ArrowLeft size={15} />
                  <span>Back to preferences</span>
                </button>
              </>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
