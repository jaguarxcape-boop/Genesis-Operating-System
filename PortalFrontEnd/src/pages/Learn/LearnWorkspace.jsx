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
  return (
    <div className="learn-dashboard learn-home-page">
      <section className="learn-welcome-card" aria-labelledby="learn-home-title">
        <div className="learn-welcome-copy">
          <span className="learn-eyebrow">GENESIS LEARN <span aria-hidden="true">/</span> GHANA BASIC SCHOOLS</span>
          <h1 id="learn-home-title">Plan your teaching. Prepare learners to learn.</h1>
          <p>Use your class and NaCCA curriculum to prepare a lesson plan or clear notes for your learners. Review and edit each draft before using it in class.</p>
          <div className="learn-welcome-actions">
            <Link className="learn-primary-action" to="/create">
              Choose what to create <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="learn-secondary-action" to="/guide">
              See how it works
            </Link>
          </div>
        </div>
        <div className="learn-home-aside" aria-label="Genesis Learn is for Ghanaian Basic School teachers">
          <span className="learn-home-aside-icon"><BookOpenCheck size={25} aria-hidden="true" /></span>
          <span className="learn-home-aside-label">A practical teacher workspace</span>
          <strong>From curriculum choice to classroom-ready material.</strong>
          <span className="learn-home-aside-caption">Make a plan, prepare learner notes, and keep your work together.</span>
        </div>
      </section>
      <section className="learn-home-next" aria-label="Next step">
        <div>
          <span className="learn-eyebrow">READY WHEN YOU ARE</span>
          <h2>Start with what you need today.</h2>
          <p>Choose a lesson plan or learner notes. The next page will guide you through the details.</p>
        </div>
        <Link className="learn-primary-action" to="/create">Go to create <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
      <section className="learn-home-shortcuts" aria-label="Quick ways to create a material">
        <Link className="learn-home-shortcut" to="/create?type=lesson_plan">
          <CalendarDays size={18} aria-hidden="true" />
          <span><strong>Lesson plan</strong><small>One lesson or a full week</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <Link className="learn-home-shortcut" to="/create?type=learner_notes">
          <NotebookPen size={18} aria-hidden="true" />
          <span><strong>Learner notes</strong><small>Study notes for your class</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

function CreateChoices() {
  const choices = [
    {
      id: 'lesson-plan',
      icon: CalendarDays,
      eyebrow: 'FOR YOUR TEACHING',
      title: 'Lesson plan',
      description: 'Prepare one lesson or plan teaching across the week. Choose your class, subject, curriculum indicators, and schedule.',
      action: 'Start a lesson plan',
      to: '/create?type=lesson_plan',
    },
    {
      id: 'learner-notes',
      icon: NotebookPen,
      eyebrow: 'FOR YOUR LEARNERS',
      title: 'Learner notes',
      description: 'Create learner-facing study notes linked to a selected NaCCA indicator. Review and edit them before sharing.',
      action: 'Create learner notes',
      to: '/create?type=learner_notes',
    },
  ];

  return (
    <section className="learn-page learn-create-page" aria-labelledby="learn-create-title">
      <div className="learn-page-intro">
        <span className="learn-eyebrow">CREATE MATERIALS</span>
        <h1 id="learn-create-title">What would you like to prepare?</h1>
        <p>Choose a type of material. We will guide you through the class and curriculum details next.</p>
      </div>
      <div className="learn-choice-grid learn-choice-grid--two">
        {choices.map(({ id, icon: Icon, eyebrow, title, description, action, to }) => (
          <Link className={`learn-choice-card learn-choice-card--${id}`} to={to} key={id}>
            <span className="learn-choice-icon"><Icon size={20} aria-hidden="true" /></span>
            <span className="learn-choice-eyebrow">{eyebrow}</span>
            <strong className="learn-choice-title">{title}</strong>
            <span className="learn-choice-description">{description}</span>
            <span className="learn-choice-action">{action}<ArrowUpRight size={16} aria-hidden="true" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function GettingStartedPage() {
  const steps = [
    { number: '01', title: 'Choose your material', detail: 'Start a lesson plan for one lesson or a full week, or choose learner notes.' },
    { number: '02', title: 'Select your class and curriculum', detail: 'Choose the level, subject, and NaCCA indicator or topic you are teaching.' },
    { number: '03', title: 'Review and make it yours', detail: 'Check the wording, examples, timing, and materials. Edit the draft, then print or download it.' },
  ];

  return (
    <section className="learn-page learn-guide-page" aria-labelledby="learn-guide-title">
      <div className="learn-page-intro">
        <span className="learn-eyebrow">HOW GENESIS LEARN WORKS</span>
        <h1 id="learn-guide-title">Three steps from curriculum to classroom</h1>
        <p>You stay in control. Start with your curriculum selection, then check and adjust the material for your learners.</p>
      </div>
      <ol className="learn-guide-list">
        {steps.map(({ number, title, detail }) => (
          <li className="learn-guide-step" key={number}>
            <span className="learn-guide-number">{number}</span>
            <div><h2>{title}</h2><p>{detail}</p></div>
          </li>
        ))}
      </ol>
      <div className="learn-guide-notes">
        <div className="learn-guide-note">
          <CheckCircle2 size={19} aria-hidden="true" />
          <div><strong>Review before teaching</strong><p>Generated material is a draft. Confirm it fits your class, available resources, and lesson time.</p></div>
        </div>
        <div className="learn-guide-note">
          <FileText size={19} aria-hidden="true" />
          <div><strong>Know where your work is saved</strong><p>Materials in this guest workspace stay in this browser on this device. Download or print a copy to keep it elsewhere.</p></div>
        </div>
      </div>
      <Link className="learn-primary-action learn-guide-cta" to="/create">Choose a material <ArrowRight size={16} aria-hidden="true" /></Link>
    </section>
  );
}
function CreateMaterial() {
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get('type');
  const initialDocType = ['lesson_plan', 'learner_notes', 'coverage_plan'].includes(requestedType)
    ? requestedType
    : null;

  if (!initialDocType) return <CreateChoices />;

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
  const activePage = location.pathname === '/'
    ? 'home'
    : location.pathname === '/materials'
      ? 'materials'
      : location.pathname === '/guide'
        ? 'guide'
        : location.pathname === '/create'
          ? 'create'
          : '';

  const navItems = [
    { id: 'home', label: 'Home', mobileLabel: 'Home', to: '/', icon: BookOpen },
    { id: 'create', label: 'Create materials', mobileLabel: 'Create', to: '/create', icon: FileText },
    { id: 'guide', label: 'How it works', mobileLabel: 'Guide', to: '/guide', icon: BookOpenCheck },
    { id: 'materials', label: 'Saved materials', mobileLabel: 'Library', to: '/materials', icon: History },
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
        {navItems.map(({ id, mobileLabel, to, icon: Icon }) => (
          <NavLink
            key={id}
            to={to}
            end={id === 'home'}
          >
            <Icon size={18} /><span>{mobileLabel}</span>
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
        : location.pathname === '/guide' ? 'How it works'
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

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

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
            <Route path="/guide" element={<GettingStartedPage />} />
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
