import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  FileText,
  History,
  Moon,
  NotebookPen,
  Sun,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { getPublicSavedPlans } from '../../utils/publicLessonStorage';
import LessonPlanner from '../Staff/LessonPlanner/LessonPlanner';
import PrivacyPolicy from '../Marketing/PrivacyPolicy';
import './LearnWorkspace.css';

const getArtifactType = (plan) => (
  plan?.artifact_type || plan?.plan_data?.artifact_type ||
  (plan?.doc_type === 'learner_notes' ? 'single_indicator_learner_notes' : 'lesson_plan')
);

const getPlanTitle = (plan) => (
  plan?.topic || plan?.plan_data?.lesson_overview?.topic ||
  plan?.plan_data?.study_notes?.topic || plan?.indicator?.description || 'Untitled learning material'
);

function useLocalPlans() {
  const [plans, setPlans] = useState(() => getPublicSavedPlans());

  useEffect(() => {
    const refresh = () => setPlans(getPublicSavedPlans());
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  return plans;
}

function Dashboard() {
  const plans = useLocalPlans();
  const recentPlans = plans.slice(0, 4);
  const materialOptions = [
    {
      id: 'lesson-plan',
      icon: CalendarDays,
      eyebrow: 'FOR YOUR TEACHING',
      title: 'Plan a lesson or a week',
      description: 'Choose one lesson or plan your teaching across the week. Add your class and curriculum details, then review the draft.',
      action: 'Start a lesson plan',
      to: '/create?type=lesson_plan',
    },
    {
      id: 'learner-notes',
      icon: NotebookPen,
      eyebrow: 'FOR YOUR LEARNERS',
      title: 'Prepare learner notes',
      description: 'Create clear study notes linked to a selected NaCCA indicator. Edit the wording before sharing it with your class.',
      action: 'Create learner notes',
      to: '/create?type=learner_notes',
    },
    {
      id: 'saved-materials',
      icon: History,
      eyebrow: 'PICK UP WHERE YOU LEFT OFF',
      title: 'Open saved materials',
      description: plans.length
        ? `${plans.length} ${plans.length === 1 ? 'item is' : 'items are'} saved in this browser. Open, edit, print, or export them.`
        : 'Find the plans and notes you have saved in this browser. You can reopen, edit, print, or export them.',
      action: 'View saved materials',
      to: '/materials',
    },
  ];

  return (
    <div className="learn-dashboard">
      <section className="learn-welcome-card" aria-labelledby="learn-home-title">
        <div className="learn-welcome-copy">
          <span className="learn-eyebrow">GENESIS LEARN <span aria-hidden="true">/</span> GHANA BASIC SCHOOLS</span>
          <h1 id="learn-home-title">Plan your teaching. Prepare learners to learn.</h1>
          <p>Make a lesson plan for one lesson or the full week, or prepare clear notes for your learners. Start with your class and NaCCA curriculum.</p>
          <div className="learn-welcome-actions">
            <Link className="learn-primary-action" to="/create?type=lesson_plan">
              Start a lesson plan <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="learn-secondary-action" to="/create?type=learner_notes">
              Make learner notes
            </Link>
          </div>
        </div>
        <div className="learn-start-guide" aria-label="How to get started">
          <div className="learn-start-guide-heading">
            <span className="learn-guide-mark"><BookOpenCheck size={19} aria-hidden="true" /></span>
            <div><strong>A simple place to start</strong><span>From curriculum to classroom</span></div>
          </div>
          <ol>
            <li><span>1</span><div><strong>Choose what you need</strong><small>A lesson plan or learner notes</small></div></li>
            <li><span>2</span><div><strong>Select your class and topic</strong><small>Use the relevant NaCCA curriculum</small></div></li>
            <li><span>3</span><div><strong>Review and make it yours</strong><small>Edit, print, or save your material</small></div></li>
          </ol>
          <p className="learn-review-reminder"><CheckCircle2 size={15} aria-hidden="true" /> Always review a draft before teaching.</p>
        </div>
      </section>

      <section className="learn-choices-section" aria-labelledby="learn-choices-title">
        <div className="learn-section-heading learn-choices-heading">
          <div>
            <span className="learn-eyebrow">YOUR WORKSPACE</span>
            <h2 id="learn-choices-title">What would you like to do?</h2>
            <p>Choose an option to get started. You can review your work before you use it.</p>
          </div>
        </div>
        <div className="learn-choice-grid">
          {materialOptions.map(({ id, icon: Icon, eyebrow, title, description, action, to }) => (
            <Link className={`learn-choice-card learn-choice-card--${id}`} to={to} key={id}>
              <span className="learn-choice-icon"><Icon size={20} aria-hidden="true" /></span>
              <span className="learn-choice-eyebrow">{eyebrow}</span>
              <strong className="learn-choice-title">{title}</strong>
              <span className="learn-choice-description">{description}</span>
              <span className="learn-choice-action">{action}<ArrowUpRight size={16} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
        <p className="learn-storage-note"><FileText size={16} aria-hidden="true" /> Your saved materials stay in this browser on this device. Download or print a copy if you need to use them elsewhere.</p>
      </section>

      <section className="learn-recent-section" aria-labelledby="learn-recent-title">
        <div className="learn-section-heading">
          <div>
            <span className="learn-eyebrow">PICK UP AGAIN</span>
            <h2 id="learn-recent-title">Recently saved</h2>
            <p>Your latest materials saved in this browser.</p>
          </div>
          {plans.length > 0 && <Link to="/materials">View all materials <ArrowRight size={15} /></Link>}
        </div>
        {recentPlans.length ? (
          <div className="learn-recent-grid">
            {recentPlans.map((plan) => (
              <Link className="learn-recent-card" to="/materials" key={plan.id}>
                <span className="learn-recent-type">{getArtifactType(plan) === 'single_indicator_learner_notes' ? 'LEARNER NOTES' : getArtifactType(plan) === 'weekly_lesson_plan' ? 'WEEKLY LESSON PLAN' : 'LESSON PLAN'}</span>
                <strong>{getPlanTitle(plan)}</strong>
                <span>{plan.subject || plan.curriculum_metadata?.subject || 'NaCCA curriculum'} · {plan.level || plan.curriculum_metadata?.level || 'Basic School'}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="learn-empty-recent">
            <History size={22} />
            <div>
              <strong>Your saved materials will appear here</strong>
              <p>After you create a plan or notes, save them to find them here next time.</p>
            </div>
            <Link to="/create?type=lesson_plan">Create your first lesson plan <ArrowRight size={15} /></Link>
          </div>
        )}
      </section>
    </div>
  );
}
function CreateMaterial() {
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const initialDocType = ['lesson_plan', 'learner_notes', 'coverage_plan'].includes(requestedType)
    ? requestedType
    : null;

  return (
    <section className="learn-tool-page">
      <LessonPlanner
        key={initialDocType || 'default'}
        isPublic
        standalone
        initialDocType={initialDocType}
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

function WorkspaceNav() {
  const location = useLocation();
  const isCreatePath = location.pathname === '/create';
  const selectedType = new URLSearchParams(location.search).get('type');
  const activePage = location.pathname === '/'
    ? 'home'
    : location.pathname === '/materials'
      ? 'materials'
      : isCreatePath && selectedType === 'learner_notes'
        ? 'notes'
        : isCreatePath
          ? 'plans'
          : '';

  const navItems = [
    { id: 'home', label: 'Home', to: '/', icon: BookOpen },
    { id: 'plans', label: 'Weekly lesson plans', to: '/create?type=lesson_plan', icon: FileText },
    { id: 'notes', label: 'Learner notes', to: '/create?type=learner_notes', icon: NotebookPen },
    { id: 'materials', label: 'Generated materials', to: '/materials', icon: History },
  ];

  return (
    <>
      <aside className="learn-sidebar" aria-label="Learn app navigation">
        <div className="learn-sidebar-brand">
          <span className="learn-brand-icon"><BookOpenCheck size={21} /></span>
          <span><strong>Genesis Learn</strong><small>TEACHER WORKSPACE</small></span>
        </div>
        <nav className="learn-sidebar-nav">
          <span className="learn-nav-caption">WORKSPACE</span>
          {navItems.map(({ id, label, to, icon: Icon }) => (
            <NavLink key={id} to={to} end={id === 'home'} className={`learn-nav-link${activePage === id ? ' is-active' : ''}`}>
              <Icon size={18} aria-hidden="true" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="learn-sidebar-footnote">
          <CheckCircle2 size={16} />
          <span>Curriculum-grounded for Ghanaian Basic Schools.</span>
        </div>
      </aside>
      <nav className="learn-mobile-nav" aria-label="Mobile navigation">
        {navItems.filter((item) => item.id !== 'notes').map(({ id, label, to, icon: Icon }) => (
          <NavLink
            key={id}
            to={to}
            end={id === 'home'}
            aria-current={activePage === id || (id === 'plans' && activePage === 'notes') ? 'page' : undefined}
          >
            <Icon size={18} /><span>{id === 'materials' ? 'Library' : id === 'plans' ? 'Create' : label}</span>
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export default function LearnWorkspace() {
  const { theme, toggleTheme } = useThemeStore();
  const plans = useLocalPlans();
  const location = useLocation();
  const pageTitle = useMemo(() => (
    location.pathname === '/materials' ? 'Generated materials'
      : location.pathname === '/create' ? 'Create learning materials'
        : location.pathname === '/privacy' ? 'Privacy' : 'Home'
  ), [location.pathname]);

  useEffect(() => {
    document.title = `${pageTitle} | Genesis Learn`;
    document.documentElement.setAttribute('data-theme', theme);
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute(
        'content',
        'Create Ghana NaCCA curriculum-grounded weekly lesson plans and learner notes with Genesis Learn.',
      );
    }
  }, [pageTitle, theme]);

  return (
    <div className={`learn-app-root ${theme}`}>
      <header className="learn-topbar">
        <Link className="learn-mobile-brand" to="/" aria-label="Genesis Learn home">
          <span className="learn-brand-icon"><BookOpenCheck size={20} /></span><strong>Genesis Learn</strong>
        </Link>
        <div className="learn-topbar-title">
          <strong>Welcome to Genesis Learn</strong>
          <span>Build curriculum-grounded materials for your class.</span>
        </div>
        <div className="learn-topbar-actions">
          <span className="learn-country-chip"><span>GH</span> Ghana · NaCCA</span>
          <span className="learn-local-save-chip" title="Materials are saved in this browser">
            <CheckCircle2 size={15} /> Guest · {plans.length} saved
          </span>
          <button type="button" className="learn-theme-toggle" onClick={toggleTheme} aria-label="Toggle color theme">
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      <div className="learn-workspace-layout">
        <WorkspaceNav />
        <main className="learn-main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/create" element={<CreateMaterial />} />
            <Route path="/materials" element={<MaterialsLibrary />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/plan" element={<Navigate to="/create" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <footer className="learn-footer">
            <span>Genesis Learn · Ghana NaCCA curriculum</span>
            <Link to="/privacy">Privacy</Link>
            <span>{plans.length} item{plans.length === 1 ? '' : 's'} saved on this device</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
