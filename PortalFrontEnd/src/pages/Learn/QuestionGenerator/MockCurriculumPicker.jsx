import { smartScrollTo } from '../../../utils/scrollUtils';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, ChevronRight, LoaderCircle, RefreshCw,
} from 'lucide-react';
import { choiceFlashStyle } from './constants';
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

function formatStrandTitle(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  // Convert ALL-CAPS curriculum titles to readable sentence case while preserving short acronyms
  if (raw === raw.toUpperCase()) {
    const lower = raw.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return raw;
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
  onResetSetup = null,
}) {
  const subjectFieldRef = useRef(null);
  const levelFieldRef = useRef(null);
  const strandPickerRef = useRef(null);
  const lastFocusedValidationAttemptRef = useRef(0);
  const bulkDialogRef = useRef(null);
  const bulkSummaryRef = useRef(null);
  const [pendingBulkAction, setPendingBulkAction] = useState(null);
  const [draftSelectedIds, setDraftSelectedIds] = useState([]);

  // When subject and level are selected and tree loads, ensure strand picker is reachable without clipping Subject & Class
  useEffect(() => {
    if (!subject || !level || !tree) return;
    const frame = window.requestAnimationFrame(() => {
      smartScrollTo(strandPickerRef.current, {
        offset: 160,
        align: 'nearest',
        behavior: 'smooth',
        focusTarget: false,
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [subject, level, tree]);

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

  const safeSelectedIds = Array.isArray(selectedIds) ? selectedIds : [];
  const safeSelectedIndicators = Array.isArray(selectedIndicators) ? selectedIndicators : [];
  const safeSubjects = Array.isArray(subjects) ? subjects : [];
  const safeLevels = Array.isArray(levels) ? levels : [];
  const safeStrands = Array.isArray(tree?.strands) ? tree.strands : [];
  const safeWholeStrands = Array.isArray(wholeStrands) ? wholeStrands : [];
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
    else if (safeSelectedIndicators.length > 40 || !safeWholeStrands.length) {
      target = strandPickerRef.current;
    }
    if (target) {
      smartScrollTo(target, {
        offset: 120,
        align: 'center',
        behavior: 'smooth',
        focusTarget: true,
      });
    }
  }, [selectionValidationAttempt, showRequiredErrors, subject, level, safeWholeStrands.length, safeSelectedIndicators.length]);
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

  return (
    <>
      <div className="public-questions-section-heading">
        <div>
          <h2 ref={headingRef} tabIndex={-1}>Choose what to assess</h2>
          <p>Choose your subject, then your class, and select one or more strands.</p>
        </div>
      </div>

      <div className="public-questions-fields public-questions-fields--two">
        <div className={`public-questions-required-field public-questions-choice-flash${showRequiredErrors && !subject ? ' is-invalid' : ''}`} style={choiceFlashStyle(0)}>
          <label htmlFor="question-subject">
            Subject <span className={`public-questions-required-marker${subject ? ' is-filled' : ''}`} aria-hidden="true">*</span>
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
            Class level <span className={`public-questions-required-marker${level ? ' is-filled' : ''}`} aria-hidden="true">*</span>
          </label>
          <select
            ref={levelFieldRef}
            id="question-level"
            required
            value={level}
            aria-invalid={showRequiredErrors && !level}
            aria-describedby={showRequiredErrors && !level ? 'question-level-error' : undefined}
            disabled={!catalog || !subject}
            title={!subject ? 'Choose a subject first' : undefined}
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
      </div>

      {(indicator || safeSelectedIds.length > 0) && (
        <span className="sr-only">Changing the class or subject clears your indicator choices.</span>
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
              <div className="public-questions-coverage public-questions-strand-step">
                <div className="public-questions-strand-header">
                  <div>
                    <strong className="public-questions-strand-heading">
                      Choose one or more strands <span className={`public-questions-required-marker${safeWholeStrands.length > 0 ? ' is-filled' : ''}`} aria-hidden="true">*</span>
                    </strong>
                    <span className="public-questions-strand-sub">
                      Tick a strand to include all its indicators, or open a strand to pick specific indicators.
                    </span>
                  </div>
                  <div className="public-questions-strand-bulk-actions">
                    {(() => {
                      const allIds = safeStrands.flatMap((s) => indicatorIdsForStrand(s));
                      const allSelected = allIds.length > 0 && allIds.every((id) => safeSelectedIds.includes(id));
                      const exceedsLimit = allIds.length > 40;
                      return (
                        <>
                          {!allSelected && (
                            <button
                              type="button"
                              className="public-questions-strand-action-btn"
                              disabled={exceedsLimit}
                              title={exceedsLimit ? 'More than 40 indicators total — select strands individually.' : 'Select all strands'}
                              onClick={() => {
                                setSelectedIds(allIds);
                                setWholeStrandIds(safeStrands.map((s) => String(s.id)));
                                playSelect?.();
                              }}
                            >
                              Select all
                            </button>
                          )}
                          {safeSelectedIds.length > 0 && (
                            <button
                              type="button"
                              className="public-questions-strand-action-btn public-questions-strand-action-btn--clear"
                              onClick={clearSelection}
                            >
                              Clear
                            </button>
                          )}
                          {onResetSetup && (
                            <button
                              type="button"
                              className="public-questions-strand-action-btn public-questions-strand-action-btn--clear"
                              onClick={onResetSetup}
                            >
                              Reset
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <fieldset
                  ref={strandPickerRef}
                  tabIndex={-1}
                  className={`public-questions-strand-picker${showRequiredErrors && !safeWholeStrands.length ? ' is-invalid' : ''}`}
                  aria-label="Choose one or more strands"
                  aria-invalid={showRequiredErrors && !safeWholeStrands.length}
                  aria-describedby={showRequiredErrors && !safeWholeStrands.length ? 'question-strand-error' : undefined}
                >
                  {safeStrands.map((item, index) => {
                    const id = String(item.id);
                    const ids = indicatorIdsForStrand(item);
                    const selectedCount = ids.filter((indicatorId) => safeSelectedIds.includes(indicatorId)).length;
                    return (
                      <div key={item.id} className={`public-questions-strand-card public-questions-choice-flash${selectedCount > 0 ? ' selected' : ''}${selectedCount > 0 && selectedCount < ids.length ? ' partial' : ''}`} style={choiceFlashStyle(index)}>
                        <label className="public-questions-coverage-item">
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
                                label: `${item.code} · ${formatStrandTitle(item.name)}`,
                                hierarchy: item,
                                mode: checked ? 'add' : 'remove',
                              });
                            }}
                          />
                          <span>
                            <span className="public-questions-strand-title-row">
                              <span className="public-questions-strand-badge">{item.code}</span>
                              <strong>{formatStrandTitle(item.name)}</strong>
                            </span>
                            <small>{selectedCount}/{ids.length} selected</small>
                          </span>
                        </label>
                        <button
                          type="button"
                          className="public-questions-strand-open-btn"
                          aria-label={`Choose indicators in ${item.code} ${formatStrandTitle(item.name)}`}
                          title="Choose indicators"
                          onClick={() => requestEditSelection(item)}
                        >
                          <span className="public-questions-strand-open-label">Choose {ids.length}</span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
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
                        <strong>{safeSelectedIndicators.length} {safeSelectedIndicators.length === 1 ? 'indicator' : 'indicators'} selected</strong>
                        <p>Across {selectedStrandCount} {selectedStrandCount === 1 ? 'strand' : 'strands'}.</p>
                      </div>
                      <button type="button" className="public-questions-text-button" onClick={clearSelection}>Clear selection</button>
                    </div>
                    {safeSelectedIndicators.length > 40 && (
                      <div className="public-questions-notice public-questions-notice--warning" role="status">
                        <AlertCircle size={19} aria-hidden="true" />
                        <span>Remove {safeSelectedIndicators.length - 40} {safeSelectedIndicators.length - 40 === 1 ? 'indicator' : 'indicators'} to reach the 40-indicator limit.</span>
                      </div>
                    )}
                    <ul className="public-questions-selected-coverage-list">
                      {selectedCoverageByStrand.map(({ strand, selectedIndicators: count, selectedSubStrands, selectedContentStandards }) => (
                        <li key={strand.id}>
                          <div>
                            <strong>{strand.code} · {formatStrandTitle(strand.name)}</strong>
                            <small>{count} {count === 1 ? 'indicator' : 'indicators'} · {selectedSubStrands} {selectedSubStrands === 1 ? 'sub-strand' : 'sub-strands'} · {selectedContentStandards} {selectedContentStandards === 1 ? 'content standard' : 'content standards'}</small>
                          </div>
                          <div className="public-questions-selected-coverage-item-actions">
                            <button type="button" onClick={() => requestEditSelection(strand)}>Edit coverage</button>
                            <span className="public-questions-selected-check" aria-hidden="true">
                              <Check size={14} strokeWidth={3} />
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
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
