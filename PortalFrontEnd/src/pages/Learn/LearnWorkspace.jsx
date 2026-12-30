import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useBeforeUnload, useBlocker, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FileCheck,
  FileText,
  GraduationCap,
  History,
  House,
  Layers,
  Menu,
  Moon,
  Music2,
  Newspaper,
  NotebookPen,
  Printer,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  UserRound,
  Volume2,
  VolumeX,
  Vibrate,
  VibrateOff,
  UsersRound,
  X,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { isStagingLearnHostname } from '../../api/config';
import { useSound } from '../../hooks/useSound';
import FeaturedBadges from '../../components/Marketing/FeaturedBadges';
import BottomEdgeBlur from '../../components/ui/BottomEdgeBlur';
import { getPublicSavedPlans, PUBLIC_LESSON_STORAGE_UPDATED } from '../../utils/publicLessonStorage';
import { getQuestionHistorySummaries } from '../../utils/publicQuestionHistory';
import alluFamousPortrait from '../../assets/team/allu-famous.jpg';
import gideonAduFreduahPortrait from '../../assets/team/gideon-adu-freduah.jpeg';
import oforiRebeccaPortrait from '../../assets/team/ofori-rebecca.jpg';
import LessonPlanner from '../Staff/LessonPlanner/LessonPlanner';
import NotFound from '../Common/NotFound';
import PrivacyPolicy from '../Marketing/PrivacyPolicy';
import BlogList from './BlogList';
import BlogDetail from './BlogDetail';
import PublicQuestionGenerator from './PublicQuestionGenerator';
import LearnerPractice from './LearnerPractice';
const PracticeMockup = React.lazy(() => import('./PracticeMockup'));
const MathDiagramLab = React.lazy(() => import('./MathDiagramLab'));
const ScienceDiagramLab = React.lazy(() => import('./ScienceDiagramLab'));
const NotesChatPreviewPage = React.lazy(() => import('./NotesChat/NotesChatPreviewPage'));
import { LEARNER_STRINGS } from './learnerStrings';
import useLearnerTapFeedback from './useLearnerTapFeedback';
import useLearnerMusic from './useLearnerMusic';
import { getLearnPageMetadata, LEARN_PATHS } from './learnRoutes';
import {
  playfulHeroItem,
  playfulPageVariants,
  playfulStaggerContainer,
  stepSlideVariants,
} from '../../motion/presets';
import { SPRING } from '../../motion/tokens';
import { FloatingIcon, SpotlightLinkCard, TopbarScrollProgress, triggerHaptic } from './LearnMotion';
import SoundControlPopover from '../../components/Layout/SoundControlPopover';
import LearnAuthModal from './LearnAuthModal';
import LearnProfilePage from './LearnProfilePage';
import { useLearnAuthStore } from './learnAuthStore';
import { importGuestLearnData } from './learnAuthApi';
import {
  getDefaultHomePathForViewMode,
  getRedirectPathForViewMode,
  isTemporaryViewMode,
} from './learnProfileMode';
import LearnSharedResource from './LearnSharedResource';
import TeacherOrientationHub from './TeacherOrientation/TeacherOrientationHub';
import {
  canResetOrientation,
  shouldShowOrientationPill,
  shouldShowWelcomeOrientation,
} from './TeacherOrientation/orientationTracker';
import {
  clearOrientationHandoff,
  peekOrientationHandoff,
} from './TeacherOrientation/orientationHandoff';
import './LearnWorkspace.css';
import './LearnGlassNeu.css';

const NAV_ICONS = {
  home: BookOpen,
  practice: GraduationCap,
  assessment: ClipboardCheck,
  subjective: NotebookPen,
  learning: GraduationCap,
  create: FileText,
  guide: BookOpenCheck,
  materials: History,
  blog: Newspaper,
  'ai-coach': Sparkles,
  lesson: CalendarDays,
  notes: NotebookPen,
  more: Ellipsis,
  profile: UserRound,
  team: UsersRound,
  privacy: ShieldCheck,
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
  const { playSelect } = useSound();
  return (
    <section className="learn-page learn-audience-home" aria-labelledby="learn-category-title">
      <motion.div
        className="learn-page-intro"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        <motion.span className="learn-eyebrow" variants={playfulHeroItem}>WELCOME TO GENESISOS</motion.span>
        <motion.h1 id="learn-category-title" variants={playfulHeroItem}>What are you here to do today?</motion.h1>
        <motion.p variants={playfulHeroItem}>Choose a path to get started. You can come back and choose differently anytime.</motion.p>
      </motion.div>
      <motion.div
        className="learn-audience-grid"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        <SpotlightLinkCard
          className="learn-audience-card learn-audience-card--student"
          to={`${LEARN_PATHS.AI_COACH}?mode=single&stage=subject`}
          revealDelay={0.05}
          onClick={() => playSelect()}
        >
          <FloatingIcon className="learn-audience-icon" delay={0}>
            <BookOpen size={28} strokeWidth={1.8} aria-hidden="true" />
          </FloatingIcon>
          <span className="learn-audience-kicker">FOR YOUR OWN LEARNING</span>
          <strong>I’m learning</strong>
          <span className="learn-audience-description">Practice questions on one topic, then check the answers and explanations.</span>
          <span className="learn-audience-action">Practice questions <ArrowRight size={18} aria-hidden="true" /></span>
        </SpotlightLinkCard>
        <SpotlightLinkCard
          className="learn-audience-card learn-audience-card--teacher"
          to={LEARN_PATHS.CREATE}
          revealDelay={0.13}
          onClick={() => playSelect()}
        >
          <FloatingIcon className="learn-audience-icon" delay={0.35}>
            <GraduationCap size={28} strokeWidth={1.8} aria-hidden="true" />
          </FloatingIcon>
          <span className="learn-audience-kicker">FOR YOUR CLASSROOM</span>
          <strong>I’m teaching</strong>
          <span className="learn-audience-description">Create questions for your class, lesson plans, and learner notes.</span>
          <span className="learn-audience-action">Choose teaching tools <ArrowRight size={18} aria-hidden="true" /></span>
        </SpotlightLinkCard>
      </motion.div>
    </section>
  );
}

function DashboardToolCard({ to, icon: Icon, title, description, action, floatDelay = 0, revealDelay = 0.05 }) {
  const { playSelect } = useSound();
  return (
    <SpotlightLinkCard className="learn-dashboard-tool-card" to={to} revealDelay={revealDelay} onClick={() => playSelect()}>
      <FloatingIcon className="learn-dashboard-tool-icon" delay={floatDelay}>
        <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
      </FloatingIcon>
      <strong>{title}</strong>
      <span className="learn-category-description">{description}</span>
      <span className="learn-category-action">{action}<ArrowRight size={18} aria-hidden="true" /></span>
    </SpotlightLinkCard>
  );
}

function CategoryDashboard({ title, description, category, children }) {
  const { playNavigate } = useSound();
  return (
    <section className="learn-page learn-category-dashboard" aria-labelledby="learn-dashboard-title">
      <Link className="learn-category-back" to="/" onClick={() => playNavigate()}>
        <ChevronLeft size={17} aria-hidden="true" /> All tools
      </Link>
      <motion.div
        className="learn-page-intro"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        <motion.span className="learn-eyebrow" variants={playfulHeroItem}>{category}</motion.span>
        <motion.h1 id="learn-dashboard-title" variants={playfulHeroItem}>{title}</motion.h1>
        <motion.p variants={playfulHeroItem}>{description}</motion.p>
      </motion.div>
      <motion.div
        className="learn-dashboard-tool-grid"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        {children}
      </motion.div>
    </section>
  );
}

function AssessmentDashboard() {
  return (
    <CategoryDashboard
      category="ASSESSMENT"
      title="Assessment Tools"
      description="Create questions and assessment materials to evaluate learner understanding."
    >
      <DashboardToolCard
        to={LEARN_PATHS.AI_COACH}
        icon={ClipboardCheck}
        title="Question Generator"
        description="Create curriculum-aligned objective quizzes, topic tests, and written-response papers."
        action="Open question generator"
      />
    </CategoryDashboard>
  );
}

function LearningDashboard() {
  return (
    <CategoryDashboard
      category="LEARNING"
      title="Learning Tools"
      description="Prepare teaching and learning materials for your classroom."
    >
      <DashboardToolCard
        to="/create?type=lesson_plan"
        icon={CalendarDays}
        title="Lesson Plan"
        description="Plan what to teach, how to teach it, and what learners should achieve."
        action="Create a lesson plan"
        revealDelay={0.05}
      />
      <DashboardToolCard
        to="/create?type=learner_notes"
        icon={NotebookPen}
        title="Learner Notes"
        description="Prepare clear, curriculum-based notes learners can understand and revise."
        action="Create learner notes"
        revealDelay={0.13}
      />
    </CategoryDashboard>
  );
}

function CreateChoices({ isHome = false }) {
  const { playSelect, playNavigate } = useSound();
  const learnSession = useLearnAuthStore((state) => state.session);
  const activeViewMode = useLearnAuthStore((state) => state.activeViewMode);
  const [finaleDismissed, setFinaleDismissed] = useState(false);
  const pendingFinale = !finaleDismissed
    && canResetOrientation(learnSession, activeViewMode)
    && Boolean(peekOrientationHandoff()?.isFinale);
  const showFullOrientation = shouldShowWelcomeOrientation(learnSession, activeViewMode);
  const showOrientationPill = shouldShowOrientationPill(learnSession, activeViewMode);
  const showOrientationReset = !pendingFinale && !showFullOrientation && !showOrientationPill && canResetOrientation(learnSession, activeViewMode);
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
    {
      id: 'assessment-tools',
      icon: ClipboardCheck,
      eyebrow: 'FOR YOUR CLASSROOM',
      title: 'Assessment tools',
      description: 'Make questions and quizzes to check what learners understand.',
      details: 'Create objective questions for one topic or build assessments across several topics.',
      action: 'Create assessment tools',
      to: LEARN_PATHS.ASSESSMENT,
    },
  ];

  if (pendingFinale || showFullOrientation) {
    return (
      <section className={`learn-page learn-create-page${isHome ? ' learn-home-create-page' : ''}`} aria-labelledby={pendingFinale ? 'teacher-orient-finale-title' : 'teacher-orient-title'}>
        <TeacherOrientationHub
          session={learnSession}
          mode={pendingFinale ? 'finale' : 'full'}
          onFinishFinale={() => {
            clearOrientationHandoff();
            setFinaleDismissed(true);
          }}
          onResumed={() => setFinaleDismissed(false)}
        />
      </section>
    );
  }

  return (
    <section className={`learn-page learn-create-page${isHome ? ' learn-home-create-page' : ''}`} aria-labelledby="learn-create-title">
      {showOrientationPill && (
        <TeacherOrientationHub session={learnSession} mode="pill" />
      )}
      {showOrientationReset && (
        <TeacherOrientationHub session={learnSession} mode="reset" />
      )}
      <motion.div
        className="learn-page-intro"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        <motion.h1 id="learn-create-title" variants={playfulHeroItem}>What NaCCA-aligned material would you like to create?</motion.h1>
        <motion.p variants={playfulHeroItem}>
          {isHome
            ? 'Create NaCCA-aligned lesson plans and learner notes for your class. Choose a starting point, then review and edit your draft before using it.'
            : 'Choose what you need. Whether you are preparing to teach or helping learners study, we will guide you through the process.'}
        </motion.p>
      </motion.div>
      <motion.div
        className="learn-choice-grid learn-choice-grid--three"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        {choices.map(({ id, icon: Icon, eyebrow, title, description, details, action, to }, index) => (
          <SpotlightLinkCard
            className={`learn-choice-card learn-choice-card--${id}`}
            to={to}
            key={id}
            scrollReveal={index >= 1}
            revealDelay={index === 0 ? 0.04 : 0.05}
            onClick={() => playSelect()}
          >
            <span className="learn-choice-card-heading">
              <FloatingIcon className="learn-choice-icon" delay={index * 0.25}>
                <Icon size={28} strokeWidth={1.8} aria-hidden="true" />
              </FloatingIcon>
              <span className="learn-choice-eyebrow">{eyebrow}</span>
            </span>
            <strong className="learn-choice-title">{title}</strong>
            <span className="learn-choice-description">{description}</span>
            <span className="learn-choice-details">{details}</span>
            <span className="learn-choice-action">{action}<ArrowRight size={18} aria-hidden="true" /></span>
          </SpotlightLinkCard>
        ))}
      </motion.div>
      {isHome && (
        <motion.aside
          className="learn-home-context"
          aria-label="Curriculum alignment and review"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING.page, delay: 0.2 }}
        >
          <span className="learn-home-context-icon"><ShieldCheck size={19} aria-hidden="true" /></span>
          <div className="learn-home-context-copy">
            <strong>Grounded in Ghana’s NaCCA curriculum. Reviewed by you.</strong>
            <p>Choose your class, subject, strand, and indicator. Check and edit every draft before classroom use.</p>
          </div>
          <nav className="learn-home-context-links" aria-label="Learn more">
            <Link to="/guide" onClick={() => playNavigate()}>How it works <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link to="/team" onClick={() => playNavigate()}>Meet the team <ArrowRight size={15} aria-hidden="true" /></Link>
          </nav>
        </motion.aside>
      )}
      {isHome && <FeaturedBadges site="ai_coach" />}
    </section>
  );
}

function TeamPage({ activeViewMode = null }) {
  const { playNavigate } = useSound();
  const backPath = getDefaultHomePathForViewMode(activeViewMode);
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
      <Link className="learn-team-back" to={backPath} onClick={() => playNavigate()}>
        ← Back to GenesisOs AI Coach
      </Link>
      <motion.header
        className="learn-team-page-heading"
        variants={playfulStaggerContainer}
        initial="initial"
        animate="animate"
      >
        <motion.span className="learn-eyebrow" variants={playfulHeroItem}>THE PEOPLE BEHIND THE AI COACH</motion.span>
        <motion.h1 id="learn-team-page-title" variants={playfulHeroItem}>Meet the GenesisOs AI Coach team</motion.h1>
        <motion.p variants={playfulHeroItem}>People building thoughtful, curriculum-grounded support for Ghanaian teachers and learners.</motion.p>
      </motion.header>
      <div className="learn-team-profile-grid">
        {teamMembers.map(({ name, initials, photo, title, imageAlt, bio, linkedin }, index) => (
          <motion.article
            className={`learn-team-profile${bio ? ' learn-team-profile--featured' : ''}`}
            key={name}
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            whileHover={{ y: -4, transition: SPRING.bouncy }}
            transition={{ ...SPRING.bouncy, delay: index * 0.06 }}
          >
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
          </motion.article>
        ))}
      </div>
    </section>
  );
}

function GettingStartedPage({ activeViewMode = null }) {
  const { playStepAdvance, playPageBack, playClick } = useSound();
  const isLearnerMode = activeViewMode === 'learner';
  const [stepState, setStepState] = useState({ index: 0, direction: 1 });
  const previewSwipeRef = useRef(null);
  const activeStepIndex = stepState.index;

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
      const direction = idx > activeStepIndex ? 1 : -1;
      if (direction > 0) {
        playStepAdvance();
        triggerHaptic([8, 24, 10]);
      } else {
        playPageBack();
        triggerHaptic(8);
      }
      setStepState({ index: idx, direction });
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
      playStepAdvance();
      triggerHaptic([8, 24, 10]);
      setStepState({ index: activeStepIndex + 1, direction: 1 });
    }
  };

  const handlePrevStep = () => {
    if (activeStepIndex > 0) {
      playPageBack();
      triggerHaptic(8);
      setStepState({ index: activeStepIndex - 1, direction: -1 });
    }
  };

  const handlePreviewTouchStart = (event) => {
    if (event.touches.length === 1) {
      previewSwipeRef.current = {
        x: event.touches[0].clientX,
        y: event.touches[0].clientY,
      };
    }
  };

  const handlePreviewTouchEnd = (event) => {
    const start = previewSwipeRef.current;
    previewSwipeRef.current = null;
    if (!start || !event.changedTouches.length) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      if (dx < 0) handleNextStep();
      else handlePrevStep();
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
                  {isActive && (
                    <motion.span
                      layoutId="guide-mobile-active-pill"
                      transition={SPRING.pill}
                      className="learn-timeline-mobile-pill"
                      aria-hidden="true"
                    />
                  )}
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
                      {isActive && (
                        <motion.span
                          layoutId="guide-active-step-pill"
                          transition={SPRING.pill}
                          className="learn-timeline-pill-active"
                        >
                          Active
                        </motion.span>
                      )}
                    </div>
                    <strong className="learn-timeline-title">{title}</strong>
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
            <div
              className="learn-preview-stage"
              style={{ overflow: 'hidden' }}
              onTouchStart={handlePreviewTouchStart}
              onTouchEnd={handlePreviewTouchEnd}
            >
              <AnimatePresence mode="wait" custom={stepState.direction}>
                <motion.div
                  key={currentStep.id}
                  custom={stepState.direction}
                  variants={stepSlideVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                >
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
                      onClick={() => playClick()}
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
                      onClick={() => playClick()}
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
                      <Link
                        to={`${LEARN_PATHS.CREATE}?type=lesson_plan`}
                        className="learn-sim-action-btn"
                        onClick={() => playClick()}
                      >
                        <Sparkles size={13} aria-hidden="true" /> Try in Generator
                      </Link>
                      <button
                        type="button"
                        className="learn-sim-action-btn"
                        aria-disabled="true"
                        title="Available after generating a lesson plan"
                        onClick={() => playClick()}
                      >
                        <Printer size={13} aria-hidden="true" /> Print Preview
                      </button>
                      <Link to="/create?type=lesson_plan" className="learn-sim-action-btn is-accent" onClick={() => playClick()}>
                        <FileCheck size={13} aria-hidden="true" /> DOCX / PDF
                      </Link>
                    </div>
                  </div>
                </div>
              )}
                </motion.div>
              </AnimatePresence>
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
        {isLearnerMode ? (
          <>
            <Link className="learn-primary-action learn-guide-cta" to={LEARN_PATHS.PRACTICE} onClick={() => playClick()}>
              Go to Practice <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="learn-secondary-action learn-guide-cta-secondary" to={`${LEARN_PATHS.PRACTICE}?view=lessons`} onClick={() => playClick()}>
              Open saved lessons
            </Link>
          </>
        ) : (
          <>
            <Link className="learn-primary-action learn-guide-cta" to="/create" onClick={() => playClick()}>
              Choose a material to create <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="learn-secondary-action learn-guide-cta-secondary" to="/materials" onClick={() => playClick()}>
              Open saved materials
            </Link>
          </>
        )}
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

function MaterialsLibrary({ onReviewStateChange }) {
  const [isReviewingSequence, setIsReviewingSequence] = useState(false);
  const handleReviewStateChange = useCallback((isReviewing) => {
    setIsReviewingSequence(isReviewing);
    onReviewStateChange?.(isReviewing);
  }, [onReviewStateChange]);
  return (
    <section className="learn-tool-page learn-library-page">
      <div className="learn-tool-heading" hidden={isReviewingSequence}>
        <span className="learn-eyebrow">YOUR LIBRARY</span>
        <h1>Generated materials</h1>
        <p>Open, review, edit, print, or remove materials saved in this browser.</p>
      </div>
      <LessonPlanner isPublic standalone initialView="saved" onReviewStateChange={handleReviewStateChange} />
    </section>
  );
}

function ProfileViewToggle({ activeViewMode, savedProfileKind, isTempViewMode, onSwitchViewMode, compact = false }) {
  if (!activeViewMode || !onSwitchViewMode) return null;
  const savedLabel = savedProfileKind === 'teacher' ? 'Teacher' : 'Learner';
  const activeLabel = activeViewMode === 'teacher' ? 'Teacher' : 'Learner';
  const tooltip = isTempViewMode
    ? `Temporarily viewing ${activeLabel} workspace. Logging out returns to your ${savedLabel} profile.`
    : 'Temporarily switch between Teacher and Learner workspaces.';
  return (
    <div
      className={`learn-profile-toggle${compact ? ' is-compact' : ''}${isTempViewMode ? ' is-temp' : ''}`}
      role="group"
      aria-label="Switch workspace profile view"
      title={tooltip}
    >
      <button
        type="button"
        className={`learn-profile-toggle-btn${activeViewMode === 'teacher' ? ' is-active' : ''}`}
        aria-pressed={activeViewMode === 'teacher'}
        onClick={() => onSwitchViewMode('teacher')}
      >
        <GraduationCap size={15} aria-hidden="true" />
        <span>Teacher</span>
      </button>
      <button
        type="button"
        className={`learn-profile-toggle-btn${activeViewMode === 'learner' ? ' is-active' : ''}`}
        aria-pressed={activeViewMode === 'learner'}
        onClick={() => onSwitchViewMode('learner')}
      >
        <BookOpen size={15} aria-hidden="true" />
        <span>Learner</span>
      </button>
    </div>
  );
}

function WorkspaceNav({
  isCollapsed,
  isMobileOpen,
  isMobileViewport,
  isLearnerPractice,
  isCreateWizardDockActive = false,
  activeViewMode = null,
  savedProfileKind = null,
  isTempViewMode = false,
  isAuthenticated = false,
  onToggleViewMode,
  onBeforeNavigate,
  onNavigate,
  onOpenNavigation,
  onExpandNavigation,
  sidebarRef,
}) {
  const { playNavigate, playPanelOpen, playPanelClose } = useSound();
  const location = useLocation();
  const currentSearchParams = new URLSearchParams(location.search);
  const isLearnerMode = activeViewMode === 'learner';
  const isTeacherMode = activeViewMode === 'teacher';
  const isSavedLessonPlansActive = location.pathname === LEARN_PATHS.MATERIALS;
  const isSavedAssessmentToolsActive = location.pathname === LEARN_PATHS.AI_COACH
    && currentSearchParams.get('view') === 'history';
  const isSavedActive = isSavedLessonPlansActive || isSavedAssessmentToolsActive;
  const isLearnerLessonsViewActive = location.pathname === LEARN_PATHS.PRACTICE
    && currentSearchParams.get('view') === 'lessons';
  const isLearnerPracticeHomeActive = location.pathname === LEARN_PATHS.PRACTICE
    && !isLearnerLessonsViewActive;

  const isLearnerSingleCoach = location.pathname === LEARN_PATHS.AI_COACH
    && currentSearchParams.get('mode') === 'single';
  const [isCreateExpanded, setIsCreateExpanded] = useState(() => (
    [LEARN_PATHS.CREATE, LEARN_PATHS.ASSESSMENT, LEARN_PATHS.LEARNING, LEARN_PATHS.AI_COACH].includes(location.pathname)
    && !isSavedAssessmentToolsActive
    && !isLearnerSingleCoach
  ));
  const [isSavedExpanded, setIsSavedExpanded] = useState(() => isSavedActive);
  const [isMoreExpanded, setIsMoreExpanded] = useState(false);
  const [isSavedPopupOpen, setIsSavedPopupOpen] = useState(false);
  const [savedPopupPosition, setSavedPopupPosition] = useState({ left: 12, caretX: 120 });
  const savedPopupRef = useRef(null);
  const savedMobileButtonRef = useRef(null);
  const drawerDragRef = useRef(null);

  const handleDrawerTouchStart = (event) => {
    if (!isMobileViewport || !isMobileOpen || event.touches.length !== 1) return;
    const touch = event.touches[0];
    drawerDragRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      deltaX: 0,
      locked: null,
    };
  };

  const handleDrawerTouchMove = (event) => {
    if (!isMobileViewport || !isMobileOpen) return;
    const drag = drawerDragRef.current;
    if (!drag || event.touches.length !== 1) return;
    const touch = event.touches[0];
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (drag.locked === null) {
      if (Math.hypot(dx, dy) <= 8) return;
      drag.locked = Math.abs(dx) > Math.abs(dy) && dx < 0 ? 'x' : 'y';
    }
    if (drag.locked !== 'x') return;
    const clampedX = Math.max(-320, Math.min(0, dx));
    drag.deltaX = clampedX;
    if (sidebarRef.current) {
      sidebarRef.current.style.transition = 'none';
      sidebarRef.current.style.transform = `translate3d(${clampedX}px, 0, 0)`;
    }
  };

  const handleDrawerTouchEnd = () => {
    if (!isMobileViewport || !isMobileOpen) return;
    const drag = drawerDragRef.current;
    drawerDragRef.current = null;
    if (!drag || drag.locked !== 'x') return;
    if (sidebarRef.current) {
      sidebarRef.current.style.transition = '';
      sidebarRef.current.style.transform = '';
    }
    const elapsed = Math.max(1, Date.now() - drag.startTime);
    const velocity = drag.deltaX / elapsed;
    if (drag.deltaX < -72 || (drag.deltaX < -30 && velocity < -0.35)) {
      playPanelClose();
      triggerHaptic(8);
      onNavigate();
    }
  };

  const createPaths = [LEARN_PATHS.CREATE, LEARN_PATHS.ASSESSMENT, LEARN_PATHS.LEARNING, LEARN_PATHS.AI_COACH];
  const morePaths = [LEARN_PATHS.GUIDE, LEARN_PATHS.TEAM, LEARN_PATHS.PRIVACY];
  const isCreateActive = createPaths.includes(location.pathname) && !isSavedAssessmentToolsActive && !isLearnerSingleCoach;
  const isMoreActive = morePaths.some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`));
  const isCreateSubnavExpanded = !isCollapsed && isCreateExpanded;
  const isSavedSubnavExpanded = !isCollapsed && isSavedExpanded;
  const isMoreSubnavExpanded = !isCollapsed && isMoreExpanded;
  const playAndClose = (event) => {
    onBeforeNavigate?.(event);
    if (event.defaultPrevented) return;
    playNavigate();
    setIsSavedPopupOpen(false);
    if (isMobileOpen) onNavigate({ focusMain: true });
  };

  useEffect(() => {
    if (isCreateActive) setIsCreateExpanded(true);
    if (isSavedActive) setIsSavedExpanded(true);
    if (isMoreActive) setIsMoreExpanded(true);
  }, [isCreateActive, isSavedActive, isMoreActive]);

  useEffect(() => {
    setIsSavedPopupOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!isSavedPopupOpen) return undefined;

    const updatePopupPosition = () => {
      const triggerEl = savedMobileButtonRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      const popupWidth = savedPopupRef.current?.offsetWidth || Math.min(256, viewportWidth - 24);
      const triggerCenter = rect.left + rect.width / 2;
      const maxLeft = Math.max(12, viewportWidth - popupWidth - 12);
      const left = Math.min(Math.max(12, triggerCenter - popupWidth / 2), maxLeft);
      const caretX = Math.min(Math.max(triggerCenter - left, 22), popupWidth - 22);
      setSavedPopupPosition({ left: Math.round(left), caretX: Math.round(caretX) });
    };

    updatePopupPosition();
    const navEl = triggerElParent();
    function triggerElParent() {
      return savedMobileButtonRef.current?.closest('.learn-mobile-nav') || null;
    }

    const handlePointerDown = (event) => {
      if (
        savedPopupRef.current?.contains(event.target)
        || savedMobileButtonRef.current?.contains(event.target)
      ) {
        return;
      }
      setIsSavedPopupOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsSavedPopupOpen(false);
        savedMobileButtonRef.current?.focus();
      }
    };

    window.addEventListener('resize', updatePopupPosition);
    navEl?.addEventListener('scroll', updatePopupPosition, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePopupPosition);
      navEl?.removeEventListener('scroll', updatePopupPosition);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSavedPopupOpen]);

  const renderNavLink = ({ id, label, path, end = true, className = '' }) => {
    const Icon = NAV_ICONS[id];
    const [targetPath, targetQuery = ''] = path.split('?');
    const targetParams = new URLSearchParams(targetQuery);
    const currentParams = new URLSearchParams(location.search);
    const normalizedPathname = location.pathname.replace(/\/+$/, '') || LEARN_PATHS.HOME;
    const isPracticeHomeLink = targetPath === LEARN_PATHS.PRACTICE && !targetQuery;
    const isSelected = targetQuery
      ? normalizedPathname === targetPath && [...targetParams.entries()].every(([key, value]) => currentParams.get(key) === value)
      : isPracticeHomeLink
        ? normalizedPathname === LEARN_PATHS.PRACTICE && currentParams.get('view') !== 'lessons'
        : normalizedPathname === targetPath || (!end && normalizedPathname.startsWith(`${targetPath}/`));
    const isMobileLink = className.includes('learn-mobile-nav-link');
    return (
      <Link
        key={`${id}-${path}`}
        to={path}
        className={`learn-nav-link${isSelected ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
        aria-label={label}
        aria-current={isSelected ? 'page' : undefined}
        title={isCollapsed ? label : undefined}
        onClick={playAndClose}
      >
        {isSelected && !isMobileLink && (
          <motion.span
            layoutId="learn-sidebar-active-pill"
            transition={SPRING.pill}
            className="learn-nav-active-pill"
            aria-hidden="true"
          />
        )}
        <Icon size={18} aria-hidden="true" />
        <span className="learn-nav-label">{label}</span>
      </Link>
    );
  };

  const createLinks = [
    { id: 'lesson', label: 'Lesson Plan', path: `${LEARN_PATHS.CREATE}?type=lesson_plan` },
    { id: 'notes', label: 'Learning Notes', path: `${LEARN_PATHS.CREATE}?type=learner_notes` },
    { id: 'assessment', label: 'Assessment Tools', path: LEARN_PATHS.ASSESSMENT },
    { id: 'subjective', label: 'Subjective Questions', path: `${LEARN_PATHS.AI_COACH}?format=subjective` },
  ];
  const savedLinks = [
    { id: 'lesson', label: 'Saved lesson plans', path: LEARN_PATHS.MATERIALS },
    { id: 'assessment', label: 'Saved assessment tools', path: `${LEARN_PATHS.AI_COACH}?view=history` },
  ];
  const moreLinks = [
    { id: 'guide', label: 'How it works', path: LEARN_PATHS.GUIDE },
    { id: 'team', label: 'Meet the team', path: LEARN_PATHS.TEAM },
    { id: 'privacy', label: 'Privacy', path: LEARN_PATHS.PRIVACY },
  ];

  const normalizedMobilePath = location.pathname.replace(/\/+$/, '') || LEARN_PATHS.HOME;
  const isHomeActive = normalizedMobilePath === LEARN_PATHS.HOME;
  const isBlogActive = normalizedMobilePath === LEARN_PATHS.BLOG || normalizedMobilePath.startsWith(`${LEARN_PATHS.BLOG}/`);
  const activeMobileTab = isLearnerMode
    ? (isLearnerLessonsViewActive
      ? 'saved'
      : isLearnerPracticeHomeActive
        ? 'learn'
        : isBlogActive
          ? 'blog'
          : isMoreActive
            ? 'more'
            : null)
    : (isSavedPopupOpen || isSavedActive
      ? 'saved'
      : isCreateActive
        ? 'create'
        : isMoreActive
          ? 'more'
          : isHomeActive
            ? 'home'
            : null);
  const HomeIcon = NAV_ICONS.home;
  const PracticeIcon = NAV_ICONS.practice;
  const BlogIcon = NAV_ICONS.blog;
  const brandHomePath = getDefaultHomePathForViewMode(activeViewMode);
  const workspaceSubtitle = (isLearnerMode || isLearnerPractice) ? 'LEARNING WORKSPACE' : 'TEACHER WORKSPACE';

  return (
    <>
      <aside
        ref={sidebarRef}
        id="learn-sidebar"
        className={`learn-sidebar${isCollapsed ? ' is-collapsed' : ' is-expanded'}${isMobileOpen ? ' is-mobile-open' : ''}`}
        role={isMobileOpen ? 'dialog' : undefined}
        aria-label="Main navigation"
        aria-modal={isMobileOpen ? 'true' : undefined}
        aria-hidden={isMobileViewport && !isMobileOpen}
        inert={isMobileViewport && !isMobileOpen ? true : undefined}
        onTouchStart={handleDrawerTouchStart}
        onTouchMove={handleDrawerTouchMove}
        onTouchEnd={handleDrawerTouchEnd}
        onTouchCancel={handleDrawerTouchEnd}
      >
        <div className="learn-sidebar-brand">
          <Link to={brandHomePath} className="learn-brand-link" aria-label="GenesisOs AI Coach home" onClick={playAndClose}>
            <span className="learn-brand-icon"><BookOpenCheck size={21} aria-hidden="true" /></span>
          </Link>
          <span className="learn-sidebar-brand-copy"><strong>GenesisOs AI Coach</strong><small>{workspaceSubtitle}</small></span>
          <button
            type="button"
            className="learn-sidebar-close"
            aria-label="Close navigation"
            onClick={() => {
              playPanelClose();
              triggerHaptic(8);
              onNavigate();
            }}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {isAuthenticated && activeViewMode && !isCollapsed && (
          <div className="learn-sidebar-profile-toggle">
            <ProfileViewToggle
              compact
              activeViewMode={activeViewMode}
              savedProfileKind={savedProfileKind}
              isTempViewMode={isTempViewMode}
              onSwitchViewMode={(nextMode) => {
                onToggleViewMode?.(nextMode);
                if (isMobileOpen) onNavigate();
              }}
            />
          </div>
        )}
        <nav id="learn-sidebar-navigation" className="learn-sidebar-nav" aria-label="Main navigation">
          <span className="learn-nav-caption">WORKSPACE</span>
          {isLearnerMode ? (
            <>
              {renderNavLink({ id: 'practice', label: 'Learn', path: LEARN_PATHS.PRACTICE })}
              {renderNavLink({ id: 'materials', label: 'Saved lessons', path: `${LEARN_PATHS.PRACTICE}?view=lessons` })}
            </>
          ) : (
            <>
              {renderNavLink({ id: 'home', label: 'Home', path: LEARN_PATHS.HOME })}
              {!isTeacherMode && renderNavLink({ id: 'practice', label: 'Practice', path: LEARN_PATHS.PRACTICE })}

              <div className="learn-nav-group">
                <button
                  type="button"
                  className={`learn-nav-link learn-nav-group-toggle${isCreateActive ? ' is-active' : ''}`}
                  aria-expanded={isCreateSubnavExpanded}
                  aria-controls="learn-create-subnav"
                  aria-label={isCreateSubnavExpanded ? 'Collapse Create navigation' : 'Expand Create navigation'}
                  title={isCollapsed ? 'Create' : undefined}
                  onClick={() => {
                    if (isCollapsed) {
                      playPanelOpen();
                      setIsCreateExpanded(true);
                      onExpandNavigation();
                    } else {
                      if (isCreateExpanded) playPanelClose();
                      else playPanelOpen();
                      setIsCreateExpanded((expanded) => !expanded);
                    }
                  }}
                >
                  <FileText size={18} aria-hidden="true" />
                  <span className="learn-nav-label">Create</span>
                  <ChevronDown className="learn-nav-group-chevron" size={16} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {isCreateExpanded && !isCollapsed && (
                    <motion.div
                      className="learn-nav-subnav"
                      id="learn-create-subnav"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING.snappy}
                      style={{ overflow: 'hidden' }}
                    >
                      {createLinks.map((item) => renderNavLink({ ...item, className: 'learn-nav-sublink' }))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="learn-nav-group">
                <button
                  type="button"
                  className={`learn-nav-link learn-nav-group-toggle${isSavedActive ? ' is-active' : ''}`}
                  aria-expanded={isSavedSubnavExpanded}
                  aria-controls="learn-saved-subnav"
                  aria-label={isSavedSubnavExpanded ? 'Collapse Saved navigation' : 'Expand Saved navigation'}
                  title={isCollapsed ? 'Saved' : undefined}
                  onClick={() => {
                    if (isCollapsed) {
                      playPanelOpen();
                      setIsSavedExpanded(true);
                      onExpandNavigation();
                    } else {
                      if (isSavedExpanded) playPanelClose();
                      else playPanelOpen();
                      setIsSavedExpanded((expanded) => !expanded);
                    }
                  }}
                >
                  <History size={18} aria-hidden="true" />
                  <span className="learn-nav-label">Saved</span>
                  <ChevronDown className="learn-nav-group-chevron" size={16} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {isSavedExpanded && !isCollapsed && (
                    <motion.div
                      className="learn-nav-subnav"
                      id="learn-saved-subnav"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={SPRING.snappy}
                      style={{ overflow: 'hidden' }}
                    >
                      {savedLinks.map((item) => renderNavLink({ ...item, className: 'learn-nav-sublink' }))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
          {renderNavLink({ id: 'blog', label: 'Blog', path: LEARN_PATHS.BLOG, end: false })}
          {renderNavLink({ id: 'profile', label: 'Profile & Settings', path: LEARN_PATHS.PROFILE })}
          <div className="learn-nav-group">
            <button
              type="button"
              className={`learn-nav-link learn-nav-group-toggle${isMoreActive ? ' is-active' : ''}`}
              aria-expanded={isMoreSubnavExpanded}
              aria-controls="learn-more-subnav"
              aria-label={isMoreSubnavExpanded ? 'Collapse More navigation' : 'Expand More navigation'}
              title={isCollapsed ? 'More' : undefined}
              onClick={() => {
                if (isCollapsed) {
                  playPanelOpen();
                  setIsMoreExpanded(true);
                  onExpandNavigation();
                } else {
                  if (isMoreExpanded) playPanelClose();
                  else playPanelOpen();
                  setIsMoreExpanded((expanded) => !expanded);
                }
              }}
            >
              <Ellipsis size={18} aria-hidden="true" />
              <span className="learn-nav-label">More</span>
              <ChevronDown className="learn-nav-group-chevron" size={16} aria-hidden="true" />
            </button>
            <AnimatePresence initial={false}>
              {isMoreExpanded && !isCollapsed && (
                <motion.div
                  className="learn-nav-subnav"
                  id="learn-more-subnav"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={SPRING.snappy}
                  style={{ overflow: 'hidden' }}
                >
                  {moreLinks.map((item) => renderNavLink({ ...item, className: 'learn-nav-sublink' }))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </nav>
        <div className="learn-sidebar-footnote">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span className="learn-sidebar-footnote-copy">Curriculum-grounded for Ghanaian Basic Schools.</span>
        </div>
      </aside>
      <div
        className={`learn-sidebar-backdrop${isMobileOpen ? ' is-visible' : ''}`}
        aria-hidden="true"
        onClick={() => {
          playPanelClose();
          triggerHaptic(8);
          onNavigate();
        }}
      />
      {!isLearnerPractice && !isCreateWizardDockActive && (
        <>
          <BottomEdgeBlur className="learn-mobile-nav-edge-blur" />
          {isLearnerMode ? (
          <nav className="learn-mobile-nav" aria-label="Mobile navigation">
            <Link
              to={LEARN_PATHS.PRACTICE}
              className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'learn' ? ' is-active' : ''}`}
              aria-label="Learn"
              aria-current={isLearnerPracticeHomeActive ? 'page' : undefined}
              onClick={(event) => {
                triggerHaptic(8);
                playAndClose(event);
              }}
            >
              {activeMobileTab === 'learn' && (
                <motion.span
                  layoutId="learn-mobile-active-pill"
                  transition={SPRING.pill}
                  className="learn-mobile-nav-pill"
                  aria-hidden="true"
                />
              )}
              <motion.span
                className="learn-mobile-nav-icon"
                animate={activeMobileTab === 'learn' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
                whileTap={{ scale: 0.84 }}
                transition={SPRING.bouncy}
              >
                <PracticeIcon size={18} aria-hidden="true" />
              </motion.span>
              <span className="learn-nav-label">Learn</span>
            </Link>
            <Link
              to={`${LEARN_PATHS.PRACTICE}?view=lessons`}
              className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'saved' ? ' is-active' : ''}`}
              aria-label="Saved lessons"
              aria-current={isLearnerLessonsViewActive ? 'page' : undefined}
              onClick={(event) => {
                triggerHaptic(8);
                playAndClose(event);
              }}
            >
              {activeMobileTab === 'saved' && (
                <motion.span
                  layoutId="learn-mobile-active-pill"
                  transition={SPRING.pill}
                  className="learn-mobile-nav-pill"
                  aria-hidden="true"
                />
              )}
              <motion.span
                className="learn-mobile-nav-icon"
                animate={activeMobileTab === 'saved' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
                whileTap={{ scale: 0.84 }}
                transition={SPRING.bouncy}
              >
                <History size={18} aria-hidden="true" />
              </motion.span>
              <span className="learn-nav-label">Saved</span>
            </Link>
            <Link
              to={LEARN_PATHS.BLOG}
              className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'blog' ? ' is-active' : ''}`}
              aria-label="Blog"
              aria-current={isBlogActive ? 'page' : undefined}
              onClick={(event) => {
                triggerHaptic(8);
                playAndClose(event);
              }}
            >
              {activeMobileTab === 'blog' && (
                <motion.span
                  layoutId="learn-mobile-active-pill"
                  transition={SPRING.pill}
                  className="learn-mobile-nav-pill"
                  aria-hidden="true"
                />
              )}
              <motion.span
                className="learn-mobile-nav-icon"
                animate={activeMobileTab === 'blog' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
                whileTap={{ scale: 0.84 }}
                transition={SPRING.bouncy}
              >
                <BlogIcon size={18} aria-hidden="true" />
              </motion.span>
              <span className="learn-nav-label">Blog</span>
            </Link>
            <button
              type="button"
              className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'more' ? ' is-active' : ''}`}
              aria-label="More navigation options"
              aria-haspopup="dialog"
              aria-controls="learn-sidebar"
              onClick={(event) => {
                triggerHaptic(8);
                playPanelOpen();
                setIsMoreExpanded(true);
                onOpenNavigation(event.currentTarget);
              }}
            >
              {activeMobileTab === 'more' && (
                <motion.span
                  layoutId="learn-mobile-active-pill"
                  transition={SPRING.pill}
                  className="learn-mobile-nav-pill"
                  aria-hidden="true"
                />
              )}
              <motion.span
                className="learn-mobile-nav-icon"
                animate={activeMobileTab === 'more' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
                whileTap={{ scale: 0.84 }}
                transition={SPRING.bouncy}
              >
                <Ellipsis size={18} aria-hidden="true" />
              </motion.span>
              <span>More</span>
            </button>
          </nav>
        ) : (
      <nav className="learn-mobile-nav" aria-label="Mobile navigation">
        <Link
          to={LEARN_PATHS.HOME}
          className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'home' ? ' is-active' : ''}`}
          aria-label="Home"
          aria-current={isHomeActive ? 'page' : undefined}
          onClick={(event) => {
            triggerHaptic(8);
            playAndClose(event);
          }}
        >
          {activeMobileTab === 'home' && (
            <motion.span
              layoutId="learn-mobile-active-pill"
              transition={SPRING.pill}
              className="learn-mobile-nav-pill"
              aria-hidden="true"
            />
          )}
          <motion.span
            className="learn-mobile-nav-icon"
            animate={activeMobileTab === 'home' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
            whileTap={{ scale: 0.84 }}
            transition={SPRING.bouncy}
          >
            <HomeIcon size={18} aria-hidden="true" />
          </motion.span>
          <span className="learn-nav-label">Home</span>
        </Link>
        <button
          type="button"
          className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'create' ? ' is-active' : ''}`}
          aria-label="Open Create navigation"
          aria-haspopup="dialog"
          aria-controls="learn-sidebar"
          onClick={(event) => {
            triggerHaptic(8);
            playPanelOpen();
            setIsCreateExpanded(true);
            onOpenNavigation(event.currentTarget);
          }}
        >
          {activeMobileTab === 'create' && (
            <motion.span
              layoutId="learn-mobile-active-pill"
              transition={SPRING.pill}
              className="learn-mobile-nav-pill"
              aria-hidden="true"
            />
          )}
          <motion.span
            className="learn-mobile-nav-icon"
            animate={activeMobileTab === 'create' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
            whileTap={{ scale: 0.84 }}
            transition={SPRING.bouncy}
          >
            <FileText size={18} aria-hidden="true" />
          </motion.span>
          <span>Create</span>
        </button>
        <button
          ref={savedMobileButtonRef}
          type="button"
          className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'saved' ? ' is-active' : ''}`}
          aria-label="Saved materials options"
          aria-haspopup="menu"
          aria-expanded={isSavedPopupOpen}
          aria-controls="learn-saved-bottom-popup"
          onClick={() => {
            triggerHaptic(8);
            if (isSavedPopupOpen) playPanelClose();
            else playPanelOpen();
            setIsSavedPopupOpen((open) => !open);
          }}
        >
          {activeMobileTab === 'saved' && (
            <motion.span
              layoutId="learn-mobile-active-pill"
              transition={SPRING.pill}
              className="learn-mobile-nav-pill"
              aria-hidden="true"
            />
          )}
          <motion.span
            className="learn-mobile-nav-icon"
            animate={activeMobileTab === 'saved' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
            whileTap={{ scale: 0.84 }}
            transition={SPRING.bouncy}
          >
            <History size={18} aria-hidden="true" />
          </motion.span>
          <span>Saved</span>
        </button>
        <button
          type="button"
          className={`learn-nav-link learn-mobile-nav-link${activeMobileTab === 'more' ? ' is-active' : ''}`}
          aria-label="More navigation options"
          aria-haspopup="dialog"
          aria-controls="learn-sidebar"
          onClick={(event) => {
            triggerHaptic(8);
            playPanelOpen();
            setIsSavedPopupOpen(false);
            setIsMoreExpanded(true);
            onOpenNavigation(event.currentTarget);
          }}
        >
          {activeMobileTab === 'more' && (
            <motion.span
              layoutId="learn-mobile-active-pill"
              transition={SPRING.pill}
              className="learn-mobile-nav-pill"
              aria-hidden="true"
            />
          )}
          <motion.span
            className="learn-mobile-nav-icon"
            animate={activeMobileTab === 'more' ? { y: -2, scale: 1.1 } : { y: 0, scale: 1 }}
            whileTap={{ scale: 0.84 }}
            transition={SPRING.bouncy}
          >
            <Ellipsis size={18} aria-hidden="true" />
          </motion.span>
          <span>More</span>
        </button>
      </nav>
          )}
        </>
      )}
      <AnimatePresence>
        {!isLearnerPractice && !isLearnerMode && isSavedPopupOpen && (
          <>
            <motion.div
              className="learn-saved-bottom-backdrop"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => {
                playPanelClose();
                setIsSavedPopupOpen(false);
              }}
            />
            <motion.div
              ref={savedPopupRef}
              id="learn-saved-bottom-popup"
              className="learn-saved-bottom-popup"
              role="menu"
              aria-label="Saved materials"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={SPRING.bouncy}
              style={{
                left: `${savedPopupPosition.left}px`,
                '--saved-caret-x': `${savedPopupPosition.caretX}px`,
              }}
            >
              <Link
                to={LEARN_PATHS.MATERIALS}
                role="menuitem"
                className={`learn-saved-bottom-option${isSavedLessonPlansActive ? ' is-active' : ''}`}
                onClick={playAndClose}
              >
                <CalendarDays size={17} aria-hidden="true" />
                <span>Saved lesson plans</span>
                <ChevronRight size={15} className="learn-saved-option-arrow" aria-hidden="true" />
              </Link>
              <Link
                to={`${LEARN_PATHS.AI_COACH}?view=history`}
                role="menuitem"
                className={`learn-saved-bottom-option${isSavedAssessmentToolsActive ? ' is-active' : ''}`}
                onClick={playAndClose}
              >
                <ClipboardCheck size={17} aria-hidden="true" />
                <span>Saved assessment tools</span>
                <ChevronRight size={15} className="learn-saved-option-arrow" aria-hidden="true" />
              </Link>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

function LeaveCreationDialog({ onLeave, onStay, isQuestionWorkflow }) {
  const { playClick, playPanelOpen, playPanelClose } = useSound();
  const dialogRef = useRef(null);
  const stayButtonRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    playPanelOpen();
    stayButtonRef.current?.focus();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [playPanelOpen]);

  return (
    <dialog
      ref={dialogRef}
      className="learn-leave-dialog"
      aria-labelledby="learn-leave-title"
      aria-describedby="learn-leave-description"
      onCancel={(event) => {
        event.preventDefault();
        playPanelClose();
        onStay();
      }}
    >
      <span className="learn-leave-dialog-eyebrow">CREATION IN PROGRESS</span>
      <h2 id="learn-leave-title">{isQuestionWorkflow ? 'Leave question creation?' : 'Leave this material?'}</h2>
      <p id="learn-leave-description">{isQuestionWorkflow
        ? 'Your current setup or unsaved edits may be lost, and generation may be interrupted. Previously saved questions remain in this browser.'
        : 'Your setup is saved on this device, but you can stay and keep working without interrupting your flow.'}</p>
      <div className="learn-leave-dialog-actions">
        <button
          ref={stayButtonRef}
          type="button"
          className="learn-leave-dialog-stay"
          onClick={() => {
            playPanelClose();
            onStay();
          }}
        >
          Stay and continue
        </button>
        <button
          type="button"
          className="learn-leave-dialog-leave"
          onClick={() => {
            playClick();
            onLeave();
          }}
        >
          Leave creation
        </button>
      </div>
    </dialog>
  );
}

export default function LearnWorkspace() {
  const { theme, toggleTheme } = useThemeStore();
  const { playToggle, playPageEnter, playPageBack, playPanelOpen, playPanelClose } = useSound();
  const navigate = useNavigate();
  const learnSession = useLearnAuthStore((state) => state.session);
  const learnAuthLoading = useLearnAuthStore((state) => state.isLoading);
  const activeViewMode = useLearnAuthStore((state) => state.activeViewMode);
  const sessionExpiredNotice = useLearnAuthStore((state) => state.sessionExpiredNotice);
  const openAuthModalRequested = useLearnAuthStore((state) => state.openAuthModalRequested);
  const dismissSessionExpiredNotice = useLearnAuthStore((state) => state.dismissSessionExpiredNotice);
  const bootstrapLearnAuth = useLearnAuthStore((state) => state.bootstrap);
  const setLearnAuthenticated = useLearnAuthStore((state) => state.setAuthenticated);
  const setLearnViewMode = useLearnAuthStore((state) => state.setViewMode);
  const logoutLearnAuth = useLearnAuthStore((state) => state.logout);
  const [isLearnAuthOpen, setIsLearnAuthOpen] = useState(false);
  const pendingViewModeRef = useRef(null);
  const [handledAuthModalRequest, setHandledAuthModalRequest] = useState(openAuthModalRequested);
  const needsLearnOnboarding = Boolean(
    learnSession?.authenticated && (learnSession.onboarding_required || !learnSession.profile),
  );
  const isTempViewMode = isTemporaryViewMode(learnSession, activeViewMode);
  const isLearnAuthModalRequested = openAuthModalRequested > handledAuthModalRequest;
  const isLearnAuthModalOpen = isLearnAuthOpen || isLearnAuthModalRequested || (!learnAuthLoading && needsLearnOnboarding);
  const plans = useLocalPlans();
  const [questionCount, setQuestionCount] = useState(0);
  const location = useLocation();
  const navigationType = useNavigationType();
  const workspaceSearch = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const routeTransitionKey = `${location.pathname}|${workspaceSearch.get('type') || ''}|${workspaceSearch.get('view') || ''}|${workspaceSearch.get('format') || ''}`;
  const routeDirection = navigationType === 'POP' ? -1 : 1;
  const lastRouteKeyRef = useRef(routeTransitionKey);

  useEffect(() => {
    if (lastRouteKeyRef.current !== routeTransitionKey) {
      lastRouteKeyRef.current = routeTransitionKey;
      triggerHaptic(10);
      if (navigationType === 'POP') {
        playPageBack();
      } else {
        playPageEnter();
      }
    }
  }, [routeTransitionKey, navigationType, playPageEnter, playPageBack]);

  const isLearnerPractice = (location.pathname.replace(/\/+$/, '') || '/') === LEARN_PATHS.PRACTICE;
  const isLearnerLessonsView = isLearnerPractice && workspaceSearch.get('view') === 'lessons';
  const learnerFeedback = useLearnerTapFeedback(isLearnerPractice);
  const learnerMusic = useLearnerMusic(isLearnerPractice);

  useEffect(() => {
    let active = true;
    getQuestionHistorySummaries()
      .then((summaries) => {
        if (active && Array.isArray(summaries)) {
          setQuestionCount(summaries.length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname, location.search]);

  const totalSavedCount = plans.length + questionCount;
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.matchMedia('(max-width: 720px)').matches);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const sidebarRef = useRef(null);
  const sidebarToggleRef = useRef(null);
  const mobileNavReturnFocusRef = useRef(null);
  const previousRouteRef = useRef(`${location.pathname}${location.search}`);
  const [hasActiveCreationDraft, setHasActiveCreationDraft] = useState(false);
  const [isReviewingSavedSequence, setIsReviewingSavedSequence] = useState(false);
  const [hasQuestionDraft, setHasQuestionDraft] = useState(false);
  const [learnerUnsaved, setLearnerUnsaved] = useState(false);
  const [headerAnnouncement, setHeaderAnnouncement] = useState('');

  useEffect(() => {
    bootstrapLearnAuth();
  }, [bootstrapLearnAuth]);

  useEffect(() => {
    if (learnAuthLoading || !activeViewMode) return;
    const redirectTarget = getRedirectPathForViewMode(location.pathname, activeViewMode);
    if (redirectTarget) {
      navigate(redirectTarget, { replace: true });
    }
  }, [learnAuthLoading, activeViewMode, location.pathname, navigate]);

  useEffect(() => {
    if (location.pathname === LEARN_PATHS.CREATE) setIsSidebarCollapsed(true);
  }, [location.pathname]);

  const pageMeta = useMemo(() => {
    const currentPage = getLearnPageMetadata(location.pathname);
    return {
      ...currentPage,
      robots: isStagingLearnHostname() ? 'noindex,nofollow' : currentPage.robots,
      canonical: `${window.location.origin}${currentPage.canonicalPath}`,
    };
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 720px)');
    const updateViewport = () => setIsMobileViewport(mediaQuery.matches);
    updateViewport();
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', updateViewport);
    else mediaQuery.addListener(updateViewport);
    return () => {
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', updateViewport);
      else mediaQuery.removeListener(updateViewport);
    };
  }, []);

  const closeMobileNavigation = useCallback(({ focusMain = false } = {}) => {
    setIsMobileNavOpen(false);
    requestAnimationFrame(() => {
      const target = focusMain ? document.getElementById('learn-main') : mobileNavReturnFocusRef.current || sidebarToggleRef.current;
      target?.focus();
    });
  }, []);

  useEffect(() => {
    if (!isMobileNavOpen) return undefined;
    const sidebar = sidebarRef.current;
    const previousOverflow = document.body.style.overflow;
    const focusableSelector = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () => Array.from(sidebar?.querySelectorAll(focusableSelector) || [])
      .filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true' && element.getClientRects().length > 0);
    document.body.style.overflow = 'hidden';
    getFocusable()[0]?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMobileNavigation();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        sidebar?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!sidebar?.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileNavOpen, closeMobileNavigation]);

  useEffect(() => {
    if (!isMobileViewport) setIsMobileNavOpen(false);
  }, [isMobileViewport]);

  useEffect(() => {
    const currentRoute = `${location.pathname}${location.search}`;
    if (previousRouteRef.current !== currentRoute) {
      previousRouteRef.current = currentRoute;
      if (isMobileNavOpen) closeMobileNavigation({ focusMain: true });
    }
  }, [location.pathname, location.search, isMobileNavOpen, closeMobileNavigation]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  const isCreateWorkflow = (location.pathname.replace(/\/+$/, '') || '/') === LEARN_PATHS.CREATE;
  const isCreateWizardDockActive = isCreateWorkflow && Boolean(new URLSearchParams(location.search).get('type'));
  const isQuestionWorkflow = (location.pathname.replace(/\/+$/, '') || '/') === LEARN_PATHS.AI_COACH;
  const confirmLearnerNavigation = (event) => {
    if (learnerUnsaved && !window.confirm('Some learning progress could not be saved in this browser. Leave anyway?')) event.preventDefault();
  };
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

  const handleToggleViewMode = useCallback((nextMode) => {
    if (!learnSession?.authenticated || !learnSession?.profile || !nextMode || nextMode === activeViewMode) return;
    if (isLearnerPractice && learnerUnsaved) {
      if (!window.confirm('Some learning progress could not be saved in this browser. Switch workspace anyway?')) {
        return;
      }
    }
    const targetPath = getRedirectPathForViewMode(location.pathname, nextMode);
    const willBlock = Boolean(
      targetPath && (
        (hasActiveCreationDraft && location.pathname === LEARN_PATHS.CREATE && targetPath !== LEARN_PATHS.CREATE)
        || (hasQuestionDraft && location.pathname === LEARN_PATHS.AI_COACH && targetPath !== LEARN_PATHS.AI_COACH)
      ),
    );
    if (willBlock) {
      pendingViewModeRef.current = nextMode;
      navigate(targetPath);
      return;
    }
    playToggle();
    triggerHaptic(8);
    setLearnViewMode(nextMode);
    if (targetPath) {
      navigate(targetPath);
    }
  }, [
    learnSession,
    activeViewMode,
    isLearnerPractice,
    learnerUnsaved,
    location.pathname,
    hasActiveCreationDraft,
    hasQuestionDraft,
    navigate,
    playToggle,
    setLearnViewMode,
  ]);

  const accountPrimaryName = learnSession?.profile?.display_name || 'My account';
  const accountSecondaryMeta = learnSession?.profile?.display_name
    ? (isTempViewMode ? 'Preview' : `${totalSavedCount} local`)
    : `${totalSavedCount} local`;
  const brandHomePath = getDefaultHomePathForViewMode(activeViewMode);

  const navigationToggle = <button
    type="button"
    ref={sidebarToggleRef}
    className="learn-sidebar-toggle"
    aria-label={(isMobileViewport ? isMobileNavOpen : !isSidebarCollapsed) ? 'Close navigation' : 'Open navigation'}
    aria-expanded={isMobileViewport ? isMobileNavOpen : !isSidebarCollapsed}
    aria-controls="learn-sidebar"
    title={(isMobileViewport ? isMobileNavOpen : !isSidebarCollapsed) ? 'Close navigation' : 'Open navigation'}
    onClick={(event) => {
      if (isMobileViewport) {
        triggerHaptic(8);
        if (isMobileNavOpen) {
          playPanelClose();
          closeMobileNavigation();
        } else {
          playPanelOpen();
          mobileNavReturnFocusRef.current = event.currentTarget;
          setIsMobileNavOpen(true);
        }
      } else {
        playToggle();
        setIsSidebarCollapsed((collapsed) => !collapsed);
      }
    }}
  >
    {isMobileViewport && isMobileNavOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
  </button>;

  return (
    <MotionConfig reducedMotion="user">
    <div className={`learn-app-root ${theme}${isCreateWorkflow ? ' is-create-workflow' : ''}${isLearnerPractice ? ' is-learner-practice' : ''}`}>
      <div className="learn-ambient-canvas" aria-hidden="true">
        <span className="learn-ambient-orb learn-ambient-orb--primary" />
        <span className="learn-ambient-orb learn-ambient-orb--secondary" />
      </div>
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
      <a
        className="learn-skip-content"
        href="#learn-main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('learn-main')?.focus();
        }}
      >
        Skip to main content
      </a>
      {isLearnerPractice ? (
        <header className="learner-topbar" inert={isMobileNavOpen ? true : undefined}>
          <div className="learner-topbar-left">
            {navigationToggle}
            <Link className="learner-brand" to={brandHomePath} onClick={confirmLearnerNavigation}>
              <span><Sparkles size={21} aria-hidden="true" /></span><strong>GenesisOs AI Coach</strong>
            </Link>
          </div>
          <nav className="learner-topbar-nav" aria-label="Learner navigation">
            <div className="learner-nav-tabs" role="tablist" aria-label="Learning sections">
              <Link
                to={LEARN_PATHS.PRACTICE}
                role="tab"
                aria-selected={!isLearnerLessonsView}
                className={`learner-nav-tab transition-transform duration-150 active:scale-[0.97]${!isLearnerLessonsView ? ' is-active' : ''}`}
                onClick={confirmLearnerNavigation}
              >
                <House size={18} aria-hidden="true" />
                <span>{LEARNER_STRINGS.header.learnTab}</span>
              </Link>
              <Link
                to={`${LEARN_PATHS.PRACTICE}?view=lessons`}
                role="tab"
                aria-selected={isLearnerLessonsView}
                className={`learner-nav-tab transition-transform duration-150 active:scale-[0.97]${isLearnerLessonsView ? ' is-active' : ''}`}
                onClick={confirmLearnerNavigation}
              >
                <BookOpen size={18} aria-hidden="true" />
                <span>{LEARNER_STRINGS.header.savedTab}</span>
              </Link>
            </div>
            <div className="learner-topbar-account">
              {learnSession?.authenticated && activeViewMode && (
                <ProfileViewToggle
                  compact
                  activeViewMode={activeViewMode}
                  savedProfileKind={learnSession.profile?.kind}
                  isTempViewMode={isTempViewMode}
                  onSwitchViewMode={handleToggleViewMode}
                />
              )}
              {learnSession?.authenticated ? (
                <button
                  type="button"
                  className="learn-auth-account-button"
                  onClick={() => navigate(LEARN_PATHS.PROFILE)}
                  title="Open Profile & Settings"
                >
                  <span className="learn-auth-account-dot" aria-hidden="true" />
                  <span>{learnSession.profile?.display_name || 'My account'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="learn-auth-signin-button"
                  onClick={() => setIsLearnAuthOpen(true)}
                  disabled={learnAuthLoading}
                >
                  Sign in
                </button>
              )}
            </div>
            <div className="learner-nav-actions">
              <button type="button" className="learn-sound-toggle learner-labeled-icon-btn" aria-label="Sound effects across AI Coach" aria-pressed={!learnerFeedback.isMuted}
                title={learnerFeedback.isMuted ? 'Turn sound effects on across AI Coach' : 'Turn sound effects off across AI Coach'}
                onClick={() => {
                  const nextMuted = !learnerFeedback.isMuted;
                  learnerFeedback.setMuted(nextMuted);
                  setHeaderAnnouncement(nextMuted ? 'Sound effects off' : 'Sound effects on');
                }}>
                {learnerFeedback.isMuted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                <span className="learner-icon-label">{LEARNER_STRINGS.header.soundLabel}</span>
              </button>
              <button type="button" className="learn-sound-toggle learner-labeled-icon-btn" aria-label="Background music" aria-pressed={learnerMusic.enabled}
                title={learnerMusic.enabled ? 'Turn background music off' : 'Turn background music on'}
                onClick={() => {
                  setHeaderAnnouncement(learnerMusic.enabled ? 'Background music off' : 'Background music on');
                  learnerMusic.toggle();
                }}>
                <Music2 size={18} aria-hidden="true" />
                <span className="learner-icon-label">{LEARNER_STRINGS.header.musicLabel}</span>
              </button>
              {learnerFeedback.vibrationAvailable && (
                <button type="button" className="learn-sound-toggle learner-vibration-toggle learner-labeled-icon-btn"
                  aria-label={learnerFeedback.vibrationEnabled ? LEARNER_STRINGS.header.vibrateOnLabel : LEARNER_STRINGS.header.vibrateOffLabel}
                  aria-pressed={learnerFeedback.vibrationEnabled}
                  title={learnerFeedback.vibrationEnabled ? 'Turn tap vibration off' : 'Turn tap vibration on'}
                  onClick={() => {
                    setHeaderAnnouncement(learnerFeedback.vibrationEnabled ? LEARNER_STRINGS.header.vibrateOffLabel : LEARNER_STRINGS.header.vibrateOnLabel);
                    learnerFeedback.toggleVibration();
                  }}>
                  {learnerFeedback.vibrationEnabled ? <Vibrate size={18} aria-hidden="true" /> : <VibrateOff size={18} aria-hidden="true" />}
                  <span className="learner-icon-label">Vibrate</span>
                </button>
              )}
              <button type="button" className="learn-theme-toggle learner-labeled-icon-btn"
                onClick={() => {
                  setHeaderAnnouncement(theme === 'light' ? 'Dark theme enabled' : 'Light theme enabled');
                  toggleTheme();
                }}
                aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}>
                {theme === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
                <span className="learner-icon-label">{theme === 'light' ? LEARNER_STRINGS.header.darkLabel : LEARNER_STRINGS.header.lightLabel}</span>
              </button>
            </div>
            <span className="learner-sr-only" aria-live="polite">{headerAnnouncement}</span>
          </nav>
          {learnerMusic.status === 'waiting' && <p className="learner-feedback-warning" role="status">Tap or press a key to start the background music.</p>}
          {learnerMusic.status === 'unavailable' && <p className="learner-feedback-warning" role="status">Background music is unavailable. Try turning it off and on.</p>}
          {learnerMusic.preferenceError && <p className="learner-feedback-warning" role="status">Music setting could not be saved on this device.</p>}
          {learnerFeedback.vibrationError && <p className="learner-feedback-warning" role="status">Vibration setting could not be saved on this device.</p>}
        </header>
      ) : <header
        inert={isMobileNavOpen ? true : undefined}
        className={`learn-topbar${[LEARN_PATHS.HOME, LEARN_PATHS.ASSESSMENT, LEARN_PATHS.LEARNING].includes(location.pathname) ? ' has-page-heading' : ''}`}
      >
        {navigationToggle}
        <Link className="learn-mobile-brand" to={brandHomePath} aria-label="GenesisOs AI Coach home">
          <motion.span
            key={routeTransitionKey}
            className="learn-brand-icon"
            initial={{ scale: 0.82, rotate: -10 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={SPRING.bouncy}
          >
            <BookOpenCheck size={20} aria-hidden="true" />
          </motion.span>
          <strong>GenesisOs AI Coach</strong>
        </Link>
        <div className="learn-topbar-title">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${pageMeta.heading || pageMeta.label}:${isReviewingSavedSequence}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}
            >
              <strong>{isReviewingSavedSequence ? 'Lesson sequence review' : pageMeta.heading || pageMeta.label || 'GenesisOs AI Coach'}</strong>
              <span>{isReviewingSavedSequence ? 'Review the AI lesson recommendation before generating lesson plans.' : pageMeta.description}</span>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="learn-topbar-actions">
          <span className="learn-country-chip"><span>GH</span> Ghana · NaCCA</span>
          {learnSession?.authenticated && activeViewMode && (
            <ProfileViewToggle
              activeViewMode={activeViewMode}
              savedProfileKind={learnSession.profile?.kind}
              isTempViewMode={isTempViewMode}
              onSwitchViewMode={handleToggleViewMode}
            />
          )}
          {learnSession?.authenticated ? (
            <button
              type="button"
              className={`learn-auth-account-button${isTempViewMode ? ' is-temp-preview' : ''}`}
              onClick={() => navigate(LEARN_PATHS.PROFILE)}
              title={isTempViewMode ? `Temporarily viewing ${activeViewMode} workspace — open Profile & Settings` : 'Open Profile & Settings'}
            >
              <span className="learn-auth-account-dot" aria-hidden="true" />
              <span className="learn-auth-account-name">{accountPrimaryName}</span>
              <span className="learn-auth-account-meta"> · {accountSecondaryMeta}</span>
            </button>
          ) : (
            <span className="learn-local-save-chip" title="Saved in this browser only until you sign in.">
              <CheckCircle2 size={15} aria-hidden="true" /> Guest · {totalSavedCount} saved
            </span>
          )}
          {!learnSession?.authenticated && (
            <button
              type="button"
              className="learn-auth-signin-button"
              onClick={() => setIsLearnAuthOpen(true)}
              disabled={learnAuthLoading}
            >
              Sign in
            </button>
          )}
          <SoundControlPopover />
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
        <TopbarScrollProgress />
      </header>}

      <div className={`learn-workspace-layout${isSidebarCollapsed && !isMobileNavOpen ? ' is-sidebar-collapsed' : ''}`}>
        <WorkspaceNav
          isCollapsed={isMobileViewport ? !isMobileNavOpen : isSidebarCollapsed}
          isMobileOpen={isMobileNavOpen}
          isMobileViewport={isMobileViewport}
          isLearnerPractice={isLearnerPractice}
          isCreateWizardDockActive={isCreateWizardDockActive}
          activeViewMode={activeViewMode}
          savedProfileKind={learnSession?.profile?.kind || null}
          isTempViewMode={isTempViewMode}
          isAuthenticated={Boolean(learnSession?.authenticated)}
          onToggleViewMode={handleToggleViewMode}
          onBeforeNavigate={isLearnerPractice ? confirmLearnerNavigation : undefined}
          sidebarRef={sidebarRef}
          onNavigate={({ focusMain = false } = {}) => {
            setIsSidebarCollapsed(true);
            closeMobileNavigation({ focusMain });
          }}
          onOpenNavigation={(trigger) => {
            mobileNavReturnFocusRef.current = trigger;
            setIsMobileNavOpen(true);
          }}
          onExpandNavigation={() => setIsSidebarCollapsed(false)}
        />
        <main className="learn-main-content" id="learn-main" tabIndex={-1} inert={isMobileNavOpen ? true : undefined}>
          {sessionExpiredNotice && (
            <div className="learn-session-expired-banner" role="alert">
              <AlertTriangle size={18} aria-hidden="true" />
              <span className="learn-session-expired-text">
                <strong>Session expired:</strong> Your 7-day session ended. Sign in again to keep syncing — your work on this page is still here.
              </span>
              <div className="learn-session-expired-actions">
                <button
                  type="button"
                  className="learn-session-expired-cta"
                  onClick={() => setIsLearnAuthOpen(true)}
                >
                  Sign in again
                </button>
                <button
                  type="button"
                  className="learn-session-expired-dismiss"
                  aria-label="Dismiss session expired notice"
                  onClick={dismissSessionExpiredNotice}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
          <AnimatePresence mode="wait" custom={routeDirection}>
            <motion.div
              key={routeTransitionKey}
              custom={routeDirection}
              variants={playfulPageVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="learn-route-stage"
            >
              <Routes>
                <Route
                  path={LEARN_PATHS.HOME}
                  element={
                    activeViewMode === 'teacher'
                      ? <CreateChoices isHome />
                      : activeViewMode === 'learner'
                        ? <Navigate to={LEARN_PATHS.PRACTICE} replace />
                        : <Dashboard />
                  }
                />
                <Route path={LEARN_PATHS.ASSESSMENT} element={<AssessmentDashboard />} />
                <Route path={LEARN_PATHS.LEARNING} element={<LearningDashboard />} />
                <Route path={LEARN_PATHS.CREATE} element={<CreateMaterial onWorkflowStateChange={setHasActiveCreationDraft} />} />
                <Route path={LEARN_PATHS.TEAM} element={<TeamPage activeViewMode={activeViewMode} />} />
                <Route path={LEARN_PATHS.GUIDE} element={<GettingStartedPage activeViewMode={activeViewMode} />} />
                <Route path={LEARN_PATHS.MATERIALS} element={<MaterialsLibrary onReviewStateChange={setIsReviewingSavedSequence} />} />
                <Route path={LEARN_PATHS.HOMEPAGE} element={<Navigate to={brandHomePath} replace />} />
                <Route
                  path={LEARN_PATHS.PRIVACY}
                  element={<PrivacyPolicy canonicalUrl={`${window.location.origin}${LEARN_PATHS.PRIVACY}`} embedded={true} />}
                />
                <Route path={LEARN_PATHS.BLOG} element={<BlogList />} />
                <Route path={LEARN_PATHS.BLOG_CATEGORY} element={<BlogList />} />
                <Route path={LEARN_PATHS.BLOG_POST} element={<BlogDetail />} />
                <Route path={LEARN_PATHS.AI_COACH} element={<PublicQuestionGenerator onWorkflowStateChange={setHasQuestionDraft} />} />
                <Route path={LEARN_PATHS.PRACTICE} element={<LearnerPractice onUnsavedStateChange={setLearnerUnsaved} />} />
                <Route path={LEARN_PATHS.PRACTICE_MOCKUP} element={<React.Suspense fallback={<div className="learn-page" aria-busy="true">Loading practice experience…</div>}><PracticeMockup /></React.Suspense>} />
                <Route path={LEARN_PATHS.MATH_DIAGRAM_LAB} element={<React.Suspense fallback={<div className="learn-page" aria-busy="true">Loading Math Diagram Lab…</div>}><MathDiagramLab /></React.Suspense>} />
                <Route path={LEARN_PATHS.SCIENCE_DIAGRAM_LAB} element={<React.Suspense fallback={<div className="learn-page" aria-busy="true">Loading Science Diagram Lab…</div>}><ScienceDiagramLab /></React.Suspense>} />
                <Route path={LEARN_PATHS.NOTES_CHAT_PREVIEW} element={<React.Suspense fallback={<div className="learn-page" aria-busy="true">Loading ChatGPT Notes preview…</div>}><NotesChatPreviewPage /></React.Suspense>} />
                <Route path={LEARN_PATHS.PROFILE} element={<LearnProfilePage onOpenAuthModal={() => setIsLearnAuthOpen(true)} />} />
                <Route path={LEARN_PATHS.SETTINGS} element={<Navigate to={LEARN_PATHS.PROFILE} replace />} />
                <Route path="/share/:token" element={<LearnSharedResource />} />
                <Route path={LEARN_PATHS.LEGACY_PLAN} element={<Navigate to={{ pathname: LEARN_PATHS.CREATE, search: location.search }} replace />} />
                <Route path="*" element={<NotFound homePath={brandHomePath} homeLabel="Return to AI Coach" embedded={true} />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
          {isLearnerPractice ? (
            <footer className="learner-footer"><strong>GenesisOs AI Coach</strong><Link to="/privacy">Privacy</Link><span>Made for curious minds in Ghana.</span></footer>
          ) : (
            <footer className="learn-footer">
              <span>GenesisOs AI Coach · Ghana NaCCA curriculum</span>
              <Link to={LEARN_PATHS.BLOG}>Blog</Link>
              <Link to="/privacy">Privacy</Link>
              <span>{totalSavedCount} item{totalSavedCount === 1 ? '' : 's'} saved on this device</span>
            </footer>
          )}
        </main>
      </div>
      <LearnAuthModal
        open={isLearnAuthModalOpen}
        onClose={() => {
          if (!needsLearnOnboarding) {
            setIsLearnAuthOpen(false);
            setHandledAuthModalRequest(openAuthModalRequested);
          }
        }}
        session={learnSession}
        activeViewMode={activeViewMode}
        onSwitchViewMode={handleToggleViewMode}
        sessionExpiredNotice={sessionExpiredNotice}
        onAuthenticated={(session, allowGuestImport = false, options = {}) => {
          setLearnAuthenticated({ authenticated: true, ...session }, options);
          if (!session.onboarding_required && session.profile?.kind) {
            const redirectTarget = getRedirectPathForViewMode(location.pathname, session.profile.kind);
            if (redirectTarget) {
              navigate(redirectTarget, { replace: true });
            }
          }
          if (!allowGuestImport || session.onboarding_required || session.profile?.kind !== 'learner') return;
          const readGuest = (key) => {
            try {
              const value = window.localStorage.getItem(key);
              return value ? JSON.parse(value) : null;
            } catch {
              return null;
            }
          };
          const lessons = readGuest('genesis_learner_lessons_v1');
          const goals = readGuest('genesis_learner_goal_history_v1');
          const practice = readGuest('genesis_learner_practice_v1');
          const hasLessons = Array.isArray(lessons) && lessons.length > 0;
          const hasGoals = Array.isArray(goals) && goals.length > 0;
          const hasPractice = Boolean(practice && typeof practice === 'object' && Object.keys(practice).length > 0);
          if (!hasLessons && !hasGoals && !hasPractice) return;
          importGuestLearnData({
            lessons: hasLessons ? lessons : undefined,
            goals: hasGoals ? goals : undefined,
            practice: hasPractice ? practice : undefined,
          })
            .then(() => useLearnAuthStore.getState().refreshArtifacts())
            .catch((error) => {
              console.warn('Guest Learn data could not be imported.', error);
            });
        }}
        onLogout={() => {
          setIsLearnAuthOpen(false);
          setHandledAuthModalRequest(openAuthModalRequested);
          logoutLearnAuth();
        }}
      />
      {blocker.state === 'blocked' && (
        <LeaveCreationDialog
          isQuestionWorkflow={isQuestionWorkflow}
          onStay={() => {
            pendingViewModeRef.current = null;
            blocker.reset();
          }}
          onLeave={() => {
            const pendingMode = pendingViewModeRef.current;
            pendingViewModeRef.current = null;
            if (pendingMode) {
              setLearnViewMode(pendingMode);
            }
            blocker.proceed();
          }}
        />
      )}
    </div>
    </MotionConfig>
  );
}
