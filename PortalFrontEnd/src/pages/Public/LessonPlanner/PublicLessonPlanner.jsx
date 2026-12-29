import React from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { motion } from 'framer-motion';
import { Sun, Moon, LogIn, Heart } from 'lucide-react';
import GenesisLogo from '../../../components/GenesisLogo';
import { useThemeStore } from '../../../store/themeStore';
import { useSound } from '../../../hooks/useSound';
import { PATHS } from '../../../routes/paths';
import { isStagingNoIndexHostname } from '../../../api/config';
import { fadeSlideUp } from '../../../motion/presets';
import { Button } from '../../../components/ui/Button';
import SoundControlPopover from '../../../components/Layout/SoundControlPopover';
import LessonPlanner from '../../Staff/LessonPlanner/LessonPlanner';
import './PublicLessonPlanner.css';

export default function PublicLessonPlanner() {
  const { theme, toggleTheme } = useThemeStore();
  const { playToggle } = useSound();

  return (
    <div className={`public-planner-root min-h-dvh bg-canvas text-fg-primary ${theme}`}>
      <Helmet>
        <title>NaCCA Lesson Plan Generator for Ghanaian Teachers | Genesis OS</title>
        <meta
          name="description"
          content="Create Ghana NaCCA-aligned lesson plans, weekly plans and learner notes for Basic Schools with Genesis OS."
        />
        <link rel="canonical" href="https://genesisengine.org/plan" />
        <meta name="robots" content={isStagingNoIndexHostname() ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://genesisengine.org/plan" />
        <meta property="og:title" content="NaCCA Lesson Plan Generator for Ghanaian Teachers" />
        <meta
          property="og:description"
          content="Generate curriculum-grounded lesson plans and learner materials for Ghanaian Basic Schools."
        />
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
      <header className="public-planner-header no-print sticky top-0 z-30 border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="public-planner-header-left">
          <Link to="/" className="public-planner-logo-link" title="Genesis OS Home">
            <GenesisLogo height="34px" width="auto" theme={theme} />
          </Link>

          <div className="public-planner-header-divider" aria-hidden="true" />

          <div className="public-planner-title-block">
            <h1 className="public-hero-title">NaCCA Lesson Plan Studio</h1>
            <p className="public-hero-subtitle">
              Authoritative, curriculum-grounded lesson notes and learner study materials for
              Ghanaian Basic Schools.
            </p>
          </div>
        </div>

        <div className="public-planner-header-right flex items-center gap-2.5">
          <SoundControlPopover />

          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-border-subtle bg-surface text-fg-secondary transition-colors hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => {
              playToggle();
              toggleTheme();
            }}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title="Toggle Theme"
          >
            {theme === 'light' ? (
              <Moon size={18} strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun size={18} strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <Button asChild size="sm" variant="primary">
            <Link to={PATHS.AUTH.LOGIN}>
              <LogIn size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Sign In to School Portal</span>
            </Link>
          </Button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="public-planner-main">
        <motion.div
          variants={fadeSlideUp}
          initial="initial"
          animate="animate"
          className="public-planner-shell"
        >
          <p className="public-usage-notice">
            The public planner stores a random ID in this browser to count plan generations.
            Generated plan text is not stored for usage metrics.{' '}
            <Link to="/privacy">Privacy notice</Link>
          </p>
          <LessonPlanner isPublic={true} />
        </motion.div>
      </main>

      {/* Minimal Footer */}
      <footer className="public-planner-footer no-print">
        <p className="inline-flex items-center justify-center gap-1.5">
          Built with <Heart size={14} className="text-danger" fill="currentColor" aria-hidden="true" /> by GenesisOs
        </p>
      </footer>
    </div>
  );
}
