import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, Check, CheckSquare, ChevronDown,
  ChevronRight, ChevronsDown, ChevronsUp, Plus, RefreshCw, RotateCcw, Sparkles, Target, X,
} from 'lucide-react';

export default function Step5Indicators(props) {
  const [activeStandardCode, setActiveStandardCode] = useState('');
  const [customIndicatorText, setCustomIndicatorText] = useState({});
  const sheetCloseButtonRef = useRef(null);
  const sheetRef = useRef(null);
  const standards = props.currentSubStrand?.content_standards || [];
  const activeStandard = standards.find((standard) => standard.code === activeStandardCode);

  useEffect(() => {
    if (activeStandardCode && !standards.some((standard) => standard.code === activeStandardCode)) {
      setActiveStandardCode('');
    }
  }, [activeStandardCode, standards]);

  useEffect(() => {
    if (!activeStandardCode) return undefined;

    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = 'hidden';
    sheetCloseButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setActiveStandardCode('');
        return;
      }
      if (event.key !== 'Tab' || !sheetRef.current) return;

      const focusable = Array.from(sheetRef.current.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ));
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const mobileViewport = window.matchMedia('(max-width: 560px)');
    const handleViewportChange = (event) => {
      if (!event.matches) setActiveStandardCode('');
    };
    mobileViewport.addEventListener('change', handleViewportChange);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      mobileViewport.removeEventListener('change', handleViewportChange);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [activeStandardCode]);

  return (
<div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">
                {props.docType === 'lesson_plan' ? 'Which NaCCA learning indicators are you teaching this week?' : 'Choose one NaCCA learning indicator'}
              </h2>
              
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                 

                {props.docType === 'lesson_plan' && props.currentSubStrand && (
                  <div className="weekly-indicator-actions">
                    <span>Select up to 8 indicators for this weekly plan.</span>
                    <div className="weekly-indicator-action-btns">
                      {(props.currentSubStrand.content_standards || []).length > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn-pill-action"
                            onClick={props.handleToggleAllStandards}
                            title={props.allStandardsCollapsed ? 'Expand all content standards' : 'Collapse all content standards'}
                          >
                            {props.allStandardsCollapsed ? <ChevronsDown size={13} /> : <ChevronsUp size={13} />}
                            <span>{props.allStandardsCollapsed ? 'Expand all' : 'Collapse all'}</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="btn-pill-action"
                        onClick={() => {
                          const codes = (props.currentSubStrand.content_standards || [])
                            .flatMap((standard) => standard.indicators || [])
                            .map((indicator) => indicator.code);
                          props.setSelectedIndicatorCodes(codes);
                          props.setSelectedIndicatorCode(codes[0] || '');
                          props.setCollapsedStandardCodes({});
                          if (codes.length > 0) props.setPerformanceIndicatorsExpanded(true);
                        }}
                        title="Select all indicators"
                      >
                        <CheckSquare size={13} />
                        <span>Select all</span>
                      </button>
                      <button
                        type="button"
                        className="btn-pill-action btn-pill-action--clear"
                        onClick={() => {
                          props.setSelectedIndicatorCodes([]);
                          props.setSelectedIndicatorCode('');
                          props.setTargetPerformanceIndicator('');
                          props.setObjectiveApplied(false);
                          props.setPerformanceIndicatorsExpanded(false);
                        }}
                        title="Clear all selections"
                      >
                        <RotateCcw size={12} />
                        <span>Clear all</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="weekly-indicator-content weekly-indicator-content--desktop">
                  {props.currentSubStrand && (
                    <>
                      <div className="content-standard-breadcrumb" aria-label="Curriculum hierarchy">
                        <span>{props.currentStrand?.code} {props.currentStrand?.name}</span>
                        <span aria-hidden="true">/</span>
                        <strong>{props.currentSubStrand.code} {props.currentSubStrand.name}</strong>
                      </div>
                      <p className="weekly-indicator-scope-note" aria-live="polite">
                        Showing {props.currentSubStrand.content_standards?.length || 0} content standards and all {props.subStrandIndicatorCount} indicators in this sub-strand.
                      </p>
                    </>
                  )}
                  <div className="weekly-indicator-list">
                    {props.indicatorGroups}
                    {!props.currentSubStrand && (
                      <p className="selector-hint">Choose a sub-strand first to see its indicators.</p>
                    )}
                    {props.currentSubStrand && props.subStrandIndicatorCount === 0 && (
                      <p className="selector-hint">No indicators are recorded for this sub-strand in the loaded curriculum.</p>
                    )}
                  </div>
                </div>
                {props.currentSubStrand && (
                  <div className="mobile-indicator-hierarchy">
                    <div className="mobile-indicator-context">
                      <span>{props.currentSubStrand.code} · {props.currentSubStrand.name}</span>
                      <strong>{standards.length} content standards</strong>
                    </div>
                    <div className="mobile-standard-list" aria-label="Content standards">
                      {standards.map((standard) => {
                        const indicators = standard.indicators || [];
                        const selectedCount = indicators.filter((indicator) => props.selectedIndicatorCodes.includes(indicator.code)).length;
                        return (
                          <button
                            key={standard.code}
                            type="button"
                            className={`mobile-standard-card${selectedCount > 0 ? ' is-selected' : ''}`}
                            onClick={() => setActiveStandardCode(standard.code)}
                          >
                            <span className="mobile-standard-code">{standard.code}</span>
                            <span className="mobile-standard-copy">
                              <span className="mobile-standard-label">Content standard</span>
                              <strong>{standard.description}</strong>
                              <small>{selectedCount > 0 ? `${selectedCount} selected` : `${indicators.length} indicators`}</small>
                            </span>
                            <ChevronRight size={20} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                    {standards.length === 0 && (
                      <p className="selector-hint">No content standards are recorded for this sub-strand.</p>
                    )}
                  </div>
                )}

                {activeStandard && (
                  createPortal(
                  <>
                    <div className="mobile-standard-sheet-backdrop" onClick={() => setActiveStandardCode('')} aria-hidden="true" />
                    <section ref={sheetRef} className="mobile-standard-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-standard-sheet-title">
                      <div className="mobile-standard-sheet-grip" aria-hidden="true" />
                      <header className="mobile-standard-sheet-header">
                        <div>
                          <span>{activeStandard.code}</span>
                          <h3 id="mobile-standard-sheet-title">{activeStandard.description}</h3>
                        </div>
                        <button ref={sheetCloseButtonRef} type="button" className="mobile-sheet-close" onClick={() => setActiveStandardCode('')} aria-label="Close indicators">
                          <X size={20} />
                        </button>
                      </header>
                      <div className="mobile-standard-sheet-indicators">
                        {(activeStandard.indicators || []).map((indicator) => {
                          const selected = props.selectedIndicatorCodes.includes(indicator.code);
                          return (
                            <div key={indicator.code}>
                              <label className={`mobile-indicator-option${selected ? ' is-selected' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() => props.handleIndicatorToggle(indicator.code)}
                                />
                                <span>
                                  <strong>{indicator.code}</strong>
                                  <small>{indicator.description}</small>
                                </span>
                                <span className="mobile-indicator-check" aria-hidden="true">{selected && <Check size={15} strokeWidth={3} />}</span>
                              </label>
                              {selected && (
                                <div className="mobile-performance-indicators">
                                  <div className="mobile-performance-heading">
                                    <strong>Lesson performance indicators</strong>
                                    <span>What learners should be able to do</span>
                                  </div>
                                  {(props.getIndicatorPiList(indicator.code) || []).map((item, index) => (
                                    <div key={`${indicator.code}-${index}`} className="mobile-performance-item">
                                      <span>{index + 1}</span>
                                      <input
                                        value={item}
                                        onChange={(event) => props.updateIndicatorPiItem(indicator.code, index, event.target.value)}
                                        aria-label={`Performance indicator ${index + 1} for ${indicator.code}`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => props.removeIndicatorPiItem(indicator.code, index)}
                                        aria-label={`Remove performance indicator ${index + 1}`}
                                      >
                                        <X size={16} />
                                      </button>
                                    </div>
                                  ))}
                                  <div className="mobile-performance-actions">
                                    <button
                                      type="button"
                                      onClick={() => props.handleAiSuggestIndicators(indicator)}
                                      disabled={props.aiSuggestingForCode === indicator.code}
                                      className="mobile-performance-ai"
                                    >
                                      {props.aiSuggestingForCode === indicator.code
                                        ? <RefreshCw className="spin-icon" size={16} />
                                        : <Sparkles size={16} />}
                                      <span>{props.aiSuggestingForCode === indicator.code ? 'Generating...' : 'Suggest with AI'}</span>
                                    </button>
                                    <div className="mobile-performance-add">
                                      <input
                                        value={customIndicatorText[indicator.code] || ''}
                                        onChange={(event) => setCustomIndicatorText((current) => ({
                                          ...current,
                                          [indicator.code]: event.target.value,
                                        }))}
                                        placeholder="Learners can..."
                                        aria-label={`Add performance indicator for ${indicator.code}`}
                                      />
                                      <button
                                        type="button"
                                        disabled={!customIndicatorText[indicator.code]?.trim()}
                                        onClick={() => {
                                          props.addIndicatorPiItem(indicator.code, customIndicatorText[indicator.code]);
                                          setCustomIndicatorText((current) => ({ ...current, [indicator.code]: '' }));
                                        }}
                                        aria-label={`Add performance indicator for ${indicator.code}`}
                                      >
                                        <Plus size={18} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      <footer className="mobile-standard-sheet-footer">
                        <span>{activeStandard.indicators?.filter((indicator) => props.selectedIndicatorCodes.includes(indicator.code)).length || 0} selected in this standard</span>
                        <button type="button" onClick={() => setActiveStandardCode('')}>
                          Done
                        </button>
                      </footer>
                    </section>
                  </>
                  ,
                  document.body,
                  )
                )}

                {props.docType === 'lesson_plan' && props.selectedIndicatorCodes.length > 8 && (
                  <p className="weekly-indicator-warning" role="alert">
                    A weekly plan can include up to 8 indicators at a time. Unselect at least {props.selectedIndicatorCodes.length - 8}.
                  </p>
                )}
                {props.docType !== 'lesson_plan' && props.selectedIndicatorCodes.length !== 1 && (
                  <p className="weekly-indicator-warning" role="alert">
                    {props.docType === 'coverage_plan'
                      ? 'Full Indicator Coverage Plans cover one indicator. Select exactly one indicator to continue.'
                      : 'Learner Notes cover one indicator. Select exactly one indicator to continue.'}
                  </p>
                )}

              </div>
            </div>

            {/* Step 5 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => props.goToStep(4)}>
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!props.isStep5Valid}
                onClick={() => props.goToStep(props.isLearnerNotes ? 8 : 6)}
                title={!props.isStep5Valid ? 'Select one official learning indicator' : ''}
              >
                <span>{props.isLearnerNotes ? 'Review Learner Notes' : 'Next: Teaching Time'}</span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
  );
}
