import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ClipboardList } from 'lucide-react';
import CurriculumCodeTooltip from '../CurriculumCodeTooltip';
import {
  BLOOM_HELP,
  BLOOM_LABELS,
  DIFFICULTY_HELP,
  DIFFICULTY_LABELS,
  READING_LEVEL_LABELS,
  RESPONSE_TYPE_OPTIONS,
  computeExpectedDiagramRange,
  defaultReadingLevelForClass,
  formatBloomSummary,
  getGhanaianDialectLabel,
  isReadingLevelEligible,
  normalizeBloomLevels,
} from './constants';
import { SUBJECTIVE_PART_LAYOUT_LABELS } from './subjectiveQuestionUtils';
import { Button } from '../../../components/ui/Button';
import { Card, CardContent } from '../../../components/ui/Card';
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

export default function PreGenerationReviewStep({
  headingRef,
  target,
  mode,
  subject,
  level,
  selectedIndicators,
  selectedCoverage = [],
  quantity,
  questionFormat = 'multiple_choice',
  setQuestionFormat,
  subjectiveAllowed,
  partLayout = 'nested',
  subquestionPattern = 'auto',
  resolvedSubquestionCount = null,
  estimatedDurationMinutes = null,
  bloom,
  setBloom,
  difficulty,
  setDifficulty,
  visualMode = 'auto',
  readingLevel = '',
  languageDialect = '',
  indicatorFocus = '',
  indicatorFocusById = {},
  quantityValid,
  subquestionPatternValid,
  generationOptionsValid,
  moveTo,
  editOption,
  playSelect,
}) {
  const [editor, setEditor] = useState(null);
  const [draftFormat, setDraftFormat] = useState(questionFormat);
  const [draftBloom, setDraftBloom] = useState(() => normalizeBloomLevels(bloom));
  const [draftDifficulty, setDraftDifficulty] = useState(difficulty);

  function openEditor(field) {
    setDraftFormat(questionFormat);
    setDraftBloom(normalizeBloomLevels(bloom));
    setDraftDifficulty(difficulty);
    setEditor(field);
  }

  function saveEditor() {
    if (editor === 'format' && draftFormat !== questionFormat) setQuestionFormat(draftFormat);
    if (editor === 'bloom') setBloom(draftBloom);
    if (editor === 'difficulty') setDifficulty(draftDifficulty);
    playSelect?.();
    setEditor(null);
  }

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="space-y-6"
    >
      <div className="space-y-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
          {questionFormat === 'subjective' ? 'STEP 3 OF 4' : 'STEP 3 OF 3'}
        </p>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
        >
          {questionFormat === 'subjective' ? 'Review your assessment plan' : 'Review before generating'}
        </h2>
        <p className="text-sm text-fg-muted">
          Check that these settings are right for your class. Nothing is generated until you confirm.
        </p>
      </div>

      {target && (
        <section aria-labelledby="review-topic-heading" className="space-y-2">
          <h3
            id="review-topic-heading"
            className="text-xs font-bold uppercase tracking-wider text-fg-muted"
          >
            {mode === 'upload' ? 'Uploaded materials & class' : mode === 'mock' ? 'Topics and class' : 'Topic and class'}
          </h3>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                  <ClipboardList className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <strong className="block text-sm font-semibold text-fg-primary">
                    {[target.subject || subject, target.level || level].filter(Boolean).join(' · ')}
                  </strong>
                  {getGhanaianDialectLabel(languageDialect) && (
                    <span className="block text-xs font-medium text-accent">
                      Dialect: {getGhanaianDialectLabel(languageDialect)}
                    </span>
                  )}
                  {mode === 'upload' ? (
                    <span className="block text-xs text-fg-secondary">
                      <CurriculumCodeTooltip code={target.code} /> ·{' '}
                      {target.description}
                    </span>
                  ) : mode !== 'mock' && (
                    <span className="block text-xs text-fg-secondary">
                      <CurriculumCodeTooltip code={target.code} /> ·{' '}
                      {target.description}
                    </span>
                  )}
                  {mode === 'mock' && (
                    <span className="block text-xs text-fg-secondary">
                      {selectedIndicators.length} selected indicator
                      {selectedIndicators.length === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                aria-label="Change curriculum selection"
                onClick={() => moveTo(1)}
              >
                Edit
              </Button>
            </CardContent>
          </Card>
        </section>
      )}

      {mode === 'mock' && (
        <div className="space-y-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/70 p-4 text-sm">
          <ul className="space-y-1.5">
            {selectedCoverage.map((group) => (
              <li key={group.strand} className="flex flex-wrap gap-x-2 text-xs text-fg-secondary">
                <strong className="font-semibold text-fg-primary">{group.strand}:</strong>
                <span>
                  {group.subStrands.map((sub) => `${sub.name} (${sub.count})`).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
          <details className="text-xs text-fg-secondary">
            <summary className="cursor-pointer font-semibold text-accent hover:underline">
              Review selected indicators ({selectedIndicators.length})
            </summary>
            <ul className="mt-2 space-y-1 pl-4 list-disc">
              {selectedIndicators.map((item) => {
                const perItemFocus = String(indicatorFocusById?.[String(item.id)] || '').trim();
                return (
                  <li key={item.id}>
                    <strong className="font-mono text-fg-primary">{item.code}</strong>{' '}
                    {item.description}
                    {perItemFocus && (
                      <span className="mt-0.5 block text-[11px] font-medium text-accent">
                        Focus: {perItemFocus}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
          <p className="text-xs text-fg-muted">
            {questionFormat === 'subjective'
              ? 'Questions may address more than one selected indicator so your chosen main-question count stays independent of the number of topics.'
              : 'The generator aims to cover every selected indicator. Check the coverage summary after generation.'}
          </p>
        </div>
      )}

      <section aria-labelledby="review-settings-heading" className="space-y-2">
        <h3
          id="review-settings-heading"
          className="text-xs font-bold uppercase tracking-wider text-fg-muted"
        >
          Question settings
        </h3>
        <Card>
          <dl className="divide-y divide-border-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-sm font-medium text-fg-muted">
                {questionFormat === 'subjective' ? 'Main questions' : 'Questions'}
              </dt>
              <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                <span>{questionFormat === 'subjective' ? `1–${quantity}` : quantity}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={
                    questionFormat === 'subjective'
                      ? 'Change assessment size'
                      : 'Change number of questions'
                  }
                  onClick={() =>
                    editOption(
                      questionFormat === 'subjective'
                        ? 'subjective-assessment-shape'
                        : 'question-count'
                    )
                  }
                >
                  Change
                </Button>
              </dd>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-sm font-medium text-fg-muted">Response type</dt>
              <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                <span>
                  {questionFormat === 'subjective' ? 'Written response' : 'Multiple choice'}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Change response type"
                  onClick={() => openEditor('format')}
                >
                  Change
                </Button>
              </dd>
            </div>

            {questionFormat === 'subjective' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Suggested duration</dt>
                  <dd className="text-sm font-semibold text-fg-primary">
                    About {estimatedDurationMinutes} minutes
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Answerable parts</dt>
                  <dd className="text-sm font-semibold text-fg-primary">
                    {resolvedSubquestionCount
                      ? `${quantity} main questions × ${resolvedSubquestionCount} parts = ${
                          quantity * resolvedSubquestionCount
                        } parts`
                      : 'Generator varies the parts'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Question layout</dt>
                  <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                    <span>{SUBJECTIVE_PART_LAYOUT_LABELS[partLayout]}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Change question layout"
                      onClick={() => editOption('subjective-part-layout')}
                    >
                      Change
                    </Button>
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Parts per question</dt>
                  <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                    <span>
                      {subquestionPattern !== 'auto' && resolvedSubquestionCount
                        ? `${resolvedSubquestionCount} per main question`
                        : 'Generator chooses'}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Change question part count"
                      onClick={() => editOption('subjective-subquestion-pattern')}
                    >
                      Change
                    </Button>
                  </dd>
                </div>
              </>
            )}

            {mode !== 'upload' && (() => {
              const trimmedOverall = String(indicatorFocus || '').trim();
              const customEntries = (selectedIndicators || []).filter(
                (item) => String(indicatorFocusById?.[String(item.id)] || '').trim().length > 0
              );
              if (!trimmedOverall && customEntries.length === 0) return null;
              const summaryParts = [];
              if (trimmedOverall) summaryParts.push(trimmedOverall);
              if (customEntries.length > 0) {
                summaryParts.push(
                  `${customEntries.length} indicator-specific focus note${customEntries.length === 1 ? '' : 's'}`
                );
              }
              return (
                <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Specific focus</dt>
                  <dd className="flex max-w-md items-start gap-3 text-right text-sm font-semibold text-fg-primary">
                    <span className="break-words">{summaryParts.join(' · ')}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Change specific indicator focus"
                      onClick={() => editOption('question-indicator-focus')}
                    >
                      Change
                    </Button>
                  </dd>
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-sm font-medium text-fg-muted">Thinking skill</dt>
              <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                <span>{formatBloomSummary(bloom)}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Change thinking skill"
                  onClick={() => openEditor('bloom')}
                >
                  Change
                </Button>
              </dd>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <dt className="text-sm font-medium text-fg-muted">Difficulty</dt>
              <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                <span>{DIFFICULTY_LABELS[difficulty]}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Change difficulty"
                  onClick={() => openEditor('difficulty')}
                >
                  Change
                </Button>
              </dd>
            </div>
            {isReadingLevelEligible(level || target?.level) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <dt className="text-sm font-medium text-fg-muted">Wording &amp; vocabulary</dt>
                <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                  <span>
                    {READING_LEVEL_LABELS[readingLevel || defaultReadingLevelForClass(level || target?.level)] || 'Simple'}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Change wording and vocabulary"
                    onClick={() => moveTo(2)}
                  >
                    Change
                  </Button>
                </dd>
              </div>
            )}
            {questionFormat === 'multiple_choice' && (() => {
              const expected = computeExpectedDiagramRange({
                selectedIndicators,
                quantity: Number(quantity) || 0,
                visualMode,
              });
              const baseLabel = visualMode === 'more' ? 'More diagrams' : visualMode === 'none' ? 'Text only' : 'Auto';
              let detailSuffix = '';
              if (expected.audited) {
                if (visualMode === 'none' || expected.diagramIndicatorsCount === 0) {
                  detailSuffix = ' (0 diagrams)';
                } else if (expected.minDiagrams === expected.targetDiagrams) {
                  detailSuffix = ` (~${expected.minDiagrams} diagram${expected.minDiagrams === 1 ? '' : 's'})`;
                } else {
                  detailSuffix = ` (${expected.minDiagrams}–${expected.targetDiagrams} diagrams)`;
                }
              }
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <dt className="text-sm font-medium text-fg-muted">Diagrams &amp; visuals</dt>
                  <dd className="flex items-center gap-3 text-sm font-semibold text-fg-primary">
                    <span>{`${baseLabel}${detailSuffix}`}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Change diagrams and visuals"
                      onClick={() => moveTo(2)}
                    >
                      Change
                    </Button>
                  </dd>
                </div>
              );
            })()}
          </dl>
        </Card>
      </section>

      {!generationOptionsValid && (
        <div
          id="review-options-error"
          role="alert"
          className="space-y-2 rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft p-4 text-sm text-danger"
        >
          {!quantityValid && (
            <p>
              Choose between 1 and 40 questions, including at least one for each of the{' '}
              {selectedIndicators.length} selected indicators.{' '}
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() => editOption('question-count')}
              >
                Change question count
              </button>
            </p>
          )}
          {questionFormat === 'subjective' && !subquestionPatternValid && (
            <p>
              Choose a valid number of answerable parts.{' '}
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() => editOption('subjective-subquestion-pattern')}
              >
                Change parts per question
              </button>
            </p>
          )}
          {normalizeBloomLevels(bloom).length === 0 && (
            <p>
              Select at least one thinking skill.{' '}
              <button
                type="button"
                className="font-semibold underline underline-offset-4"
                onClick={() => openEditor('bloom')}
              >
                Change thinking skills
              </button>
            </p>
          )}
        </div>
      )}

      {Math.max(
        Number(quantity),
        questionFormat === 'subjective' ? 0 : selectedIndicators.length
      ) >= 20 && (
        <p className="text-xs text-fg-muted" role="note">
          Larger requests use more AI generation capacity. An exact cost estimate is not available
          here.
        </p>
      )}

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[var(--accent-primary-border)] bg-accent-soft p-4 text-xs leading-relaxed text-fg-secondary"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          <strong className="font-semibold text-fg-primary">After generation:</strong>{' '}
          {questionFormat === 'subjective'
            ? 'Review the model answers and marking guidance before giving the paper to learners.'
            : 'Review AI-generated questions and answers before using them.'}
        </p>
      </div>

      {questionFormat === 'subjective' && (
        <p className="text-xs text-fg-muted" role="note">
          Marks are left blank. Add them to the downloaded Word document when you are ready.
          Suggested time is a planning guide for your class.
        </p>
      )}

      <Dialog open={Boolean(editor)} onOpenChange={(open) => { if (!open) setEditor(null); }}>
        <DialogContent>
          {editor && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {editor === 'format'
                    ? 'Response type'
                    : editor === 'bloom'
                    ? 'Thinking skills'
                    : 'Difficulty'}
                </DialogTitle>
                <DialogDescription>
                  {editor === 'bloom'
                    ? 'Choose at least one thinking skill.'
                    : 'Choose one option for this question set.'}
                </DialogDescription>
              </DialogHeader>

              <fieldset className="space-y-2">
                <legend className="sr-only">
                  {editor === 'format'
                    ? 'Response type'
                    : editor === 'bloom'
                    ? 'Thinking skills'
                    : 'Difficulty'}
                </legend>
                {editor === 'format' &&
                  RESPONSE_TYPE_OPTIONS.map((option) => {
                    const available = option.isAvailable({ subjectiveAllowed });
                    const selected = draftFormat === option.value;
                    return (
                      <label
                        key={option.value}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-3 transition-colors',
                          selected
                            ? 'border-accent bg-accent-soft'
                            : 'border-border-subtle bg-surface hover:bg-surface-raised',
                          !available && 'cursor-not-allowed opacity-50'
                        )}
                      >
                        <input
                          type="radio"
                          name="review-format"
                          value={option.value}
                          checked={selected}
                          disabled={!available}
                          onChange={() => setDraftFormat(option.value)}
                          className="mt-1 accent-[var(--accent-primary)]"
                        />
                        <span className="space-y-0.5 text-sm">
                          <strong className="block font-semibold text-fg-primary">
                            {option.label}
                          </strong>
                          <small className="block text-xs text-fg-muted">
                            {available ? option.shortHint : option.lockedReason}
                          </small>
                        </span>
                      </label>
                    );
                  })}

                {editor === 'difficulty' &&
                  Object.entries(DIFFICULTY_LABELS).map(([value, label]) => {
                    const selected = draftDifficulty === value;
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-3 transition-colors',
                          selected
                            ? 'border-accent bg-accent-soft'
                            : 'border-border-subtle bg-surface hover:bg-surface-raised'
                        )}
                      >
                        <input
                          type="radio"
                          name="review-difficulty"
                          value={value}
                          checked={selected}
                          onChange={() => setDraftDifficulty(value)}
                          className="mt-1 accent-[var(--accent-primary)]"
                        />
                        <span className="space-y-0.5 text-sm">
                          <strong className="block font-semibold text-fg-primary">{label}</strong>
                          <small className="block text-xs text-fg-muted">
                            {DIFFICULTY_HELP[value]}
                          </small>
                        </span>
                      </label>
                    );
                  })}

                {editor === 'bloom' &&
                  Object.entries(BLOOM_LABELS).map(([value, label]) => {
                    const skill = Number(value);
                    const selected = draftBloom.includes(skill);
                    return (
                      <label
                        key={value}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border p-3 transition-colors',
                          selected
                            ? 'border-accent bg-accent-soft'
                            : 'border-border-subtle bg-surface hover:bg-surface-raised'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() =>
                            setDraftBloom((current) =>
                              selected
                                ? current.filter((item) => item !== skill)
                                : [...current, skill].sort((a, b) => a - b)
                            )
                          }
                          className="mt-1 accent-[var(--accent-primary)]"
                        />
                        <span className="space-y-0.5 text-sm">
                          <strong className="block font-semibold text-fg-primary">{label}</strong>
                          <small className="block text-xs text-fg-muted">
                            {BLOOM_HELP[skill]}
                          </small>
                        </span>
                      </label>
                    );
                  })}
              </fieldset>

              {editor === 'bloom' && draftBloom.length === 0 && (
                <p className="text-xs font-medium text-danger" role="alert">
                  Select at least one thinking skill.
                </p>
              )}

              <DialogFooter>
                <Button variant="outline" onClick={() => setEditor(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={editor === 'bloom' && draftBloom.length === 0}
                  onClick={saveEditor}
                >
                  Save changes
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
