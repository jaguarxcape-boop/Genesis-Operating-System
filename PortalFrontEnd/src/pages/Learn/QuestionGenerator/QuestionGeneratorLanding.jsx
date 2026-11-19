import React from 'react';
import {
  ArrowRight, BookOpenCheck, FileText, RefreshCw, RotateCcw, Sparkles, Target,
} from 'lucide-react';
import { formatRelativeTime } from '../../../utils/publicQuestionMemory';
import CurriculumSearchEngine from '../CurriculumSearchEngine';

export default function QuestionGeneratorLanding({
  headingRef,
  lastBatch,
  batch,
  recentClasses,
  handleResumeRepeat,
  handleResumeExplore,
  jumpToRecentClass,
  handleSelectIndicatorFromSearch,
  switchMode,
  advanceSingleStage,
  setScope,
  setSearch,
  setPage,
  setSingleSearchMode,
  playNavigate,
  moveTo,
}) {
  return (
    <>
      <div className="public-questions-section-heading public-questions-mode-heading">
        <div><h2 ref={headingRef} tabIndex={-1}>What would you like to assess?</h2></div>
        <p>Search any topic across the Ghana NaCCA curriculum or choose an assessment mode below.</p>
      </div>

      {lastBatch?.indicator && (
        <section className="public-questions-resume-card" aria-label="Resume previous session">
          <div className="public-questions-resume-head">
            <div className="public-questions-resume-badge">
              <Sparkles size={14} aria-hidden="true" />
              <span>JUMP BACK IN</span>
            </div>
            {lastBatch.timestamp && (
              <span className="public-questions-resume-time">{formatRelativeTime(lastBatch.timestamp)}</span>
            )}
          </div>

          <div className="public-questions-resume-body">
            <h3 className="public-questions-resume-title">
              {lastBatch.subject} · {lastBatch.level} · {lastBatch.indicator.code}
            </h3>
            <p className="public-questions-resume-desc">
              {lastBatch.indicator.description}
            </p>
          </div>

          <div className="public-questions-resume-actions">
            <button
              type="button"
              className="primary"
              onClick={() => handleResumeRepeat(lastBatch)}
              title="Prepare questions for this indicator"
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Generate Questions ({lastBatch.quantity || 5} Qs)</span>
            </button>

            <button
              type="button"
              onClick={() => handleResumeExplore(lastBatch)}
              title="Explore siblings and other topics in this curriculum"
            >
              <BookOpenCheck size={15} aria-hidden="true" />
              <span>Explore Sibling Topics</span>
            </button>

            {batch?.questions?.length > 0 && (
              <button
                type="button"
                onClick={() => moveTo(4)}
                title="View last saved questions in this browser"
              >
                <FileText size={15} aria-hidden="true" />
                <span>View Saved Batch</span>
              </button>
            )}
          </div>
        </section>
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

      <CurriculumSearchEngine
        mode="single"
        onSelectIndicator={handleSelectIndicatorFromSearch}
        placeholder="Search topic or code..."
      />

      <div className="public-questions-or-divider" role="separator" aria-label="Or browse by assessment mode">
        <span className="public-questions-or-line" />
        <span className="public-questions-or-text">Or browse by assessment mode</span>
        <span className="public-questions-or-line" />
      </div>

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
              setSingleSearchMode(false);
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
