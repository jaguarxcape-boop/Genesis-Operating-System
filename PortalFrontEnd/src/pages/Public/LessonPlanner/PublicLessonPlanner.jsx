import React from 'react';
import { Link } from 'react-router-dom';
import { Sun, Moon, LogIn } from 'lucide-react';
import GenesisLogo from '../../../components/GenesisLogo';
import { useThemeStore } from '../../../store/themeStore';
import { PATHS } from '../../../routes/paths';
import LessonPlanner from '../../Staff/LessonPlanner/LessonPlanner';
import './PublicLessonPlanner.css';

export default function PublicLessonPlanner() {
  const { theme, toggleTheme } = useThemeStore();

  return (
    <div className={`public-planner-root ${theme}`}>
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
            className="theme-toggle-btn"
            onClick={toggleTheme}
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
