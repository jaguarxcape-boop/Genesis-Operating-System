import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useThemeStore } from '../../store/themeStore';
import { useSound } from '../../hooks/useSound';
import { SPRING, DURATION } from '../../motion/tokens';
import { Sun, Moon } from 'lucide-react';
import Breadcrumbs from './Breadcrumbs';
import SoundControlPopover from './SoundControlPopover';
import { Button } from '../ui/Button';
import './Navbar.css';

export default function Navbar({ onToggleSidebar }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useThemeStore();
  const { playToggle, playClick } = useSound();

  if (!user) return null;

  const handleThemeToggle = () => {
    playToggle();
    toggleTheme();
  };

  const handleSidebarToggle = () => {
    playClick();
    onToggleSidebar?.();
  };

  return (
    <nav className="navbar" aria-label="Top navigation">
      <div className="navbar-left">
        <div className="nav-controls-premium">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            transition={SPRING.snappy}
            className="hamburger-btn-premium"
            onClick={handleSidebarToggle}
            aria-label="Toggle Sidebar"
          >
            <span></span>
            <span></span>
            <span></span>
          </motion.button>
          <div className="breadcrumb-wrapper-mobile">
            <Breadcrumbs />
          </div>
        </div>
      </div>

      <div className="navbar-right">
        <SoundControlPopover />

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          transition={SPRING.snappy}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-border-subtle bg-surface text-fg-secondary transition-colors hover:bg-surface-raised hover:text-fg-primary focus-visible:outline-2 focus-visible:outline-accent"
          onClick={handleThemeToggle}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ opacity: 0, rotate: -20, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 20, scale: 0.8 }}
              transition={{ duration: DURATION.fast }}
              className="inline-flex items-center justify-center"
            >
              {theme === 'light' ? <Moon size={18} strokeWidth={1.75} /> : <Sun size={18} strokeWidth={1.75} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>

        <div className="user-info desktop-only">
          <div className="user-details">
            <span className="user-name">
              {user.first_name && user.last_name
                ? `${user.first_name} ${user.last_name}`
                : user.full_name || user.username}
            </span>
            <div className="flex items-center gap-2">
              <span className={`role-badge role-${user.role?.toLowerCase()}`}>
                {user.role}
              </span>
              <span className="plan-badge" title="Current Subscription Plan">
                {user.subscription_plan_name ? `${user.subscription_plan_name} Plan` : 'Free Plan'}
              </span>
            </div>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={logout}
          className="desktop-only"
        >
          Logout
        </Button>
      </div>
    </nav>
  );
}
