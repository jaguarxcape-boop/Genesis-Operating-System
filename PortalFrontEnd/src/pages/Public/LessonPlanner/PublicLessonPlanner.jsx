import React from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { Sun, Moon, LogIn, Volume2, VolumeX } from 'lucide-react';
import GenesisLogo from '../../../components/GenesisLogo';
import { useThemeStore } from '../../../store/themeStore';
import { useSound } from '../../../hooks/useSound';
import { PATHS } from '../../../routes/paths';
import LessonPlanner from '../../Staff/LessonPlanner/LessonPlanner';
import './PublicLessonPlanner.css';

export default function PublicLessonPlanner() {
  const { theme, toggleTheme } = useThemeStore();
  const { isMuted, toggleMute, playToggle } = useSound();

  return (
    <div className={`public-planner-root ${theme}`}>
      <Helmet>
        <title>NaCCA Lesson Plan Generator for Ghanaian Teachers | Genesis OS</title>
        <meta
          name="description"
          content="Create Ghana NaCCA-aligned lesson plans, weekly plans and learner notes for Basic Schools with Genesis OS."
        />
        <link rel="canonical" href="https://genesisengine.org/plan" />
        <meta name="robots" content="index,follow,max-image-preview:large" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://genesisengine.org/plan" />
        <meta property="og:title" content="NaCCA Lesson Plan Generator for Ghanaian Teachers" />
        <meta property="og:description" content="Generate curriculum-grounded lesson plans and learner materials for Ghanaian Basic Schools." />
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebApplication',
            name: 'Genesis OS NaCCA Lesson Plan Generator',
            applicationCategory: 'EducationalApplication',
            operatingSystem: 'Web',
            url: 'https://genesisengine.org/plan',
            description: 'A Ghana NaCCA-aligned lesson plan and learner notes generator for teachers.',
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'GHS',
            },
          })}
        </script>
      </Helmet>
      {/* Unified Brand Header */}
      <header className="public-planner-header no-print">
        <div className="public-planner-header-left">
          <Link to="/" className="public-planner-logo-link" title="Genesis OS Home">
            <GenesisLogo height="34px" width="auto" theme={theme} />
          </Link>

          <div className="public-planner-header-divider" aria-hidden="true" />

          <div className="public-planner-title-block">
            <h1 className="public-hero-title">NaCCA Lesson Plan Studio</h1>
            <p className="public-hero-subtitle">
              Authoritative, curriculum-grounded lesson notes and learner study materials for Ghanaian Basic Schools.
            </p>
          </div>
        </div>

        <div className="public-planner-header-right">
          <button
            type="button"
            className={`theme-toggle-btn${isMuted ? ' is-muted' : ''}`}
            onClick={() => {
              playToggle();
              toggleMute();
            }}
            aria-label={isMuted ? 'Unmute sounds' : 'Mute sounds'}
            aria-pressed={!isMuted}
            title={isMuted ? 'Sound feedback muted (click to enable)' : 'Sound feedback enabled (click to mute)'}
          >
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => {
              playToggle();
              toggleTheme();
            }}
            aria-label="Toggle Dark/Light Mode"
            title="Toggle Theme"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          <Link
            to={PATHS.AUTH.LOGIN}
            className="public-portal-login-btn"
          >
            <LogIn size={16} />
            <span>Sign In to School Portal</span>
          </Link>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="public-planner-main">
        <div className="public-planner-shell">
          <p className="public-usage-notice">
            The public planner stores a random ID in this browser to count plan generations.
            Generated plan text is not stored for usage metrics. <Link to="/privacy">Privacy notice</Link>
          </p>
          <LessonPlanner isPublic={true} />
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="public-planner-footer no-print">
        <p>
          Built with {`♥`} by
          GenesisOs

        </p>
      </footer>
    </div>
  );
}
