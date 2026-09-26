import React, { useState, useEffect, useCallback } from 'react';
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
  HelpCircle,
  Clock,
  Sparkles,
  BookOpen,
  Award,
  Layers,
  X,
  Eye,
  EyeOff
} from 'lucide-react';
import { richHtmlToPlainText } from './richText';
import './LessonPlanner.css';

/**
 * SmartboardPresenter: Interactive Classroom Presentation Deck
 * Designed for smartboards, projectors, and interactive flat panels during live lessons.
 * 
 * Auto-converts GES Lesson Plans & Learner Study Notes into a slide deck with:
 * - Large projector typography
 * - Interactive countdown timer for classroom activities
 * - Reveal-answer question cards for formative checks
 * - Dark, Light, and High-Contrast presentation themes
 * - Fullscreen & keyboard navigation (Arrow Keys, Space, Esc)
 */
export default function SmartboardPresenter({ planData, onClose }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [theme, setTheme] = useState('dark'); // 'dark' | 'light' | 'contrast'
  const [revealedAnswers, setRevealedAnswers] = useState({});

  // Countdown Timer State (e.g. 5 min warmup, 10 min exercise)
  const [timerSeconds, setTimerSeconds] = useState(300);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [initialTimerSetting, setInitialTimerSetting] = useState(300);

  // --- Timer logic ---
  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev - 1);
      }, 1000);
    } else if (timerSeconds === 0) {
      setIsTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timerSeconds]);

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

  // --- Fullscreen toggle ---
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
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

  // --- Helper to extract text safely ---
  const safeText = (val, fallback = '') => {
    if (!val) return fallback;
    if (typeof val === 'string') return richHtmlToPlainText(val) || fallback;
    if (Array.isArray(val)) return val.map((v) => safeText(v)).join(' ');
    return String(val);
  };

  // --- Extract data safely from planData ---
  const meta = planData?.curriculum_metadata || {};
  const overview = planData?.lesson_overview || {};
  const phases = planData?.phases || {};
  const starter = phases.phase_1_starter || {};
  const mainActs = Array.isArray(phases.phase_2_main_activities)
    ? phases.phase_2_main_activities
    : phases.phase_2_main_activities ? [phases.phase_2_main_activities] : [];
  const reflection = phases.phase_3_reflection || {};
  const studyNotes = planData?.study_notes || {};

  // Build Slides Array
  const slides = [];

  // Slide 1: Title & Overview
  slides.push({
    id: 'overview',
    type: 'title',
    tag: 'LESSON OVERVIEW',
    title: meta.indicator_code
      ? `${meta.indicator_code}: ${meta.indicator_description || overview.topic || 'Classroom Lesson'}`
      : overview.topic || 'Classroom Lesson Presentation',
    subtitle: `${meta.subject || overview.subject || 'Subject'} • ${meta.level || overview.level || 'Basic School'} • ${meta.strand_name || 'Strand'}`,
    content: (
      <div className="sb-overview-grid">
        <div className="sb-info-card">
          <span className="sb-card-label"><BookOpen size={16} /> Sub-Strand</span>
          <p className="sb-card-val">{meta.sub_strand_name || overview.sub_strand || 'General Topic'}</p>
        </div>
        <div className="sb-info-card">
          <span className="sb-card-label"><Award size={16} /> Core Competencies</span>
          <div className="sb-badge-list">
            {(meta.core_competencies || ['Critical Thinking', 'Problem Solving', 'Collaboration']).map((c, i) => (
              <span key={i} className="sb-badge">{safeText(c)}</span>
            ))}
          </div>
        </div>
        <div className="sb-info-card">
          <span className="sb-card-label"><Clock size={16} /> Key Objectives</span>
          <p className="sb-card-val">{safeText(overview.key_learnings_or_objectives || overview.lesson_objective, 'Master key indicators for this sub-strand.')}</p>
        </div>
      </div>
    )
  });

  // Slide 2: Phase 1 Starter / Warmup
  if (starter.activity || starter.starter_activity) {
    slides.push({
      id: 'starter',
      type: 'activity',
      tag: 'PHASE 1: WARMUP & STARTER',
      badge: `${starter.duration || 10} Mins`,
      title: 'Warmup & Prior Knowledge Check',
      content: (
        <div className="sb-activity-box">
          <div className="sb-hero-callout">
            <h3>Warmup Activity</h3>
            <p className="sb-text-lg">{safeText(starter.activity || starter.starter_activity)}</p>
          </div>
          {starter.key_question && (
            <div className="sb-question-card">
              <span className="sb-q-label">Starter Reflection Question:</span>
              <p className="sb-q-text">"{safeText(starter.key_question)}"</p>
            </div>
          )}
        </div>
      )
    });
  }

  // Slide 3: Key Definitions & Study Notes
  if (studyNotes.key_words || studyNotes.definitions || phases.detailed_student_notes) {
    const keyWords = studyNotes.key_words || [];
    slides.push({
      id: 'vocabulary',
      type: 'vocabulary',
      tag: 'CORE CONCEPTS & VOCABULARY',
      title: 'Key Terms & Definitions',
      content: (
        <div className="sb-vocab-grid">
          {keyWords.length > 0 ? (
            keyWords.map((kw, i) => (
              <div key={i} className="sb-vocab-card">
                <h4 className="sb-vocab-term">{typeof kw === 'object' ? kw.term : kw}</h4>
                <p className="sb-vocab-def">{typeof kw === 'object' ? safeText(kw.definition) : 'Essential vocabulary for this lesson.'}</p>
              </div>
            ))
          ) : (
            <div className="sb-vocab-card sb-vocab-card--full">
              <h4 className="sb-vocab-term">Learner Study Notes</h4>
              <p className="sb-vocab-def">{safeText(studyNotes.rule_or_concept || phases.detailed_student_notes, 'Review core principles with the class.')}</p>
            </div>
          )}
        </div>
      )
    });
  }

  // Slide 4+: Main Teaching Activities (Phase 2)
  if (mainActs.length > 0) {
    mainActs.forEach((act, idx) => {
      slides.push({
        id: `main_act_${idx}`,
        type: 'teaching',
        tag: `PHASE 2: MAIN ACTIVITY (${idx + 1} of ${mainActs.length})`,
        badge: `${act.duration || 15} Mins`,
        title: act.title || act.step_name || `Main Concept ${idx + 1}`,
        content: (
          <div className="sb-teaching-container">
            <div className="sb-activity-step">
              <h4>Teacher Guidance & Classroom Activity</h4>
              <p className="sb-text-lg">{safeText(act.teacher_activity || act.description || act)}</p>
            </div>
            {act.learner_activity && (
              <div className="sb-learner-step">
                <h4>Learner Task</h4>
                <p className="sb-text-md">{safeText(act.learner_activity)}</p>
              </div>
            )}
            {act.assessment_check && (
              <div className="sb-check-step">
                <CheckCircle size={18} />
                <span>Formative Check: {safeText(act.assessment_check)}</span>
              </div>
            )}
          </div>
        )
      });
    });
  }

  // Slide: Formative Assessment / Exit Ticket Questions
  const questions = overview.formative_assessment_questions || studyNotes.self_test_questions || reflection.questions || [];
  if (Array.isArray(questions) && questions.length > 0) {
    slides.push({
      id: 'assessment',
      type: 'assessment',
      tag: 'PHASE 3: REFLECTION & ASSESSMENT',
      title: 'Formative Check & Exit Ticket Questions',
      content: (
        <div className="sb-questions-list">
          {questions.map((q, qIdx) => {
            const isObj = typeof q === 'object' && q !== null;
            const qText = isObj ? q.question : safeText(q);
            const aText = isObj ? q.answer : null;
            const isRevealed = !!revealedAnswers[qIdx];

            return (
              <div key={qIdx} className="sb-interactive-q-card">
                <div className="sb-q-header">
                  <span className="sb-q-num">Question {qIdx + 1}</span>
                  <p className="sb-q-prompt">{safeText(qText)}</p>
                </div>
                {aText && (
                  <div className="sb-q-answer-area">
                    <button
                      type="button"
                      className="sb-reveal-btn"
                      onClick={() => setRevealedAnswers((prev) => ({ ...prev, [qIdx]: !prev[qIdx] }))}
                    >
                      {isRevealed ? <EyeOff size={16} /> : <Eye size={16} />}
                      {isRevealed ? 'Hide Answer Key' : 'Reveal Answer Key'}
                    </button>
                    {isRevealed && (
                      <div className="sb-answer-box">
                        <strong>Model Answer:</strong> {safeText(aText)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )
    });
  }

  // Slide Final: Summary & Conclusion
  slides.push({
    id: 'summary',
    type: 'summary',
    tag: 'LESSON CONCLUSION',
    title: 'Summary & Exercise Book Assignment',
    content: (
      <div className="sb-summary-container">
        <div className="sb-summary-card">
          <h3>Key Lesson Takeaways</h3>
          <p className="sb-text-lg">{safeText(reflection.reflection_or_summary || studyNotes.summary, 'Ensure all learners copy key concepts into their exercise books before end of session.')}</p>
        </div>
        {overview.homework_or_project && (
          <div className="sb-homework-card">
            <h3>Homework / Independent Task</h3>
            <p className="sb-text-md">{safeText(overview.homework_or_project)}</p>
          </div>
        )}
      </div>
    )
  });

  // --- Navigation Controls ---
  const currentSlideData = slides[currentSlide] || slides[0];

  const handleNextSlide = useCallback(() => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide((prev) => prev + 1);
    }
  }, [currentSlide, slides.length]);

  const handlePrevSlide = useCallback(() => {
    if (currentSlide > 0) {
      setCurrentSlide((prev) => prev - 1);
    }
  }, [currentSlide]);

  // Keyboard navigation listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'Space') {
        e.preventDefault();
        handleNextSlide();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevSlide();
      } else if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else if (onClose) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleNextSlide, handlePrevSlide, isFullscreen, onClose]);

  return (
    <div className={`sb-presenter-overlay theme-${theme} ${isFullscreen ? 'is-fullscreen' : ''}`}>
      {/* Top Smartboard Bar */}
      <div className="sb-top-bar no-print">
        <div className="sb-bar-left">
          <span className="sb-brand-badge">
            <Tv size={16} /> Smartboard Classroom Deck
          </span>
          <span className="sb-meta-tag">{currentSlideData.tag}</span>
        </div>

        {/* Center Timer Controls */}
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
              {isTimerRunning ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              className="sb-timer-btn"
              onClick={resetTimer}
              title="Reset Timer"
            >
              <RotateCcw size={14} />
            </button>
            <div className="sb-quick-timer-presets">
              <button type="button" onClick={() => handleStartTimer(3)}>3m</button>
              <button type="button" onClick={() => handleStartTimer(5)}>5m</button>
              <button type="button" onClick={() => handleStartTimer(10)}>10m</button>
            </div>
          </div>
        </div>

        {/* Right Action Controls */}
        <div className="sb-bar-right">
          {/* Theme switcher */}
          <div className="sb-theme-group">
            <button
              type="button"
              className={`sb-icon-btn ${theme === 'dark' ? 'is-active' : ''}`}
              onClick={() => setTheme('dark')}
              title="Dark Projector Mode"
            >
              <Moon size={16} />
            </button>
            <button
              type="button"
              className={`sb-icon-btn ${theme === 'light' ? 'is-active' : ''}`}
              onClick={() => setTheme('light')}
              title="Light Board Mode"
            >
              <Sun size={16} />
            </button>
          </div>

          <button
            type="button"
            className="sb-icon-btn"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>

          <button
            type="button"
            className="sb-icon-btn sb-icon-btn--danger"
            onClick={onClose}
            title="Exit Presentation"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Main Slide Canvas Stage */}
      <div className="sb-slide-stage">
        <div className="sb-slide-card">
          <div className="sb-slide-header">
            <div className="sb-header-meta">
              <span className="sb-slide-type-tag">{currentSlideData.tag}</span>
              {currentSlideData.badge && (
                <span className="sb-duration-badge">{currentSlideData.badge}</span>
              )}
            </div>
            <h1 className="sb-slide-title">{currentSlideData.title}</h1>
            {currentSlideData.subtitle && (
              <p className="sb-slide-subtitle">{currentSlideData.subtitle}</p>
            )}
          </div>

          <div className="sb-slide-body">
            {currentSlideData.content}
          </div>
        </div>
      </div>

      {/* Bottom Floating Navigation Dock */}
      <div className="sb-bottom-dock no-print">
        <button
          type="button"
          className="sb-nav-btn"
          onClick={handlePrevSlide}
          disabled={currentSlide === 0}
        >
          <ChevronLeft size={20} />
          <span>Previous Slide</span>
        </button>

        <div className="sb-slide-tracker">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              className={`sb-dot ${idx === currentSlide ? 'is-active' : ''}`}
              onClick={() => setCurrentSlide(idx)}
              title={`Jump to ${s.title}`}
            />
          ))}
          <span className="sb-counter-text">
            Slide {currentSlide + 1} of {slides.length}
          </span>
        </div>

        <button
          type="button"
          className="sb-nav-btn sb-nav-btn--primary"
          onClick={handleNextSlide}
          disabled={currentSlide === slides.length - 1}
        >
          <span>Next Slide</span>
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );
}
