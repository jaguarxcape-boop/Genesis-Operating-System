import React from 'react';
import { Link } from 'react-router-dom';
import { Sun, Moon, LogIn, Sparkles } from 'lucide-react';
import GenesisLogo from '../../../components/GenesisLogo';
import { useThemeStore } from '../../../store/themeStore';
import { PATHS } from '../../../routes/paths';
import LessonPlanner from '../../Staff/LessonPlanner/LessonPlanner';
import './PublicLessonPlanner.css';

export default function PublicLessonPlanner() {
  const { theme, toggleTheme } = useThemeStore();

  return (
    <div className={`public-planner-root ${theme}`}>
      {/* Minimal Public Brand Header */}
      <header className="public-planner-header no-print">
        <div className="public-planner-header-left">
          <Link to="/" className="public-planner-logo-link" title="Genesis OS Home">
            <GenesisLogo height="38px" width="auto" theme={theme} />
          </Link>
          <div className="public-planner-badge-pill">
            <Sparkles size={14} className="text-amber-400" />
            <span>NaCCA Curriculum Engine</span>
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

      {/* Hero Strip */}
      <div className="public-planner-hero no-print">
        <div className="public-planner-hero-content">
          <div className="hero-pills-row">
            <span className="hero-feature-pill hero-feature-pill--gold">
              <span className="dot dot-gold"></span>
              GES & NaCCA 2019 Aligned
            </span>
            <span className="hero-feature-pill hero-feature-pill--blue">
              <span className="dot dot-blue"></span>
              3-Phase Weekly Lesson Notes
            </span>
            <span className="hero-feature-pill hero-feature-pill--emerald">
              <span className="dot dot-emerald"></span>
              Word & Print Export
            </span>
          </div>

          <div className="hero-title-row">
            <h1 className="public-hero-title">NaCCA Lesson Plan Studio</h1>
            <p className="public-hero-subtitle">
              Authoritative, curriculum-grounded lesson notes and learner study materials for Ghanaian Basic Schools.
            </p>
          </div>
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="public-planner-main">
        <div className="public-planner-shell">
          <LessonPlanner isPublic={true} />
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="public-planner-footer no-print">
        <p>
          Authoritative Ghanaian Curriculum Planning grounded in NaCCA 2019 / GES standards • Built by{' '}
          <a href="https://genesisos.com" target="_blank" rel="noopener noreferrer">
            Genesis OS
          </a>
        </p>
      </footer>
    </div>
  );
}
