import React from 'react';
import { Check } from 'lucide-react';
import './Step4TopicCascade.css';

export default function Step4TopicCascade({
  selectedSubject,
  selectedLevel,
  isLearnerNotes,
  treeError,
  currentSubStrand,
  loadingTree,
  treeData,
  selectedStrandCode,
  handleStrandChange,
  currentStrand,
  selectedSubStrandCode,
  handleSubStrandChange,
  expandedStrandCode,
  setExpandedStrandCode,
  SelectionList,
  goToStep,
}) {
  const selectedCodeBadge = currentSubStrand?.code || currentStrand?.code;

  return (
    <div className="wizard-step-container topic-cascade-container">
      <div className="topic-card-surface">
        {/* Header row */}
        <div className="topic-header-row">
          <div className="topic-header-text">
            <h2 className="topic-main-title">Choose a topic</h2>
            <p className="topic-main-subtitle">Strand and sub-strand</p>
          </div>
          {selectedCodeBadge && (
            <div className="topic-selected-badge" aria-live="polite">
              {selectedCodeBadge} selected
            </div>
          )}
        </div>

        {/* 2-Column Grid */}
        <div className="topic-two-columns">
          {/* Column 1: Curriculum Strand */}
          <div className="topic-column">
            <h3 className="topic-col-heading">1. Curriculum strand</h3>
            {loadingTree ? (
              <div className="topic-loading-box">
                <span className="topic-loading-spinner" />
                <span>Loading syllabus strands…</span>
              </div>
            ) : treeData?.strands?.length ? (
              <div className="topic-options-list" role="radiogroup" aria-label="Curriculum strand">
                {treeData.strands.map((strand) => {
                  const isSelected = selectedStrandCode === strand.code;
                  return (
                    <button
                      key={strand.code}
                      type="button"
                      className={`topic-card-item ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => handleStrandChange(strand.code)}
                      role="radio"
                      aria-checked={isSelected}
                    >
                      <div className="topic-card-info">
                        <span className="topic-code-pill">{strand.code}</span>
                        <span className="topic-title-text">{strand.name}</span>
                      </div>
                      {isSelected && (
                        <div className="topic-check-circle" aria-hidden="true">
                          <Check size={13} strokeWidth={3} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="topic-muted-hint">Select a class and subject to load the available strands.</p>
            )}
          </div>

          {/* Column 2: Sub-strand */}
          <div className="topic-column">
            <h3 className="topic-col-heading">2. Sub-strand</h3>
            {currentStrand?.sub_strands?.length ? (
              <>
                <div className="topic-options-list" role="radiogroup" aria-label="Sub-strand">
                  {currentStrand.sub_strands.map((sub) => {
                    const isSelected = selectedSubStrandCode === sub.code;
                    const indicatorCount = sub.indicator_count ?? (
                      sub.content_standards?.reduce((acc, cs) => acc + (cs.indicators?.length || 0), 0) ||
                      sub.indicators?.length || 0
                    );
                    return (
                      <button
                        key={sub.code}
                        type="button"
                        className={`topic-card-item topic-card-item--substrand ${isSelected ? 'is-selected' : ''}`}
                        onClick={() => handleSubStrandChange(sub.code)}
                        role="radio"
                        aria-checked={isSelected}
                      >
                        <div className="topic-card-info">
                          <span className="topic-code-pill">{sub.code}</span>
                          <div className="topic-title-stack">
                            <span className="topic-title-text">{sub.name}</span>
                            <span className="topic-indicator-count">
                              {indicatorCount > 0 ? `${indicatorCount} indicators` : '[n] indicators'}
                            </span>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="topic-check-circle" aria-hidden="true">
                            <Check size={13} strokeWidth={3} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="topic-dashed-hint">
                  Next you will choose an indicator under{' '}
                  <strong>{currentSubStrand?.code || currentStrand.code}</strong>.
                  Change the strand above to see other sub-strands.
                </div>
              </>
            ) : (
              <p className="topic-muted-hint">Choose a strand on the left to see its sub-strands.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
