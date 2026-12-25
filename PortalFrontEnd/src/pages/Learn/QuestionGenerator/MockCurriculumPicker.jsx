import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, ChevronRight, Layers3, LineChart, LoaderCircle, RefreshCw, Shapes, Table2 } from 'lucide-react';
import { getIndicatorVisualTag } from './constants';
import { smartScrollTo } from '../../../utils/scrollUtils';
import { indicatorIdsForStrand, indicatorIdsForSubStrand } from '../questionCoverage';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card, CardContent } from '../../../components/ui/Card';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/Dialog';
import { fadeSlideUp } from '../../../motion/presets';
import { cn } from '../../../lib/utils';

function BulkHierarchyToggle({
  ids,
  label,
  selectedIds,
  onToggle,
  className = '',
  children,
  showCount = true,
}) {
  const inputRef = useRef(null);
  const selectedCount = ids.filter((id) => selectedIds.has(id)).length;
  const checked = ids.length > 0 && selectedCount === ids.length;
  const additionCount = ids.length - selectedCount;

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = selectedCount > 0 && selectedCount < ids.length;
    }
  }, [ids.length, selectedCount]);

  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm text-fg-primary transition-colors hover:bg-surface-raised',
        !checked && selectedIds.size + additionCount > 40 && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        aria-label={label}
        disabled={!checked && selectedIds.size + additionCount > 40}
        onChange={(event) => onToggle(ids, event.target.checked)}
        className="h-5 w-5 shrink-0 rounded accent-[var(--accent-primary)]"
      />
      {children || (
        <span className="space-y-0.5">
          <strong className="block font-semibold">{label}</strong>
          {showCount && (
            <small className="block text-xs text-fg-muted">
              {selectedCount} of {ids.length} indicators selected
            </small>
          )}
        </span>
      )}
    </label>
  );
}

function formatStrandTitle(name) {
  const raw = String(name || '').trim();
  if (!raw) return '';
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
      const standardHasSelection = (standard.indicators || []).some((ind) =>
        selectedIds.has(ind.id)
      );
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
  const standardLabel = `${summary.contentStandards} content standard${
    summary.contentStandards === 1 ? '' : 's'
  }`;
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
  wholeStrands,
  selectedIndicators,
  selectionValidationAttempt = 0,
  showRequiredErrors = false,
  resetSelectionValidation,
  onBulkSelectionConfirmed,
  playSelect,
  onResetSetup = null,
}) {
  const subjectFieldRef = useRef(null);
  const levelFieldRef = useRef(null);
  const strandPickerRef = useRef(null);
  const lastFocusedValidationAttemptRef = useRef(0);
  const [pendingBulkAction, setPendingBulkAction] = useState(null);
  const [draftSelectedIds, setDraftSelectedIds] = useState([]);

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
  const pendingAddedSummary = summarizeHierarchySelection(
    pendingBulkAction?.hierarchy,
    pendingAddedIds
  );
  const pendingRemovedSummary = summarizeHierarchySelection(
    pendingBulkAction?.hierarchy,
    pendingRemovedIds
  );
  const pendingChangeCount = pendingAddedCount + pendingRemovedCount;
  const pendingAfterCount = draftSelectedIds.length;
  const pendingExceedsLimit = pendingAfterCount > 40;
  const pendingStrandIds = pendingBulkAction?.hierarchy
    ? indicatorIdsForStrand(pendingBulkAction.hierarchy)
    : [];
  const pendingStrandSelectedCount = pendingStrandIds.filter((id) =>
    draftSelectionSet.has(id)
  ).length;

  const selectedCoverageByStrand = safeWholeStrands
    .map((strandItem) => {
      let selectedIndicatorsInStrand = 0;
      let selectedContentStandards = 0;
      let selectedSubStrands = 0;
      (strandItem.sub_strands || []).forEach((sub) => {
        let subStrandHasSelection = false;
        (sub.content_standards || []).forEach((std) => {
          const count = (std.indicators || []).filter((item) =>
            safeSelectedIds.includes(item.id)
          ).length;
          if (count > 0) {
            selectedIndicatorsInStrand += count;
            selectedContentStandards += 1;
            subStrandHasSelection = true;
          }
        });
        if (subStrandHasSelection) selectedSubStrands += 1;
      });
      return {
        strand: strandItem,
        selectedIndicators: selectedIndicatorsInStrand,
        selectedContentStandards,
        selectedSubStrands,
      };
    })
    .filter((item) => item.selectedIndicators > 0);
  const selectedStrandCount = selectedCoverageByStrand.length;

  useEffect(() => {
    if (
      !showRequiredErrors ||
      !selectionValidationAttempt ||
      selectionValidationAttempt <= lastFocusedValidationAttemptRef.current
    ) {
      return;
    }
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
  }, [
    selectionValidationAttempt,
    showRequiredErrors,
    subject,
    level,
    safeWholeStrands.length,
    safeSelectedIndicators.length,
  ]);

  const addingWholeStrand =
    pendingAddedCount > 0 &&
    pendingAddedCount === pendingStrandIds.length &&
    pendingStrandSelectedCount === pendingStrandIds.length &&
    pendingRemovedCount === 0;
  const removingWholeStrand =
    pendingRemovedCount > 0 &&
    pendingRemovedCount === pendingStrandIds.length &&
    pendingStrandSelectedCount === 0 &&
    pendingAddedCount === 0;

  const bulkSelectionHeading =
    pendingAddedCount > 0 && pendingRemovedCount > 0
      ? 'Update your indicator selection?'
      : pendingAddedCount > 0
      ? buildHierarchyHeading(
          'add',
          pendingAddedSummary,
          pendingBulkAction?.label || '',
          addingWholeStrand
        )
      : pendingRemovedCount > 0
      ? buildHierarchyHeading(
          'remove',
          pendingRemovedSummary,
          pendingBulkAction?.label || '',
          removingWholeStrand
        )
      : pendingBulkAction?.mode === 'edit'
      ? `Edit coverage in ${pendingBulkAction.label}?`
      : 'No selection changes';

  const pendingBulkButtonLabel =
    pendingBulkAction?.mode === 'edit'
      ? pendingChangeCount === 0
        ? 'Done'
        : 'Save selection'
      : pendingAddedCount > 0 && pendingRemovedCount > 0
      ? 'Apply selection changes'
      : pendingAddedCount > 0
      ? `Add ${pendingAddedCount} indicator${pendingAddedCount === 1 ? '' : 's'}`
      : `Remove ${pendingRemovedCount} indicator${pendingRemovedCount === 1 ? '' : 's'}`;

  const requestBulkSelection = (action) => {
    const next = new Set(safeSelectedIds);
    action.ids.forEach((id) => (action.mode === 'add' ? next.add(id) : next.delete(id)));
    setDraftSelectedIds([...next]);
    setPendingBulkAction(action);
  };

  const requestEditSelection = (strandItem) => {
    setDraftSelectedIds(safeSelectedIds);
    setPendingBulkAction({
      id: String(strandItem.id),
      ids: indicatorIdsForStrand(strandItem),
      kind: 'strand',
      label: `${strandItem.code} · ${strandItem.name}`,
      hierarchy: strandItem,
      mode: 'edit',
    });
  };

  const toggleDraftSelection = (ids, checked) => {
    const next = new Set(draftSelectedIds);
    ids.forEach((id) => (checked ? next.add(id) : next.delete(id)));
    if (next.size > 40) return;
    setDraftSelectedIds([...next]);
  };

  const clearSelection = () => {
    setSelectedIds([]);
    setWholeStrandIds([]);
    playSelect?.();
  };

  const confirmBulkAction = () => {
    if (
      !pendingBulkAction ||
      pendingExceedsLimit ||
      (pendingChangeCount === 0 && pendingBulkAction.mode !== 'edit')
    ) {
      return;
    }
    const { id } = pendingBulkAction;
    const strandHasSelection = pendingStrandIds.some((indId) => draftSelectionSet.has(indId));
    setSelectedIds(draftSelectedIds);
    setWholeStrandIds((current) =>
      strandHasSelection
        ? current.includes(id)
          ? current
          : [...current, id]
        : current.filter((value) => value !== id)
    );
    setPendingBulkAction(null);
    playSelect?.();
    onBulkSelectionConfirmed?.();
  };

  void switchMode;

  return (
    <motion.div variants={fadeSlideUp} initial="initial" animate="animate" className="space-y-6">
      <div className="space-y-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
        >
          Choose what to assess
        </h2>
        <p className="text-sm text-fg-muted">
          Choose your subject, then your class, and select one or more strands.
        </p>
      </div>

      {/* Subject & Class Selectors */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="question-subject"
            className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
          >
            Subject{' '}
            <span className={subject ? 'text-accent' : 'text-danger'} aria-hidden="true">
              *
            </span>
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
            className={cn(
              'flex min-h-11 w-full rounded-[var(--radius-md)] border bg-surface-sunken px-3.5 py-2 text-base text-fg-primary transition-colors focus-visible:border-accent focus-visible:outline-none md:min-h-10 md:text-sm',
              showRequiredErrors && !subject ? 'border-danger' : 'border-border-subtle'
            )}
          >
            <option value="">Choose a subject</option>
            {safeSubjects.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {showRequiredErrors && !subject && (
            <small
              id="question-subject-error"
              className="block text-xs font-medium text-danger"
              role="alert"
            >
              Choose a subject.
            </small>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="question-level"
            className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
          >
            Class level{' '}
            <span className={level ? 'text-accent' : 'text-danger'} aria-hidden="true">
              *
            </span>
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
            className={cn(
              'flex min-h-11 w-full rounded-[var(--radius-md)] border bg-surface-sunken px-3.5 py-2 text-base text-fg-primary transition-colors focus-visible:border-accent focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:min-h-10 md:text-sm',
              showRequiredErrors && !level ? 'border-danger' : 'border-border-subtle'
            )}
          >
            <option value="">Choose a class</option>
            {safeLevels.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {showRequiredErrors && !level && (
            <small
              id="question-level-error"
              className="block text-xs font-medium text-danger"
              role="alert"
            >
              Choose a class level.
            </small>
          )}
        </div>
      </div>

      {(indicator || safeSelectedIds.length > 0) && (
        <span className="sr-only">
          Changing the class or subject clears your indicator choices.
        </span>
      )}

      {catalogError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {catalogError}
          </span>
          <Button variant="outline" size="sm" onClick={() => setCatalogAttempt((v) => v + 1)}>
            Retry
          </Button>
        </div>
      )}

      {level && subject && !tree && !treeError && (
        <p className="flex items-center gap-2 text-sm text-fg-muted" role="status">
          <LoaderCircle className="h-4 w-4 animate-spin text-accent" aria-hidden="true" />
          <span>Loading curriculum…</span>
        </p>
      )}

      {treeError && level && subject && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{treeError}</span>
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTreeError('');
              setTree(null);
              setTreeAttempt((v) => v + 1);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {tree && level && subject && (
        <>
          {safeStrands.length === 0 ? (
            <EmptyState title="No curriculum found" description="Try another class or subject." />
          ) : (
            <div className="space-y-4">
              <div className="relative z-10 flex flex-col items-stretch justify-between gap-3 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-sunken/40 p-4 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.45)] sm:flex-row sm:flex-wrap sm:items-start">
                <div className="min-w-0 space-y-0.5 sm:flex-1">
                  <strong className="block text-sm font-semibold text-fg-primary">
                    Choose one or more strands{' '}
                    <span
                      className={safeWholeStrands.length > 0 ? 'text-accent' : 'text-danger'}
                      aria-hidden="true"
                    >
                      *
                    </span>
                  </strong>
                  <span className="block text-xs text-fg-muted">
                    Tick a strand to include all its indicators, or open a strand to pick specific
                    indicators.
                  </span>
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  {(() => {
                    const allIds = safeStrands.flatMap((s) => indicatorIdsForStrand(s));
                    const allSelected =
                      allIds.length > 0 && allIds.every((id) => safeSelectedIds.includes(id));
                    const exceedsLimit = allIds.length > 40;
                    return (
                      <>
                        {!allSelected && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={exceedsLimit}
                            title={
                              exceedsLimit
                                ? 'More than 40 indicators total — select strands individually.'
                                : 'Select all strands'
                            }
                            onClick={() => {
                              setSelectedIds(allIds);
                              setWholeStrandIds(safeStrands.map((s) => String(s.id)));
                              playSelect?.();
                            }}
                          >
                            Select all
                          </Button>
                        )}
                        {safeSelectedIds.length > 0 && (
                          <Button variant="ghost" size="sm" onClick={clearSelection}>
                            Clear
                          </Button>
                        )}
                        {onResetSetup && (
                          <Button variant="ghost" size="sm" onClick={onResetSetup}>
                            Reset
                          </Button>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              <fieldset
                ref={strandPickerRef}
                tabIndex={-1}
                className={cn(
                  'mock-strand-picker grid grid-cols-1 gap-3 sm:grid-cols-2',
                  showRequiredErrors &&
                    !safeWholeStrands.length &&
                    'rounded-[var(--radius-lg)] ring-1 ring-danger p-2'
                )}
                aria-label="Choose one or more strands"
                aria-invalid={showRequiredErrors && !safeWholeStrands.length}
                aria-describedby={
                  showRequiredErrors && !safeWholeStrands.length
                    ? 'question-strand-error'
                    : undefined
                }
              >
                {safeStrands.map((item) => {
                  const id = String(item.id);
                  const ids = indicatorIdsForStrand(item);
                  const selectedCount = ids.filter((indId) =>
                    safeSelectedIds.includes(indId)
                  ).length;
                  const isPartial = selectedCount > 0 && selectedCount < ids.length;
                  const isSelected = selectedCount > 0;

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'mock-strand-card group min-h-[112px] rounded-[var(--radius-xl)] border p-4 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_14px_32px_-22px_rgba(15,23,42,0.75)]',
                        isSelected
                          ? 'border-accent bg-accent-soft/60 ring-1 ring-accent/20'
                          : 'border-border-subtle bg-surface'
                      )}
                    >
                      <label className="mock-strand-toggle cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ids.length > 0 && selectedCount === ids.length}
                          aria-checked={
                            isPartial ? 'mixed' : selectedCount === ids.length && ids.length > 0
                          }
                          ref={(element) => {
                            if (element) element.indeterminate = isPartial;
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
                          className="mock-strand-checkbox h-5 w-5 shrink-0 rounded accent-[var(--accent-primary)]"
                        />
                        <span className="min-w-0 space-y-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="default" className="font-mono text-[11px]">
                              {item.code}
                            </Badge>
                            <strong className="text-sm font-semibold text-fg-primary">
                              {formatStrandTitle(item.name)}
                            </strong>
                          </span>
                          <small className="block text-xs text-fg-muted">
                            {selectedCount}/{ids.length} selected
                          </small>
                        </span>
                      </label>

                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Choose indicators in ${item.code} ${formatStrandTitle(
                          item.name
                        )}`}
                        title="Choose indicators"
                        onClick={() => requestEditSelection(item)}
                        className="min-h-11 w-full shrink-0 border-border-subtle bg-surface-raised/60 sm:w-auto"
                      >
                        <span>Choose {ids.length}</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  );
                })}
              </fieldset>

              {showRequiredErrors && !safeWholeStrands.length && (
                <small
                  id="question-strand-error"
                  className="block text-xs font-medium text-danger"
                  role="alert"
                >
                  Choose at least one strand to continue.
                </small>
              )}

              {selectedCoverageByStrand.length > 0 && (
                <Card aria-live="polite">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm font-semibold text-fg-primary">
                          {safeSelectedIndicators.length}{' '}
                          {safeSelectedIndicators.length === 1 ? 'indicator' : 'indicators'}{' '}
                          selected
                        </strong>
                        <p className="text-xs text-fg-muted">
                          Across {selectedStrandCount}{' '}
                          {selectedStrandCount === 1 ? 'strand' : 'strands'}.
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={clearSelection}>
                        Clear selection
                      </Button>
                    </div>

                    {safeSelectedIndicators.length > 40 && (
                      <div
                        role="status"
                        className="flex items-center gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          Remove {safeSelectedIndicators.length - 40}{' '}
                          {safeSelectedIndicators.length - 40 === 1 ? 'indicator' : 'indicators'}{' '}
                          to reach the 40-indicator limit.
                        </span>
                      </div>
                    )}

                    <ul className="divide-y divide-border-subtle">
                      {selectedCoverageByStrand.map(
                        ({
                          strand: strandItem,
                          selectedIndicators: count,
                          selectedSubStrands,
                          selectedContentStandards,
                        }) => (
                          <li
                            key={strandItem.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                          >
                            <div className="min-w-0">
                              <strong className="block text-xs font-semibold text-fg-primary">
                                {strandItem.code} · {formatStrandTitle(strandItem.name)}
                              </strong>
                              <small className="block text-xs text-fg-muted">
                                {count} {count === 1 ? 'indicator' : 'indicators'} ·{' '}
                                {selectedSubStrands}{' '}
                                {selectedSubStrands === 1 ? 'sub-strand' : 'sub-strands'} ·{' '}
                                {selectedContentStandards}{' '}
                                {selectedContentStandards === 1
                                  ? 'content standard'
                                  : 'content standards'}
                              </small>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => requestEditSelection(strandItem)}
                              >
                                Edit coverage
                              </Button>
                              <span
                                className="flex h-6 w-6 items-center justify-center rounded-full bg-success-soft text-success"
                                aria-hidden="true"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                              </span>
                            </div>
                          </li>
                        )
                      )}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      )}

      <Dialog
        open={Boolean(pendingBulkAction)}
        onOpenChange={(open) => {
          if (!open) setPendingBulkAction(null);
        }}
      >
        <DialogContent className="bulk-selection-dialog flex max-h-[88dvh] max-w-2xl flex-col overflow-hidden border-white/10 bg-surface-raised p-0 shadow-[0_24px_80px_-28px_rgba(0,0,0,0.85)]">
          {pendingBulkAction && (
            <>
              <DialogHeader className="border-b border-border-subtle bg-gradient-to-r from-accent-soft/70 to-transparent px-5 py-5 pr-14 sm:px-7">
                <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-accent">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft text-accent">
                    <Layers3 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  {pendingBulkAction.mode === 'edit' ? 'Edit coverage' : 'Review bulk selection'}
                </div>
                <DialogTitle className="text-xl">{bulkSelectionHeading}</DialogTitle>
                <DialogDescription className="text-sm">{pendingBulkAction.label}</DialogDescription>
              </DialogHeader>

              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm sm:px-7">
                <p className="text-xs text-fg-muted">
                  {pendingAddedCount > 0 && describeHierarchySelection(pendingAddedSummary)}
                  {pendingAddedCount > 0 && pendingRemovedCount > 0 && ' '}
                  {pendingRemovedCount > 0 && describeHierarchySelection(pendingRemovedSummary)}
                  {pendingChangeCount === 0 &&
                    (pendingBulkAction.mode === 'edit'
                      ? 'Your current coverage is selected. Make any changes, then save.'
                      : 'Use the checkboxes below to change the selected coverage.')}
                </p>

                {pendingBulkAction.kind === 'strand' && pendingBulkAction.hierarchy && (
                  <div className="space-y-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/50 p-3.5">
                    <BulkHierarchyToggle
                      ids={pendingStrandIds}
                      label={`Select all indicators in ${pendingBulkAction.label}`}
                      selectedIds={draftSelectionSet}
                      onToggle={toggleDraftSelection}
                    >
                      <span>
                        <strong className="block font-semibold">Entire strand</strong>
                        <small className="block text-xs text-fg-muted">
                          {pendingStrandSelectedCount} of {pendingStrandIds.length} indicators
                          selected
                        </small>
                      </span>
                    </BulkHierarchyToggle>

                    <ul className="space-y-3 border-t border-border-subtle pt-3">
                      {(pendingBulkAction.hierarchy.sub_strands || []).map((sub) => (
                        <li key={sub.id} className="space-y-2 pl-2">
                          <BulkHierarchyToggle
                            ids={indicatorIdsForSubStrand(sub)}
                            label={`Select all indicators in sub-strand ${sub.code} ${sub.name}`}
                            selectedIds={draftSelectionSet}
                            onToggle={toggleDraftSelection}
                          >
                            <span>
                              <strong className="block text-xs font-semibold">
                                {sub.code} · {sub.name}
                              </strong>
                              <small className="block text-xs text-fg-muted">
                                {
                                  indicatorIdsForSubStrand(sub).filter((id) =>
                                    draftSelectionSet.has(id)
                                  ).length
                                }{' '}
                                of {indicatorIdsForSubStrand(sub).length} indicators selected
                              </small>
                            </span>
                          </BulkHierarchyToggle>

                          <ul className="space-y-2 pl-5">
                            {(sub.content_standards || []).map((std) => (
                              <li key={std.id} className="space-y-1.5">
                                <BulkHierarchyToggle
                                  ids={(std.indicators || []).map((item) => item.id)}
                                  label={`Select content standard ${std.code} ${std.description}`}
                                  selectedIds={draftSelectionSet}
                                  onToggle={toggleDraftSelection}
                                >
                                  <span>
                                    <strong className="block text-xs font-semibold text-accent">
                                      {std.code}
                                    </strong>
                                    <small className="block text-xs text-fg-secondary">
                                      {std.description}
                                    </small>
                                  </span>
                                </BulkHierarchyToggle>

                                <ul
                                  className="space-y-1 pl-6"
                                  aria-label={`Indicators for content standard ${std.code}`}
                                >
                                  {(std.indicators || []).map((ind) => {
                                    const visualTag = getIndicatorVisualTag(ind);
                                    const VisualIcon = visualTag?.kind === 'table'
                                      ? Table2
                                      : visualTag?.kind === 'chart'
                                      ? LineChart
                                      : Shapes;
                                    return (
                                      <li key={ind.id} className="flex flex-wrap items-start gap-2 text-xs">
                                        <BulkHierarchyToggle
                                          ids={[ind.id]}
                                          label={`Select indicator ${ind.code} ${ind.description}`}
                                          selectedIds={draftSelectionSet}
                                          onToggle={toggleDraftSelection}
                                          showCount={false}
                                        >
                                          <strong className="font-mono text-fg-primary">
                                            {ind.code}
                                          </strong>
                                        </BulkHierarchyToggle>
                                        {visualTag && (
                                          <span
                                            title={visualTag.title}
                                            className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-sunken px-2 py-0.5 text-[10px] font-medium text-fg-muted"
                                          >
                                            <VisualIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            <span>{visualTag.label}</span>
                                          </span>
                                        )}
                                        <span className="text-fg-muted">{ind.description}</span>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <dl className="sticky bottom-0 flex items-center gap-6 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-raised px-4 py-3 text-xs shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.7)]">
                  <div className="flex items-center gap-2">
                    <dt className="text-fg-muted">Current selection:</dt>
                    <dd className="font-mono font-bold text-fg-primary">
                      {safeSelectedIds.length}
                    </dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="text-fg-muted">After this change:</dt>
                    <dd className="font-mono font-bold text-accent">{pendingAfterCount}</dd>
                  </div>
                </dl>

                {pendingExceedsLimit && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      This selection exceeds the 40-indicator limit. Uncheck sub-strands, content
                      standards, or indicators to continue.
                    </span>
                  </div>
                )}
              </div>

              <DialogFooter className="border-t border-border-subtle bg-surface px-5 py-4 [&>button]:w-full sm:px-7 sm:[&>button]:w-auto">
                <Button variant="outline" onClick={() => setPendingBulkAction(null)}>
                  Cancel
                </Button>
                <Button
                  variant={
                    pendingAddedCount > 0 || pendingBulkAction.mode === 'edit'
                      ? 'primary'
                      : 'danger'
                  }
                  aria-label={pendingBulkButtonLabel}
                  onClick={confirmBulkAction}
                  disabled={
                    pendingExceedsLimit ||
                    (pendingChangeCount === 0 && pendingBulkAction.mode !== 'edit')
                  }
                >
                  {pendingBulkButtonLabel}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
