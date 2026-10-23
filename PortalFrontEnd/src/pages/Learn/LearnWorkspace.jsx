import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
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
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { useSound } from '../../hooks/useSound';
import { getPublicSavedPlans } from '../../utils/publicLessonStorage';
import alluFamousPortrait from '../../assets/team/allu-famous.jpg';
import gideonAduFreduahPortrait from '../../assets/team/gideon-adu-freduah.jpeg';
import oforiRebeccaPortrait from '../../assets/team/ofori-rebecca.jpg';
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
  const { playClick, playNavigate } = useSound();
  const teamMembers = [
    {
      name: 'Gideon Adu Freduah',
      photo: gideonAduFreduahPortrait,
      title: 'Founder & Lead Developer',
      bio: 'A software developer and licensed Mathematics and ICT teacher, Gideon brings experience in both technology and education to building GenesisOS.',
      linkedin: 'https://gh.linkedin.com/in/gideon-adu-freduah-3321361a8',
    },
    {
      name: 'Allu Famous',
      photo: alluFamousPortrait,
      title: 'Licensed Pedagogical Facilitator, TTAG Volta Coordinator',
      bio: 'With more than 10 years of teaching experience, Allu brings licensed pedagogical expertise across Mathematics, English, Science, and Computing. He currently serves as the TTAG Volta Coordinator.',
    },
    {
      name: 'Ofori Rebecca',
      photo: oforiRebeccaPortrait,
      title: 'Licensed Pedagogical Facilitator',
      bio: 'Ofori Rebecca is a licensed pedagogical facilitator with more than 5 years of experience, bringing practical classroom knowledge and a strong grounding in pedagogy to the GenesisOs AI Coach team.',
    },
  ];

  return (
    <div className="learn-dashboard learn-home-page">
      <section className="learn-welcome-card" aria-labelledby="learn-home-title">
        <div className="learn-welcome-copy">
          <span className="learn-eyebrow">GENESIS LEARN <span aria-hidden="true">/</span> GHANA BASIC SCHOOLS</span>
          <h1 id="learn-home-title">Plan your teaching. Prepare learners to learn.</h1>
          <p>Use your class and NaCCA curriculum to prepare a lesson plan or clear notes for your learners. Review and edit each draft before using it in class.</p>
          <div className="learn-welcome-actions">
            <Link className="learn-primary-action" to="/create" onClick={() => playClick()}>
              Choose what to create <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className="learn-secondary-action" to="/guide" onClick={() => playNavigate()}>
              See how it works
            </Link>
          </div>
        </div>
        <div className="learn-home-aside" aria-label="GenesisOs AI Coach is for Ghanaian Basic School teachers">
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
        <Link className="learn-primary-action" to="/create" onClick={() => playClick()}>
          Go to create <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
      <section className="learn-home-shortcuts" aria-label="Quick ways to create a material">
        <Link className="learn-home-shortcut" to="/create?type=lesson_plan" onClick={() => playClick()}>
          <CalendarDays size={18} aria-hidden="true" />
          <span><strong>Lesson plan</strong><small>One lesson or a full week</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <Link className="learn-home-shortcut" to="/create?type=learner_notes" onClick={() => playClick()}>
          <NotebookPen size={18} aria-hidden="true" />
          <span><strong>Learner notes</strong><small>Study notes for your class</small></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </section>
      <section className="learn-team-section" aria-labelledby="learn-team-title">
        <div className="learn-team-heading">
          <span className="learn-eyebrow">THE PEOPLE BEHIND THE WORK</span>
          <h2 id="learn-team-title">Meet the team behind the GenesisOS AI Coach</h2>
          <p>Built by people who care about making teaching and learning better.</p>
        </div>
        <ul className="learn-team-grid">
          {teamMembers.map(({ name, photo, title, bio, linkedin }) => (
            <li className="learn-team-card" key={name}>
              {photo ? (
                <img className="learn-team-avatar learn-team-avatar-photo" src={photo} alt={`${name} portrait`} />
              ) : (
                <span className="learn-team-avatar" aria-hidden="true">
                  {name.split(' ').map((part) => part[0]).join('').slice(0, 2)}
                </span>
              )}
              <div className="learn-team-copy">
                <span className="learn-team-name">{name}</span>
                {title && <span className="learn-team-title">{title}</span>}
                {bio && <p className="learn-team-bio">{bio}</p>}
                {linkedin && (
                  <a className="learn-team-social" href={linkedin} target="_blank" rel="noreferrer" aria-label={`${name} on LinkedIn (opens in a new tab)`}>
                    <span className="learn-linkedin-mark" aria-hidden="true">in</span> LinkedIn
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
        <Link className="learn-team-more" to="/team" onClick={() => playNavigate()}>
          Get to know the team <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

function CreateChoices() {
  const { playSelect } = useSound();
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
          <Link
            className={`learn-choice-card learn-choice-card--${id}`}
            to={to}
            key={id}
            onClick={() => playSelect()}
          >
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

function TeamPage() {
  const { playNavigate } = useSound();
  const teamMembers = [
    {
      name: 'Gideon Adu Freduah',
      initials: 'GF',
      photo: gideonAduFreduahPortrait,
      title: 'Founder & Lead Developer',
      imageAlt: 'Portrait of Gideon Adu Freduah',
      bio: 'Gideon is a software developer and licensed Mathematics and ICT teacher. He founded GenesisOS and leads its development, bringing together experience in technology and education to build practical digital tools for Ghanaian schools.',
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
  const { playClick } = useSound();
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
      <Link className="learn-primary-action learn-guide-cta" to="/create" onClick={() => playClick()}>
        Choose a material <ArrowRight size={16} aria-hidden="true" />
      </Link>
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
  const { playNavigate } = useSound();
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
          <span><strong>GenesisOs AI Coach</strong><small>TEACHER WORKSPACE</small></span>
        </div>
        <nav className="learn-sidebar-nav">
          <span className="learn-nav-caption">WORKSPACE</span>
          {navItems.map(({ id, label, to, icon: Icon }) => (
            <NavLink
              key={id}
              to={to}
              end={id === 'home'}
              className={`learn-nav-link${activePage === id ? ' is-active' : ''}`}
              onClick={() => playNavigate()}
            >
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
            onClick={() => playNavigate()}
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
  const { isMuted, toggleMute, playToggle } = useSound();
  const plans = useLocalPlans();
  const location = useLocation();
  const pageMeta = useMemo(() => {
    const pages = {
      '/': {
        title: 'GenesisOs AI Coach | Ghana NaCCA Lesson Plans and Learner Notes',
        description: 'Create Ghana NaCCA curriculum-grounded lesson plans and learner notes with GenesisOs AI Coach. Review and edit each draft before using it in class.',
      },
      '/team': {
        title: 'Meet the Team | GenesisOs AI Coach',
        description: 'Meet the people building GenesisOs AI Coach, a curriculum-grounded teaching and learning assistant for Ghanaian schools.',
      },
      '/create': {
        title: 'Create Learning Materials | GenesisOs AI Coach',
        description: 'Prepare Ghana NaCCA-aligned lesson plans and learner notes with GenesisOs AI Coach.',
      },
      '/guide': {
        title: 'How It Works | GenesisOs AI Coach',
        description: 'See how GenesisOs AI Coach helps Ghanaian teachers move from curriculum selection to classroom-ready learning materials.',
      },
      '/materials': {
        title: 'Saved Learning Materials | GenesisOs AI Coach',
        description: 'Review and manage lesson plans and learner notes created with GenesisOs AI Coach.',
      },
      '/privacy': {
        title: 'Privacy | GenesisOs AI Coach',
        description: 'Read the privacy information for GenesisOs AI Coach.',
      },
    };
    const currentPage = pages[location.pathname] || pages['/'];
    return {
      ...currentPage,
      canonical: `https://learn.genesisengine.org${location.pathname === '/' ? '/' : location.pathname}`,
    };
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  return (
    <div className={`learn-app-root ${theme}`}>
      <Helmet>
        <title>{pageMeta.title}</title>
        <meta name="description" content={pageMeta.description} />
        <meta name="robots" content="index,follow,max-image-preview:large" />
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
          url: 'https://learn.genesisengine.org/',
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web browser',
          description: 'A curriculum-grounded teaching and learning assistant for Ghanaian schools.',
        })}</script>
      </Helmet>
      <header className="learn-topbar">
        <Link className="learn-mobile-brand" to="/" aria-label="GenesisOs AI Coach home">
          <span className="learn-brand-icon"><BookOpenCheck size={20} /></span><strong>GenesisOs AI Coach</strong>
        </Link>
        <div className="learn-topbar-title">
          <strong>Welcome to GenesisOs AI Coach</strong>
          <span>Build curriculum-grounded materials for your class.</span>
        </div>
        <div className="learn-topbar-actions">
          <span className="learn-country-chip"><span>GH</span> Ghana · NaCCA</span>
          <span className="learn-local-save-chip" title="Materials are saved in this browser">
            <CheckCircle2 size={15} /> Guest · {plans.length} saved
          </span>
          <button
            type="button"
            className={`learn-sound-toggle${isMuted ? ' is-muted' : ''}`}
            onClick={() => {
              playToggle();
              toggleMute();
            }}
            aria-label={isMuted ? 'Unmute sounds' : 'Mute sounds'}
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
            aria-label="Toggle color theme"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>
      </header>

      <div className="learn-workspace-layout">
        <WorkspaceNav />
        <main className="learn-main-content">
          <div key={location.pathname} className="learn-route-stage">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/create" element={<CreateMaterial />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/guide" element={<GettingStartedPage />} />
              <Route path="/materials" element={<MaterialsLibrary />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/plan" element={<Navigate to="/create" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
          <footer className="learn-footer">
            <span>GenesisOs AI Coach · Ghana NaCCA curriculum</span>
            <Link to="/privacy">Privacy</Link>
            <span>{plans.length} item{plans.length === 1 ? '' : 's'} saved on this device</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
