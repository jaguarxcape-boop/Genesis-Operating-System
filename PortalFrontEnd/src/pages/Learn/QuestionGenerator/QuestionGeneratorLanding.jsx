import React, { useRef } from 'react';
import {
  ArrowRight, BookOpenCheck, ChevronDown, FileText, RefreshCw, RotateCcw, Sparkles, Target,
} from 'lucide-react';
import { formatRelativeTime } from '../../../utils/publicQuestionMemory';
import QuickStartBanner from './QuickStartBanner';
import { choiceFlashStyle } from './constants';

export default function QuestionGeneratorLanding({
  questionFormat = 'multiple_choice',
  headingRef,
  lastBatch,
  batch,
  recentClasses,
  handleResumeRepeat,
  handleResumeExplore,
  jumpToRecentClass,
  switchMode,
  advanceSingleStage,
  setScope,
  setSearch,
  setPage,
  playNavigate,
  moveTo,
  sampleInfo,
  showQuickStart = true,
  onApplySample,
  onBrowseTopics,
  onDismissQuickStart,
  onRestoreQuickStart,
}) {
  const choiceGridRef = useRef(null);

  const handleScrollToChoiceGrid = () => {
    if (onBrowseTopics) {
      onBrowseTopics();
    } else {
      choiceGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      <div className="public-questions-section-heading public-questions-mode-heading">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', width: '100%' }}>
          <h2 ref={headingRef} tabIndex={-1}>
            {questionFormat === 'subjective' ? 'Choose topics for your written-response paper' : 'What would you like to check?'}
          </h2>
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

    

      {recentClasses.length > 0 && (
        <div className="public-questions-recent-strip" aria-label="Recent Teaching Classes">
          <span className="public-questions-recent-label">
            <RotateCcw size={13} aria-hidden="true" />
            <span>Recent classes:</span>
          </span>
          <div className="public-questions-recent-pills">
            {recentClasses.map((rc, idx) => (
              <button
                key={`${rc.subject}-${rc.level}-${idx}`}
                type="button"
                className="public-questions-recent-pill"
                onClick={() => jumpToRecentClass(rc)}
                title={`Fast-track to ${rc.subject} for ${rc.level}`}
              >
                <strong>{rc.subject}</strong>
                <span>·</span>
                <span>{rc.level}</span>
              </button>
            ))}
          </div>
        </div>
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
    </>
  );
}
