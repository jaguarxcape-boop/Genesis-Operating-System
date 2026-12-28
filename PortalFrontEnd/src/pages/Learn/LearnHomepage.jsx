import React from 'react';
import { Helmet } from 'react-helmet-async';
import {
  ArrowDown,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  Check,
  ClipboardCheck,
  GraduationCap,
  Menu,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import FeaturedBadges from '../../components/Marketing/FeaturedBadges';
import { useThemeStore } from '../../store/themeStore';
import { isStagingLearnHostname } from '../../api/config';
import { LEARN_PATHS, getLearnPageMetadata } from './learnRoutes';
import './LearnHomepage.css';

const pageMetadata = getLearnPageMetadata(LEARN_PATHS.HOMEPAGE);

const materialTypes = [
  {
    icon: CalendarDays,
    eyebrow: 'PLAN',
    title: 'Lesson plans',
    description: 'Shape a clear lesson around the curriculum indicator you are teaching.',
    action: 'Create a lesson plan',
    to: `${LEARN_PATHS.CREATE}?type=lesson_plan`,
  },
  {
    icon: GraduationCap,
    eyebrow: 'EXPLAIN',
    title: 'Learner notes',
    description: 'Prepare learner-friendly notes connected to the topic and curriculum.',
    action: 'Create learner notes',
    to: `${LEARN_PATHS.CREATE}?type=learner_notes`,
  },
  {
    icon: ClipboardCheck,
    eyebrow: 'CHECK',
    title: 'Assessment tools',
    description: 'Create questions and assessment materials to check learner understanding.',
    action: 'Explore assessment tools',
    to: LEARN_PATHS.ASSESSMENT,
  },
];

const commonQuestions = [
  {
    question: 'Does the AI Coach use the Ghana NaCCA curriculum?',
    answer: 'The creation workflow lets you select curriculum levels, subjects, strands, and indicators. Review each generated draft to make sure it fits your learners and lesson.',
  },
  {
    question: 'Can I edit the materials it creates?',
    answer: 'Yes. Generated materials are drafts for you to review and edit before using them.',
  },
  {
    question: 'Do I need to sign up to try it?',
    answer: 'You can start creating materials without signing up. Saved materials are kept in the current browser.',
  },
  {
    question: 'Does AI replace my professional judgment?',
    answer: 'No. The AI Coach helps prepare a starting draft; you decide what is accurate, appropriate, and useful for your class.',
  },
];

const curriculumExampleFields = [
  { label: 'Level', value: 'JHS 1' },
  { label: 'Subject', value: 'Computing' },
  { label: 'Strand', value: 'Introduction to Computing' },
  { label: 'Indicator', value: 'B7.1.1.1.1 - Discuss the fourth-generation computers' },
];

export default function LearnHomepage() {
  const { theme, toggleTheme } = useThemeStore();
  const isLightTheme = theme === 'light';
  const canonicalUrl = `${window.location.origin}${pageMetadata.canonicalPath}`;
  const closeMobileMenu = (event) => {
    const menu = event.currentTarget.closest('details');
    if (menu) menu.open = false;
  };

  return (
    <div className={`learn-homepage${isLightTheme ? ' light' : ''}`}>
      <Helmet>
        <title>{pageMetadata.title}</title>
        <meta name="description" content={pageMetadata.description} />
        <meta name="robots" content={isStagingLearnHostname() ? 'noindex,nofollow' : pageMetadata.robots} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="GenesisOs AI Coach" />
        <meta property="og:title" content={pageMetadata.title} />
        <meta property="og:description" content={pageMetadata.description} />
        <meta property="og:url" content={canonicalUrl} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={pageMetadata.title} />
        <meta name="twitter:description" content={pageMetadata.description} />
        <script type="application/ld+json">{JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'GenesisOs AI Coach',
          url: canonicalUrl,
          applicationCategory: 'EducationalApplication',
          operatingSystem: 'Web browser',
          description: pageMetadata.description,
        })}</script>
      </Helmet>

      <header className="learn-homepage-header">
        <div className="learn-homepage-header-inner">
          <Link className="learn-homepage-brand" to="/" aria-label="GenesisOs AI Coach workspace">
            <span className="learn-homepage-brand-icon"><BookOpenCheck size={22} aria-hidden="true" /></span>
            <span>GenesisOs <strong>AI Coach</strong></span>
          </Link>
          <nav className="learn-homepage-nav" aria-label="Homepage navigation">
            <a className="learn-homepage-nav-link" href="#how-it-works">How it works</a>
            <a className="learn-homepage-nav-link" href="#tools">What you can create</a>
            <Link className="learn-homepage-nav-link" to={LEARN_PATHS.TEAM}>Meet the team</Link>
            <details className="learn-homepage-mobile-menu">
              <summary className="learn-homepage-mobile-menu-toggle">
                <Menu size={18} aria-hidden="true" />
                <span className="learn-homepage-visually-hidden">Explore pages</span>
              </summary>
              <div className="learn-homepage-mobile-menu-panel">
                <a className="learn-homepage-mobile-menu-link" href="#how-it-works" onClick={closeMobileMenu}>How it works</a>
                <a className="learn-homepage-mobile-menu-link" href="#tools" onClick={closeMobileMenu}>What you can create</a>
                <Link className="learn-homepage-mobile-menu-link" to={LEARN_PATHS.TEAM} onClick={closeMobileMenu}>Meet the team</Link>
                <Link className="learn-homepage-mobile-menu-link" to="/" onClick={closeMobileMenu}>Open workspace</Link>
              </div>
            </details>
            <Link className="learn-homepage-workspace-link" to="/">Open workspace <ArrowRight size={16} aria-hidden="true" /></Link>
            <button
              className="learn-homepage-theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label={isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'}
              title={isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'}
            >
              {isLightTheme ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
            </button>
          </nav>
        </div>
      </header>

      <main id="learn-homepage-main">
        <section className="learn-homepage-hero" aria-labelledby="learn-homepage-title">
          <div className="learn-homepage-shell learn-homepage-hero-grid">
            <div className="learn-homepage-hero-copy">
           
              <h1 id="learn-homepage-title">
                Make room for better teaching.
                <span> Start with a NaCCA indicator.</span>
              </h1>
              <p className="learn-homepage-lede">
                Create lesson plans, learner notes, and assessment materials from the Ghana curriculum context you select—then review and refine every draft for your class.
              </p>
              <div className="learn-homepage-actions">
                <Link className="learn-homepage-button learn-homepage-button-primary" to={`${LEARN_PATHS.CREATE}?type=lesson_plan`}>
                  Create a lesson plan <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <a className="learn-homepage-button learn-homepage-button-secondary" href="#how-it-works">
                  See how it works <ArrowDown size={16} aria-hidden="true" />
                </a>
              </div>
              <p className="learn-homepage-no-signup">Start creating without signing up.</p>
            </div>
            <figure className="learn-homepage-hero-preview">
              <img
                src={`${import.meta.env.BASE_URL}assets/learn-homepage-hero-preview.png`}
                alt="AI Coach Learning Tools card showing lesson plans and learner notes."
                width="550"
                height="345"
                loading="eager"
                decoding="async"
              />
            </figure>
            <div className="learn-homepage-trust-strip" aria-label="AI Coach highlights">
              <div><Check size={16} aria-hidden="true" /><span>Ghana NaCCA curriculum</span></div>
              <div><Check size={16} aria-hidden="true" /><span>Drafts you can edit</span></div>
              <div><Check size={16} aria-hidden="true" /><span>Start without an account</span></div>
            </div>
          </div>
        </section>

        <section className="learn-homepage-section learn-homepage-workflow" id="how-it-works" aria-labelledby="learn-homepage-workflow-title">
          <div className="learn-homepage-shell">
            <div className="learn-homepage-section-heading">
              <span className="learn-homepage-eyebrow">A LOOK INSIDE THE AI COACH</span>
              <h2 id="learn-homepage-workflow-title">Your teaching tools, together in one workspace.</h2>
              <p>Move from planning to checking understanding with tools made for the work of teaching.</p>
            </div>
            <figure className="learn-homepage-workflow-showcase">
              <img
                className="learn-homepage-workflow-background"
                src={`${import.meta.env.BASE_URL}assets/learn-homepage-app-background.png`}
                alt=""
                aria-hidden="true"
                width="768"
                height="1663"
                loading="lazy"
                decoding="async"
              />
              <figcaption className="learn-homepage-workflow-caption">
                <span className="learn-homepage-workflow-label">GENESISOS AI COACH</span>
                <h3>Lesson plans, learner notes, and assessment tools—all within reach.</h3>
                <p>Choose what your class needs next and shape a draft around your curriculum.</p>
                <Link className="learn-homepage-workflow-link" to={`${LEARN_PATHS.CREATE}?type=lesson_plan`}>
                  Start creating <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="learn-homepage-section learn-homepage-tools" id="tools" aria-labelledby="learn-homepage-tools-title">
          <div className="learn-homepage-shell">
            <div className="learn-homepage-section-heading">
              <span className="learn-homepage-eyebrow">MADE FOR THE WORK OF TEACHING</span>
              <h2 id="learn-homepage-tools-title">What would you like to prepare?</h2>
              <p>Choose the material you need, then tailor the draft to your classroom.</p>
            </div>
            <div className="learn-homepage-tools-showcase">
              <div className="learn-homepage-tool-grid">
                {materialTypes.map(({ icon: Icon, eyebrow, title, description, action, to }) => (
                  <article className="learn-homepage-tool-card" key={title}>
                    <span className="learn-homepage-tool-icon"><Icon size={22} aria-hidden="true" /></span>
                    <span className="learn-homepage-tool-eyebrow">{eyebrow}</span>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    <Link to={to}>{action}<ArrowRight size={16} aria-hidden="true" /></Link>
                  </article>
                ))}
              </div>
              <figure className="learn-homepage-tools-phone">
                <div className="learn-homepage-tools-phone-frame">
                  <img
                    src={`${import.meta.env.BASE_URL}assets/learn-tools-mobile.png`}
                    alt="GenesisOs AI Coach Learning Tools on a phone, showing Lesson Plan and Learner Notes."
                    width="443"
                    height="960"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <figcaption className="learn-homepage-tools-phone-caption">
                  <span className="learn-homepage-tool-eyebrow">READY FOR MOBILE</span>
                  <h3>Learning tools, wherever you plan.</h3>
                  <p>Prepare lesson plans and learner notes from your phone.</p>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="learn-homepage-section learn-homepage-curriculum" aria-labelledby="learn-homepage-curriculum-title">
          <div className="learn-homepage-shell learn-homepage-curriculum-grid">
            <div>
              <span className="learn-homepage-eyebrow">GROUNDED IN YOUR CURRICULUM</span>
              <h2 id="learn-homepage-curriculum-title">Start with the learning goal—not a blank page.</h2>
              <p>
                Choose the curriculum level, subject, strand, and indicator for the material you are preparing. The AI Coach uses that context to help you get started; review and adapt each draft before classroom use.
              </p>
              <Link className="learn-homepage-text-link" to={LEARN_PATHS.GUIDE}>
                Explore how it works <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
            <div className="learn-homepage-curriculum-steps" role="group" aria-label="Example Ghana CCP curriculum selection">
              <span className="learn-homepage-curriculum-example-label">GHANA CCP DATA EXAMPLE</span>
              {curriculumExampleFields.map(({ label, value }, index) => (
                <div className="learn-homepage-curriculum-field" key={label}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <div className="learn-homepage-curriculum-field-copy">
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </div>
                  <Check size={16} aria-hidden="true" />
                </div>
              ))}
              <p className="learn-homepage-curriculum-example-note">
                The selected indicator guides the draft; review it for accuracy and fit before classroom use.
              </p>
            </div>
          </div>
        </section>

        <section className="learn-homepage-section learn-homepage-review" aria-labelledby="learn-homepage-review-title">
          <div className="learn-homepage-shell learn-homepage-review-inner">
            <span className="learn-homepage-review-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
            <div>
              <span className="learn-homepage-eyebrow">TEACHER IN CONTROL</span>
              <h2 id="learn-homepage-review-title">AI can help with a draft. You decide what works for your class.</h2>
              <p>Review and edit generated materials before using them. Your experience and knowledge of your learners remain central.</p>
            </div>
          </div>
        </section>

        <section className="learn-homepage-section learn-homepage-faq" id="faq" aria-labelledby="learn-homepage-faq-title">
          <div className="learn-homepage-shell learn-homepage-faq-grid">
            <div className="learn-homepage-section-heading">
              <span className="learn-homepage-eyebrow">GOOD TO KNOW</span>
              <h2 id="learn-homepage-faq-title">A few common questions.</h2>
            </div>
            <div className="learn-homepage-faq-list">
              {commonQuestions.map(({ question, answer }) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="learn-homepage-final-cta" aria-labelledby="learn-homepage-final-title">
          <div className="learn-homepage-shell learn-homepage-final-inner">
            <div>
              <span className="learn-homepage-eyebrow">YOUR NEXT CLASS STARTS HERE</span>
              <h2 id="learn-homepage-final-title">Begin with one material. Make it your own.</h2>
              <p>Open the AI Coach and prepare a draft for your classroom.</p>
            </div>
            <Link className="learn-homepage-button learn-homepage-button-primary" to={`${LEARN_PATHS.CREATE}?type=lesson_plan`}>
              Start creating <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
        <div className="learn-homepage-shell learn-homepage-badges">
          <FeaturedBadges site="ai_coach" />
        </div>
      </main>

      <footer className="learn-homepage-footer">
        <div className="learn-homepage-shell learn-homepage-footer-inner">
          <Link className="learn-homepage-brand" to="/" aria-label="Open GenesisOs AI Coach workspace">
            <span className="learn-homepage-brand-icon"><BookOpenCheck size={20} aria-hidden="true" /></span>
            <span>GenesisOs <strong>AI Coach</strong></span>
          </Link>
          <nav aria-label="Footer navigation">
            <Link to={LEARN_PATHS.GUIDE}>How it works</Link>
            <Link to={LEARN_PATHS.TEAM}>Meet the team</Link>
            <Link to={LEARN_PATHS.PRIVACY}>Privacy</Link>
            <Link to="/">Open workspace</Link>
          </nav>
          <p>Curriculum-grounded teaching support for Ghanaian Basic Schools.</p>
        </div>
      </footer>
    </div>
  );
}
