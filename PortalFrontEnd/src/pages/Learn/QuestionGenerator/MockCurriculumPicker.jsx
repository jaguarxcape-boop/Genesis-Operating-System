import { smartScrollTo } from '../../../utils/scrollUtils';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, ChevronLeft, ChevronRight, Lightbulb, LoaderCircle, RefreshCw, Search,
} from 'lucide-react';
import { choiceFlashStyle, SCOPES } from './constants';
import { indicatorIdsForStrand, indicatorIdsForSubStrand } from '../questionCoverage';

function BulkHierarchyToggle({ ids, label, selectedIds, onToggle, className = '', children, showCount = true }) {
  const inputRef = useRef(null);
  const selectedCount = ids.filter((id) => selectedIds.has(id)).length;
  const checked = ids.length > 0 && selectedCount === ids.length;
  const additionCount = ids.length - selectedCount;

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = selectedCount > 0 && selectedCount < ids.length;
  }, [ids.length, selectedCount]);

  return (
    <label className={`public-questions-bulk-toggle ${className}`}>
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        aria-label={label}
        disabled={!checked && selectedIds.size + additionCount > 40}
        onChange={(event) => onToggle(ids, event.target.checked)}
      />
      {children || (
        <span>
          <strong>{label}</strong>
          {showCount && <small>{selectedCount} of {ids.length} indicators selected</small>}
        </span>
      )}
    </label>
  );
}

function summarizeHierarchySelection(hierarchy, indicatorIds) {
  const selectedIds = new Set(indicatorIds);
  let contentStandards = 0;
  const subStrandNames = [];
  const standardNames = [];

  (hierarchy?.sub_strands || []).forEach((subStrand) => {
    let subStrandHasSelection = false;
    (subStrand.content_standards || []).forEach((standard) => {
      const standardHasSelection = (standard.indicators || []).some((indicator) => selectedIds.has(indicator.id));
      if (standardHasSelection) {
        contentStandards += 1;
        standardNames.push(`${standard.code} · ${standard.description}`);
        subStrandHasSelection = true;
      }
    });
    if (subStrandHasSelection) subStrandNames.push(subStrand.name);
  });

  return {
    indicators: indicatorIds.length,
    contentStandards,
    subStrands: subStrandNames.length,
    subStrandNames,
    standardNames,
  };
}

function buildHierarchyHeading(action, summary, strandLabel, isWholeStrand) {
  const verb = action === 'remove' ? 'Remove' : 'Add';
  if (isWholeStrand) {
    return action === 'remove'
      ? `Remove all ${summary.indicators} indicators in ${strandLabel}?`
      : `Include all ${summary.indicators} indicators in ${strandLabel}?`;
  }
  if (summary.subStrands === 1 && summary.contentStandards === 1) {
    const [standard] = summary.standardNames;
    return `${verb} ${summary.indicators} indicators from ${standard}?`;
  }
  if (summary.subStrands === 1) {
    return `${verb} ${summary.indicators} indicators to ${summary.subStrandNames[0]}?`;
  }
  return `${verb} ${summary.indicators} indicators across ${summary.subStrands} sub-strands?`;
}

function describeHierarchySelection(summary) {
  const standardLabel = `${summary.contentStandards} content standard${summary.contentStandards === 1 ? '' : 's'}`;
  if (summary.subStrands === 1 && summary.contentStandards === 1) {
    return `Within ${summary.subStrandNames[0]}.`;
  }
  if (summary.subStrands === 1) {
    return `${standardLabel} under ${summary.subStrandNames[0]}.`;
  }
  if (summary.subStrands > 1) return `${standardLabel} across ${summary.subStrands} sub-strands.`;
  return `Selected from ${standardLabel}.`;
}

export default function MockCurriculumPicker({
  headingRef,
  questionFormat = 'multiple_choice',
  switchMode,
  catalog,
  catalogError,
  setCatalogAttempt,
  subject,
  setSubject,
  level,
  setLevel,
  subjects,
  levels,
  indicator,
  selectedIds,
  setSelectedIds,
  setCoverageMode,
  setWholeStrandIds,
  setIndicator,
  setTree,
  setTreeError,
  setStrandId,
  setSubStrandId,
  setStandardId,
  setPage,
  setSearchParams,
  tree,
  treeError,
  setTreeAttempt,
  coverageMode,
  coverageStep = '',
  wholeStrands,
  selectedIndicators,
  selectionValidationAttempt = 0,
  showRequiredErrors = false,
  resetSelectionValidation,
  onBulkSelectionConfirmed,
  scope,
  setScope,
  strandId,
  strand,
  subStrandId,
  subStrand,
  standardId,
  search,
  setSearch,
  availableIndicators,
  visibleIndicators,
  page,
  playSelect,
  playClick,
  playNavigate,
}) {
  const coverageModeRef = useRef(null);
  const subjectFieldRef = useRef(null);
  const levelFieldRef = useRef(null);
  const strandPickerRef = useRef(null);
  const lastFocusedValidationAttemptRef = useRef(0);
  const standardRef = useRef(null);
  const indicatorsRef = useRef(null);
  const bulkDialogRef = useRef(null);
  const bulkSummaryRef = useRef(null);
  const [pendingBulkAction, setPendingBulkAction] = useState(null);
  const [draftSelectedIds, setDraftSelectedIds] = useState([]);
  const strandSelectionStep = coverageStep === 'strand';
  const topicSelectionStep = coverageStep === 'topics';
  const coverageSelectionStep = strandSelectionStep || topicSelectionStep;

  // Trigger 1: When subject and level are selected and tree loads, scroll to coverage mode
  useEffect(() => {
    if (!subject || !level || !tree) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(coverageModeRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [subject, level, tree]);

  // Trigger 2: Keep the separate strand-selection wizard step in view.
  useEffect(() => {
    const target = coverageSelectionStep
      ? headingRef.current
      : coverageMode ? coverageModeRef.current : null;
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(target, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [coverageSelectionStep, coverageMode, headingRef]);

  useEffect(() => {
    const dialog = bulkDialogRef.current;
    if (!pendingBulkAction) {
      dialog?.close();
      return undefined;
    }
    dialog?.showModal();
    bulkSummaryRef.current?.focus();
    return () => dialog?.close();
  }, [pendingBulkAction]);

  // Trigger 4: Open the topic-selection wizard stage after its history entry changes.
  useEffect(() => {
    if (!topicSelectionStep) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(standardRef.current || indicatorsRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [topicSelectionStep]);

  // Trigger 5: When content standard is selected, scroll to indicators
  useEffect(() => {
    if (!standardId) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(indicatorsRef.current, {
        offset: 88,
        align: 'start',
        behavior: 'smooth',
        focusTarget: true,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [standardId]);

  const safeSelectedIds = Array.isArray(selectedIds) ? selectedIds : [];
  const safeSelectedIndicators = Array.isArray(selectedIndicators) ? selectedIndicators : [];
  const safeSubjects = Array.isArray(subjects) ? subjects : [];
  const safeLevels = Array.isArray(levels) ? levels : [];
  const safeStrands = Array.isArray(tree?.strands) ? tree.strands : [];
  const safeWholeStrands = Array.isArray(wholeStrands) ? wholeStrands : [];
  const safeAvailableIndicators = Array.isArray(availableIndicators) ? availableIndicators : [];
  const safeVisibleIndicators = Array.isArray(visibleIndicators) ? visibleIndicators : [];
  const currentPage = Number.isFinite(Number(page)) && Number(page) > 0 ? Number(page) : 1;
  const totalPages = Math.max(1, Math.ceil(safeAvailableIndicators.length / 25));
  const currentSelectionSet = new Set(safeSelectedIds);
  const draftSelectionSet = new Set(draftSelectedIds);
  const pendingAddedCount = draftSelectedIds.filter((id) => !currentSelectionSet.has(id)).length;
  const pendingRemovedCount = safeSelectedIds.filter((id) => !draftSelectionSet.has(id)).length;
  const pendingAddedIds = draftSelectedIds.filter((id) => !currentSelectionSet.has(id));
  const pendingRemovedIds = safeSelectedIds.filter((id) => !draftSelectionSet.has(id));
  const pendingAddedSummary = summarizeHierarchySelection(pendingBulkAction?.hierarchy, pendingAddedIds);
  const pendingRemovedSummary = summarizeHierarchySelection(pendingBulkAction?.hierarchy, pendingRemovedIds);
  const pendingChangeCount = pendingAddedCount + pendingRemovedCount;
  const pendingAfterCount = draftSelectedIds.length;
  const pendingExceedsLimit = pendingAfterCount > 40;
  const pendingStrandIds = pendingBulkAction?.hierarchy ? indicatorIdsForStrand(pendingBulkAction.hierarchy) : [];
  const pendingStrandSelectedCount = pendingStrandIds.filter((id) => draftSelectionSet.has(id)).length;
  const selectedCoverageByStrand = safeWholeStrands.map((strand) => {
    let selectedIndicatorsInStrand = 0;
    let selectedContentStandards = 0;
    let selectedSubStrands = 0;
    (strand.sub_strands || []).forEach((subStrand) => {
      let subStrandHasSelection = false;
      (subStrand.content_standards || []).forEach((standard) => {
        const count = (standard.indicators || []).filter((item) => safeSelectedIds.includes(item.id)).length;
        if (count > 0) {
          selectedIndicatorsInStrand += count;
          selectedContentStandards += 1;
          subStrandHasSelection = true;
        }
      });
      if (subStrandHasSelection) selectedSubStrands += 1;
    });
    return { strand, selectedIndicators: selectedIndicatorsInStrand, selectedContentStandards, selectedSubStrands };
  }).filter((item) => item.selectedIndicators > 0);
  const selectedStrandCount = selectedCoverageByStrand.length;
  useEffect(() => {
    if (!showRequiredErrors || !selectionValidationAttempt || selectionValidationAttempt <= lastFocusedValidationAttemptRef.current) return;
    lastFocusedValidationAttemptRef.current = selectionValidationAttempt;
    let target = null;
    if (!subject) target = subjectFieldRef.current;
    else if (!level) target = levelFieldRef.current;
    else if (!coverageMode) target = coverageModeRef.current;
    else if (safeSelectedIndicators.length > 40) {
      target = coverageMode === 'strand' ? strandPickerRef.current : indicatorsRef.current;
    } else if (coverageMode === 'strand' && !safeWholeStrands.length) {
      target = strandPickerRef.current;
    } else if (coverageMode === 'topics' && !safeSelectedIndicators.length) {
      target = indicatorsRef.current;
    }
    if (target) {
      smartScrollTo(target, {
        offset: 120,
        align: 'center',
        behavior: 'smooth',
        focusTarget: true,
      });
    }
  }, [selectionValidationAttempt, showRequiredErrors, subject, level, coverageMode, safeWholeStrands.length, safeSelectedIndicators.length]);
  const addingWholeStrand = pendingAddedCount > 0 && pendingAddedCount === pendingStrandIds.length
    && pendingStrandSelectedCount === pendingStrandIds.length && pendingRemovedCount === 0;
  const removingWholeStrand = pendingRemovedCount > 0 && pendingRemovedCount === pendingStrandIds.length
    && pendingStrandSelectedCount === 0 && pendingAddedCount === 0;
  const bulkSelectionHeading = pendingAddedCount > 0 && pendingRemovedCount > 0
    ? 'Update your indicator selection?'
    : pendingAddedCount > 0
      ? buildHierarchyHeading('add', pendingAddedSummary, pendingBulkAction?.label || '', addingWholeStrand)
      : pendingRemovedCount > 0
        ? buildHierarchyHeading('remove', pendingRemovedSummary, pendingBulkAction?.label || '', removingWholeStrand)
        : pendingBulkAction?.mode === 'edit'
          ? `Edit coverage in ${pendingBulkAction.label}?`
          : 'No selection changes';
  const pendingBulkButtonLabel = pendingBulkAction?.mode === 'edit'
    ? pendingChangeCount === 0 ? 'Done' : 'Save selection'
    : pendingAddedCount > 0 && pendingRemovedCount > 0
      ? 'Apply selection changes'
      : pendingAddedCount > 0
        ? `Add ${pendingAddedCount} indicator${pendingAddedCount === 1 ? '' : 's'}`
        : `Remove ${pendingRemovedCount} indicator${pendingRemovedCount === 1 ? '' : 's'}`;
  const compactBulkButtonLabel = pendingBulkAction?.mode === 'edit'
    ? pendingChangeCount === 0 ? 'Done' : 'Save'
    : pendingAddedCount > 0 && pendingRemovedCount > 0
      ? 'Apply changes'
      : pendingAddedCount > 0
        ? `Add ${pendingAddedCount}`
        : `Remove ${pendingRemovedCount}`;
  const requestBulkSelection = (action) => {
    const next = new Set(safeSelectedIds);
    action.ids.forEach((id) => action.mode === 'add' ? next.add(id) : next.delete(id));
    setDraftSelectedIds([...next]);
    setPendingBulkAction(action);
  };

  const requestEditSelection = (strand) => {
    setDraftSelectedIds(safeSelectedIds);
    setPendingBulkAction({
      id: String(strand.id),
      ids: indicatorIdsForStrand(strand),
      kind: 'strand',
      label: `${strand.code} · ${strand.name}`,
      hierarchy: strand,
      mode: 'edit',
    });
  };

  const toggleDraftSelection = (ids, checked) => {
    const next = new Set(draftSelectedIds);
    ids.forEach((id) => checked ? next.add(id) : next.delete(id));
    if (next.size > 40) return;
    setDraftSelectedIds([...next]);
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setWholeStrandIds([]);
    playSelect?.();
  };

  const confirmBulkAction = () => {
    if (!pendingBulkAction || pendingExceedsLimit || (pendingChangeCount === 0 && pendingBulkAction.mode !== 'edit')) return;
    const { id } = pendingBulkAction;
    const strandHasSelection = pendingStrandIds.some((indicatorId) => draftSelectionSet.has(indicatorId));
    setSelectedIds(draftSelectedIds);
    setWholeStrandIds((current) => strandHasSelection
      ? (current.includes(id) ? current : [...current, id])
      : current.filter((value) => value !== id));
    setPendingBulkAction(null);
    playSelect?.();
    onBulkSelectionConfirmed?.();
  };

  const setCoverageWizardStep = (nextStep, options = {}) => {
    setSearchParams?.((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);
      if (nextStep) nextParams.set('coverage_step', nextStep);
      else nextParams.delete('coverage_step');
      return nextParams;
    }, options);
  };

  return (
    <>
      <div className="public-questions-section-heading public-questions-heading-with-action">
        <div>
          <p className="public-questions-kicker">{coverageSelectionStep ? 'COVERAGE · STEP 2 OF 2' : questionFormat === 'subjective' ? 'STEP 1 OF 4' : 'STEP 1 OF 3'}</p>
          <h2 ref={headingRef} tabIndex={-1}>
            {strandSelectionStep ? 'Choose strands' : topicSelectionStep ? 'Choose specific topics' : 'Choose what to assess'}
          </h2>
          <p>
            {strandSelectionStep
              ? `${subject} · ${level} · Choose the strands to include in your assessment.`
              : topicSelectionStep
                ? 'Choose the indicators and curriculum areas to include.'
                : 'Choose your subject, then your class, and select indicators from one or more topics.'}
          </p>
        </div>
        <div className="public-questions-heading-actions">
          {coverageSelectionStep && (
            <button
              type="button"
              className="public-questions-strand-back"
              aria-label="Back to coverage choices"
              onClick={() => {
                resetSelectionValidation?.();
                setCoverageWizardStep(null, { replace: true });
                playNavigate?.();
              }}
            >
              <ChevronLeft size={17} aria-hidden="true" /> Back
            </button>
          )}
          <button
            type="button"
            className="public-questions-text-button"
            onClick={() => {
              switchMode(null);
              playNavigate?.();
            }}
          >
            Change question type
          </button>
        </div>
      </div>

      {!coverageSelectionStep && <div className="public-questions-fields">
        <div className={`public-questions-required-field public-questions-choice-flash${showRequiredErrors && !subject ? ' is-invalid' : ''}`} style={choiceFlashStyle(0)}>
          <label htmlFor="question-subject">
            Subject <span className="public-questions-required-marker" aria-hidden="true">*</span>
            <span className="public-questions-required-label">(Required)</span>
          </label>
          <select
            ref={subjectFieldRef}
            id="question-subject"
            required
            value={subject}
            aria-invalid={showRequiredErrors && !subject}
            aria-describedby={showRequiredErrors && !subject ? 'question-subject-error' : undefined}
            disabled={!catalog}
            onChange={(event) => {
              const val = event.target.value;
              resetSelectionValidation?.();
              setSubject(val);
              setLevel('');
              setCoverageMode(null);
              setWholeStrandIds([]);
              setIndicator(null);
              setTree(null);
              setTreeError('');
              setStrandId('');
              setSubStrandId('');
              setStandardId('');
              setSelectedIds([]);
              setPage(1);
              setSearchParams?.((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('subject', val);
                else next.delete('subject');
                next.delete('level');
                next.delete('coverage_step');
                return next;
              });
              playSelect?.();
            }}
          >
            <option value="">Choose a subject</option>
            {safeSubjects.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          {showRequiredErrors && !subject && <small id="question-subject-error" className="public-questions-field-error" role="alert">Choose a subject.</small>}
        </div>
        <div className={`public-questions-required-field public-questions-choice-flash${showRequiredErrors && !level ? ' is-invalid' : ''}`} style={choiceFlashStyle(1)}>
          <label htmlFor="question-level">
            Class level <span className="public-questions-required-marker" aria-hidden="true">*</span>
            <span className="public-questions-required-label">(Required)</span>
          </label>
          <select
            ref={levelFieldRef}
            id="question-level"
            required
            value={level}
            aria-invalid={showRequiredErrors && !level}
            aria-describedby={showRequiredErrors && !level ? 'question-level-error' : undefined}
            disabled={!catalog || !subject}
            onChange={(event) => {
              const val = event.target.value;
              resetSelectionValidation?.();
              setLevel(val);
              setCoverageMode(null);
              setWholeStrandIds([]);
              setIndicator(null);
              setTree(null);
              setTreeError('');
              setStrandId('');
              setSubStrandId('');
              setStandardId('');
              setSelectedIds([]);
              setPage(1);
              setSearchParams?.((prev) => {
                const next = new URLSearchParams(prev);
                next.set('mode', 'mock');
                if (val) next.set('level', val);
                else next.delete('level');
                next.delete('coverage_step');
                return next;
              });
              playSelect?.();
            }}
          >
            <option value="">Choose a class</option>
            {safeLevels.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          {showRequiredErrors && !level && <small id="question-level-error" className="public-questions-field-error" role="alert">Choose a class level.</small>}
        </div>
      </div>}

      {!coverageSelectionStep && (indicator || safeSelectedIds.length > 0) && (
        <p className="public-questions-helper">Changing the class or subject clears your indicator choices.</p>
      )}

      {catalogError && (
        <p className="public-questions-notice public-questions-notice--error" role="alert">
          <AlertCircle size={19} aria-hidden="true" />
          {catalogError}{' '}
          <button type="button" className="public-questions-text-button" onClick={() => setCatalogAttempt((value) => value + 1)}>
            Retry
          </button>
        </p>
      )}

      {!level || !subject ? (
        <div className="public-questions-tip">
          <Lightbulb size={20} aria-hidden="true" />
          <p>Choose a subject and class first to browse the curriculum.</p>
        </div>
      ) : null}

      <>
        {level && subject && !tree && !treeError && (
          <p className="public-questions-state" role="status">
            <LoaderCircle size={18} aria-hidden="true" /> Loading curriculum…
          </p>
        )}
        {treeError && level && subject && (
          <div className="public-questions-notice public-questions-notice--error" role="alert">
            <AlertCircle size={19} aria-hidden="true" />
            <span>{treeError}</span>
            <button
              type="button"
              onClick={() => {
                setTreeError('');
                setTree(null);
                setTreeAttempt((value) => value + 1);
              }}
            >
              <RefreshCw size={16} aria-hidden="true" /> Retry
            </button>
          </div>
        )}
        {tree && level && subject && (
          <>
            {safeStrands.length === 0 ? (
              <div className="public-questions-empty">
                <strong>No curriculum found</strong>
                <p>Try another class or subject.</p>
              </div>
            ) : (
              <>
                {!coverageSelectionStep && <div ref={coverageModeRef} className="public-questions-coverage" tabIndex={-1}>
                  <strong>
                    How would you like to choose coverage? <span className="public-questions-required-marker" aria-hidden="true">*</span>
                    <span className="public-questions-required-label">(Required)</span>
                  </strong>
                  <div
                    className={`public-questions-coverage-modes${showRequiredErrors && !coverageMode ? ' is-invalid' : ''}`}
                    role="group"
                    aria-label="Choose assessment coverage"
                    aria-invalid={showRequiredErrors && !coverageMode}
                    aria-describedby={showRequiredErrors && !coverageMode ? 'question-coverage-mode-error' : undefined}
                  >
                    <button
                      type="button"
                      className={`public-questions-choice-flash${coverageMode === 'strand' ? ' selected' : ''}`}
                      style={choiceFlashStyle(0)}
                      aria-pressed={coverageMode === 'strand'}
                      onClick={() => {
                        if (coverageMode !== 'strand') {
                          setCoverageMode('strand');
                          setWholeStrandIds([]);
                        }
                        resetSelectionValidation?.();
                        setCoverageWizardStep('strand');
                        playSelect?.();
                      }}
                    >
                      <span>
                        <strong>Whole strands</strong>
                        <small>Choose strands, then confirm before adding all their indicators.</small>
                      </span>
                      <Check size={18} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={`public-questions-choice-flash${coverageMode === 'topics' ? ' selected' : ''}`}
                      style={choiceFlashStyle(1)}
                      aria-pressed={coverageMode === 'topics'}
                      onClick={() => {
                        setCoverageMode('topics');
                        setWholeStrandIds([]);
                        resetSelectionValidation?.();
                        setCoverageWizardStep('topics');
                        playSelect?.();
                      }}
                    >
                      <span>
                        <strong>Choose specific topics</strong>
                        <small>Pick indicators across one or more areas.</small>
                      </span>
                      <Check size={18} aria-hidden="true" />
                    </button>
                  </div>
                  {showRequiredErrors && !coverageMode && (
                    <small id="question-coverage-mode-error" className="public-questions-field-error" role="alert">
                      Choose how you want to select coverage.
                    </small>
                  )}
                </div>}

                {coverageMode === 'strand' && strandSelectionStep && (
                  <div className="public-questions-coverage public-questions-strand-step">
                    <fieldset
                      ref={strandPickerRef}
                      tabIndex={-1}
                      className={`public-questions-strand-picker${showRequiredErrors && !safeWholeStrands.length ? ' is-invalid' : ''}`}
                      aria-invalid={showRequiredErrors && !safeWholeStrands.length}
                      aria-describedby={showRequiredErrors && !safeWholeStrands.length ? 'question-strand-error' : undefined}
                    >
                      <legend>
                        Choose one or more strands <span className="public-questions-required-marker" aria-hidden="true">*</span>
                        <span className="public-questions-required-label">(Required)</span>
                      </legend>
                      {safeStrands.map((item, index) => {
                        const id = String(item.id);
                        const ids = indicatorIdsForStrand(item);
                        const selectedCount = ids.filter((indicatorId) => safeSelectedIds.includes(indicatorId)).length;
                        return (
                          <label key={item.id} className={`public-questions-coverage-item public-questions-choice-flash${selectedCount > 0 ? ' selected' : ''}${selectedCount > 0 && selectedCount < ids.length ? ' partial' : ''}`} style={choiceFlashStyle(index)}>
                            <input
                              type="checkbox"
                              checked={ids.length > 0 && selectedCount === ids.length}
                              aria-checked={selectedCount > 0 && selectedCount < ids.length ? 'mixed' : selectedCount === ids.length && ids.length > 0}
                              ref={(element) => {
                                if (element) element.indeterminate = selectedCount > 0 && selectedCount < ids.length;
                              }}
                              onChange={(event) => {
                                const checked = event.target.checked;
                                requestBulkSelection({
                                  id,
                                  ids,
                                  kind: 'strand',
                                  label: `${item.code} · ${item.name}`,
                                  hierarchy: item,
                                  mode: checked ? 'add' : 'remove',
                                });
                              }}
                            />
                            <span>
                              <strong>{item.code} · {item.name}</strong>
                              <small>{selectedCount} of {ids.length} indicators selected</small>
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                    {showRequiredErrors && !safeWholeStrands.length && (
                      <small id="question-strand-error" className="public-questions-field-error" role="alert">
                        Choose at least one strand to continue.
                      </small>
                    )}
                    {selectedCoverageByStrand.length > 0 && (
                      <section className="public-questions-selected-coverage" aria-live="polite">
                        <div className="public-questions-selected-coverage-heading">
                          <div>
                            <strong>{safeSelectedIndicators.length} indicators selected</strong>
                            <p>Across {selectedStrandCount} strand{selectedStrandCount === 1 ? '' : 's'}, {selectedCoverageByStrand.reduce((total, item) => total + item.selectedSubStrands, 0)} sub-strands, and {selectedCoverageByStrand.reduce((total, item) => total + item.selectedContentStandards, 0)} content standards.</p>
                          </div>
                          <button type="button" className="public-questions-text-button" onClick={clearSelection}>Clear selection</button>
                        </div>
                        {safeSelectedIndicators.length > 40 && (
                          <div className="public-questions-notice public-questions-notice--warning" role="status">
                            <AlertCircle size={19} aria-hidden="true" />
                            <span>Remove {safeSelectedIndicators.length - 40} indicators to reach the 40-indicator limit.</span>
                          </div>
                        )}
                        <ul className="public-questions-selected-coverage-list">
                          {selectedCoverageByStrand.map(({ strand, selectedIndicators: count, selectedSubStrands, selectedContentStandards }) => (
                            <li key={strand.id}>
                              <div>
                                <strong>{strand.code} · {strand.name}</strong>
                                <small>{count} indicators · {selectedSubStrands} sub-strands · {selectedContentStandards} content standards</small>
                              </div>
                              <button type="button" onClick={() => requestEditSelection(strand)}>Edit coverage</button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}

                {topicSelectionStep && (
                  <>
                    {safeSelectedIndicators.length > 40 && (
                      <div className="public-questions-notice public-questions-notice--warning" role="status">
                        <AlertCircle size={19} aria-hidden="true" />
                        <span>Remove {safeSelectedIndicators.length - 40} indicator{safeSelectedIndicators.length - 40 === 1 ? '' : 's'} to reach the 40-indicator limit.</span>
                      </div>
                    )}
                    <div className="public-questions-coverage">
                      <strong>Browse by curriculum area</strong>
                      <div className="public-questions-scope" role="group" aria-label="Browse curriculum">
                        {SCOPES.map((item, index) => (
                          <button
                            key={item.value}
                            type="button"
                            aria-pressed={scope === item.value}
                            className={`public-questions-choice-flash${scope === item.value ? ' selected' : ''}`}
                            style={choiceFlashStyle(index)}
                            onClick={() => {
                              setScope(item.value);
                              setPage(1);
                              playSelect?.();
                            }}
                          >
                            {item.label}
                            {scope === item.value && <Check size={16} aria-hidden="true" />}
                          </button>
                        ))}
                      </div>
                    </div>
                    {scope !== 'all' && (
                      <div ref={standardRef} className="public-questions-hierarchy">
                        <div className="public-questions-choice-flash" style={choiceFlashStyle(0)}>
                          <label htmlFor="question-strand">Strand</label>
                          <select
                            id="question-strand"
                            value={strandId}
                            onChange={(event) => {
                              setStrandId(event.target.value);
                              setSubStrandId('');
                              setStandardId('');
                              setPage(1);
                              playSelect?.();
                            }}
                          >
                            <option value="">Select a strand</option>
                            {safeStrands.map((item) => (
                              <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                            ))}
                          </select>
                        </div>
                        {scope !== 'strand' && strand && (
                          <div className="public-questions-choice-flash" style={choiceFlashStyle(1)}>
                            <label htmlFor="question-sub-strand">Sub-strand</label>
                            <select
                              id="question-sub-strand"
                              value={subStrandId}
                              onChange={(event) => {
                                setSubStrandId(event.target.value);
                                setStandardId('');
                                setPage(1);
                                playSelect?.();
                              }}
                            >
                              <option value="">Select a sub-strand</option>
                              {(Array.isArray(strand.sub_strands) ? strand.sub_strands : []).map((item) => (
                                <option key={item.id} value={item.id}>{item.code} · {item.name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        {scope === 'content_standard' && subStrand && (
                          <div className="public-questions-choice-flash" style={choiceFlashStyle(2)}>
                            <label htmlFor="question-standard">Content standard</label>
                            <select
                              id="question-standard"
                              value={standardId}
                              onChange={(event) => {
                                setStandardId(event.target.value);
                                setPage(1);
                                playSelect?.();
                              }}
                            >
                              <option value="">Select a content standard</option>
                              {(Array.isArray(subStrand.content_standards) ? subStrand.content_standards : []).map((item) => (
                                <option key={item.id} value={item.id}>{item.code} · {item.description}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    )}
                    <div ref={indicatorsRef} className="public-questions-coverage" tabIndex={-1}>
                      <div className="public-questions-search">
                        <label htmlFor="question-indicator-search">Search indicators</label>
                        <div className="public-questions-search-input">
                          <Search size={19} aria-hidden="true" />
                          <input
                            id="question-indicator-search"
                            value={search}
                            onChange={(event) => {
                              setSearch(event.target.value);
                              setPage(1);
                            }}
                            placeholder="Try a topic or indicator code"
                          />
                        </div>
                      </div>
                      <div className={`public-questions-results-heading${showRequiredErrors && coverageMode === 'topics' && !safeSelectedIndicators.length ? ' is-invalid' : ''}`}>
                        <div>
                          <strong>
                            Choose indicators to include <span className="public-questions-required-marker" aria-hidden="true">*</span>
                            <span className="public-questions-required-label">(Required)</span>
                          </strong>
                          <p>Select what you want the questions to cover.</p>
                        </div>
                        <div className="public-questions-selection-tools">
                          <span>{safeSelectedIndicators.length} selected</span>
                          <button type="button" className="public-questions-text-button" onClick={clearSelection} disabled={!safeSelectedIndicators.length}>Clear selection</button>
                        </div>
                      </div>
                      {showRequiredErrors && coverageMode === 'topics' && !safeSelectedIndicators.length && (
                        <small id="question-indicator-error" className="public-questions-field-error" role="alert">
                          Select at least one indicator to continue.
                        </small>
                      )}
                      {safeSelectedIndicators.length > 0 && (
                        <details className="public-questions-selected-list">
                          <summary>View selected indicators ({safeSelectedIndicators.length})</summary>
                          <ul>
                            {safeSelectedIndicators.map((item) => (
                              <li key={item.id}>
                                <span>{item.code} · {item.description}</span>
                                <button
                                  type="button"
                                  aria-label={`Remove ${item.code}`}
                                  onClick={() => {
                                    setSelectedIds((current) => current.filter((id) => id !== item.id));
                                    playSelect?.();
                                  }}
                                >
                                  Remove
                                </button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                      <div className="public-questions-coverage-actions">
                        <button
                          type="button"
                          disabled={!safeVisibleIndicators.some((item) => !safeSelectedIds.includes(item.id))
                            || safeSelectedIds.length + safeVisibleIndicators.filter((item) => !safeSelectedIds.includes(item.id)).length > 40}
                          onClick={() => {
                            setSelectedIds((current) => [...new Set([...current, ...safeVisibleIndicators.map((item) => item.id)])]);
                            playSelect?.();
                          }}
                        >
                          Select shown
                        </button>
                        <button
                          type="button"
                          disabled={!safeSelectedIds.length}
                          onClick={() => {
                            setSelectedIds([]);
                            playClick?.();
                          }}
                        >
                          Clear selection
                        </button>
                      </div>
                      <p>Choose up to 40 indicators. Your choices stay selected when you browse another topic.</p>
                      {safeSelectedIds.length + safeVisibleIndicators.filter((item) => !safeSelectedIds.includes(item.id)).length > 40 && (
                        <p>Narrow the topic or search to select all shown, or select indicators individually.</p>
                      )}
                      {safeAvailableIndicators.length === 0 ? (
                        <p>No indicators match. Choose a curriculum area or try another search.</p>
                      ) : (
                        <>
                          <div
                            className={`public-questions-indicators${showRequiredErrors && coverageMode === 'topics' && !safeSelectedIndicators.length ? ' is-invalid' : ''}`}
                            role="group"
                            aria-label="Indicators to include"
                            aria-invalid={showRequiredErrors && coverageMode === 'topics' && !safeSelectedIndicators.length}
                            aria-describedby={showRequiredErrors && coverageMode === 'topics' && !safeSelectedIndicators.length ? 'question-indicator-error' : undefined}
                          >
                            {safeVisibleIndicators.map((item, index) => (
                              <label key={item.id} className={`public-questions-coverage-item public-questions-choice-flash${safeSelectedIds.includes(item.id) ? ' selected' : ''}`} style={choiceFlashStyle(index)}>
                                <input
                                  type="checkbox"
                                  checked={safeSelectedIds.includes(item.id)}
                                  disabled={!safeSelectedIds.includes(item.id) && safeSelectedIds.length >= 40}
                                  onChange={(event) => {
                                    setSelectedIds((current) => event.target.checked
                                      ? (current.includes(item.id) ? current : [...current, item.id])
                                      : current.filter((id) => id !== item.id));
                                    playSelect?.();
                                  }}
                                />
                                <span>
                                  <strong>{item.code}</strong>
                                  <span>{item.description}</span>
                                  <small>{item.strand}</small>
                                </span>
                              </label>
                            ))}
                          </div>
                          <div className="public-questions-pagination">
                            <button
                              type="button"
                              disabled={currentPage === 1}
                              onClick={() => {
                                setPage(Math.max(1, currentPage - 1));
                                playClick?.();
                              }}
                            >
                              <ChevronLeft size={17} aria-hidden="true" /> Previous
                            </button>
                            <span>Page {Math.min(currentPage, totalPages)} of {totalPages}</span>
                            <button
                              type="button"
                              disabled={currentPage * 25 >= safeAvailableIndicators.length}
                              onClick={() => {
                                setPage(Math.min(totalPages, currentPage + 1));
                                playClick?.();
                              }}
                            >
                              Next <ChevronRight size={17} aria-hidden="true" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </>

      <dialog
        ref={bulkDialogRef}
        className="public-questions-bulk-dialog"
        aria-labelledby="bulk-selection-title"
        aria-describedby="bulk-selection-description"
        onCancel={(event) => {
          event.preventDefault();
          setPendingBulkAction(null);
        }}
      >
        {pendingBulkAction && (
          <>
            <p className="public-questions-kicker">{pendingBulkAction.mode === 'edit' ? 'EDIT COVERAGE' : 'REVIEW BULK SELECTION'}</p>
            <h2 id="bulk-selection-title">{bulkSelectionHeading}</h2>
            <div
              id="bulk-selection-description"
              ref={bulkSummaryRef}
              className="public-questions-bulk-summary"
              tabIndex={-1}
            >
              <strong>{pendingBulkAction.label}</strong>
              <p>
                {pendingAddedCount > 0 && describeHierarchySelection(pendingAddedSummary)}
                {pendingAddedCount > 0 && pendingRemovedCount > 0 && ' '}
                {pendingRemovedCount > 0 && describeHierarchySelection(pendingRemovedSummary)}
                {pendingChangeCount === 0 && (pendingBulkAction.mode === 'edit'
                  ? 'Your current coverage is selected. Make any changes, then save.'
                  : 'Use the checkboxes below to change the selected coverage.')}
              </p>
              {pendingBulkAction.kind === 'strand' && pendingBulkAction.hierarchy && (
                <div className="public-questions-bulk-hierarchy">
                  <span>Coverage to include</span>
                  <BulkHierarchyToggle
                    ids={pendingStrandIds}
                    label={`Select all indicators in ${pendingBulkAction.label}`}
                    selectedIds={draftSelectionSet}
                    onToggle={toggleDraftSelection}
                    className="public-questions-bulk-strand-toggle"
                  >
                    <span>
                      <strong>Entire strand</strong>
                      <small>{pendingStrandSelectedCount} of {pendingStrandIds.length} indicators selected</small>
                    </span>
                  </BulkHierarchyToggle>
                  <ul>
                    {(pendingBulkAction.hierarchy.sub_strands || []).map((sub) => (
                      <li key={sub.id}>
                        <BulkHierarchyToggle
                          ids={indicatorIdsForSubStrand(sub)}
                          label={`Select all indicators in sub-strand ${sub.code} ${sub.name}`}
                          selectedIds={draftSelectionSet}
                          onToggle={toggleDraftSelection}
                          className="public-questions-bulk-substrand-toggle"
                        >
                          <span>
                            <strong>{sub.code} · {sub.name}</strong>
                            <small>{indicatorIdsForSubStrand(sub).filter((id) => draftSelectionSet.has(id)).length} of {indicatorIdsForSubStrand(sub).length} indicators selected</small>
                          </span>
                        </BulkHierarchyToggle>
                        <ul>
                          {(sub.content_standards || []).map((standard) => (
                            <li key={standard.id} className="public-questions-bulk-standard">
                              <BulkHierarchyToggle
                                ids={(standard.indicators || []).map((item) => item.id)}
                                label={`Select content standard ${standard.code} ${standard.description}`}
                                selectedIds={draftSelectionSet}
                                onToggle={toggleDraftSelection}
                                className="public-questions-bulk-standard-toggle"
                              >
                                <span>
                                  <strong>Content standard</strong>
                                  <small>{standard.code} · {standard.description}</small>
                                  <small>{(standard.indicators || []).filter((item) => draftSelectionSet.has(item.id)).length} of {standard.indicators?.length || 0} indicators selected</small>
                                </span>
                              </BulkHierarchyToggle>
                              <ul className="public-questions-bulk-indicators" aria-label={`Indicators for content standard ${standard.code}`}>
                                {(standard.indicators || []).map((indicator) => (
                                  <li key={indicator.id} className={draftSelectionSet.has(indicator.id) ? 'selected' : ''}>
                                    <BulkHierarchyToggle
                                      ids={[indicator.id]}
                                      label={`Select indicator ${indicator.code} ${indicator.description}`}
                                      selectedIds={draftSelectionSet}
                                      onToggle={toggleDraftSelection}
                                      className="public-questions-bulk-indicator-toggle"
                                      showCount={false}
                                    >
                                      <strong>{indicator.code}</strong>
                                    </BulkHierarchyToggle>
                                    <span
                                      className="public-questions-bulk-indicator-description"
                                      title={indicator.description}
                                      aria-label={indicator.description}
                                    >
                                      {indicator.description}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <dl>
                <div><dt>Current selection</dt><dd>{safeSelectedIds.length}</dd></div>
                <div><dt>After this change</dt><dd>{pendingAfterCount}</dd></div>
              </dl>
            </div>
            <div className="public-questions-bulk-actions">
              <button type="button" onClick={() => setPendingBulkAction(null)}>Cancel</button>
              <button
                type="button"
                className={pendingAddedCount > 0 || pendingBulkAction.mode === 'edit' ? 'primary' : 'danger'}
                aria-label={pendingBulkButtonLabel}
                onClick={confirmBulkAction}
                disabled={pendingExceedsLimit || (pendingChangeCount === 0 && pendingBulkAction.mode !== 'edit')}
              >
                <span className="public-questions-bulk-action-full">{pendingBulkButtonLabel}</span>
                <span className="public-questions-bulk-action-compact" aria-hidden="true">{compactBulkButtonLabel}</span>
              </button>
              {pendingExceedsLimit && (
                <div className="public-questions-notice public-questions-notice--warning" role="alert">
                  <AlertCircle size={19} aria-hidden="true" />
                  <span>
                    This selection exceeds the 40-indicator limit. Uncheck sub-strands, content standards, or indicators to continue.
                  </span>
                </div>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
