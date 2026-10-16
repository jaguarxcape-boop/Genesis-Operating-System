import React from 'react';
import { BookOpen, FileText, History, Sparkles, Layers } from 'lucide-react';

export default function MobileBottomNav({
  activeView,
  setActiveView,
  hasActivePlan,
  savedCount = 0,
  onOpenCopilot,
  onOpenRoadmap
}) {
  return (
    <nav className="mobile-bottom-nav no-print" aria-label="Mobile Navigation">
      <div className="mobile-nav-items">
        <button
          type="button"
          className={`mobile-nav-btn ${activeView === 'selector' ? 'is-active' : ''}`}
          onClick={() => setActiveView('selector')}
        >
          <BookOpen size={20} />
          <span>Selector</span>
        </button>

        {hasActivePlan && (
          <button
            type="button"
            className={`mobile-nav-btn ${activeView === 'viewer' ? 'is-active' : ''}`}
            onClick={() => setActiveView('viewer')}
          >
            <FileText size={20} />
            <span>Note</span>
          </button>
        )}

        <button
          type="button"
          className={`mobile-nav-btn ${activeView === 'saved' ? 'is-active' : ''}`}
          onClick={() => setActiveView('saved')}
        >
          <History size={20} />
          <span>Saved ({savedCount})</span>
        </button>

        {activeView === 'viewer' && (
          <>
            <button
              type="button"
              className="mobile-nav-btn mobile-nav-btn--roadmap"
              onClick={onOpenRoadmap}
            >
              <Layers size={20} />
              <span>Units</span>
            </button>

            <button
              type="button"
              className="mobile-nav-btn mobile-nav-btn--copilot"
              onClick={onOpenCopilot}
            >
              <Sparkles size={20} className="text-gold" />
              <span>Copilot</span>
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
