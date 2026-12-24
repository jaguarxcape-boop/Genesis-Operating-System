import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { smartScrollTo } from '../../../../utils/scrollUtils';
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
  const subStrandRef = useRef(null);
  const indicatorsRef = useRef(null);
  const [mobileStrandsExpanded, setMobileStrandsExpanded] = useState(false);

  useEffect(() => {
    if (!selectedStrandCode) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(subStrandRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedStrandCode]);

  useEffect(() => {
    if (!selectedSubStrandCode) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(indicatorsRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedSubStrandCode]);

  const chooseStrand = (code) => {
    handleStrandChange(code);
    setMobileStrandsExpanded(false);
  };

  return (
    <div className="wizard-step-container topic-cascade-container">
      <div className={`topic-card-surface ${selectedStrandCode && !mobileStrandsExpanded ? 'is-mobile-strand-selected' : ''}`}>
        {/* 2-Column Grid */}
        <div className="topic-two-columns">
          {/* Column 1: Curriculum Strand */}
          {selectedStrandCode && !mobileStrandsExpanded && (
            <div className="topic-mobile-selected-strand">
              <div>
                <span className="topic-code-pill">{currentStrand?.code}</span>
                <strong>{currentStrand?.name}</strong>
              </div>
              <button type="button" onClick={() => setMobileStrandsExpanded(true)}>Change</button>
            </div>
          )}
          <div className="topic-column topic-strand-column">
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
                      onClick={() => chooseStrand(strand.code)}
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
          <div className="topic-column topic-substrand-column" ref={subStrandRef}>
            <h3 className="topic-col-heading">2. Choose a sub-strand</h3>
            {currentStrand?.sub_strands?.length ? (
              <>
                <div className="topic-options-list" role="radiogroup" aria-label="Sub-strand">
                  <span className="indicators-anchor" ref={indicatorsRef} style={{ display: 'none' }} />
                  {currentStrand.sub_strands.map((sub) => {
                    const isSelected = selectedSubStrandCode === sub.code;
                    const contentStandardCount = sub.content_standards?.length ?? 0;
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
                              {contentStandardCount > 0
                                ? `${contentStandardCount} ${contentStandardCount === 1 ? 'content standard' : 'content standards'} · ${indicatorCount} ${indicatorCount === 1 ? 'indicator' : 'indicators'}`
                                : `${indicatorCount} ${indicatorCount === 1 ? 'indicator' : 'indicators'}`}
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
              <p className="topic-muted-hint">Select a strand to view its sub-strands.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}