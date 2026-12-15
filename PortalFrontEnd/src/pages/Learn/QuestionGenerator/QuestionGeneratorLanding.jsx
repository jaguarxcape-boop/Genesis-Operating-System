import React, { useRef, useState } from 'react';
import {
  ArrowRight, FileText, History, PanelRightClose, PanelRightOpen, RotateCcw, Sparkles, Target,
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
    <div className="public-questions-landing-container">
      <div className={`public-questions-landing${recentClasses.length ? ' has-recent-classes' : ''}`}>
        <div className="public-questions-section-heading public-questions-mode-heading">
          <h2 ref={headingRef} tabIndex={-1}>
            {questionFormat === 'subjective' ? 'Choose topics for your written-response paper' : 'What would you like to check?'}
          </h2>
          {!showQuickStart && questionFormat !== 'subjective' && (
            <div className="public-questions-landing-actions">
              <button
                type="button"
                className="quick-start-toggle-chip"
                onClick={onRestoreQuickStart}
                aria-label="Try a sample topic"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Try a sample topic</span>
              </button>
            </div>
          )}
        </div>

        <aside className="public-questions-recent-drawer" aria-label="Question shortcuts">
          <div className="public-questions-shortcuts">
            <button
              type="button"
              className="public-questions-shortcut public-questions-recent-toggle"
              aria-label={`Recent classes (${recentClasses.length})`}
              aria-expanded={recentClasses.length > 0 && recentClassesOpen}
              aria-controls={recentClasses.length > 0 && recentClassesOpen ? 'public-questions-recent-list' : undefined}
              disabled={!recentClasses.length}
              onClick={() => setRecentClassesOpen((open) => !open)}
              title={recentClasses.length ? 'Recent classes' : 'No recent classes yet'}
            >
              {recentClassesOpen && recentClasses.length > 0
                ? <PanelRightClose size={20} aria-hidden="true" />
                : <PanelRightOpen size={20} aria-hidden="true" />}
              {recentClasses.length > 0 && <span className="public-questions-shortcut-count" aria-hidden="true">{recentClasses.length}</span>}
            </button>
            <button
              type="button"
              className="public-questions-shortcut public-questions-history-open"
              onClick={onOpenHistory}
              aria-label={`Question history (${historyCount} saved)`}
              title="Question history"
            >
              <History size={20} aria-hidden="true" />
              {historyCount > 0 && <span className="public-questions-shortcut-count" aria-hidden="true">{historyCount}</span>}
            </button>
          </div>
          {recentClasses.length > 0 && recentClassesOpen && (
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

        <div className="public-questions-landing-main">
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
      </div>
    </div>
  );
}
