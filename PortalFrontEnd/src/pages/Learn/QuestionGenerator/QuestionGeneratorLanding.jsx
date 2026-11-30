import React, { useRef, useState } from 'react';
import {
  Archive, ArrowRight, FileText, PanelRightClose, PanelRightOpen, RotateCcw, Sparkles, Target,
} from 'lucide-react';
import QuickStartBanner from './QuickStartBanner';
import { choiceFlashStyle } from './constants';

export default function QuestionGeneratorLanding({
  questionFormat = 'multiple_choice',
  headingRef,
  recentClasses,
  jumpToRecentClass,
  switchMode,
  advanceSingleStage,
  setScope,
  setSearch,
  setPage,
  playNavigate,
  sampleInfo,
  showQuickStart = true,
  onApplySample,
  onBrowseTopics,
  onDismissQuickStart,
  onRestoreQuickStart,
  historyCount = 0,
  onOpenHistory,
}) {
  const choiceGridRef = useRef(null);
  const [recentClassesOpen, setRecentClassesOpen] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1025px)').matches
  ));

  const handleScrollToChoiceGrid = () => {
    if (onBrowseTopics) {
      onBrowseTopics();
    } else {
      choiceGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className={`public-questions-landing${recentClassesOpen ? ' recent-classes-open' : ''}`}>
      <div className="public-questions-landing-main">
      <div className="public-questions-section-heading public-questions-mode-heading">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', width: '100%' }}>
          <h2 ref={headingRef} tabIndex={-1} style={{ flex: 1, minWidth: 0 }}>
            {questionFormat === 'subjective' ? 'Choose topics for your written-response paper' : 'What would you like to check?'}
          </h2>
          <button type="button" className="public-questions-history-open" onClick={onOpenHistory}>
            <Archive size={17} aria-hidden="true" />
            <span>Question history</span>
            <span className="public-questions-history-count">{historyCount}</span>
          </button>
          {!showQuickStart && questionFormat !== 'subjective' && (
            <button
              type="button"
              className="quick-start-toggle-chip"
              onClick={onRestoreQuickStart}
              aria-label="Try a sample topic"
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>Try a sample topic</span>
            </button>
          )}
        </div>
      </div>

      {showQuickStart && questionFormat !== 'subjective' && (
        <QuickStartBanner
          sampleInfo={sampleInfo}
          onApplySample={onApplySample}
          onBrowseTopics={handleScrollToChoiceGrid}
          onDismiss={onDismissQuickStart}
        />
      )}

    

      <div className="learn-create-page">
        <div className="learn-choice-grid learn-choice-grid--two" ref={choiceGridRef}>
          <button
            type="button"
            className="learn-choice-card public-questions-choice-flash"
            style={choiceFlashStyle(0)}
            onClick={() => {
              switchMode('single');
              advanceSingleStage('subject');
              setScope('all');
              setSearch('');
              setPage(1);
              playNavigate?.();
            }}
          >
            <span className="learn-choice-card-heading">
              <span className="learn-choice-icon"><Target size={28} aria-hidden="true" /></span>
            </span>
            <strong className="learn-choice-title">Questions on one topic</strong>
            <span className="learn-choice-description">
              Create questions about one topic.
            </span>
            <span className="learn-choice-details">
              <strong>Good for:</strong> class checks, homework, and revision.
            </span>
            <span className="learn-choice-action">
              Choose a topic <ArrowRight size={18} aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            className="learn-choice-card public-questions-choice-flash"
            style={choiceFlashStyle(1)}
            onClick={() => {
              switchMode('mock');
              setScope('all');
              setSearch('');
              setPage(1);
              playNavigate?.();
            }}
          >
            <span className="learn-choice-card-heading">
              <span className="learn-choice-icon"><FileText size={28} aria-hidden="true" /></span>
            </span>
            <strong className="learn-choice-title">Questions on several topics</strong>
            <span className="learn-choice-description">
              Choose topics for one test. Keep to one class and subject.
            </span>
            <span className="learn-choice-details">
              <strong>Good for:</strong> topic tests, mock exams, and end-of-term revision.
            </span>
            <span className="learn-choice-action">
              Choose topics <ArrowRight size={18} aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
      </div>
      {recentClasses.length > 0 && (
        <aside className="public-questions-recent-drawer" aria-label="Recent teaching classes">
          <button type="button" className="public-questions-recent-toggle" aria-expanded={recentClassesOpen} aria-controls="public-questions-recent-list" onClick={() => setRecentClassesOpen((open) => !open)} title={recentClassesOpen ? 'Close recent classes' : 'Open recent classes'}>
            {recentClassesOpen ? <PanelRightClose size={19} aria-hidden="true" /> : <PanelRightOpen size={19} aria-hidden="true" />}
            <span className="public-questions-recent-toggle-label">Recent classes</span>
            <span className="public-questions-recent-count">{recentClasses.length}</span>
          </button>
          {recentClassesOpen && (
            <div className="public-questions-recent-drawer-content" id="public-questions-recent-list">
              <div className="public-questions-recent-drawer-heading"><RotateCcw size={15} aria-hidden="true" /><span>Pick up where you left off</span></div>
              <div className="public-questions-recent-pills">
                {recentClasses.map((rc, idx) => (
                  <button key={`${rc.subject}-${rc.level}-${idx}`} type="button" className="public-questions-recent-pill" onClick={() => jumpToRecentClass(rc)} title={`Fast-track to ${rc.subject} for ${rc.level}`}>
                    <strong>{rc.subject}</strong><span aria-hidden="true">·</span><span>{rc.level}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
