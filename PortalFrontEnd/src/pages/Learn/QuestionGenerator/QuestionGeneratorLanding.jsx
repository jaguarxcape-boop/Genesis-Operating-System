import React from 'react';
import {
  ArrowRight, BookOpenCheck, ChevronDown, FileText, RefreshCw, RotateCcw, Sparkles, Target,
} from 'lucide-react';
import { formatRelativeTime } from '../../../utils/publicQuestionMemory';

export default function QuestionGeneratorLanding({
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
}) {
  return (
    <>
      <div className="public-questions-section-heading public-questions-mode-heading">
        <div><h2 ref={headingRef} tabIndex={-1}>What would you like to assess?</h2></div>
         
      </div>

    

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
        <div className="learn-choice-grid learn-choice-grid--two">
          <button
            type="button"
            className="learn-choice-card"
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
            <strong className="learn-choice-title">Single-indicator practice</strong>
            <span className="learn-choice-description">
              Create questions focused on <strong>one curriculum indicator</strong>.
            </span>
            <span className="learn-choice-details">
              Useful for: lesson checks, homework, and focused revision.
            </span>
            <span className="learn-choice-action">
              Choose an indicator <ArrowRight size={18} aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            className="learn-choice-card"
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
            <strong className="learn-choice-title">Multi-topic assessment</strong>
            <span className="learn-choice-description">
              Choose indicators from <strong>one or more topics</strong> in the same class and subject.
            </span>
            <span className="learn-choice-details">
              Useful for: end-of-topic tests, mock exams, and end-of-term revision.
            </span>
            <span className="learn-choice-action">
              Choose indicators <ArrowRight size={18} aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
