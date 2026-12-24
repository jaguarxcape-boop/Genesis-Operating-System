import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, ArrowRight, Check, CheckSquare, ChevronDown,
  ChevronRight, ChevronsDown, ChevronsUp, Plus, RefreshCw, RotateCcw, Sparkles, Target, X,
} from 'lucide-react';
import ActionVerbPicker from './ActionVerbPicker';
import SharedCoverageOutcomes from './SharedCoverageOutcomes';
import NetlifyErrorBar from '../components/NetlifyErrorBar';

export default function Step5Indicators(props) {
  const [activeStandardCode, setActiveStandardCode] = [
    props.activeStandardCode ?? '',
    props.setActiveStandardCode ?? (() => {}),
  ];
  const [customIndicatorText, setCustomIndicatorText] = useState({});
  const [lastAddedIndicator, setLastAddedIndicator] = useState(null);
  const performanceInputRefs = useRef(new Map());
  const sheetCloseButtonRef = useRef(null);
  const sheetRef = useRef(null);
  const standards = props.currentSubStrand?.content_standards || [];
  const activeStandard = standards.find((standard) => standard.code === activeStandardCode);
  const setPerformanceInputRef = (key) => (element) => {
    if (element) performanceInputRefs.current.set(key, element);
    else performanceInputRefs.current.delete(key);
  };
  const getPerformanceInputRef = (key) => () => performanceInputRefs.current.get(key);
  const focusPerformanceIndicator = (code) => {
    const targetCode = code || props.selectedIndicatorCodes.find((selectedCode) => (
      !(props.getIndicatorPiList(selectedCode) || []).some((item) => item.trim())
    )) || props.selectedIndicatorCodes[0];
    const target = targetCode
      ? performanceInputRefs.current.get(`${targetCode}:new`) ||
        performanceInputRefs.current.get(`${targetCode}:item:0`)
      : document.querySelector('.pi-item-input, [aria-label^="Add performance indicator"]');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  };
  const focusIndicatorSelection = () => {
    const target = document.querySelector('.weekly-indicator-content input[type="checkbox"]');
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!lastAddedIndicator) return;
    performanceInputRefs.current
      .get(`${lastAddedIndicator.code}:item:${lastAddedIndicator.index}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [lastAddedIndicator]);

  useEffect(() => {
    if (activeStandardCode && !standards.some((standard) => standard.code === activeStandardCode)) {
      setActiveStandardCode('');
    }
  }, [activeStandardCode, standards]);

  useEffect(() => {
    const target = props.reviewSetupTarget;
    if (
      !target?.indicatorCode ||
      activeStandardCode === '' ||
      !window.matchMedia('(max-width: 768px)').matches
    ) return undefined;

    const index = Math.max(0, Number(target.performanceIndicatorIndex || 1) - 1);
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const input = performanceInputRefs.current.get(`${target.indicatorCode}:item:${index}`)
          || performanceInputRefs.current.get(`${target.indicatorCode}:item:0`)
          || performanceInputRefs.current.get(`${target.indicatorCode}:new`);
        input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input?.focus({ preventScroll: true });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [props.reviewSetupTarget, activeStandardCode]);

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
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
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
    const mobileViewport = window.matchMedia('(max-width: 768px)');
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
            <div className="compact-form-stack">
              <div className="compact-field-card">
                {props.hasUnassignedSourceMaterial && (
                  <div className="indicator-source-unassigned-notice" role="status">
                    Saved source material from an earlier draft is not assigned to an indicator and will not be sent to AI.
                    Open Upload a source material for the intended indicator to attach it.
                  </div>
                )}
                {props.showMissingPerformanceIndicatorError &&
                  props.requiresPerformanceIndicators &&
                  props.selectedIndicatorCodes.length > 0 &&
                  !props.hasEnteredPerformanceIndicators && (
                  <NetlifyErrorBar
                    inline
                    messageId="performance-required-notice"
                    error="Select each indicator to add at least one performance indicator before continuing."
                    primaryAction={{
                      label: 'Add performance indicators',
                      onClick: () => focusPerformanceIndicator(),
                    }}
                  />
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
                      <strong>{standards.length} {standards.length === 1 ? 'content standard' : 'content standards'}</strong>
                    </div>
                    {props.needsPerformanceIndicators && (
                      <p className="selector-hint" role="status">
                        Tap a selected standard below to add at least 1 performance indicator before continuing.
                      </p>
                    )}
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
                          const reviewTargetIndex = Number(props.reviewSetupTarget?.performanceIndicatorIndex);
                          const isReviewTarget = props.reviewSetupTarget?.indicatorCode === indicator.code;
                          return (
                            <div key={indicator.code}>
                              <label className={`mobile-indicator-option${selected ? ' is-selected' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  disabled={props.isDraftingPerformanceIndicators}
                                  onChange={() => {
                                    props.handleIndicatorToggle(indicator.code);
                                    setLastAddedIndicator(null);
                                  }}
                                />
                                <span>
                                  <strong>{indicator.code}</strong>
                                  <small>{indicator.description}</small>
                                </span>
                                <span className="mobile-indicator-check" aria-hidden="true">{selected && <Check size={15} strokeWidth={3} />}</span>
                              </label>
                              {selected && !props.isLearnerNotes && (
                                <div className="mobile-performance-indicators">
                                  <div className="mobile-performance-heading">
                                    <strong>Lesson performance indicators {props.requiresPerformanceIndicators ? '(Required)' : '(Optional)'}</strong>
                                    <span>{props.docType === 'coverage_plan' && !props.isIndicatorBasedLesson
                                      ? 'Add one shared outcome for all lessons, one per exemplar, or leave blank for AI.'
                                      : 'What learners should be able to do. Enter an indicator and tap + to add it.'}</span>
                                    {props.requiresPerformanceIndicators && props.getIndicatorPiList(indicator.code).length === 0 && (
                                      <span>At least one is required before continuing.</span>
                                    )}
                                  </div>
                                  {props.renderIndicatorSourceUpload?.(indicator, activeStandard)}
                                  {props.performanceIndicatorNotice?.code === indicator.code && (
                                    <div className="pi-overlap-notice" role="status">
                                      {props.performanceIndicatorNotice.message}
                                    </div>
                                  )}
                                  {(props.getIndicatorPiList(indicator.code) || []).map((item, index) => (
                                    <div key={`${indicator.code}-${index}`} className="mobile-performance-item">
                                      <span>{index + 1}</span>
                                      <input
                                        ref={setPerformanceInputRef(`${indicator.code}:item:${index}`)}
                                        className={[
                                          lastAddedIndicator?.code === indicator.code && lastAddedIndicator.index === index ? 'is-added' : '',
                                          isReviewTarget && reviewTargetIndex === index + 1 ? 'pi-item-input--review-target' : '',
                                        ].filter(Boolean).join(' ')}
                                        value={item}
                                        onChange={(event) => {
                                          setLastAddedIndicator(null);
                                          if (isReviewTarget && reviewTargetIndex === index + 1) {
                                            props.onClearReviewSetupTarget?.();
                                          }
                                          props.updateIndicatorPiItem(indicator.code, index, event.target.value);
                                        }}
                                        aria-label={`Performance indicator ${index + 1} for ${indicator.code}`}
                                      />
                                      {isReviewTarget && reviewTargetIndex === index + 1 && props.reviewSetupTarget?.message && (
                                        <p className="pi-review-target-message" role="alert">{props.reviewSetupTarget.message}</p>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          props.removeIndicatorPiItem(indicator.code, index);
                                          setLastAddedIndicator(null);
                                        }}
                                        aria-label={`Remove performance indicator ${index + 1}`}
                                      >
                                        <X size={16} />
                                      </button>
                                      <ActionVerbPicker
                                        id={`mobile-${indicator.code}-item-${index}`}
                                        value={item}
                                        onChange={(value) => {
                                          setLastAddedIndicator(null);
                                          props.updateIndicatorPiItem(indicator.code, index, value);
                                        }}
                                        inputRef={getPerformanceInputRef(`${indicator.code}:item:${index}`)}
                                      />
                                    </div>
                                  ))}
                                  {props.docType === 'coverage_plan' && !props.isIndicatorBasedLesson && props.getIndicatorPiList(indicator.code).length === 1 && (
                                    <SharedCoverageOutcomes
                                      exemplars={props.currentExemplars}
                                      overrides={props.coverageOverrides[indicator.code] || {}}
                                      onChange={(key, value) => props.updateCoverageOverride(indicator.code, key, value)}
                                    />
                                  )}
                                  {props.docType === 'coverage_plan' && !props.isIndicatorBasedLesson && !props.coveragePerformanceIndicatorsValid && (
                                    <NetlifyErrorBar
                                      inline
                                      error="Use one shared outcome, one per exemplar, or clear the outcomes for AI."
                                      primaryAction={{
                                        label: 'Edit outcomes',
                                        onClick: () => focusPerformanceIndicator(indicator.code),
                                      }}
                                    />
                                  )}
                                    <div className="mobile-performance-actions">
                                      <button
                                        type="button"
                                        className="mobile-performance-ai"
                                        disabled={Boolean(props.aiSuggestingForCode) || props.isGenerating || props.getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5}
                                        onClick={() => props.handleAiSuggestIndicators?.(indicator, activeStandard)}
                                        title={props.getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5
                                          ? 'Remove some performance indicators before asking AI to draft more.'
                                          : undefined}
                                      >
                                        {props.aiSuggestingForCode === indicator.code ? (
                                          <>
                                            <RefreshCw size={16} className="spin" aria-hidden="true" />
                                            <span>Drafting indicators...</span>
                                          </>
                                        ) : (
                                          <>
                                            <Sparkles size={16} aria-hidden="true" />
                                            <span>Draft with AI</span>
                                          </>
                                        )}
                                      </button>
                                      {props.getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5 && (
                                        <span className="pi-limit-message" role="status">
                                          This indicator has 5 outcomes. Remove some before adding or drafting more.
                                        </span>
                                      )}
                                      {props.isIndicatorBasedLesson && (
                                        <button
                                          type="button"
                                          className="mobile-performance-save-continue"
                                          onClick={() => props.onSaveIndicatorAndContinue?.(indicator.code)}
                                        >
                                          <span>Save and continue</span>
                                          <ArrowRight size={16} aria-hidden="true" />
                                        </button>
                                      )}
                                      <div className="mobile-performance-add">
                                      <input
                                        ref={setPerformanceInputRef(`${indicator.code}:new`)}
                                        value={customIndicatorText[indicator.code] || ''}
                                        disabled={props.getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5}
                                        onChange={(event) => {
                                          setCustomIndicatorText((current) => ({
                                            ...current,
                                            [indicator.code]: event.target.value,
                                          }));
                                        }}
                                        placeholder="Learners can..."
                                        aria-label={`Add performance indicator for ${indicator.code}`}
                                      />
                                      <button
                                        type="button"
                                        disabled={!customIndicatorText[indicator.code]?.trim() || props.getIndicatorPiList(indicator.code).filter((item) => item.trim()).length >= 5}
                                        onClick={() => {
                                          const index = props.getIndicatorPiList(indicator.code).length;
                                          props.addIndicatorPiItem(indicator.code, customIndicatorText[indicator.code]);
                                          setCustomIndicatorText((current) => ({ ...current, [indicator.code]: '' }));
                                          setLastAddedIndicator({ code: indicator.code, index });
                                        }}
                                        aria-label={`Add performance indicator for ${indicator.code}`}
                                      >
                                        <Plus size={18} aria-hidden="true" />
                                        <span>Add</span>
                                      </button>
                                      <ActionVerbPicker
                                        id={`mobile-${indicator.code}-new`}
                                        value={customIndicatorText[indicator.code] || ''}
                                        onChange={(value) => {
                                          setCustomIndicatorText((current) => ({
                                            ...current,
                                            [indicator.code]: value,
                                          }));
                                        }}
                                        inputRef={getPerformanceInputRef(`${indicator.code}:new`)}
                                      />
                                    </div>
                                  </div>
                                  <span className="sr-only" role="status">
                                    {lastAddedIndicator?.code === indicator.code ? `Performance indicator ${lastAddedIndicator.index + 1} added.` : ''}
                                  </span>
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
                  <NetlifyErrorBar
                    inline
                    error={`A weekly plan can include up to 8 indicators at a time. Unselect at least ${props.selectedIndicatorCodes.length - 8}.`}
                    primaryAction={{ label: 'Review indicators', onClick: focusIndicatorSelection }}
                  />
                )}
                {props.docType !== 'lesson_plan' && props.selectedIndicatorCodes.length !== 1 && (
                  <NetlifyErrorBar
                    inline
                    error={props.docType === 'coverage_plan'
                      ? 'Indicator-based lessons and full exemplar coverage plans cover one indicator. Select exactly one indicator to continue.'
                      : 'Study Notes cover one indicator. Select exactly one indicator to continue.'}
                    primaryAction={{ label: 'Review indicators', onClick: focusIndicatorSelection }}
                  />
                )}

                {props.performanceIndicatorLimitExceeded && (
                  <NetlifyErrorBar
                    inline
                    error="Each curriculum indicator can have at most 5 performance indicators. Remove the extras before continuing."
                    primaryAction={{
                      label: 'Review indicators',
                      onClick: () => focusPerformanceIndicator(props.performanceIndicatorLimitExceededCode),
                    }}
                  />
                )}

              </div>
            </div>

            {/* Step 5 Footer */}
            <div className="wizard-step-footer step-footer-split mt-4">
              <button type="button" className="btn-wizard-back" onClick={() => props.goToStep(props.isLearnerNotes ? 2 : 5)}>
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>
              <button
                type="button"
                className="btn-wizard-next"
                disabled={!props.isStep5Valid}
                onClick={() => props.goToStep(props.isLearnerNotes ? 9 : 7)}
                aria-describedby={props.showMissingPerformanceIndicatorError &&
                  props.requiresPerformanceIndicators &&
                  props.selectedIndicatorCodes.length > 0 &&
                  !props.hasEnteredPerformanceIndicators
                  ? 'performance-required-notice'
                  : undefined}
                title={!props.isStep5Valid ? 'Complete the required indicator selections before continuing.' : ''}
              >
                <span>
                  {props.requiresPerformanceIndicators && props.selectedIndicatorCodes.length > 0 && !props.hasEnteredPerformanceIndicators
                    ? 'Add performance indicators to continue'
                    : props.isLearnerNotes ? 'Proceed' : 'Next: Teaching Time'}
                </span>
                <ArrowRight size={17} />
              </button>
            </div>
          </div>
  );
}
