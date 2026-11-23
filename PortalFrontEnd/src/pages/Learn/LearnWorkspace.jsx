import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useBeforeUnload, useBlocker, useLocation, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  FileText,
  History,
  Layers,
  Menu,
  Moon,
  Newspaper,
  NotebookPen,
  Printer,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { useSound } from '../../hooks/useSound';
import { getPublicSavedPlans, PUBLIC_LESSON_STORAGE_UPDATED } from '../../utils/publicLessonStorage';
import alluFamousPortrait from '../../assets/team/allu-famous.jpg';
import gideonAduFreduahPortrait from '../../assets/team/gideon-adu-freduah.jpeg';
import oforiRebeccaPortrait from '../../assets/team/ofori-rebecca.jpg';
import LessonPlanner from '../Staff/LessonPlanner/LessonPlanner';
import NotFound from '../Common/NotFound';
import PrivacyPolicy from '../Marketing/PrivacyPolicy';
import BlogList from './BlogList';
import BlogDetail from './BlogDetail';
import PublicQuestionGenerator from './PublicQuestionGenerator';
import { getLearnPageMetadata, LEARN_PATHS, LEARN_PRIMARY_NAV } from './learnRoutes';
import './LearnWorkspace.css';

const NAV_ICONS = {
  home: BookOpen,
  create: FileText,
  guide: BookOpenCheck,
  materials: History,
  blog: Newspaper,
  'ai-coach': Sparkles,
};

function useLocalPlans() {
  const [plans, setPlans] = useState(() => getPublicSavedPlans());

  useEffect(() => {
    const refresh = () => setPlans(getPublicSavedPlans());
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener(PUBLIC_LESSON_STORAGE_UPDATED, refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener(PUBLIC_LESSON_STORAGE_UPDATED, refresh);
    };
  }, []);

  return plans;
}

function Dashboard() {
  return <CreateChoices isHome />;
}

function CreateChoices({ isHome = false }) {
  const { playSelect, playNavigate } = useSound();
  const choices = [
    {
      id: 'lesson-plan',
      icon: CalendarDays,
      eyebrow: 'FOR YOUR TEACHING',
      title: 'Lesson plan',
      description: 'Plan what to teach, how to teach it, and what learners should achieve.',
      details: 'Create structured, NaCCA-aligned lesson plans with learning objectives, teaching activities, resources, and assessment.',
      action: 'Create a lesson plan',
      to: '/create?type=lesson_plan',
    },
    {
      id: 'learner-notes',
      icon: NotebookPen,
      eyebrow: 'FOR YOUR LEARNERS',
      title: 'Learner notes',
      description: 'Create clear, easy-to-understand notes for learners to read, understand, and revise.',
      details: 'Generate curriculum-based study notes from NaCCA indicators, with explanations and examples learners can follow.',
      action: 'Create study notes',
      to: '/create?type=learner_notes',
    },
  ];

  return (
    <section className={`learn-page learn-create-page${isHome ? ' learn-home-create-page' : ''}`} aria-labelledby="learn-create-title">
      <div className="learn-page-intro">
        <h1 id="learn-create-title">What NaCCA-aligned material would you like to create?</h1>
        <p>
          {isHome
            ? 'Create NaCCA-aligned lesson plans and learner notes for your class. Choose a starting point, then review and edit your draft before using it.'
            : 'Choose what you need. Whether you are preparing to teach or helping learners study, we will guide you through the process.'}
        </p>
      </div>
      <div className="learn-choice-grid learn-choice-grid--two">
        {choices.map(({ id, icon: Icon, eyebrow, title, description, details, action, to }) => (
          <Link
            className={`learn-choice-card learn-choice-card--${id}`}
            to={to}
            key={id}
            onClick={() => playSelect()}
          >
            <span className="learn-choice-card-heading">
              <span className="learn-choice-icon"><Icon size={28} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="learn-choice-eyebrow">{eyebrow}</span>
            </span>
            <strong className="learn-choice-title">{title}</strong>
            <span className="learn-choice-description">{description}</span>
            <span className="learn-choice-details">{details}</span>
            <span className="learn-choice-action">{action}<ArrowRight size={18} aria-hidden="true" /></span>
          </Link>
        ))}
      </div>
      {isHome && (
        <aside className="learn-home-context" aria-label="Curriculum alignment and review">
          <span className="learn-home-context-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
          <div className="learn-home-context-copy">
            <strong>Grounded in Ghana’s NaCCA curriculum. Reviewed by you.</strong>
            <p>Choose your class, subject, strand, and indicator. Check and edit every draft before classroom use.</p>
          </div>
          <nav className="learn-home-context-links" aria-label="Learn more">
            <Link to="/guide" onClick={() => playNavigate()}>How it works <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link to="/team" onClick={() => playNavigate()}>Meet the team <ArrowRight size={15} aria-hidden="true" /></Link>
          </nav>
        </aside>
      )}
    </section>
  );
}

function TeamPage() {
  const { playNavigate } = useSound();
  const teamMembers = [
    {
      name: 'Gideon Adu Freduah',
      initials: 'GF',
      photo: gideonAduFreduahPortrait,
      title: 'Founder & Lead Developer',
      imageAlt: 'Portrait of Gideon Adu Freduah',
      bio: 'Gideon is a software developer and licensed Mathematics and ICT teacher. He founded GenesisOs and leads its development, bringing together experience in technology and education to build practical digital tools for Ghanaian schools.',
      linkedin: 'https://gh.linkedin.com/in/gideon-adu-freduah-3321361a8',
    },
    {
      name: 'Allu Famous',
      initials: 'AF',
      photo: alluFamousPortrait,
      imageAlt: 'Portrait of Allu Famous',
      title: 'Licensed Pedagogical Facilitator, TTAG Volta Coordinator',
      bio: 'Allu is a licensed pedagogical facilitator in Mathematics, English, Science, and Computing, with more than 10 years of teaching experience. He currently serves as the TTAG Volta Coordinator.',
    },
    {
      name: 'Ofori Rebecca',
      initials: 'OR',
      photo: oforiRebeccaPortrait,
      imageAlt: 'Portrait of Ofori Rebecca',
      title: 'Licensed Pedagogical Facilitator',
      bio: 'Ofori Rebecca is a licensed pedagogical facilitator with more than 5 years of experience, bringing practical classroom knowledge and a strong grounding in pedagogy to the GenesisOs AI Coach team.',
    },
  ];

  return (
    <section className="learn-page learn-team-page" aria-labelledby="learn-team-page-title">
      <Link className="learn-team-back" to="/" onClick={() => playNavigate()}>
        ← Back to GenesisOs AI Coach
      </Link>
      <header className="learn-team-page-heading">
        <span className="learn-eyebrow">THE PEOPLE BEHIND THE AI COACH</span>
        <h1 id="learn-team-page-title">Meet the GenesisOs AI Coach team</h1>
        <p>People building thoughtful, curriculum-grounded support for Ghanaian teachers and learners.</p>
      </header>
      <div className="learn-team-profile-grid">
        {teamMembers.map(({ name, initials, photo, title, imageAlt, bio, linkedin }) => (
          <article className={`learn-team-profile${bio ? ' learn-team-profile--featured' : ''}`} key={name}>
            <div className="learn-team-portrait">
              {photo ? <img src={photo} alt={imageAlt} loading="lazy" /> : <span role="img" aria-label={imageAlt}>{initials}</span>}
            </div>
            <div className="learn-team-profile-copy">
              <h2>{name}</h2>
              {title && <p className="learn-team-profile-title">{title}</p>}
              {bio ? (
                <p className="learn-team-profile-bio">{bio}</p>
              ) : (
                <p className="learn-team-profile-pending">More about {name.split(' ')[0]} will be added soon.</p>
              )}
              {linkedin && (
                <a className="learn-team-profile-social" href={linkedin} target="_blank" rel="noreferrer" aria-label={`${name} on LinkedIn (opens in a new tab)`}>
                  <span className="learn-linkedin-mark" aria-hidden="true">in</span> LinkedIn
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function GettingStartedPage() {
  const { playClick, playNavigate } = useSound();
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  const steps = [
    {
      id: 'material',
      number: '01',
      mobileLabel: 'Format',
      badge: 'Step 1 · Format Selection',
      title: 'Choose your material',
      detail: 'Start a lesson plan for one lesson or a full week, or prepare learner study notes aligned with the national syllabus.',
      tags: ['Weekly Lesson Plan', 'Single Period', 'Learner Study Notes'],
      icon: Layers,
    },
    {
      id: 'curriculum',
      number: '02',
      mobileLabel: 'Curriculum',
      badge: 'Step 2 · Curriculum Alignment',
      title: 'Select your class and curriculum',
      detail: 'Choose your basic school grade (KG through JHS 3), subject, strand, and exact NaCCA indicator or topic you are teaching.',
      tags: ['Basic 1 to JHS 3', 'NaCCA Strands', 'Direct Code Match'],
      icon: Sliders,
    },
    {
      id: 'review',
      number: '03',
      mobileLabel: 'Review',
      badge: 'Step 3 · Review & Export',
      title: 'Review and make it yours',
      detail: 'Check wording, teacher-learner activities, timing, and resources. Tweak the draft in-browser, then print or download Word/PDF.',
      tags: ['Live In-Browser Edit', 'Print Format', 'DOCX & PDF Export'],
      icon: FileCheck,
    },
  ];

  const currentStep = steps[activeStepIndex];

  const handleStepSelect = (idx) => {
    if (idx !== activeStepIndex) {
      playClick();
      setActiveStepIndex(idx);
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = (index + 1) % steps.length;
      handleStepSelect(nextIdx);
      document.getElementById(`tab-${steps[nextIdx].id}`)?.focus();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = (index - 1 + steps.length) % steps.length;
      handleStepSelect(prevIdx);
      document.getElementById(`tab-${steps[prevIdx].id}`)?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      handleStepSelect(0);
      document.getElementById(`tab-${steps[0].id}`)?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      handleStepSelect(steps.length - 1);
      document.getElementById(`tab-${steps[steps.length - 1].id}`)?.focus();
    }
  };

  const handleNextStep = () => {
    if (activeStepIndex < steps.length - 1) {
      playClick();
      setActiveStepIndex(activeStepIndex + 1);
    }
  };

  const handlePrevStep = () => {
    if (activeStepIndex > 0) {
      playClick();
      setActiveStepIndex(activeStepIndex - 1);
    }
  };

  return (
    <section className="learn-page learn-guide-page" aria-labelledby="learn-guide-title">
      <div className="learn-page-intro">
        <span className="learn-eyebrow">HOW GENESISOS AI COACH WORKS</span>
        <h1 id="learn-guide-title">Three steps from curriculum to classroom</h1>
        <p>You stay in control. Start with your curriculum selection, then check and adjust the material for your learners.</p>
      </div>

      <div className="learn-guide-showcase">
        {/* Left Column: Connected Vertical Timeline */}
        <div className="learn-timeline-column">
          <div className="learn-timeline-header">
            <span className="learn-timeline-caption">WORKFLOW ROADMAP</span>
            <span className="learn-timeline-hint">Click or use ↑↓ keys to inspect</span>
          </div>

          <div className="learn-timeline-list" role="tablist" aria-label="Workflow steps">
            {steps.map(({ id, number, mobileLabel, badge, title, detail, tags, icon: StepIcon }, index) => {
              const isActive = index === activeStepIndex;
              const isPassed = index < activeStepIndex;
              return (
                <button
                  type="button"
                  key={id}
                  role="tab"
                  id={`tab-${id}`}
                  tabIndex={isActive ? 0 : -1}
                  aria-selected={isActive}
                  aria-controls={`panel-${id}`}
                  aria-label={`${badge}: ${title}`}
                  className={`learn-timeline-item ${isActive ? 'is-active' : ''} ${isPassed ? 'is-passed' : ''}`}
                  onClick={() => handleStepSelect(index)}
                  onKeyDown={(e) => handleKeyDown(e, index)}
                >
                  <div className="learn-timeline-rail">
                    <span className="learn-timeline-node">
                      <span className="learn-timeline-node-num">{number}</span>
                      <StepIcon size={14} className="learn-timeline-node-icon" aria-hidden="true" />
                    </span>
                    {index < steps.length - 1 && <span className="learn-timeline-line" aria-hidden="true" />}
                  </div>

                  <div className="learn-timeline-content">
                    <div className="learn-timeline-meta">
                      <span className="learn-timeline-badge">{badge}</span>
                      {isActive && <span className="learn-timeline-pill-active">Active</span>}
                    </div>
                    <h2 className="learn-timeline-title">{title}</h2>
                    <span className="learn-timeline-mobile-label" aria-hidden="true">{mobileLabel}</span>
                    <p className="learn-timeline-detail">{detail}</p>
                    <div className="learn-timeline-tags" aria-hidden="true">
                      {tags.map((tag) => (
                        <span key={tag} className="learn-timeline-tag">{tag}</span>
                      ))}
                    </div>
                  </div>

                  <span className="learn-timeline-arrow" aria-hidden="true">
                    <ChevronRight size={18} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Interactive Split Showcase */}
        <div className="learn-preview-column">
          <div className="learn-preview-card" role="tabpanel" id={`panel-${currentStep.id}`} aria-labelledby={`tab-${currentStep.id}`}>
            {/* Topbar / Window header */}
            <div className="learn-preview-topbar">
              <div className="learn-preview-status">
                <span className="learn-preview-dot-wrap" aria-hidden="true">
                  <span className="learn-preview-dot" />
                  <span className="learn-preview-dot-ping" />
                </span>
                <span className="learn-preview-status-text">Interactive Step Simulation</span>
              </div>
              <div className="learn-preview-step-badge">
                Step {currentStep.number} of 03
              </div>
            </div>

            {/* Dynamic Stage */}
            <div className="learn-preview-stage" key={currentStep.id}>
              {activeStepIndex === 0 && (
                <div className="learn-sim-material">
                  <div className="learn-sim-header">
                    <span className="learn-sim-eyebrow">STEP 01 IN ACTION</span>
                    <h3 className="learn-sim-title">Choose your document format</h3>
                    <p className="learn-sim-desc">
                      Select whether you need a full lesson plan structure for your teaching or pupil notes for classroom study.
                    </p>
                  </div>

                  <div className="learn-sim-options">
                    <Link
                      to="/create?type=lesson_plan"
                      onClick={() => playNavigate()}
                      className="learn-sim-option-card is-primary"
                    >
                      <div className="learn-sim-option-icon">
                        <CalendarDays size={20} aria-hidden="true" />
                      </div>
                      <div className="learn-sim-option-info">
                        <div className="learn-sim-option-top">
                          <strong>Lesson Plan</strong>
                          <span className="learn-sim-chip">Recommended</span>
                        </div>
                        <p>One lesson or a full week with Starter, Main, and Reflection phases.</p>
                      </div>
                      <ArrowRight size={16} className="learn-sim-option-arrow" aria-hidden="true" />
                    </Link>

                    <Link
                      to="/create?type=learner_notes"
                      onClick={() => playNavigate()}
                      className="learn-sim-option-card"
                    >
                      <div className="learn-sim-option-icon is-notes">
                        <NotebookPen size={20} aria-hidden="true" />
                      </div>
                      <div className="learn-sim-option-info">
                        <div className="learn-sim-option-top">
                          <strong>Learner Notes</strong>
                          <span className="learn-sim-chip is-soft">Study Resource</span>
                        </div>
                        <p>Concise explanations, key definitions, examples, and classroom exercises.</p>
                      </div>
                      <ArrowRight size={16} className="learn-sim-option-arrow" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              )}

              {activeStepIndex === 1 && (
                <div className="learn-sim-curriculum">
                  <div className="learn-sim-header">
                    <span className="learn-sim-eyebrow">STEP 02 IN ACTION</span>
                    <h3 className="learn-sim-title">NaCCA curriculum & indicator alignment</h3>
                    <p className="learn-sim-desc">
                      Ground every lesson in the official Ghanaian syllabus with exact indicator mapping.
                    </p>
                  </div>

                  <div className="learn-sim-selectors">
                    <div className="learn-sim-selector-row">
                      <div className="learn-sim-field">
                        <label>Class Level</label>
                        <div className="learn-sim-val">Basic 7 (JHS 1)</div>
                      </div>
                      <div className="learn-sim-field">
                        <label>Subject</label>
                        <div className="learn-sim-val">Computing / ICT</div>
                      </div>
                    </div>

                    <div className="learn-sim-field">
                      <label>Strand & Sub-strand</label>
                      <div className="learn-sim-val">Strand 1 · Intro to Computing › Sub-strand 1 · Components</div>
                    </div>

                    <div className="learn-sim-indicator-box">
                      <div className="learn-sim-indicator-badge">
                        <span className="learn-sim-code">B7.1.1.1.1</span>
                        <span className="learn-sim-verified"><Check size={12} aria-hidden="true" /> Official NaCCA Code</span>
                      </div>
                      <p className="learn-sim-indicator-text">
                        Examine parts of the computer system unit (CPU, RAM, Motherboard, Power Supply) and explain their primary functions in data processing.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activeStepIndex === 2 && (
                <div className="learn-sim-review">
                  <div className="learn-sim-header">
                    <span className="learn-sim-eyebrow">STEP 03 IN ACTION</span>
                    <h3 className="learn-sim-title">Review, personalize & export</h3>
                    <p className="learn-sim-desc">
                      Examine the draft, customize learning activities, then print or download.
                    </p>
                  </div>

                  <div className="learn-sim-sheet">
                    <div className="learn-sim-sheet-header">
                      <div>
                        <strong>Weekly Lesson Plan · Computing</strong>
                        <div className="learn-sim-sheet-meta">Basic 7 · Term 1 (Week 4) · 60 mins</div>
                      </div>
                      <span className="learn-sim-sheet-status">Ready to Edit</span>
                    </div>

                    <div className="learn-sim-phases">
                      <div className="learn-sim-phase">
                        <span className="learn-sim-phase-tag">Phase 1 · Starter (10 min)</span>
                        <p>Show physical system unit casing; ask learners to name internal parts they recognize.</p>
                      </div>
                      <div className="learn-sim-phase is-highlight">
                        <span className="learn-sim-phase-tag">Phase 2 · Main Activities (40 min)</span>
                        <p>Guide groups to compare CPU to human brain, RAM to short-term memory, with real-life analogies.</p>
                      </div>
                      <div className="learn-sim-phase">
                        <span className="learn-sim-phase-tag">Phase 3 · Reflection (10 min)</span>
                        <p>Learner pairs formulate exit questions and summarize key hardware functions.</p>
                      </div>
                    </div>

                    <div className="learn-sim-sheet-actions">
                      <button type="button" className="learn-sim-action-btn" onClick={() => playClick()}>
                        <Sparkles size={13} aria-hidden="true" /> Edit Content
                      </button>
                      <button type="button" className="learn-sim-action-btn" onClick={() => playClick()}>
                        <Printer size={13} aria-hidden="true" /> Print Sheet
                      </button>
                      <Link to="/create?type=lesson_plan" className="learn-sim-action-btn is-accent" onClick={() => playNavigate()}>
                        <FileCheck size={13} aria-hidden="true" /> DOCX / PDF
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer controls inside preview */}
            <div className="learn-preview-footer">
              <div className="learn-preview-nav">
                <button
                  type="button"
                  className="learn-preview-nav-btn"
                  disabled={activeStepIndex === 0}
                  onClick={handlePrevStep}
                  aria-label="Previous step"
                >
                  <ChevronLeft size={16} aria-hidden="true" /> Previous
                </button>
                <button
                  type="button"
                  className="learn-preview-nav-btn"
                  disabled={activeStepIndex === steps.length - 1}
                  onClick={handleNextStep}
                  aria-label="Next step"
                >
                  Next <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <Link
                to="/create"
                className="learn-preview-cta"
                onClick={() => playClick()}
              >
                Start this step <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="learn-guide-bottom-bar">
        <Link className="learn-primary-action learn-guide-cta" to="/create" onClick={() => playClick()}>
          Choose a material to create <ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="learn-secondary-action learn-guide-cta-secondary" to="/materials" onClick={() => playClick()}>
          Open saved materials
        </Link>
      </div>
    </section>
  );
}

function CreateMaterial({ onWorkflowStateChange }) {
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const initialDocType = ['lesson_plan', 'learner_notes', 'coverage_plan'].includes(requestedType)
    ? requestedType
    : null;

  if (!initialDocType) return <CreateChoices />;

  return (
    <section className="learn-tool-page">
      <LessonPlanner
        key={initialDocType}
        isPublic
        standalone
        initialDocType={initialDocType}
        onWorkflowStateChange={onWorkflowStateChange}
      />
    </section>
  );
}

function MaterialsLibrary() {
  return (
    <section className="learn-tool-page learn-library-page">
      <div className="learn-tool-heading">
        <span className="learn-eyebrow">YOUR LIBRARY</span>
        <h1>Generated materials</h1>
        <p>Open, review, edit, print, or remove materials saved in this browser.</p>
      </div>
      <LessonPlanner isPublic standalone initialView="saved" />
    </section>
  );
}

function WorkspaceNav({ isCollapsed, onNavigate }) {
  const { playNavigate } = useSound();
  const location = useLocation();

  const activeId = LEARN_PRIMARY_NAV.find((item) => item.path === location.pathname)?.id ?? '';

  return (
    <>
      <a
        className="learn-skip-content"
        href="#learn-main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('learn-main')?.focus();
        }}
      >
        Skip to main content
      </a>
      <aside className={`learn-sidebar${isCollapsed ? ' is-collapsed' : ' is-expanded'}`} aria-label="Learn app navigation">
        <div className="learn-sidebar-brand">
          <Link to="/" className="learn-brand-link" aria-label="GenesisOs AI Coach home">
            <span className="learn-brand-icon"><BookOpenCheck size={21} aria-hidden="true" /></span>
          </Link>
          <span className="learn-sidebar-brand-copy"><strong>GenesisOs AI Coach</strong><small>TEACHER WORKSPACE</small></span>
        </div>
        <nav id="learn-sidebar-navigation" className="learn-sidebar-nav" aria-label="Main navigation">
          <span className="learn-nav-caption">WORKSPACE</span>
          {LEARN_PRIMARY_NAV.map(({ id, label, path }) => {
            const Icon = NAV_ICONS[id];
            return (
            <NavLink
              key={id}
              to={path}
              end={id === 'home'}
              className={`learn-nav-link${activeId === id ? ' is-active' : ''}`}
              aria-label={label}
              aria-current={activeId === id ? 'page' : undefined}
              title={isCollapsed ? label : undefined}
              onClick={() => {
                playNavigate();
                if (window.matchMedia('(max-width: 720px)').matches) onNavigate();
              }}
            >
              <Icon size={18} aria-hidden="true" /><span className="learn-nav-label">{label}</span>
            </NavLink>
            );
          })}
        </nav>
        <div className="learn-sidebar-footnote">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span className="learn-sidebar-footnote-copy">Curriculum-grounded for Ghanaian Basic Schools.</span>
        </div>
      </aside>
      {!isCollapsed && <button className="learn-sidebar-backdrop" type="button" aria-label="Close navigation" onClick={onNavigate} />}
      <nav className="learn-mobile-nav" aria-label="Mobile navigation">
        {LEARN_PRIMARY_NAV.map(({ id, mobileLabel, path }) => {
          const Icon = NAV_ICONS[id];
          return (
          <NavLink
            key={id}
            to={path}
            end={id === 'home'}
            className={`learn-mobile-nav-link${activeId === id ? ' is-active' : ''}`}
            aria-current={activeId === id ? 'page' : undefined}
            onClick={() => { playNavigate(); onNavigate(); }}
          >
            <Icon size={18} aria-hidden="true" /><span>{mobileLabel}</span>
          </NavLink>
          );
        })}
      </nav>
    </>
  );
}

function LeaveCreationDialog({ onLeave, onStay, isQuestionWorkflow }) {
  const dialogRef = useRef(null);
  const stayButtonRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    stayButtonRef.current?.focus();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="learn-leave-dialog"
      aria-labelledby="learn-leave-title"
      aria-describedby="learn-leave-description"
      onCancel={(event) => { event.preventDefault(); onStay(); }}
    >
      <span className="learn-leave-dialog-eyebrow">CREATION IN PROGRESS</span>
      <h2 id="learn-leave-title">{isQuestionWorkflow ? 'Leave question creation?' : 'Leave this material?'}</h2>
      <p id="learn-leave-description">{isQuestionWorkflow
        ? 'Your current setup or unsaved edits may be lost, and generation may be interrupted. Previously saved questions remain in this browser.'
        : 'Your setup is saved on this device, but you can stay and keep working without interrupting your flow.'}</p>
      <div className="learn-leave-dialog-actions">
        <button ref={stayButtonRef} type="button" className="learn-leave-dialog-stay" onClick={onStay}>Stay and continue</button>
        <button type="button" className="learn-leave-dialog-leave" onClick={onLeave}>Leave creation</button>
      </div>
    </dialog>
  );
}

export default function LearnWorkspace() {
  const { theme, toggleTheme } = useThemeStore();
  const { isMuted, toggleMute, playToggle } = useSound();
  const plans = useLocalPlans();
  const location = useLocation();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [hasActiveCreationDraft, setHasActiveCreationDraft] = useState(false);
  const [hasQuestionDraft, setHasQuestionDraft] = useState(false);
  const pageMeta = useMemo(() => {
    const currentPage = getLearnPageMetadata(location.pathname);
    return {
      ...currentPage,
      canonical: `${window.location.origin}${currentPage.canonicalPath}`,
    };
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  const isCreateWorkflow = (location.pathname.replace(/\/+$/, '') || '/') === LEARN_PATHS.CREATE;
  const isQuestionWorkflow = (location.pathname.replace(/\/+$/, '') || '/') === LEARN_PATHS.AI_COACH;
  const shouldBlockNavigation = useCallback(({ currentLocation, nextLocation }) => (
    (hasActiveCreationDraft && currentLocation.pathname === LEARN_PATHS.CREATE && nextLocation.pathname !== LEARN_PATHS.CREATE) ||
    (hasQuestionDraft && currentLocation.pathname === LEARN_PATHS.AI_COACH && nextLocation.pathname !== LEARN_PATHS.AI_COACH)
  ), [hasActiveCreationDraft, hasQuestionDraft]);
  const blocker = useBlocker(shouldBlockNavigation);

  useBeforeUnload(useCallback((event) => {
    if (!(isCreateWorkflow && hasActiveCreationDraft) && !(isQuestionWorkflow && hasQuestionDraft)) return;
    event.preventDefault();
    event.returnValue = '';
  }, [isCreateWorkflow, hasActiveCreationDraft, isQuestionWorkflow, hasQuestionDraft]));

  useEffect(() => {
    if (!isCreateWorkflow) setHasActiveCreationDraft(false);
  }, [isCreateWorkflow]);

  return (
    <div className={`learn-app-root ${theme}${isCreateWorkflow ? ' is-create-workflow' : ''}`}>
      <Helmet>
        <title>{pageMeta.title}</title>
        <meta name="description" content={pageMeta.description} />
        <meta name="robots" content={pageMeta.robots} />
        <link rel="canonical" href={pageMeta.canonical} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:title" content={pageMeta.title} />
        <meta property="og:description" content={pageMeta.description} />
        <meta property="og:url" content={pageMeta.canonical} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={pageMeta.title} />
        <meta name="twitter:description" content={pageMeta.description} />
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'GenesisOs AI Coach',
          url: window.location.origin + '/',
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web browser',
          description: 'A curriculum-grounded teaching and learning assistant for Ghanaian schools.',
        })}</script>
      </Helmet>
      <header className="learn-topbar">
        <button
          type="button"
          className="learn-sidebar-toggle"
          aria-label={isSidebarCollapsed ? 'Open navigation' : 'Close navigation'}
          aria-expanded={!isSidebarCollapsed}
          aria-controls="learn-sidebar-navigation"
          title={isSidebarCollapsed ? 'Open navigation' : 'Close navigation'}
          onClick={() => {
            playToggle();
            setIsSidebarCollapsed((collapsed) => !collapsed);
          }}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
        <Link className="learn-mobile-brand" to="/" aria-label="GenesisOs AI Coach home">
          <span className="learn-brand-icon"><BookOpenCheck size={20} aria-hidden="true" /></span><strong>GenesisOs AI Coach</strong>
        </Link>
        <div className="learn-topbar-title">
          <strong>Welcome to GenesisOs AI Coach</strong>
          <span>Build curriculum-grounded materials for your class.</span>
        </div>
        <div className="learn-topbar-actions">
          <span className="learn-country-chip"><span>GH</span> Ghana · NaCCA</span>
          <span className="learn-local-save-chip" title="Materials are saved in this browser">
            <CheckCircle2 size={15} aria-hidden="true" /> Guest · {plans.length} saved
          </span>
          <button
            type="button"
            className={`learn-sound-toggle${isMuted ? ' is-muted' : ''}`}
            onClick={() => {
              playToggle();
              toggleMute();
            }}
            aria-label="Sound feedback"
            aria-pressed={!isMuted}
            title={isMuted ? 'Sound feedback muted (click to enable)' : 'Sound feedback enabled (click to mute)'}
          >
            {isMuted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="learn-theme-toggle"
            onClick={() => {
              playToggle();
              toggleTheme();
            }}
            aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
          >
            {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <div className={`learn-workspace-layout${isSidebarCollapsed ? ' is-sidebar-collapsed' : ''}`}>
        <WorkspaceNav isCollapsed={isSidebarCollapsed} onNavigate={() => setIsSidebarCollapsed(true)} />
        <main className="learn-main-content" id="learn-main" tabIndex={-1}>
          <div key={location.pathname} className="learn-route-stage">
            <Routes>
              <Route path={LEARN_PATHS.HOME} element={<Dashboard />} />
              <Route path={LEARN_PATHS.CREATE} element={<CreateMaterial onWorkflowStateChange={setHasActiveCreationDraft} />} />
              <Route path={LEARN_PATHS.TEAM} element={<TeamPage />} />
              <Route path={LEARN_PATHS.GUIDE} element={<GettingStartedPage />} />
              <Route path={LEARN_PATHS.MATERIALS} element={<MaterialsLibrary />} />
              <Route
                path={LEARN_PATHS.PRIVACY}
                element={<PrivacyPolicy canonicalUrl="https://learn.genesisengine.org/privacy" />}
              />
              <Route path={LEARN_PATHS.BLOG} element={<BlogList />} />
              <Route path={LEARN_PATHS.BLOG_POST} element={<BlogDetail />} />
              <Route path={LEARN_PATHS.AI_COACH} element={<PublicQuestionGenerator onWorkflowStateChange={setHasQuestionDraft} />} />
              <Route path={LEARN_PATHS.LEGACY_PLAN} element={<Navigate to={LEARN_PATHS.CREATE} replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
          <footer className="learn-footer">
            <span>GenesisOs AI Coach · Ghana NaCCA curriculum</span>
            <Link to="/privacy">Privacy</Link>
            <span>{plans.length} item{plans.length === 1 ? '' : 's'} saved on this device</span>
          </footer>
        </main>
      </div>
      {blocker.state === 'blocked' && (
        <LeaveCreationDialog isQuestionWorkflow={isQuestionWorkflow} onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />
      )}
    </div>
  );
}
