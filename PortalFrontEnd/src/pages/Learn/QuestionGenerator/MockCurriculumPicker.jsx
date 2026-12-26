import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, ChevronRight, Layers3, LineChart, LoaderCircle, Minus, RefreshCw, Shapes, Table2 } from 'lucide-react';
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
  const isIndeterminate = selectedCount > 0 && selectedCount < ids.length;
  const additionCount = ids.length - selectedCount;
  const isDisabled = !checked && selectedIds.size + additionCount > 40;

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = isIndeterminate;
    }
  }, [isIndeterminate]);

  return (
    <label
      className={cn(
        'mock-hierarchy-toggle min-h-11 cursor-pointer rounded-[var(--radius-md)] px-3 py-2 text-sm text-fg-primary transition-colors hover:bg-surface-raised',
        isDisabled && 'cursor-not-allowed opacity-50',
        className
      )}
    >
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        aria-label={label}
        disabled={isDisabled}
        onChange={(event) => onToggle(ids, event.target.checked)}
        className="sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          'mock-strand-checkbox-box',
          checked && 'is-checked',
          isIndeterminate && 'is-indeterminate'
        )}
      >
        {isIndeterminate ? (
          <Minus className="h-3.5 w-3.5" strokeWidth={3} />
        ) : checked ? (
          <Check className="h-3.5 w-3.5" strokeWidth={3} />
        ) : null}
      </span>
      {children || (
        <span className="min-w-0 space-y-0.5">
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
  const pendingChangeCount = pendingAddedCount + pendingRemovedCount;
  const pendingAfterCount = draftSelectedIds.length;
  const pendingExceedsLimit = pendingAfterCount > 40;
  const pendingSubStrands = pendingBulkAction?.hierarchy?.sub_strands || [];
  const pendingSubStrandCount = pendingSubStrands.length;
  const pendingStandardCount = pendingSubStrands.reduce(
    (sum, sub) => sum + (sub.content_standards || []).length,
    0
  );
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
                next.delete('selected_ids');
                next.delete('strands');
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
                next.delete('selected_ids');
                next.delete('strands');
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
              <div className="relative z-10 flex flex-col items-stretch justify-between gap-3 rounded-[var(--radius-xl)] border border-border-subtle bg-surface-sunken/40 px-4 py-3 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.45)] sm:flex-row sm:flex-wrap sm:items-center">
                <div className="min-w-0 space-y-0.5 sm:flex-1">
                  <strong className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg-primary">
                    <span>
                      Choose one or more strands{' '}
                      <span
                        className={safeWholeStrands.length > 0 ? 'text-accent' : 'text-danger'}
                        aria-hidden="true"
                      >
                        *
                      </span>
                    </span>
                    {safeSelectedIds.length > 0 && (
                      <Badge variant="accent" className="text-[11px] font-semibold">
                        {selectedStrandCount} {selectedStrandCount === 1 ? 'strand' : 'strands'} ·{' '}
                        {safeSelectedIndicators.length}{' '}
                        {safeSelectedIndicators.length === 1 ? 'indicator' : 'indicators'}
                      </Badge>
                    )}
                  </strong>
                  <span className="block text-xs text-fg-muted">
                    Tick a strand to include all its indicators, or click Choose to pick specific ones.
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
                  const isAllSelected = ids.length > 0 && selectedCount === ids.length;
                  const isPartial = selectedCount > 0 && selectedCount < ids.length;
                  const isSelected = selectedCount > 0;
                  const pct = ids.length ? Math.round((selectedCount / ids.length) * 100) : 0;

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'mock-strand-card group rounded-[var(--radius-xl)] border px-4 py-3.5 shadow-[0_8px_24px_-20px_rgba(15,23,42,0.7)] transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[0_12px_28px_-20px_rgba(15,23,42,0.75)]',
                        isSelected
                          ? 'border-accent/60 bg-accent-soft/50 ring-1 ring-accent/20'
                          : 'border-border-subtle bg-surface'
                      )}
                    >
                      <label className="mock-strand-toggle cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isAllSelected}
                          aria-checked={
                            isPartial ? 'mixed' : isAllSelected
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
                          className="mock-strand-checkbox sr-only"
                        />
                        <span
                          aria-hidden="true"
                          className={cn(
                            'mock-strand-checkbox-box',
                            isAllSelected && 'is-checked',
                            isPartial && 'is-indeterminate'
                          )}
                        >
                          {isPartial ? (
                            <Minus className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : isAllSelected ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={3} />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1 space-y-1.5">
                          <span className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant={isSelected ? 'accent' : 'default'}
                              className="font-mono text-[11px] font-semibold"
                            >
                              {item.code}
                            </Badge>
                            <strong className="text-sm font-semibold leading-snug text-fg-primary">
                              {formatStrandTitle(item.name)}
                            </strong>
                          </span>
                          <span className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-surface-sunken"
                            >
                              <span
                                className="block h-full rounded-full bg-accent transition-[width] duration-200"
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                            <small
                              className={cn(
                                'text-xs font-medium',
                                isSelected ? 'text-accent' : 'text-fg-muted'
                              )}
                            >
                              {isAllSelected
                                ? `All ${ids.length} selected`
                                : isPartial
                                  ? `${selectedCount} of ${ids.length} selected`
                                  : `${ids.length} ${ids.length === 1 ? 'indicator' : 'indicators'}`}
                            </small>
                          </span>
                        </span>
                      </label>

                      <Button
                        variant={isSelected ? 'outline' : 'secondary'}
                        size="sm"
                        aria-label={`${isSelected ? 'Edit' : 'Choose'} indicators in ${item.code} ${formatStrandTitle(
                          item.name
                        )}`}
                        title={isSelected ? 'Edit selected indicators' : 'Choose specific indicators'}
                        onClick={() => requestEditSelection(item)}
                        className="group/pick min-h-10 w-full shrink-0 gap-1 sm:min-h-9 sm:w-auto"
                      >
                        <span>{isSelected ? `Edit ${selectedCount}/${ids.length}` : `Choose ${ids.length}`}</span>
                        <ChevronRight
                          className="h-3.5 w-3.5 transition-transform duration-150 group-hover/pick:translate-x-0.5"
                          aria-hidden="true"
                        />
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
        <DialogContent className="bulk-selection-dialog flex max-h-[90dvh] max-w-3xl flex-col gap-0 overflow-hidden border border-border-subtle bg-surface-raised p-0 shadow-overlay">
          {pendingBulkAction && (
            <>
              <DialogHeader className="shrink-0 border-b border-border-subtle bg-gradient-to-r from-accent-soft/50 to-transparent px-4 py-3 pr-14 sm:px-5 sm:py-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/20 bg-accent-soft text-accent">
                    <Layers3 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <DialogTitle className="truncate">{pendingBulkAction.label}</DialogTitle>
                    <DialogDescription className="text-xs text-fg-muted">
                      {pendingSubStrandCount}{' '}
                      {pendingSubStrandCount === 1 ? 'sub-strand' : 'sub-strands'} ·{' '}
                      {pendingStandardCount}{' '}
                      {pendingStandardCount === 1 ? 'content standard' : 'content standards'} ·{' '}
                      {pendingStrandSelectedCount} of {pendingStrandIds.length} indicators selected
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              {pendingBulkAction.kind === 'strand' && pendingBulkAction.hierarchy && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-sunken/50 px-4 py-2 sm:px-5">
                  <BulkHierarchyToggle
                    ids={pendingStrandIds}
                    label={`Select entire strand ${pendingBulkAction.label}`}
                    selectedIds={draftSelectionSet}
                    onToggle={toggleDraftSelection}
                    showCount={false}
                    className="min-h-9 px-1.5 py-1 hover:bg-surface/60"
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <strong className="font-semibold text-fg-primary">Select entire strand</strong>
                      <span className="font-mono text-[11px] text-fg-muted">
                        ({pendingStrandSelectedCount}/{pendingStrandIds.length})
                      </span>
                    </span>
                  </BulkHierarchyToggle>

                  {pendingChangeCount > 0 ? (
                    <div className="flex items-center gap-1.5">
                      {pendingAddedCount > 0 && (
                        <Badge variant="accent" className="font-mono text-[11px] font-semibold">
                          +{pendingAddedCount} adding
                        </Badge>
                      )}
                      {pendingRemovedCount > 0 && (
                        <Badge variant="danger" className="font-mono text-[11px] font-semibold">
                          -{pendingRemovedCount} removing
                        </Badge>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-fg-muted">
                      Select sub-strands, standards, or indicators below
                    </span>
                  )}
                </div>
              )}

              <div className="bulk-selection-body flex-1 space-y-3 overflow-y-auto px-4 py-3.5 text-sm sm:px-5 sm:py-4">
                {pendingBulkAction.kind === 'strand' && pendingBulkAction.hierarchy && (
                  <ul className="space-y-3" aria-label={`Curriculum hierarchy for ${pendingBulkAction.label}`}>
                    {pendingSubStrands.map((sub) => {
                      const subIds = indicatorIdsForSubStrand(sub);
                      const subSelected = subIds.filter((id) => draftSelectionSet.has(id)).length;
                      return (
                        <li
                          key={sub.id}
                          className="overflow-hidden rounded-[var(--radius-lg)] border border-border-subtle bg-surface/70"
                        >
                          <div className="border-b border-border-subtle bg-surface-sunken/40 px-2.5 py-1.5">
                            <BulkHierarchyToggle
                              ids={subIds}
                              label={`Select all indicators in sub-strand ${sub.code} ${sub.name}`}
                              selectedIds={draftSelectionSet}
                              onToggle={toggleDraftSelection}
                              showCount={false}
                              className="min-h-10 w-full px-2 py-1.5"
                            >
                              <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                <span className="min-w-0 space-y-0.5">
                                  <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-fg-muted">
                                    Sub-strand
                                  </span>
                                  <strong className="block text-[13px] font-semibold leading-snug text-fg-primary">
                                    {sub.code} · {sub.name}
                                  </strong>
                                </span>
                                <span
                                  className={cn(
                                    'shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold',
                                    subSelected > 0
                                      ? 'bg-accent-soft text-accent'
                                      : 'bg-surface-sunken text-fg-muted'
                                  )}
                                >
                                  {subSelected}/{subIds.length}
                                </span>
                              </span>
                            </BulkHierarchyToggle>
                          </div>

                          <ul className="divide-y divide-border-subtle/60 px-2.5 py-1.5">
                            {(sub.content_standards || []).map((std) => {
                              const stdIds = (std.indicators || []).map((item) => item.id);
                              const stdSelected = stdIds.filter((id) =>
                                draftSelectionSet.has(id)
                              ).length;
                              return (
                                <li key={std.id} className="py-2 first:pt-1 last:pb-1">
                                  <BulkHierarchyToggle
                                    ids={stdIds}
                                    label={`Select content standard ${std.code} ${std.description}`}
                                    selectedIds={draftSelectionSet}
                                    onToggle={toggleDraftSelection}
                                    showCount={false}
                                    className="min-h-9 w-full items-start px-2 py-1.5"
                                  >
                                    <span className="min-w-0 flex-1 space-y-0.5">
                                      <span className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="flex items-center gap-2">
                                          <strong className="font-mono text-xs font-bold text-accent">
                                            {std.code}
                                          </strong>
                                          <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-fg-muted">
                                            Content standard
                                          </span>
                                        </span>
                                        <span className="font-mono text-[11px] font-medium text-fg-muted">
                                          {stdSelected}/{stdIds.length}
                                        </span>
                                      </span>
                                      <span className="block text-xs leading-snug text-fg-primary">
                                        {std.description}
                                      </span>
                                    </span>
                                  </BulkHierarchyToggle>

                                  <ul
                                    className="ml-4 mt-1 space-y-1 border-l-2 border-border-subtle/70 pl-2.5"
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
                                        <li key={ind.id}>
                                          <BulkHierarchyToggle
                                            ids={[ind.id]}
                                            label={`Select indicator ${ind.code} ${ind.description}`}
                                            selectedIds={draftSelectionSet}
                                            onToggle={toggleDraftSelection}
                                            showCount={false}
                                            className="min-h-9 w-full items-start rounded-[var(--radius-md)] px-2.5 py-1.5"
                                          >
                                            <span className="min-w-0 flex-1 space-y-0.5">
                                              <span className="flex flex-wrap items-center gap-2">
                                                <strong className="font-mono text-xs font-semibold text-fg-primary">
                                                  {ind.code}
                                                </strong>
                                                {visualTag && (
                                                  <span
                                                    title={visualTag.title}
                                                    className="inline-flex items-center gap-1 rounded-full border border-border-subtle bg-surface-sunken px-2 py-0.5 text-[10px] font-medium text-fg-muted"
                                                  >
                                                    <VisualIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                                    <span>{visualTag.label}</span>
                                                  </span>
                                                )}
                                              </span>
                                              <span className="block text-[13px] leading-snug text-fg-secondary">
                                                {ind.description}
                                              </span>
                                            </span>
                                          </BulkHierarchyToggle>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                </li>
                              );
                            })}
                          </ul>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <DialogFooter className="flex shrink-0 flex-col gap-3 border-t border-border-subtle bg-surface px-4 py-3 pt-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="text-fg-muted">
                    Selected:{' '}
                    {pendingChangeCount > 0 ? (
                      <>
                        <strong className="font-mono font-bold text-fg-primary">
                          {safeSelectedIds.length}
                        </strong>
                        <span className="mx-1 text-fg-muted">→</span>
                        <strong
                          className={cn(
                            'font-mono font-bold',
                            pendingExceedsLimit ? 'text-warning' : 'text-accent'
                          )}
                        >
                          {pendingAfterCount}
                        </strong>
                      </>
                    ) : (
                      <strong className="font-mono font-bold text-fg-primary">
                        {pendingAfterCount}
                      </strong>
                    )}
                    <span className="text-fg-muted"> / 40</span>
                  </span>

                  {pendingExceedsLimit && (
                    <span
                      role="alert"
                      className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning-soft px-2.5 py-0.5 text-[11px] font-medium text-warning"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Remove {pendingAfterCount - 40} to stay within 40</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 sm:shrink-0">
                  <Button
                    variant="outline"
                    className="flex-1 sm:flex-none"
                    onClick={() => setPendingBulkAction(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant={
                      pendingAddedCount > 0 || pendingBulkAction.mode === 'edit'
                        ? 'primary'
                        : 'danger'
                    }
                    className="flex-1 sm:flex-none"
                    aria-label={pendingBulkButtonLabel}
                    onClick={confirmBulkAction}
                    disabled={
                      pendingExceedsLimit ||
                      (pendingChangeCount === 0 && pendingBulkAction.mode !== 'edit')
                    }
                  >
                    {pendingBulkButtonLabel}
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
