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
  RefreshCw
} from 'lucide-react';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../../api/staff/lessons';

export default function CurriculumSelector({ onGenerate, onTreeLoaded, isGenerating }) {
  const [catalog, setCatalog] = useState(null);
  // No defaults: the teacher picks a class first, then a subject seeded for it.
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedLevel, setSelectedLevel] = useState('');
  const [treeData, setTreeData] = useState(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [treeError, setTreeError] = useState(null);

  // Cascading Selection State
  const [selectedStrandCode, setSelectedStrandCode] = useState('');
  const [selectedSubStrandCode, setSelectedSubStrandCode] = useState('');
  const [selectedContentStandardCode, setSelectedContentStandardCode] = useState('');
  const [selectedIndicatorCode, setSelectedIndicatorCode] = useState('');

  // Lesson Configuration State
  const [weekNumber, setWeekNumber] = useState(1);
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [classSize, setClassSize] = useState(35);
  const [teacherNotes, setTeacherNotes] = useState('');
  // 'lesson_plan' → the formal GES 3-phase plan (teacher-facing).
  // 'learner_notes' → study notes for the learners' exercise books.
  // Without an explicit choice the engine always returns the lesson plan, whose
  // teaching steps are what a teacher asking for "notes for the learners" sees.
  const [docType, setDocType] = useState('lesson_plan');

  // 1. Fetch catalog (available pairs) once, then the tree for the selection.
  // Reset the cascade whenever subject/level changes so strands from the
  // previous pair can never linger.
  const loadTree = async (subject, level) => {
    setLoadingTree(true);
    setTreeError(null);
    try {
      const data = await fetchCurriculumTree({ subject, level });
      setTreeData(data);
      // Lift the authoritative curriculum counts so the page header and this
      // selector cannot disagree about what the syllabus contains.
      if (onTreeLoaded) onTreeLoaded(data?.meta || null);
    } catch (err) {
      console.error('Failed to load curriculum tree:', err);
      setTreeError(err.message || 'Failed to load NaCCA curriculum data. Please check connection.');
    } finally {
      setLoadingTree(false);
    }
  };

  const resetCascade = () => {
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
  };

  // Subjects seeded for the chosen class (level-first ordering).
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
    // The subject list belongs to the class: a subject from another class
    // must never survive the switch.
    setSelectedSubject('');
  };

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

  useEffect(() => {
    resetCascade();
    setTreeData(null);
    if (onTreeLoaded) onTreeLoaded(null);
    if (selectedSubject && selectedLevel) {
      loadTree(selectedSubject, selectedLevel);
    } else {
      setLoadingTree(false);
      setTreeError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubject, selectedLevel]);

  // 2. Cascading Lookups
  const currentStrand = useMemo(() => {
    if (!treeData || !selectedStrandCode) return null;
    return treeData.strands.find(s => s.code === selectedStrandCode) || null;
  }, [treeData, selectedStrandCode]);

  const currentSubStrand = useMemo(() => {
    if (!currentStrand || !selectedSubStrandCode) return null;
    return currentStrand.sub_strands.find(ss => ss.code === selectedSubStrandCode) || null;
  }, [currentStrand, selectedSubStrandCode]);

  const currentContentStandard = useMemo(() => {
    if (!currentSubStrand || !selectedContentStandardCode) return null;
    return currentSubStrand.content_standards.find(cs => cs.code === selectedContentStandardCode) || null;
  }, [currentSubStrand, selectedContentStandardCode]);

  const currentIndicator = useMemo(() => {
    if (!currentContentStandard || !selectedIndicatorCode) return null;
    return currentContentStandard.indicators.find(ind => ind.code === selectedIndicatorCode) || null;
  }, [currentContentStandard, selectedIndicatorCode]);

  // Handlers for cascading resets
  const handleStrandChange = (e) => {
    setSelectedStrandCode(e.target.value);
    setSelectedSubStrandCode('');
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
  };

  const handleSubStrandChange = (e) => {
    setSelectedSubStrandCode(e.target.value);
    setSelectedContentStandardCode('');
    setSelectedIndicatorCode('');
  };

  const handleContentStandardChange = (e) => {
    setSelectedContentStandardCode(e.target.value);
    setSelectedIndicatorCode('');
  };

  const handleIndicatorChange = (e) => {
    setSelectedIndicatorCode(e.target.value);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!selectedIndicatorCode) return;

    onGenerate({
      indicator_code: selectedIndicatorCode,
      mode: docType,
      week_number: Number(weekNumber) || 1,
      duration_minutes: Number(durationMinutes) || 60,
      class_size: Number(classSize) || 35,
      teacher_notes: teacherNotes.trim(),
    });
  };

  if (loadingCatalog) {
    return (
      <div className="curriculum-card loading-state" role="status" aria-live="polite">
        <div className="spinner-orbit">
          <RefreshCw className="spin-icon" size={32} />
        </div>
        <h3>Loading Official NaCCA Curriculum...</h3>
        <p>Fetching the available classes and subjects</p>
        {selectedLevel && selectedSubject ? (
          <p className="text-muted mt-3">
            Holds: <strong>{selectedLevel}</strong> / <strong>{selectedSubject}</strong>
          </p>
        ) : null}
      </div>
    );
  }

  if (loadingTree) {
    return (
      <div className="curriculum-card loading-state" role="status" aria-live="polite">
        <div className="spinner-orbit">
          <RefreshCw className="spin-icon" size={32} />
        </div>
        <h3>Loading Official NaCCA Curriculum...</h3>
        <p>Fetching Ghana Education Service {selectedLevel} {selectedSubject} taxonomy</p>
      </div>
    );
  }

  // Tree failed with class+subject selected: fall through to the final render so
  // the dropdowns (lines 283-327) and inline error panel (lines 329-343) both
  // stay visible — the user's class/subject choices are never cleared on failure.
  if (treeError && selectedLevel && selectedSubject) {
    /* fall through — render dropdowns + inline error panel together */
  }

  if (treeError && !selectedLevel) {
    return (
      <div className="curriculum-card error-state" role="alert">
        <AlertCircle className="text-danger" size={40} />
        <h3>Failed to Load Subject Catalogue</h3>
        <p>{treeError}</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-retry">
          <RefreshCw size={16} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  // Badge falls back to the explicit selection (tree echoes the same pair).
  const badgeLabel = treeData?.level && treeData?.subject
    ? `${treeData.level} ${treeData.subject}`
    : (selectedLevel && selectedSubject ? `${selectedLevel} ${selectedSubject}` : 'No class selected');

  // The strand cascade only renders once a full pair is chosen.
  const hasPair = Boolean(selectedLevel && selectedSubject);

  return (
    <div className="curriculum-selector-container">
      {/* Top Header Banner */}
      <div className="selector-header">
        <div className="header-badges">
          <span className="selector-badge selector-badge--gold">
            {treeData?.curriculum_framework || 'NaCCA 2019 Framework'}
          </span>
          <span className="selector-badge selector-badge--primary">
            {badgeLabel}
          </span>
          <span className="selector-badge selector-badge--outline">
            {treeData?.meta?.indicators_count ?? '—'} Total Indicators
          </span>
        </div>
        <h2 className="selector-title">
          <BookOpen className="title-icon" size={24} />
          Select Official Learning Indicator
        </h2>
        <p className="selector-subtitle">
          First choose the class, then the subject, then a specific strand, standard, and indicator from the official GES syllabus.
        </p>
      </div>

      {/* Class first, then subject — subject options are seeded pairs for the class.
          Reuses .selector-grid so the pair collapses to one column on mobile
          exactly like the strand cascade below. */}
      <div className="selector-grid">
        <div className="selector-field">
          <label className="selector-label" htmlFor="curriculum-level">
            <Layers size={16} /> 1. Class
          </label>
          <div className="select-wrapper">
            <select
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
            <ChevronDown className="select-arrow" size={16} />
          </div>
        </div>
        <div className="selector-field">
          <label className="selector-label" htmlFor="curriculum-subject">
            <BookOpen size={16} /> 2. Subject
          </label>
          <div className="select-wrapper">
            <select
              id="curriculum-subject"
              className="custom-select"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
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
            <ChevronDown className="select-arrow" size={16} />
          </div>
        </div>
      </div>

      {/* Status message: shows above the form when tree failed to load; dropdowns below remain on screen so user choices persist */}
      {treeError && selectedLevel && selectedSubject && (
        <div className="curriculum-card error-state mb-4" role="alert" aria-live="polite">
          <AlertCircle className="text-danger" size={40} />
          <h3>Failed to Load Curriculum Tree</h3>
          <p className="text-muted mb-2">
            Showing error for: <strong>{selectedLevel}</strong> / <strong>{selectedSubject}</strong>
          </p>
          <p>{treeError}</p>
          <button type="button" onClick={() => loadTree(selectedSubject, selectedLevel)} className="btn-retry">
            <RefreshCw size={16} />
            <span>Try Again</span>
          </button>
        </div>
      )}

      {!hasPair ? (
        <div className="curriculum-card loading-state" role="status" aria-live="polite">
          <p>Choose a class and subject above to browse the syllabus strands.</p>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="selector-form">
        {/* Document Type
            The generator defaults to the formal GES 3-phase lesson plan. That
            artifact is teacher-facing and its Phases 1-3 are the steps used to
            teach the lesson — which is exactly what comes back if a teacher asks
            for "notes for the learners" without switching this. Selecting
            Learner Notes asks the engine for learner-facing study notes instead. */}
        <div className="doc-type-switch" role="radiogroup" aria-label="Document type">
          <button
            type="button"
            role="radio"
            aria-checked={docType === 'lesson_plan'}
            className={`doc-type-option${docType === 'lesson_plan' ? ' is-active' : ''}`}
            onClick={() => setDocType('lesson_plan')}
          >
            <FileText size={16} />
            <span className="doc-type-option-label">GES Lesson Plan</span>
            <span className="doc-type-option-hint">Full 3-phase lesson plan for the teacher</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={docType === 'learner_notes'}
            className={`doc-type-option${docType === 'learner_notes' ? ' is-active' : ''}`}
            onClick={() => setDocType('learner_notes')}
          >
            <BookOpen size={16} />
            <span className="doc-type-option-label">Learner Notes</span>
            <span className="doc-type-option-hint">Study notes for learners' exercise books</span>
          </button>
        </div>

        <div className="selector-grid">
          {/* 3. Strand Dropdown */}
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-strand">
              <Layers size={16} className="text-accent" />
              1. Curriculum Strand
            </label>
            <div className="select-wrapper">
              <select 
                id="planner-strand"
                value={selectedStrandCode}
                onChange={handleStrandChange}
                className="custom-select"
                required
              >
                <option value="">-- Choose Strand --</option>
                {treeData?.strands?.map(strand => (
                  <option key={strand.code} value={strand.code}>
                    {strand.code} - {strand.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="select-arrow" size={16} />
            </div>
          </div>

          {/* 4. Sub-Strand Dropdown */}
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-sub-strand">
              <Target size={16} className="text-accent" />
              4. Sub-Strand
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
                  {selectedStrandCode ? '-- Choose Sub-Strand --' : 'Select a Strand first'}
                </option>
                {currentStrand?.sub_strands?.map(sub => (
                  <option key={sub.code} value={sub.code}>
                    {sub.code} - {sub.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="select-arrow" size={16} />
            </div>
          </div>

          {/* 3. Content Standard Dropdown */}
          <div className="selector-field selector-field--full">
            <label className="selector-label" htmlFor="planner-content-standard">
              <Award size={16} className="text-accent" />
              5. Content Standard
            </label>
            <div className="select-wrapper">
              <select 
                id="planner-content-standard"
                value={selectedContentStandardCode}
                onChange={handleContentStandardChange}
                disabled={!selectedSubStrandCode}
                className="custom-select"
                required
              >
                <option value="">
                  {selectedSubStrandCode ? '-- Choose Content Standard --' : 'Select a Sub-strand first'}
                </option>
                {currentSubStrand?.content_standards?.map(cs => (
                  <option key={cs.code} value={cs.code}>
                    {cs.code} - {cs.description}
                  </option>
                ))}
              </select>
              <ChevronDown className="select-arrow" size={16} />
            </div>
          </div>

          {/* 4. Indicator Dropdown */}
          <div className="selector-field selector-field--full">
            <label className="selector-label highlighted-label" htmlFor="planner-indicator">
              <Sparkles size={16} className="text-gold" />
              6. Authoritative Learning Indicator
            </label>
            <div className="select-wrapper">
              <select 
                id="planner-indicator"
                value={selectedIndicatorCode}
                onChange={handleIndicatorChange}
                disabled={!selectedContentStandardCode}
                className="custom-select select-indicator"
                required
              >
                <option value="">
                  {selectedContentStandardCode ? '-- Select Specific Indicator --' : 'Select a Content Standard first'}
                </option>
                {currentContentStandard?.indicators?.map(ind => (
                  <option key={ind.code} value={ind.code}>
                    {ind.code} - {ind.description}
                  </option>
                ))}
              </select>
              <ChevronDown className="select-arrow" size={16} />
            </div>
          </div>
        </div>

        {/* Selected Indicator Inspection Preview */}
        {currentIndicator && (
          <div className="indicator-preview-box">
            <div className="indicator-preview-header">
              <span className="code-pill">{currentIndicator.code}</span>
              <h4 className="preview-desc">{currentIndicator.description}</h4>
            </div>

            <div className="preview-details-grid">
              {/* Core Competencies */}
              <div className="preview-section">
                <span className="preview-section-title">Core Competencies:</span>
                <div className="pill-cloud">
                  {currentIndicator.core_competencies?.map((comp, idx) => (
                    <span key={idx} className="competency-pill">{comp}</span>
                  ))}
                </div>
              </div>

              {/* Subject Specific Practices */}
              <div className="preview-section">
                <span className="preview-section-title">Subject Practices:</span>
                <div className="pill-cloud">
                  {currentIndicator.subject_specific_practices?.map((prac, idx) => (
                    <span key={idx} className="practice-pill">{prac}</span>
                  ))}
                </div>
              </div>

              {/* Official Exemplars */}
              <div className="preview-section preview-section--full">
                <span className="preview-section-title">Official Exemplars ({currentIndicator.exemplars?.length || 0}):</span>
                <ul className="exemplar-list">
                  {currentIndicator.exemplars?.slice(0, 3).map((ex, idx) => (
                    <li key={idx}><CheckCircle2 size={14} className="text-emerald" /> {ex}</li>
                  ))}
                  {currentIndicator.exemplars?.length > 3 && (
                    <li className="more-exemplars">+ {currentIndicator.exemplars.length - 3} more official classroom activities included in AI prompt</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Class Logistics & Settings */}
        <div className="lesson-logistics-bar">
          <div className="logistics-item">
            <label className="logistics-label" htmlFor="planner-week">
              <FileText size={14} /> Week #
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

          <div className="logistics-item">
            <label className="logistics-label" htmlFor="planner-duration">
              <Clock size={14} /> Duration (Mins)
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
          </div>

          <div className="logistics-item">
            <label className="logistics-label" htmlFor="planner-class-size">
              <Users size={14} /> Class Size
            </label>
            <input
              id="planner-class-size"
              type="number"
              min="5"
              max="100"
              value={classSize}
              onChange={(e) => setClassSize(e.target.value)}
              className="logistics-input"
            />
          </div>

          <div className="logistics-item flex-grow">
            <label className="logistics-label" htmlFor="planner-teacher-notes">
              <HelpCircle size={14} /> Teacher Custom Focus (Optional)
            </label>
            <input
              id="planner-teacher-notes"
              type="text"
              placeholder="e.g. Group work on outdoor observation, focus on slow learners"
              value={teacherNotes}
              onChange={(e) => setTeacherNotes(e.target.value)}
              className="logistics-input"
            />
          </div>
        </div>

        {/* Action Button */}
        <div className="action-row">
          <button
            type="submit"
            disabled={!selectedIndicatorCode || isGenerating}
            className="btn-generate"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="spin-icon" size={20} />
                <span>Synthesizing {docType === 'learner_notes' ? 'Learner Notes' : 'GES Lesson Note'}...</span>
              </>
            ) : (
              <>
                <Sparkles size={20} />
                <span>{docType === 'learner_notes' ? 'Generate Learner Notes' : 'Generate Official GES Lesson Note'}</span>
              </>
            )}
          </button>
        </div>
      </form>
      )}
    </div>
  );
}
