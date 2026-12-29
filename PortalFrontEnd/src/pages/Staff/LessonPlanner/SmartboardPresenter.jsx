import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  RotateCcw,
  Sun,
  Moon,
  Tv,
  CheckCircle,
  Clock,
  BookOpen,
  Award,
  Layers,
  X,
  Eye,
  EyeOff,
  Volume2,
  VolumeX,
  Plus,
  Sparkles,
  Edit3,
  HelpCircle,
  Grid,
  Save,
  Check,
  Trash2
} from 'lucide-react';
import RichText from './RichText.jsx';
import { useThemeStore } from '../../../store/themeStore';
import { richHtmlToPlainText, normaliseNoteShape } from './richText';
import { formatSheetDate, normaliseKeyWords, toList } from './planViewUtils';
import './SmartboardPresenter.css';

/**
 * Synthesizes a pleasant 2-tone chime using Web Audio API (zero external audio files).
 */
function playClassroomChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Tone 1: D5 (587.33 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.5);

    // Tone 2: A5 (880.00 Hz)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.16);
    gain2.gain.setValueAtTime(0.3, now + 0.16);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.16);
    osc2.stop(now + 0.85);
  } catch (err) {
    // Non-blocking fallback if browser policy restricts audio
  }
}

/**
 * SmartboardPresenter: Interactive Classroom Presentation Deck with Live In-Deck Editing
 * 
 * Auto-converts GES Lesson Plans & Learner Study Notes into a presentation with:
 * - Live in-deck editing of Topic, Sub-Strand, Core Competencies, Expected Outcomes, Notes & Activities
 * - Strip raw HTML markup so <p>Materials</p> prints cleanly as "Materials"
 * - Full-bleed 16:9 presentation canvas with fluid distance-calibrated typography
 * - Multi-lesson coverage switcher (present any lesson of the week)
 * - In-Class practice drills slide (phases.class_exercises)
 * - Slide Sorter Drawer for quick 1-tap phase jumping
 * - Countdown Timer with audio chime, +1m/-1m nudges, and 1-tap activity launch
 * - Classroom Blank Screen mode (Blackout 'B' / Whiteout 'W')
 * - Full touch swipe gestures for smartboards & iPads
 * - Live two-way synchronization to working draft via `editor` prop
 */
export default function SmartboardPresenter({ planData, editor, onClose }) {
  const globalTheme = useThemeStore((s) => s.theme);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [theme, setTheme] = useState(() => (globalTheme === 'light' ? 'light' : 'dark')); // 'dark' | 'light' | 'contrast'
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [showSorter, setShowSorter] = useState(false);
  const [blankMode, setBlankMode] = useState(null); // null | 'black' | 'white'

  // Live Deck Editing State
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState(null);
  const [newCompetencyInput, setNewCompetencyInput] = useState('');

  // Multi-Lesson Coverage Support (Lesson 1, Lesson 2, Lesson 3 of the week)
  const exemplarLessons = Array.isArray(planData?.exemplar_lessons) ? planData.exemplar_lessons : [];
  const teachingDays = Array.isArray(planData?.teaching_days) ? planData.teaching_days : [];
  const weeklyPlanMode = planData?.weekly_plan === true;
  const sessionCount = Number(
    editor?.value?.(
      'lesson_overview.session_count',
      String(planData?.lesson_overview?.session_count || teachingDays.length),
    ),
  );
  const visibleTeachingDays = teachingDays.slice(
    0,
    Number.isFinite(sessionCount) ? Math.max(1, Math.min(teachingDays.length, sessionCount)) : teachingDays.length,
  );
  const teachingDaysMode = teachingDays.length > 0;
  const lessonCollection = teachingDaysMode ? 'teaching_days' : 'exemplar_lessons';
  const activeLessons = teachingDaysMode ? visibleTeachingDays : exemplarLessons;
  const hasMultipleLessons = activeLessons.length > 1 || exemplarLessons.length > 1;
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);

  // Countdown Timer State
  const [timerSeconds, setTimerSeconds] = useState(300);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [initialTimerSetting, setInitialTimerSetting] = useState(300);
  const [isMuted, setIsMuted] = useState(false);

  // Touch Swipe Tracking
  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);

  // --- Countdown Timer Effect with Audio Chime ---
  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => {
          if (prev <= 1) {
            if (!isMuted) {
              playClassroomChime();
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerSeconds === 0) {
      setIsTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timerSeconds, isMuted]);

  const handleStartTimer = (mins = 5) => {
    const totalSecs = mins * 60;
    setInitialTimerSetting(totalSecs);
    setTimerSeconds(totalSecs);
    setIsTimerRunning(true);
  };

  const toggleTimer = () => setIsTimerRunning(!isTimerRunning);
  const resetTimer = () => {
    setIsTimerRunning(false);
    setTimerSeconds(initialTimerSetting);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Lock document body scroll while presenter is open to prevent page bleed-through
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // --- Fullscreen toggle ---
  const toggleFullscreen = () => {
    const target = document.querySelector('.sb-presenter-overlay') || document.documentElement;
    if (!document.fullscreenElement) {
      target.requestFullscreen().catch((err) => {
        console.error('Failed to enter fullscreen:', err);
      });
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFSChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFSChange);
    return () => document.removeEventListener('fullscreenchange', handleFSChange);
  }, []);

  // --- Safe Text Helper (Strips raw HTML tags like <p>Materials</p>) ---
  const safeText = (val, fallback = '') => {
    if (!val) return fallback;
    if (typeof val === 'string') {
      const cleaned = richHtmlToPlainText(val);
      return cleaned || val.replace(/<[^>]*>/g, '').trim() || fallback;
    }
    if (Array.isArray(val)) return val.map((v) => safeText(v)).join(' ');
    return String(val);
  };

  // --- Helper to read/write fields dynamically with draft fallback ---
  const getVal = (path, fallback = '') => {
    if (editor && typeof editor.value === 'function') {
      return editor.value(path, fallback);
    }
    return fallback;
  };

  const getList = (path, fallback = []) => {
    if (editor && typeof editor.list === 'function') {
      return editor.list(path, fallback);
    }
    return fallback;
  };

  const setFieldVal = (path, value) => {
    if (editor && typeof editor.setValue === 'function') {
      editor.setValue(path, value);
    }
  };

  const setFieldList = (path, list) => {
    if (editor && typeof editor.setList === 'function') {
      editor.setList(path, list);
    }
  };

  // --- Save Handler ---
  const handleSaveAll = async () => {
    if (!editor || typeof editor.save !== 'function') return;
    setIsSaving(true);
    try {
      const ok = await editor.save();
      if (ok) {
        setSaveNotice('Changes saved to lesson note!');
        setTimeout(() => setSaveNotice(null), 3000);
      }
    } catch (err) {
      setSaveNotice('Failed to save changes.');
      setTimeout(() => setSaveNotice(null), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  // --- Extract data safely from planData & active lesson ---
  const meta = planData?.curriculum_metadata || {};
  const overview = planData?.lesson_overview || {};

  const activeLesson = teachingDaysMode
    ? activeLessons[activeLessonIndex]
    : hasMultipleLessons
      ? activeLessons[activeLessonIndex]
      : null;
  const lessonPathPrefix = hasMultipleLessons
    ? `${lessonCollection}[${activeLessonIndex}].phases`
    : teachingDaysMode
      ? 'teaching_days[0].phases'
      : 'phases';

  const phases = (
    teachingDaysMode || hasMultipleLessons
      ? activeLesson?.phases
      : planData?.phases
  ) || {};
  const starter = phases.phase_1_starter || {};
  const mainActs = Array.isArray(phases.phase_2_main_activities)
    ? phases.phase_2_main_activities
    : phases.phase_2_main_activities ? [phases.phase_2_main_activities] : [];
  const reflection = phases.phase_3_reflection || {};
  const studyNotes = planData?.study_notes || {};
  const classExercises = phases.class_exercises || planData?.class_exercises || [];

  // Live Values with Draft Bindings
  const isLearnerNotes = !phases?.phase_1_starter && !phases?.phase_2_main_activities && (!!studyNotes?.sections?.length || !!studyNotes?.introduction || planData?.doc_type === 'learner_notes');
  const starterDuration = parseInt(getVal(`${lessonPathPrefix}.phase_1_starter.duration`, starter.duration || 5), 10) || 5;
  const starterTeacherAct = getVal(`${lessonPathPrefix}.phase_1_starter.teacher_activities`, starter.teacher_activities || starter.activity || starter.starter_activity || '');
  const starterLearnerAct = getVal(`${lessonPathPrefix}.phase_1_starter.learner_activities`, starter.learner_activities || starter.key_question || '');

  // Live Topic & Sub-strand (Ensure raw <p> tags never render literally!)
  const topicPath = teachingDaysMode
    ? `${lessonCollection}[${activeLessonIndex}].focus`
    : hasMultipleLessons
      ? `${lessonCollection}[${activeLessonIndex}].title`
      : studyNotes?.topic
        ? 'study_notes.topic'
        : 'lesson_overview.topic';
  const rawTopicVal = getVal(
    topicPath,
    activeLesson?.focus || activeLesson?.title || studyNotes?.topic || overview.topic || meta.sub_strand_name || 'Classroom Lesson',
  );
  const displayTopic = safeText(rawTopicVal, 'Classroom Lesson');

  const subStrandPath = isLearnerNotes && studyNotes?.topic ? 'study_notes.topic' : 'lesson_overview.sub_strand';
  const subStrandVal = safeText(getVal(subStrandPath, overview.sub_strand || studyNotes?.topic || meta.sub_strand_name || 'General Topic'));

  // Live Core Competencies
  const rawCompetencies = getList('lesson_overview.core_competencies', overview.core_competencies || meta.core_competencies || ['Critical Thinking and Problem Solving (CP)', 'Communication and Collaboration (CC)']);
  const competenciesList = rawCompetencies.map((c) => safeText(c)).filter(Boolean);

  // Live Expected Outcomes (Performance Indicators)
  const outcomePath = teachingDaysMode
    ? `teaching_days[${activeLessonIndex}].performance_indicators`
    : 'lesson_overview.performance_indicators';
  const rawOutcomes = getList(
    outcomePath,
    teachingDaysMode
      ? activeLesson?.performance_indicators || []
      : Array.isArray(overview.performance_indicators) && overview.performance_indicators.length
        ? overview.performance_indicators
        : overview.lesson_objective || overview.key_learnings_or_objectives
          ? [overview.lesson_objective || overview.key_learnings_or_objectives]
          : meta.indicator_description
            ? [meta.indicator_description]
            : ['Master key performance indicators for this curriculum topic.']
  );
  const outcomesList = rawOutcomes.map((o) => safeText(o)).filter(Boolean);

  // Handlers for Overview Slide editing
  const handleRemoveCompetency = (indexToRemove) => {
    const updated = competenciesList.filter((_, idx) => idx !== indexToRemove);
    setFieldList('lesson_overview.core_competencies', updated);
  };

  const handleAddCompetency = () => {
    if (!newCompetencyInput.trim()) return;
    const updated = [...competenciesList, newCompetencyInput.trim()];
    setFieldList('lesson_overview.core_competencies', updated);
    setNewCompetencyInput('');
  };

  const handleUpdateOutcome = (idx, newText) => {
    const updated = [...outcomesList];
    updated[idx] = newText;
    setFieldList(outcomePath, updated);
  };

  const handleRemoveOutcome = (indexToRemove) => {
    const updated = outcomesList.filter((_, idx) => idx !== indexToRemove);
    setFieldList(outcomePath, updated);
  };

  const handleAddOutcome = () => {
    const updated = [...outcomesList, 'By the end of this lesson, learners will be able to...'];
    setFieldList(outcomePath, updated);
  };

  // --- Build Slides Array ---
  const slides = [];

  const lessonLabel = teachingDaysMode
    ? `${weeklyPlanMode ? 'Lesson' : 'Day'} ${activeLessonIndex + 1} of ${activeLessons.length}`
    : hasMultipleLessons
      ? `Lesson ${activeLessonIndex + 1} of ${activeLessons.length}`
    : overview.lesson_label || (overview.total_lessons > 1 ? `Lesson ${overview.lesson_number} of ${overview.total_lessons}` : '');

  // Slide 1: Overview & Learning Targets (Fully Editable)
  slides.push({
    id: 'overview',
    type: 'overview',
    tag: isLearnerNotes
      ? 'LEARNER STUDY NOTES • OVERVIEW'
      : lessonLabel
        ? `${teachingDaysMode ? (weeklyPlanMode ? 'LESSON' : 'SESSION') : 'LESSON'} TARGETS • ${lessonLabel.toUpperCase()}`
        : 'LESSON OVERVIEW & TARGETS',
    title: displayTopic,
    subtitle: `${meta.subject || overview.subject || 'Subject'} • ${meta.level || overview.level || 'Basic School'} • ${meta.strand_name || 'Strand'}`,
    editableTitle: isEditing ? (
      <input
        type="text"
        className="sb-edit-input sb-edit-title-input"
        value={displayTopic}
        onChange={(e) => setFieldVal(topicPath, e.target.value)}
        placeholder="Lesson Topic..."
      />
    ) : null,
    content: (
      <div className="sb-overview-grid">
        {/* HERO LEFT CARD: EXPECTED OUTCOMES & SUB-STRAND */}
        <div className="sb-info-card sb-info-card--hero">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <span className="sb-card-label" style={{ margin: 0 }}>
              <Clock size={16} /> Expected Outcomes
            </span>
            <span className="sb-meta-tag">
              <BookOpen size={13} /> {subStrandVal}
            </span>
          </div>

          <div className="sb-card-val">
            {isEditing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--sb-text-faint)', textTransform: 'uppercase' }}>Sub-Strand:</label>
                  <input
                    type="text"
                    className="sb-edit-input"
                    style={{ marginTop: '4px' }}
                    value={subStrandVal}
                    onChange={(e) => setFieldVal('lesson_overview.sub_strand', e.target.value)}
                    placeholder="Sub-strand name..."
                  />
                </div>
                {outcomesList.map((outcome, oIdx) => (
                  <div key={oIdx} className="sb-item-edit-row">
                    <textarea
                      className="sb-edit-textarea"
                      style={{ minHeight: '60px', fontSize: '0.95rem' }}
                      value={outcome}
                      onChange={(e) => handleUpdateOutcome(oIdx, e.target.value)}
                    />
                    <button
                      type="button"
                      className="sb-badge-remove-btn"
                      onClick={() => handleRemoveOutcome(oIdx)}
                      title="Delete outcome"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="sb-add-item-btn"
                  onClick={handleAddOutcome}
                >
                  <Plus size={14} /> Add Expected Outcome
                </button>
              </div>
            ) : (
              <ul className="sb-list-points" style={{ margin: 0, paddingLeft: '1.2em' }}>
                {outcomesList.map((pi, idx) => (
                  <li key={idx} style={{ marginBottom: '14px', fontSize: 'var(--sb-body-lg)', lineHeight: '1.55' }}>
                    {pi}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* RIGHT SIDE COLUMN: CORE COMPETENCIES & SYLLABUS ANCHOR */}
        <div className="sb-overview-side-col">
          <div className="sb-info-card" style={{ flex: 1 }}>
            <span className="sb-card-label"><Award size={16} /> Core Competencies</span>
            <div className="sb-badge-list" style={{ marginTop: '8px' }}>
              {competenciesList.map((c, i) => (
                <span key={i} className={`sb-badge ${isEditing ? 'sb-badge-editable' : ''}`}>
                  {c}
                  {isEditing && (
                    <button
                      type="button"
                      className="sb-badge-remove-btn"
                      onClick={() => handleRemoveCompetency(i)}
                      title="Remove competency"
                    >
                      <X size={12} />
                    </button>
                  )}
                </span>
              ))}
            </div>

            {isEditing && (
              <div style={{ marginTop: '12px', display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  className="sb-edit-input"
                  style={{ fontSize: '0.82rem', padding: '5px 8px' }}
                  value={newCompetencyInput}
                  onChange={(e) => setNewCompetencyInput(e.target.value)}
                  placeholder="+ Add competency..."
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCompetency();
                    }
                  }}
                />
                <button
                  type="button"
                  className="sb-add-item-btn"
                  onClick={handleAddCompetency}
                  style={{ margin: 0 }}
                >
                  Add
                </button>
              </div>
            )}
          </div>

          <div className="sb-info-card">
            <span className="sb-card-label"><Layers size={16} /> Syllabus Context</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.92rem', color: 'var(--sb-text-muted)' }}>
              <div><strong style={{ color: 'var(--sb-text-main)' }}>Subject:</strong> {meta.subject || overview.subject || 'Subject'}</div>
              <div><strong style={{ color: 'var(--sb-text-main)' }}>Level:</strong> {meta.level || overview.level || 'Basic School'}</div>
              <div><strong style={{ color: 'var(--sb-text-main)' }}>Strand:</strong> {meta.strand_name || 'Strand'}</div>
            </div>
          </div>
        </div>
      </div>
    )
  });

  // Slide 1b: Weekly Coverage Agenda (if multi-lesson)
  if (hasMultipleLessons) {
    slides.push({
      id: 'coverage_agenda',
      type: 'agenda',
      tag: `${teachingDaysMode ? (weeklyPlanMode ? 'WEEKLY LESSON PLAN' : 'TEACHING SESSION PLAN') : 'WEEKLY SYLLABUS ROADMAP'} • ${activeLessons.length} ${teachingDaysMode ? (weeklyPlanMode ? 'LESSONS' : 'DAYS') : 'LESSONS'}`,
      title: teachingDaysMode
        ? (weeklyPlanMode ? 'Weekly Lesson Sequence' : 'Proposed Teaching Sessions')
        : 'Weekly Lesson Plan Overview',
      subtitle: teachingDaysMode
        ? (weeklyPlanMode ? 'Select a lesson to present its teaching sequence' : 'Select a session to present its teaching sequence')
        : 'One lesson per official GES curriculum exemplar indicator',
      content: (
        <div className="sb-overview-grid">
          {activeLessons.map((entry, idx) => (
            <div
              key={idx}
              className={`sb-info-card ${idx === activeLessonIndex ? 'is-current-exemplar' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => {
                setActiveLessonIndex(idx);
                setCurrentSlide(0);
              }}
              title="Click to switch to this lesson"
            >
              <span className="sb-card-label">
                <Layers size={14} /> {teachingDaysMode ? (weeklyPlanMode ? 'Lesson' : 'Day') : 'Lesson'} {idx + 1} of {activeLessons.length} {idx === activeLessonIndex ? '(Active)' : ''}
              </span>
              <h4 style={{ margin: '6px 0 10px 0', fontSize: '1.15rem' }}>{entry.title || `Exemplar Lesson ${idx + 1}`}</h4>
              <p className="sb-card-val" style={{ fontSize: '0.95rem', opacity: 0.85 }}>
                {safeText(teachingDaysMode ? entry.focus : entry.exemplar || entry.phases?.phase_1_starter?.starter_activity || 'Official exemplar focus')}
              </p>
            </div>
          ))}
        </div>
      )
    });
  }

  if (isLearnerNotes) {
    // Slide 2: Introduction (if present)
    const introVal = getVal('study_notes.introduction', studyNotes.introduction || '');
    if (introVal || isEditing) {
      slides.push({
        id: 'study_introduction',
        type: 'intro',
        tag: 'LEARNER STUDY NOTES • INTRODUCTION',
        title: safeText(displayTopic),
        subtitle: 'Lesson Context & Real-World Connection',
        content: (
          <div className="sb-starter-container">
            <div className="sb-hero-callout" style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
              <h3><BookOpen size={20} /> Introduction & Lesson Context</h3>
              {isEditing ? (
                <textarea
                  className="sb-edit-textarea"
                  style={{ minHeight: '180px' }}
                  value={safeText(introVal)}
                  onChange={(e) => setFieldVal('study_notes.introduction', e.target.value)}
                  placeholder="Enter introduction text..."
                />
              ) : (
                <RichText value={introVal} paragraphClass="sb-text-lg" listClass="sb-list-points" />
              )}
            </div>
          </div>
        )
      });
    }

    // Slide 3+: Sections (Core Concept Slides)
    const rawSections = Array.isArray(studyNotes.sections) ? studyNotes.sections : [];
    rawSections.forEach((sec, idx) => {
      const heading = getVal(`study_notes.sections[${idx}].heading`, sec.heading || `Concept Part ${idx + 1}`);
      const rawPoints = getList(`study_notes.sections[${idx}].points`, sec.points || []);
      const points = rawPoints.map((p) => safeText(p)).filter(Boolean);

      slides.push({
        id: `study_section_${idx}`,
        type: 'notes',
        tag: `CONCEPT SECTION (${idx + 1} of ${rawSections.length})`,
        title: safeText(heading),
        subtitle: 'Read, discuss and copy key ideas into your exercise books',
        content: (
          <div className="sb-notes-container">
            <div className="sb-board-notepad">
              <div className="sb-notepad-header">
                <span className="sb-notepad-tag">
                  <Edit3 size={16} /> {safeText(heading)}
                </span>
                <span className="sb-notepad-instruction">
                  Copy into exercise books
                </span>
              </div>
              <div className="sb-notes-points-list">
                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {points.map((pt, pIdx) => (
                      <div key={pIdx} className="sb-item-edit-row">
                        <textarea
                          className="sb-edit-textarea"
                          style={{ minHeight: '65px' }}
                          value={safeText(pt)}
                          onChange={(e) => {
                            const next = [...points];
                            next[pIdx] = e.target.value;
                            setFieldList(`study_notes.sections[${idx}].points`, next);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  points.map((pt, pIdx) => (
                    <div key={pIdx} className="sb-note-item">
                      <span className="sb-note-step-badge">{pIdx + 1}</span>
                      <div className="sb-note-text">
                        <RichText value={pt} paragraphClass="sb-text-lg" listClass="sb-list-points" />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )
      });
    });

    // Slide 4: Key Words / Vocabulary
    const rawKeyWords = normaliseKeyWords(studyNotes.key_words);
    if (rawKeyWords.length > 0) {
      slides.push({
        id: 'study_key_words',
        type: 'vocabulary',
        tag: 'KEY VOCABULARY & DEFINITIONS',
        title: 'Essential Terms to Master',
        subtitle: 'Understand and use these curriculum terms correctly',
        content: (
          <div className="sb-overview-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            {rawKeyWords.map((kw, kwIdx) => {
              const term = getVal(`study_notes.key_words[${kwIdx}].term`, kw.term);
              const meaning = getVal(`study_notes.key_words[${kwIdx}].meaning`, kw.meaning);
              return (
                <div key={kwIdx} className="sb-info-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span className="sb-card-label" style={{ color: 'var(--sb-primary)' }}>
                    <Sparkles size={14} /> Term {kwIdx + 1}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--sb-text-main)' }}>{safeText(term)}</h3>
                  <p style={{ margin: 0, fontSize: '1rem', color: 'var(--sb-text-muted)', lineHeight: '1.5' }}>{safeText(meaning)}</p>
                </div>
              );
            })}
          </div>
        )
      });
    }

    // Slide 5: Practical Examples
    const rawExamples = getList('study_notes.examples', toList(studyNotes.examples));
    if (rawExamples.length > 0) {
      slides.push({
        id: 'study_examples',
        type: 'examples',
        tag: 'PRACTICAL EXAMPLES',
        title: 'Curriculum Examples & Applications',
        subtitle: 'How this concept applies in daily life and nature',
        content: (
          <div className="sb-starter-container">
            <div className="sb-hero-callout" style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
              <h3><Award size={18} /> Illustrated Examples</h3>
              <ul className="sb-list-points" style={{ paddingLeft: '1.4em', margin: '14px 0 0 0' }}>
                {rawExamples.map((ex, exIdx) => (
                  <li key={exIdx} style={{ fontSize: 'var(--sb-body-lg)', marginBottom: '14px', lineHeight: '1.55' }}>
                    {safeText(ex)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )
      });
    }

    // Slide 6: In-Class Activity with 1-Click Timer
    const actVal = getVal('study_notes.activity', studyNotes.activity || '');
    if (actVal || isEditing) {
      slides.push({
        id: 'study_activity',
        type: 'activity',
        tag: 'CLASSROOM ACTIVITY & PRACTICE',
        badge: '10 Mins',
        title: 'Active Learning Task',
        subtitle: 'Engage with peers to apply what you have learned',
        content: (
          <div className="sb-starter-container">
            <div className="sb-hero-callout" style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
              <h3><Sparkles size={18} /> Guided Practice Activity</h3>
              {isEditing ? (
                <textarea
                  className="sb-edit-textarea"
                  style={{ minHeight: '140px' }}
                  value={safeText(actVal)}
                  onChange={(e) => setFieldVal('study_notes.activity', e.target.value)}
                  placeholder="Enter learner activity instructions..."
                />
              ) : (
                <RichText value={actVal} paragraphClass="sb-text-lg" listClass="sb-list-points" />
              )}
              <div className="sb-timer-launcher-box" style={{ marginTop: '20px' }}>
                {isTimerRunning ? (
                  <div className="sb-live-card-timer">
                    <Clock size={16} />
                    <span>Activity Timer: {formatTime(timerSeconds)}</span>
                    <button type="button" className="sb-timer-btn sb-timer-btn--sm" onClick={toggleTimer} title="Pause">
                      <Pause size={13} />
                    </button>
                    <button type="button" className="sb-timer-btn sb-timer-btn--sm" onClick={resetTimer} title="Reset">
                      <RotateCcw size={13} />
                    </button>
                  </div>
                ) : (
                  <button type="button" className="sb-timer-launch-btn" onClick={() => handleStartTimer(10)}>
                    <Play size={16} /> Launch 10m Activity Timer
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      });
    }

    // Slide 7: Lesson Summary
    const summaryVal = getVal('study_notes.summary', studyNotes.summary || '');
    if (summaryVal || isEditing) {
      slides.push({
        id: 'study_summary',
        type: 'summary',
        tag: 'SUMMARY & KEY TAKEAWAYS',
        title: 'What We Learned Today',
        subtitle: 'Core principles to remember from this lesson',
        content: (
          <div className="sb-starter-container">
            <div className="sb-hero-callout" style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
              <h3><CheckCircle size={18} /> Lesson Summary</h3>
              {isEditing ? (
                <textarea
                  className="sb-edit-textarea"
                  style={{ minHeight: '140px' }}
                  value={safeText(summaryVal)}
                  onChange={(e) => setFieldVal('study_notes.summary', e.target.value)}
                  placeholder="Enter summary..."
                />
              ) : (
                <RichText value={summaryVal} paragraphClass="sb-text-lg" listClass="sb-list-points" />
              )}
            </div>
          </div>
        )
      });
    }

    // Slide 8: Review & Self-Check Questions
    const rawQuestions = getList('study_notes.review_questions', toList(studyNotes.review_questions));
    if (rawQuestions.length > 0 || isEditing) {
      slides.push({
        id: 'study_review_questions',
        type: 'review',
        tag: 'CHECK FOR UNDERSTANDING',
        title: 'Review & Self-Check Questions',
        subtitle: 'Test your understanding before the next lesson',
        content: (
          <div className="sb-starter-container">
            <div className="sb-hero-callout" style={{ width: '100%', maxWidth: '960px', margin: '0 auto' }}>
              <h3><HelpCircle size={18} /> Questions for Discussion & Exercise Books</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '14px' }}>
                {rawQuestions.map((q, qIdx) => (
                  <div key={qIdx} className="sb-note-item" style={{ background: 'var(--sb-surface-elevated)', borderRadius: '12px', padding: '12px 16px' }}>
                    <span className="sb-note-step-badge" style={{ background: 'var(--sb-primary)', color: 'var(--sb-primary-contrast)', fontWeight: 'bold' }}>
                      Q{qIdx + 1}
                    </span>
                    <div className="sb-note-text" style={{ fontSize: 'var(--sb-body-lg)' }}>
                      {safeText(q)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      });
    }
  } else {
    // Slide 2: Phase 1 Starter & Warmup (Editable)
    if (starterTeacherAct || starterLearnerAct || isEditing) {
    slides.push({
      id: 'starter',
      type: 'warmup',
      tag: 'PHASE 1: STARTER & WARMUP',
      badge: `${starterDuration} Mins`,
      title: 'Warmup & Prior Knowledge Check',
      subtitle: 'Engage prior learning and activate key concepts for today',
      content: (
        <div className="sb-starter-container">
          <div className="sb-hero-callout">
            <h3><Sparkles size={18} /> Warmup Activity & Hook</h3>
            {isEditing ? (
              <textarea
                className="sb-edit-textarea"
                style={{ minHeight: '140px' }}
                value={safeText(starterTeacherAct)}
                onChange={(e) => setFieldVal(`${lessonPathPrefix}.phase_1_starter.teacher_activities`, e.target.value)}
                placeholder="Describe teacher warmup instructions & hook question..."
              />
            ) : (
              <RichText value={starterTeacherAct} paragraphClass="sb-text-lg" listClass="sb-list-points" formatActionList />
            )}
            <div className="sb-timer-launcher-box">
              {isTimerRunning ? (
                <div className="sb-live-card-timer">
                  <Clock size={16} />
                  <span>Warmup Timer: {formatTime(timerSeconds)}</span>
                  <button
                    type="button"
                    className="sb-timer-btn sb-timer-btn--sm"
                    onClick={toggleTimer}
                    title="Pause Timer"
                  >
                    <Pause size={13} />
                  </button>
                  <button
                    type="button"
                    className="sb-timer-btn sb-timer-btn--sm"
                    onClick={resetTimer}
                    title="Reset Timer"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="sb-timer-launch-btn"
                  onClick={() => handleStartTimer(starterDuration)}
                >
                  <Play size={16} /> Launch {starterDuration}m Warmup Timer
                </button>
              )}
            </div>
          </div>

          <div className="sb-learner-card">
            <h3><HelpCircle size={18} /> Learner Task & Discussion</h3>
            {isEditing ? (
              <textarea
                className="sb-edit-textarea"
                style={{ minHeight: '140px' }}
                value={safeText(starterLearnerAct)}
                onChange={(e) => setFieldVal(`${lessonPathPrefix}.phase_1_starter.learner_activities`, e.target.value)}
                placeholder="Describe what learners will do during warmup..."
              />
            ) : (
              <RichText value={starterLearnerAct} paragraphClass="sb-text-lg" listClass="sb-list-points" formatActionList />
            )}
          </div>
        </div>
      )
    });
  }

  // Slide 3+: Board Notes (Detailed Learner Notes for Exercise Books) (Editable)
  const noteData = editor && typeof editor.note === 'function'
    ? editor.note(`${lessonPathPrefix}.detailed_student_notes`)
    : normaliseNoteShape(phases.detailed_student_notes || studyNotes);

  if (noteData && noteData.sections && noteData.sections.length > 0) {
    noteData.sections.forEach((sec, idx) => {
      const sectionPoints = sec.points || [];

      const handleUpdateNotePoint = (pIdx, text) => {
        const nextSections = [...noteData.sections];
        const nextPoints = [...nextSections[idx].points];
        nextPoints[pIdx] = text;
        nextSections[idx] = { ...nextSections[idx], points: nextPoints };
        if (editor && typeof editor.setNote === 'function') {
          editor.setNote(`${lessonPathPrefix}.detailed_student_notes`, { ...noteData, sections: nextSections });
        }
      };

      const handleRemoveNotePoint = (pIdx) => {
        const nextSections = [...noteData.sections];
        const nextPoints = nextSections[idx].points.filter((_, i) => i !== pIdx);
        nextSections[idx] = { ...nextSections[idx], points: nextPoints };
        if (editor && typeof editor.setNote === 'function') {
          editor.setNote(`${lessonPathPrefix}.detailed_student_notes`, { ...noteData, sections: nextSections });
        }
      };

      const handleAddNotePoint = () => {
        const nextSections = [...noteData.sections];
        const nextPoints = [...(nextSections[idx].points || []), 'New key note point for learners to copy...'];
        nextSections[idx] = { ...nextSections[idx], points: nextPoints };
        if (editor && typeof editor.setNote === 'function') {
          editor.setNote(`${lessonPathPrefix}.detailed_student_notes`, { ...noteData, sections: nextSections });
        }
      };

      slides.push({
        id: `board_note_${idx}`,
        type: 'notes',
        tag: `BOARD NOTES (${idx + 1} of ${noteData.sections.length})`,
        title: safeText(sec.heading || `Key Notes: Part ${idx + 1}`),
        subtitle: 'Learners: Copy structured notes neatly into your exercise books',
        content: (
          <div className="sb-notes-container">
            <div className="sb-board-notepad">
              <div className="sb-notepad-header">
                <span className="sb-notepad-tag">
                  <Edit3 size={16} /> Board Notes: {safeText(sec.heading || 'Summary')}
                </span>
                <span className="sb-notepad-instruction">
                  Write down in exercise books
                </span>
              </div>
              <div className="sb-notes-points-list">
                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {sectionPoints.map((pt, pIdx) => (
                      <div key={pIdx} className="sb-item-edit-row">
                        <textarea
                          className="sb-edit-textarea"
                          style={{ minHeight: '65px' }}
                          value={safeText(pt)}
                          onChange={(e) => handleUpdateNotePoint(pIdx, e.target.value)}
                        />
                        <button
                          type="button"
                          className="sb-badge-remove-btn"
                          onClick={() => handleRemoveNotePoint(pIdx)}
                          title="Delete note point"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="sb-add-item-btn"
                      onClick={handleAddNotePoint}
                    >
                      <Plus size={14} /> Add Board Note Point
                    </button>
                  </div>
                ) : (
                  sectionPoints.map((pt, pIdx) => {
                    const headingText = String(sec.heading || '').toLowerCase();
                    const isSequential = /step|procedure|process|rule|method|guide|stage|phase/i.test(headingText) || sectionPoints.length > 3;
                    return (
                      <div key={pIdx} className="sb-note-item">
                        {isSequential ? (
                          <span className="sb-note-step-badge">{pIdx + 1}</span>
                        ) : (
                          <span className="sb-note-bullet" />
                        )}
                        <div className="sb-note-text">
                          <RichText value={pt} paragraphClass="sb-text-lg" listClass="sb-list-points" />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )
      });
    });
  }

  // Slide 4+: Main Teaching Activities (Phase 2) (Editable)
  if (mainActs.length > 0) {
    mainActs.forEach((act, idx) => {
      const actTitle = getVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].title`, act.title || act.step_name || `Main Activity ${idx + 1}`);
      const teacherAct = getVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].teacher_activities`, act.teacher_activities || act.teacher_activity || act.description || '');
      const learnerAct = getVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].learner_activities`, act.learner_activities || act.learner_activity || '');
      const duration = getVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].duration`, act.duration || 15);

      slides.push({
        id: `main_act_${idx}`,
        type: 'teaching',
        tag: `PHASE 2: INSTRUCTION & PRACTICE (${idx + 1} of ${mainActs.length})`,
        badge: `${duration} Mins`,
        title: safeText(actTitle),
        subtitle: 'Guided Instruction & Collaborative Learner Task',
        content: (
          <div className="sb-teaching-container">
            <div className="sb-step-card sb-step-card--teacher">
              <div className="sb-step-card-header">
                <Award size={18} /> Teacher Guidance & Modeling
              </div>
              <div className="sb-step-card-content">
                {isEditing ? (
                  <textarea
                    className="sb-edit-textarea"
                    style={{ minHeight: '140px' }}
                    value={safeText(teacherAct)}
                    onChange={(e) => setFieldVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].teacher_activities`, e.target.value)}
                  />
                ) : (
                  <RichText value={teacherAct} paragraphClass="sb-text-md" listClass="sb-list-points" formatActionList />
                )}
              </div>
            </div>

            <div className="sb-step-card sb-step-card--learner">
              <div className="sb-step-card-header">
                <Layers size={18} /> Learner Task & Group Practice
              </div>
              <div className="sb-step-card-content">
                {isEditing ? (
                  <textarea
                    className="sb-edit-textarea"
                    style={{ minHeight: '140px' }}
                    value={safeText(learnerAct)}
                    onChange={(e) => setFieldVal(`${lessonPathPrefix}.phase_2_main_activities[${idx}].learner_activities`, e.target.value)}
                  />
                ) : (
                  <RichText value={learnerAct} paragraphClass="sb-text-md" listClass="sb-list-points" formatActionList />
                )}
              </div>
              {act.assessment_check && (
                <div className="sb-check-step-pill">
                  <CheckCircle size={16} />
                  <span>Check: {safeText(act.assessment_check)}</span>
                </div>
              )}
            </div>
          </div>
        )
      });
    });
  }

  // Slide 5: In-Class Exercises (if available) (Editable)
  const rawClassExercises = getList(`${lessonPathPrefix}.class_exercises`, classExercises);
  if (Array.isArray(rawClassExercises) && rawClassExercises.length > 0) {
    const handleUpdateExercise = (exIdx, text) => {
      const updated = [...rawClassExercises];
      updated[exIdx] = text;
      setFieldList(`${lessonPathPrefix}.class_exercises`, updated);
    };

    const handleRemoveExercise = (exIdx) => {
      const updated = rawClassExercises.filter((_, i) => i !== exIdx);
      setFieldList(`${lessonPathPrefix}.class_exercises`, updated);
    };

    const handleAddExercise = () => {
      const updated = [...rawClassExercises, 'Exercise question for students to solve in class...'];
      setFieldList(`${lessonPathPrefix}.class_exercises`, updated);
    };

    slides.push({
      id: 'class_exercises',
      type: 'exercises',
      tag: 'IN-CLASS EXERCISE DRILLS',
      title: 'Class Exercises & Practice Problems',
      subtitle: 'Complete these questions independently or in pairs now',
      content: (
        <div className="sb-exercises-grid">
          {rawClassExercises.map((ex, exIdx) => (
            <div key={exIdx} className="sb-exercise-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="sb-exercise-num">Exercise {exIdx + 1}</span>
                {isEditing && (
                  <button
                    type="button"
                    className="sb-badge-remove-btn"
                    onClick={() => handleRemoveExercise(exIdx)}
                    title="Delete exercise"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
              <div className="sb-exercise-text">
                {isEditing ? (
                  <textarea
                    className="sb-edit-textarea"
                    style={{ minHeight: '80px', marginTop: '6px' }}
                    value={safeText(ex)}
                    onChange={(e) => handleUpdateExercise(exIdx, e.target.value)}
                  />
                ) : (
                  <RichText value={ex} paragraphClass="sb-text-lg" listClass="sb-list-points" />
                )}
              </div>
            </div>
          ))}
          {isEditing && (
            <button
              type="button"
              className="sb-add-item-btn"
              onClick={handleAddExercise}
              style={{ gridColumn: '1 / -1', padding: '12px', justifyContent: 'center' }}
            >
              <Plus size={16} /> Add Class Exercise
            </button>
          )}
        </div>
      )
    });
  }

  // Slide 6: Formative Assessment Questions (Editable)
  const rawQuestions = reflection.formative_assessment_questions || overview.formative_assessment_questions || studyNotes.self_test_questions || reflection.questions || [];
  const questions = getList(`${lessonPathPrefix}.phase_3_reflection.formative_assessment_questions`, rawQuestions);

  if (Array.isArray(questions) && questions.length > 0) {
    const allRevealed = questions.every((_, qIdx) => !!revealedAnswers[qIdx]);

    const toggleAllAnswers = () => {
      const nextState = {};
      questions.forEach((_, qIdx) => {
        nextState[qIdx] = !allRevealed;
      });
      setRevealedAnswers(nextState);
    };

    slides.push({
      id: 'assessment',
      type: 'assessment',
      tag: 'PHASE 3: REFLECTION & ASSESSMENT',
      title: 'Formative Assessment Questions',
      subtitle: 'Check for understanding before the session concludes',
      content: (
        <div className="sb-assessment-container">
          <div className="sb-assessment-toolbar">
            <button
              type="button"
              className="sb-bulk-reveal-btn"
              onClick={toggleAllAnswers}
            >
              {allRevealed ? <EyeOff size={15} /> : <Eye size={15} />}
              {allRevealed ? 'Hide All Answer Keys' : 'Reveal All Answer Keys'}
            </button>
          </div>
          <div className="sb-questions-list">
            {questions.map((q, qIdx) => {
              const isObj = typeof q === 'object' && q !== null;
              const qText = isObj ? q.question : q;
              const aText = isObj ? q.answer : null;
              const isRevealed = !!revealedAnswers[qIdx];

              return (
                <div key={qIdx} className="sb-interactive-q-card">
                  <div className="sb-q-header">
                    <span className="sb-q-badge">Q{qIdx + 1}</span>
                    <div className="sb-q-prompt">
                      {isEditing ? (
                        <textarea
                          className="sb-edit-textarea"
                          style={{ minHeight: '60px' }}
                          value={safeText(qText)}
                          onChange={(e) => {
                            const updated = [...questions];
                            if (isObj) {
                              updated[qIdx] = { ...q, question: e.target.value };
                            } else {
                              updated[qIdx] = e.target.value;
                            }
                            setFieldList(`${lessonPathPrefix}.phase_3_reflection.formative_assessment_questions`, updated);
                          }}
                        />
                      ) : (
                        <RichText value={qText} paragraphClass="sb-text-lg" listClass="sb-list-points" />
                      )}
                    </div>
                  </div>
                  {aText && (
                    <div className="sb-q-answer-area">
                      <button
                        type="button"
                        className="sb-reveal-btn"
                        onClick={() => setRevealedAnswers((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))}
                      >
                        {isRevealed ? <EyeOff size={15} /> : <Eye size={15} />}
                        {isRevealed ? 'Hide Model Answer' : 'Reveal Model Answer'}
                      </button>
                      {(isRevealed || isEditing) && (
                        <div className="sb-answer-box">
                          <strong>Model Answer / Solution:</strong>
                          {isEditing ? (
                            <textarea
                              className="sb-edit-textarea"
                              style={{ minHeight: '60px', marginTop: '6px' }}
                              value={safeText(aText)}
                              onChange={(e) => {
                                const updated = [...questions];
                                if (isObj) {
                                  updated[qIdx] = { ...q, answer: e.target.value };
                                }
                                setFieldList(`${lessonPathPrefix}.phase_3_reflection.formative_assessment_questions`, updated);
                              }}
                            />
                          ) : (
                            <RichText value={aText} paragraphClass="sb-text-md" />
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )
    });
  }

  // Slide Final: Summary & Homework (Editable)
  const summaryVal = getVal(`${lessonPathPrefix}.phase_3_reflection.reflection_or_summary`, reflection.reflection_or_summary || reflection.summary_plenary || studyNotes.summary || 'Copy key takeaways into your exercise books.');
  const homeworkVal = getVal(`${lessonPathPrefix}.phase_3_reflection.homework_or_project`, reflection.homework_or_project || overview.homework_or_project || '');

  slides.push({
    id: 'summary',
    type: 'summary',
    tag: 'LESSON CONCLUSION',
    title: 'Summary & Take-Home Assignment',
    subtitle: 'Consolidate learnings and note independent study tasks',
    content: (
      <div className="sb-summary-container">
        <div className="sb-summary-card">
          <h3><CheckCircle size={18} /> Key Lesson Takeaways</h3>
          <div className="sb-summary-content">
            {isEditing ? (
              <textarea
                className="sb-edit-textarea"
                style={{ minHeight: '140px' }}
                value={safeText(summaryVal)}
                onChange={(e) => {
                  setFieldVal(`${lessonPathPrefix}.phase_3_reflection.reflection_or_summary`, e.target.value);
                  setFieldVal(`${lessonPathPrefix}.phase_3_reflection.summary_plenary`, e.target.value);
                }}
              />
            ) : (
              <RichText value={summaryVal} paragraphClass="sb-text-lg" listClass="sb-list-points" />
            )}
          </div>
        </div>
        {(homeworkVal || isEditing) && (
          <div className="sb-homework-card">
            <h3><BookOpen size={18} /> Homework / Independent Task</h3>
            <div className="sb-summary-content">
              {isEditing ? (
                <textarea
                  className="sb-edit-textarea"
                  style={{ minHeight: '140px' }}
                  value={safeText(homeworkVal)}
                  onChange={(e) => setFieldVal(`${lessonPathPrefix}.phase_3_reflection.homework_or_project`, e.target.value)}
                  placeholder="Enter homework or project task..."
                />
              ) : (
                <RichText value={homeworkVal} paragraphClass="sb-text-lg" listClass="sb-list-points" />
              )}
            </div>
          </div>
        )}
      </div>
    )
  });
  }

  // Clamp currentSlide safely
  const safeSlideIndex = Math.min(Math.max(0, currentSlide), slides.length - 1);
  const currentSlideData = slides[safeSlideIndex] || slides[0];

  // --- Slide Navigation Handlers ---
  const handleNextSlide = useCallback(() => {
    if (safeSlideIndex < slides.length - 1) {
      setCurrentSlide((prev) => prev + 1);
    }
  }, [safeSlideIndex, slides.length]);

  const handlePrevSlide = useCallback(() => {
    if (safeSlideIndex > 0) {
      setCurrentSlide((prev) => prev - 1);
    }
  }, [safeSlideIndex]);

  const handleJumpToSlide = (idx) => {
    setCurrentSlide(idx);
    setShowSorter(false);
  };

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Don't capture when typing in an input/textarea
      if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;

      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        handleNextSlide();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrevSlide();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setBlankMode((prev) => (prev === 'black' ? null : 'black'));
      } else if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setBlankMode((prev) => (prev === 'white' ? null : 'white'));
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setIsEditing((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (blankMode) {
          setBlankMode(null);
        } else if (showSorter) {
          setShowSorter(false);
        } else if (isEditing) {
          setIsEditing(false);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNextSlide, handlePrevSlide, isFullscreen, onClose, blankMode, showSorter, isEditing]);

  // --- Touch Swipe Handlers for Smartboards/Tablets ---
  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;

    // Horizontal swipe threshold: 50px (and horizontal movement greater than vertical)
    if (Math.abs(deltaX) > 50 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      if (deltaX < 0) {
        handleNextSlide(); // Swiped left -> Next
      } else {
        handlePrevSlide(); // Swiped right -> Prev
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const overlay = (
    <div
      className={`sb-presenter-overlay theme-${theme} ${isFullscreen ? 'is-fullscreen' : ''}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Toast Save Notice */}
      {saveNotice && (
        <div className="sb-notice-toast">
          <Check size={18} /> {saveNotice}
        </div>
      )}

      {/* Blank Screen Attention Overlay (Blackout 'B' / Whiteout 'W') */}
      {blankMode && (
        <div
          className={`sb-blank-overlay is-${blankMode === 'black' ? 'blackout' : 'whiteout'}`}
          onClick={() => setBlankMode(null)}
          title="Click or press Esc/B/W to restore presentation"
        >
          <span className="sb-blank-hint">
            Screen Paused • Tap or Press {blankMode === 'black' ? 'B' : 'W'} to Resume
          </span>
        </div>
      )}

      {/* TOP BAR: Navigation & Classroom Tools */}
      <div className="sb-top-bar no-print">
        <div className="sb-bar-left">
          <span className="sb-brand-badge">
            <Tv size={18} /> <span className="sb-brand-title">Smartboard Deck</span>
          </span>

          {/* Lesson Switcher (Coverage Mode) */}
          {hasMultipleLessons && (
            <div className="sb-lesson-picker">
              {activeLessons.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`sb-lesson-tab ${idx === activeLessonIndex ? 'is-active' : ''}`}
                  onClick={() => {
                    setActiveLessonIndex(idx);
                    setCurrentSlide(0);
                  }}
                  title={`Present ${teachingDaysMode ? (weeklyPlanMode ? 'Lesson' : 'Day') : 'Lesson'} ${idx + 1}`}
                >
                  {teachingDaysMode ? (weeklyPlanMode ? 'Lesson' : 'Day') : 'Lesson'} {idx + 1}
                </button>
              ))}
            </div>
          )}

          {isEditing && (
            <span className="sb-edit-badge">
              <Edit3 size={13} /> Edit Mode
            </span>
          )}

          {meta.indicator_code && (
            <span className="sb-indicator-code-pill" title={meta.indicator_description || 'Curriculum Indicator'}>
              {meta.indicator_code}
            </span>
          )}
        </div>

        {/* Center: Countdown Timer Widget */}
        <div className="sb-bar-center">
          <div className="sb-timer-widget">
            <Clock size={16} />
            <span className={`sb-timer-display ${timerSeconds === 0 ? 'is-expired' : ''}`}>
              {formatTime(timerSeconds)}
            </span>

            <button
              type="button"
              className="sb-timer-btn"
              onClick={toggleTimer}
              title={isTimerRunning ? 'Pause Timer' : 'Start Timer'}
            >
              {isTimerRunning ? <Pause size={15} /> : <Play size={15} />}
            </button>

            <button
              type="button"
              className="sb-timer-btn"
              onClick={resetTimer}
              title="Reset Timer"
            >
              <RotateCcw size={15} />
            </button>

            <div className="sb-quick-timer-presets">
              <button type="button" onClick={() => handleStartTimer(2)}>2m</button>
              <button type="button" onClick={() => handleStartTimer(3)}>3m</button>
              <button type="button" onClick={() => handleStartTimer(5)}>5m</button>
              <button type="button" onClick={() => handleStartTimer(10)}>10m</button>
            </div>

            <button
              type="button"
              className={`sb-timer-btn ${isMuted ? '' : 'is-active'}`}
              onClick={() => setIsMuted(!isMuted)}
              title={isMuted ? 'Unmute Finish Chime' : 'Mute Finish Chime'}
            >
              {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        </div>

        {/* Right: Controls & Utilities */}
        <div className="sb-bar-right">
          {/* Edit Mode & Save Buttons */}
          {isEditing && (
            <button
              type="button"
              className="sb-save-btn"
              onClick={handleSaveAll}
              disabled={isSaving}
              title="Save all changes to lesson note"
            >
              <Save size={15} />
              <span className="sb-btn-text">{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          )}

          <button
            type="button"
            className={`sb-icon-btn ${isEditing ? 'is-active' : ''}`}
            onClick={() => setIsEditing(!isEditing)}
            title={isEditing ? 'Exit Edit Mode (E)' : 'Edit Slide Content (E)'}
          >
            <Edit3 size={16} />
          </button>

          {/* Blackout Screen */}
          <button
            type="button"
            className={`sb-icon-btn ${blankMode === 'black' ? 'is-active' : ''}`}
            onClick={() => setBlankMode(blankMode === 'black' ? null : 'black')}
            title="Pause / Blackout Screen (B)"
          >
            <EyeOff size={16} />
          </button>

          {/* Theme switcher */}
          <div className="sb-theme-group">
            <button
              type="button"
              className={`sb-icon-btn ${theme === 'dark' ? 'is-active' : ''}`}
              onClick={() => setTheme('dark')}
              title="Dark Projector Mode"
            >
              <Moon size={15} />
            </button>
            <button
              type="button"
              className={`sb-icon-btn ${theme === 'light' ? 'is-active' : ''}`}
              onClick={() => setTheme('light')}
              title="Light Board Mode"
            >
              <Sun size={15} />
            </button>
          </div>

          {/* Fullscreen */}
          <button
            type="button"
            className="sb-icon-btn sb-fullscreen-btn"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>

          {/* Exit Presenter */}
          <button
            type="button"
            className="sb-icon-btn sb-icon-btn--danger"
            onClick={onClose}
            title="Exit Presentation (Esc)"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* MAIN SLIDE CANVAS STAGE (16:9 Dynamic Canvas) */}
      <div className="sb-slide-stage">
        <div className="sb-slide-canvas">
          <div className="sb-slide-header">
            <div className="sb-header-meta">
              <span className="sb-slide-type-tag">{currentSlideData.tag}</span>
              {currentSlideData.badge && (
                <span className="sb-duration-badge">
                  <Clock size={13} /> {currentSlideData.badge}
                </span>
              )}
            </div>

            {/* Slide Title (Renders clean text without raw <p> tags, or editable input) */}
            {currentSlideData.editableTitle ? (
              currentSlideData.editableTitle
            ) : (
              <h1 className="sb-slide-title">{safeText(currentSlideData.title)}</h1>
            )}

            {currentSlideData.subtitle && (
              <p className="sb-slide-subtitle">{currentSlideData.subtitle}</p>
            )}
          </div>

          <div className="sb-slide-body">
            {currentSlideData.content}
          </div>
        </div>
      </div>

      {/* SLIDE SORTER DRAWER / BOTTOM SHEET */}
      {showSorter && (
        <div className="sb-sorter-drawer">
          <div className="sb-sorter-header">
            <span className="sb-sorter-title">
              <Grid size={16} /> Slide Navigator & Phase Overview
            </span>
            <button
              type="button"
              className="sb-icon-btn"
              onClick={() => setShowSorter(false)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="sb-sorter-grid">
            {slides.map((s, idx) => (
              <div
                key={s.id}
                className={`sb-thumbnail-card ${idx === safeSlideIndex ? 'is-active' : ''}`}
                onClick={() => handleJumpToSlide(idx)}
              >
                <div className="sb-thumb-header">
                  <span className="sb-thumb-num">Slide {idx + 1}</span>
                  <span className="sb-thumb-type">{s.type}</span>
                </div>
                <span className="sb-thumb-title">{safeText(s.title)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BOTTOM FLOATING DOCK (Navigation & Slide Sorter) */}
      <div className="sb-bottom-dock no-print">
        <button
          type="button"
          className="sb-nav-btn"
          onClick={handlePrevSlide}
          disabled={safeSlideIndex === 0}
          title="Previous Slide (←)"
        >
          <ChevronLeft size={20} />
          <span className="sb-btn-text">Previous</span>
        </button>

        <div className="sb-slide-tracker-dock">
          <button
            type="button"
            className="sb-sorter-trigger-btn"
            onClick={() => setShowSorter(!showSorter)}
            title="Open Slide Sorter Grid"
          >
            <Grid size={16} />
            <span className="sb-btn-text">All Slides</span>
          </button>
          <span className="sb-counter-pill">
            {safeSlideIndex + 1} / {slides.length}
          </span>
        </div>

        <button
          type="button"
          className="sb-nav-btn sb-nav-btn--primary"
          onClick={handleNextSlide}
          disabled={safeSlideIndex === slides.length - 1}
          title="Next Slide (→ / Space)"
        >
          <span className="sb-btn-text">Next</span>
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(overlay, document.body)
    : overlay;
}
