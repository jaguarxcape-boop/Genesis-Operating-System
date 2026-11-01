import {
  AlertCircle, ArrowLeft, ArrowRight, Check, CheckSquare, ChevronDown,
  ChevronsDown, ChevronsUp, RefreshCw, RotateCcw, Sparkles, Target,
} from 'lucide-react';

export default function Step5Indicators(props) {
  return (
<div className="wizard-step-container">
            <div className="step-section-heading">
              <h2 className="step-section-title">
                {props.docType === 'lesson_plan' ? 'Which NaCCA learning indicators are you teaching this week?' : 'Choose one NaCCA learning indicator'}
              </h2>
              <p className="step-section-desc">
                {props.docType === 'lesson_plan'
                  ? 'Choose the official NaCCA learning indicators you are responsible for teaching this week. Nothing is preselected; select only the indicators you want included. You can deduce and enter your performance indicators below, and review lesson objectives before final generation.'
                  : props.docType === 'coverage_plan'
                    ? 'Choose one NaCCA learning indicator. Coverage mode will create one complete lesson for each official exemplar.'
                    : 'Choose one NaCCA learning indicator for learner-facing study notes.'}
              </p>
            </div>

            <div className="compact-form-stack">
              <div className="compact-field-card">
                <div className="field-card-label-row">
                  <div className="field-card-icon field-card-icon--purple">
                    <Target size={18} />
                  </div>
                  <span className="field-card-title">
                    {props.docType === 'lesson_plan'
                      ? 'NaCCA learning indicators for this weekly plan'
                      : props.docType === 'coverage_plan'
                        ? 'Learning indicator for exemplar coverage'
                        : 'Learning indicator for these learner notes'}
                  </span>
                  {props.selectedIndicatorCodes.length > 0 && (props.docType === 'learner_notes' || props.hasEnteredPerformanceIndicators) ? (
                    <span className="field-card-pill field-card-pill--success">
                      <Check size={12} strokeWidth={2.8} /> {props.selectedIndicatorCodes.length} {props.selectedIndicatorCodes.length === 1 ? 'indicator' : 'indicators'} ready
                    </span>
                  ) : props.selectedIndicatorCodes.length > 0 ? (
                    <span className="field-card-pill field-card-pill--guidance">
                      <Target size={12} /> {props.docType === 'learner_notes'
                        ? `${props.selectedIndicatorCodes.length} selected — ready for detailed notes`
                        : `${props.selectedIndicatorCodes.length} selected — set objectives`}
                    </span>
                  ) : (
                    <span className="field-card-pill field-card-pill--neutral">
                      Select indicators
                    </span>
                  )}
                </div>

                {props.docType === 'lesson_plan' && props.currentSubStrand && (
                  <div className="weekly-indicator-actions">
                    <span>Select up to 8 indicators for this weekly plan.</span>
                    <div className="weekly-indicator-action-btns">
                      {(props.currentSubStrand.content_standards || []).length > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn-pill-action"
                            onClick={props.handleExpandAllStandards}
                            title="Expand all content standards"
                          >
                            <ChevronsDown size={13} />
                            <span>Expand all</span>
                          </button>
                          <button
                            type="button"
                            className="btn-pill-action"
                            onClick={props.handleCollapseAllStandards}
                            title="Collapse all content standards"
                          >
                            <ChevronsUp size={13} />
                            <span>Collapse all</span>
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
                    <p className="weekly-indicator-scope-note" aria-live="polite">
                      Showing all {props.subStrandIndicatorCount} indicators across {props.currentSubStrand.content_standards?.length || 0} content standards in this sub-strand. The list is not filtered by week.
                    </p>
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
                    <div className="mobile-indicator-strand-label">
                      <span>Strand</span>
                      <strong>{props.currentStrand?.code} — {props.currentStrand?.name}</strong>
                    </div>
                    <section className="mobile-indicator-substrand">
                      <button
                        type="button"
                        className="mobile-indicator-substrand-toggle"
                        aria-expanded={props.mobileIndicatorsExpanded}
                        aria-controls="mobile-selected-substrand-indicators"
                        onClick={() => props.setMobileIndicatorsExpanded((expanded) => !expanded)}
                      >
                        <span className="mobile-strand-copy">
                          <small>SUB-STRAND</small>
                          <strong>{props.currentSubStrand.code} — {props.currentSubStrand.name}</strong>
                        </span>
                        <ChevronDown className={`mobile-strand-chevron${props.mobileIndicatorsExpanded ? ' is-open' : ''}`} size={17} aria-hidden="true" />
                      </button>
                      <div className="mobile-substrand-indicators" id="mobile-selected-substrand-indicators" hidden={!props.mobileIndicatorsExpanded}>
                        <p className="weekly-indicator-scope-note" aria-live="polite">
                          All {props.subStrandIndicatorCount} indicators for this sub-strand. The list is not filtered by week.
                        </p>
                        <div className="weekly-indicator-list">
                          {props.indicatorGroups}
                          {props.subStrandIndicatorCount === 0 && (
                            <p className="selector-hint">No indicators are recorded for this sub-strand in the loaded curriculum.</p>
                          )}
                        </div>
                      </div>
                    </section>
                  </div>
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
