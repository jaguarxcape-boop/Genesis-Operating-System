import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ClipboardList, Lock, Minus, Plus } from 'lucide-react';
import CurriculumCodeTooltip from '../CurriculumCodeTooltip';
import {
  BLOOM_LABELS,
  BLOOM_HELP,
  DIFFICULTY_LABELS,
  DIFFICULTY_HELP,
  VISUAL_MODE_OPTIONS,
  READING_LEVEL_OPTIONS,
  GHANAIAN_LANGUAGE_DIALECTS,
  RESPONSE_TYPE_OPTIONS,
  areQuestionOptionsDefault,
  computeExpectedDiagramRange,
  defaultReadingLevelForClass,
  isGhanaianLanguageSubject,
  isReadingLevelEligible,
  normalizeBloomLevels,
} from './constants';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Card, CardContent } from '../../../components/ui/Card';
import { fadeSlideUp } from '../../../motion/presets';
import { cn } from '../../../lib/utils';

function SubjectiveAdvancedFormatting({
  partLayout,
  setPartLayout,
  subquestionPattern,
  setSubquestionPattern,
  customSubquestionCount,
  setCustomSubquestionCount,
  resolvedSubquestionCount,
  subquestionPatternValid,
  quantity,
  showQuantityError,
  customSubquestionCountRef,
  playSelect,
  formattingOptionsOpen,
  setFormattingOptionsOpen,
}) {
  return (
    <details
      className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-4"
      open={formattingOptionsOpen}
      onToggle={(event) => setFormattingOptionsOpen?.(event.currentTarget.open)}
    >
      <summary className="cursor-pointer list-none font-display text-sm font-semibold text-fg-primary">
        Advanced formatting{' '}
        <span className="ml-1.5 text-xs font-normal text-fg-muted">
          Question numbering and answerable parts
        </span>
      </summary>
      <div className="mt-4 space-y-5 border-t border-border-subtle pt-4">
        <p className="text-xs text-fg-muted">Most teachers can keep these recommended defaults.</p>

        <fieldset id="subjective-part-layout" className="space-y-2.5" tabIndex={-1}>
          <legend className="text-xs font-bold uppercase tracking-wider text-fg-secondary">
            Question numbering style
          </legend>
          <p className="text-xs text-fg-muted">
            Choose how parts are numbered inside each main question.
          </p>
          <div
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            role="radiogroup"
            aria-label="Question numbering style"
          >
            {[
              { value: 'lettered', title: 'Letters', detail: '1(a), 1(b), 1(c)' },
              {
                value: 'nested',
                title: 'Letters + Roman numerals',
                detail: '1(a)(i), 1(a)(ii), 1(b)(i)',
              },
            ].map((opt) => (
              <label
                key={opt.value}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border p-3 transition-colors',
                  partLayout === opt.value
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-subtle bg-surface-sunken/50 hover:bg-surface-raised'
                )}
              >
                <input
                  type="radio"
                  name="subjective-part-layout"
                  value={opt.value}
                  checked={partLayout === opt.value}
                  onChange={() => {
                    setPartLayout(opt.value);
                    playSelect?.();
                  }}
                  className="mt-1 accent-[var(--accent-primary)]"
                />
                <span className="text-sm">
                  <strong className="block font-semibold text-fg-primary">{opt.title}</strong>
                  <small className="block text-xs text-fg-muted">{opt.detail}</small>
                </span>
              </label>
            ))}
          </div>
          <div
            className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken px-3.5 py-2.5 font-mono text-xs text-fg-secondary"
            aria-live="polite"
          >
            <span className="mb-1 block font-sans text-[10px] font-bold uppercase tracking-wider text-fg-muted">
              Preview
            </span>
            <p>1. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
            <p>2. {partLayout === 'nested' ? '(a)  (i)  (ii)  (b)  (i)  (ii)' : '(a)  (b)  (c)'}</p>
          </div>
        </fieldset>

        <fieldset id="subjective-subquestion-pattern" className="space-y-2.5" tabIndex={-1}>
          <legend className="text-xs font-bold uppercase tracking-wider text-fg-secondary">
            Answerable parts in each main question
          </legend>
          <p className="text-xs text-fg-muted">
            Choose how many answerable parts sit inside each numbered question.
          </p>
          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
            role="radiogroup"
            aria-label="Answerable parts in each main question"
          >
            {[
              {
                value: 'auto',
                title: 'Let the generator decide',
                detail: 'Varies the parts to suit the topic',
              },
              { value: '2', title: '2 per question', detail: 'A shorter structure' },
              { value: '3', title: '3 per question', detail: 'A balanced structure' },
              { value: '4', title: '4 per question', detail: 'More practice within each question' },
              { value: 'custom', title: 'Custom', detail: 'Choose 2 to 12 per question' },
            ].map((option) => (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border p-3 transition-colors',
                  subquestionPattern === option.value
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-subtle bg-surface-sunken/50 hover:bg-surface-raised'
                )}
              >
                <input
                  type="radio"
                  name="subjective-subquestion-pattern"
                  value={option.value}
                  checked={subquestionPattern === option.value}
                  onChange={() => {
                    setSubquestionPattern(option.value);
                    playSelect?.();
                  }}
                  className="mt-1 accent-[var(--accent-primary)]"
                />
                <span className="text-sm">
                  <strong className="block font-semibold text-fg-primary">{option.title}</strong>
                  <small className="block text-xs text-fg-muted">{option.detail}</small>
                </span>
              </label>
            ))}
          </div>

          {subquestionPattern === 'custom' && (
            <div className="max-w-xs space-y-1.5 pt-1">
              <label
                htmlFor="custom-subquestion-count"
                className="block text-xs font-semibold text-fg-secondary"
              >
                Answerable parts in each main question
              </label>
              <Input
                ref={customSubquestionCountRef}
                id="custom-subquestion-count"
                type="number"
                min="2"
                max="12"
                step="1"
                value={customSubquestionCount}
                error={showQuantityError && !subquestionPatternValid}
                aria-describedby="custom-subquestion-count-hint"
                onChange={(event) => setCustomSubquestionCount(event.target.value)}
              />
              <small
                id="custom-subquestion-count-hint"
                className={cn(
                  'block text-xs',
                  showQuantityError && !subquestionPatternValid
                    ? 'font-medium text-danger'
                    : 'text-fg-muted'
                )}
              >
                {subquestionPatternValid
                  ? 'Choose a whole number from 2 to 12.'
                  : 'Enter a whole number from 2 to 12.'}
              </small>
            </div>
          )}

          {resolvedSubquestionCount && (
            <small className="block text-xs text-fg-muted">
              Each of the {quantity} main questions will contain {resolvedSubquestionCount}{' '}
              answerable parts.
            </small>
          )}
        </fieldset>
      </div>
    </details>
  );
}

export default function QuestionOptionsStep({
  headingRef,
  target,
  mode,
  questionFormat,
  setQuestionFormat,
  subjectiveAllowed = false,
  partLayout = 'nested',
  setPartLayout,
  subjectiveQuestionSuggestions = [4, 5, 6],
  customQuestionRange = false,
  setCustomQuestionRange,
  subquestionPattern = 'auto',
  setSubquestionPattern,
  customSubquestionCount = '5',
  setCustomSubquestionCount,
  resolvedSubquestionCount = null,
  subquestionPatternValid = true,
  advancedOptionsOpen = false,
  setAdvancedOptionsOpen,
  formattingOptionsOpen = false,
  setFormattingOptionsOpen,
  selectedIndicators,
  quantity,
  setQuantity,
  setQuantityEdited,
  quantityInRange,
  quantityValid,
  showQuantityError,
  quantityValidationAttempt = 0,
  suggestedQuantity,
  defaultQuestionQuantity,
  bloom,
  setBloom,
  bloomValid = true,
  difficulty,
  setDifficulty,
  visualMode = 'auto',
  setVisualMode = null,
  level = '',
  readingLevel = '',
  setReadingLevel = null,
  subject = '',
  languageDialect = '',
  setLanguageDialect = null,
  indicatorFocus = '',
  setIndicatorFocus = null,
  indicatorFocusById = {},
  setIndicatorFocusById = null,
  playSelect,
  isSampleActive = false,
  onResetTopic = null,
  onChangeTopic = null,
  onResetOptions = null,
}) {
  const questionCountRef = useRef(null);
  const customSubquestionCountRef = useRef(null);
  const [bloomTouched, setBloomTouched] = useState(false);

  useEffect(() => {
    if (quantityValidationAttempt <= 0 || !showQuantityError) return;
    if (questionFormat === 'subjective' && !subquestionPatternValid) {
      customSubquestionCountRef.current?.focus();
    } else if (!quantityValid) {
      questionCountRef.current?.focus();
    } else if (!bloomValid) {
      document.getElementById('question-bloom')?.focus();
    }
  }, [
    quantityValidationAttempt,
    showQuantityError,
    quantityValid,
    bloomValid,
    questionFormat,
    subquestionPatternValid,
  ]);

  const selectedBlooms = normalizeBloomLevels(bloom);
  const effectiveLevel = level || target?.level || '';
  const showReadingLevel = isReadingLevelEligible(effectiveLevel) && Boolean(setReadingLevel);
  const activeReadingLevel = readingLevel || defaultReadingLevelForClass(effectiveLevel) || 'simple';
  const isGhanaianLanguage = isGhanaianLanguageSubject(target?.subject || subject);
  const optionsAreDefault = areQuestionOptionsDefault({
    questionFormat,
    quantity,
    difficulty,
    bloom,
    visualMode,
    level: effectiveLevel,
    readingLevel: activeReadingLevel,
    indicatorFocus,
    indicatorFocusById,
    defaultQuestionQuantity,
  });
  const showBloomError = (showQuantityError || bloomTouched) && !bloomValid;

  const toggleBloom = (lvl) => {
    setBloomTouched(true);
    const isSelected = selectedBlooms.includes(lvl);
    const next = isSelected
      ? selectedBlooms.filter((item) => item !== lvl)
      : [...selectedBlooms, lvl].sort((a, b) => a - b);
    setBloom(next);
    playSelect?.();
  };

  const renderThinkingSkillField = () => (
    <div className="space-y-2.5">
      <span
        className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
        id="question-bloom-label"
      >
        Thinking skills · choose at least one{' '}
        <span className={bloomValid ? 'text-accent' : 'text-danger'} aria-hidden="true">
          *
        </span>
      </span>
      <div
        id="question-bloom"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        role="group"
        aria-labelledby="question-bloom-label"
        aria-describedby={showBloomError ? 'question-bloom-hint' : undefined}
        tabIndex={-1}
      >
        {Object.entries(BLOOM_LABELS).map(([value, label]) => {
          const numericValue = Number(value);
          const isSelected = selectedBlooms.includes(numericValue);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isSelected}
              title={BLOOM_HELP[numericValue]}
              onClick={() => toggleBloom(numericValue)}
              className={cn(
                'flex items-start justify-between gap-3 rounded-2xl border-2 p-3.5 text-left transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                isSelected
                  ? 'border-accent border-b-4 bg-accent-soft text-fg-primary shadow-sm'
                  : 'border-border-subtle border-b-[3px] bg-surface-raised text-fg-secondary hover:border-accent/40 hover:bg-surface-raised/80'
              )}
            >
              <div className="space-y-0.5">
                <span className="block font-display text-sm font-bold text-fg-primary">
                  {label}
                </span>
                <span className="block text-xs text-fg-muted">{BLOOM_HELP[numericValue]}</span>
              </div>
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                  isSelected
                    ? 'border-accent bg-accent text-fg-inverse'
                    : 'border-border-subtle bg-surface-sunken text-transparent'
                )}
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
            </button>
          );
        })}
      </div>
      {showBloomError && (
        <small id="question-bloom-hint" className="block text-xs font-medium text-danger">
          Select one or more thinking skills to continue.
        </small>
      )}
    </div>
  );

  const selectedVisualOption =
    VISUAL_MODE_OPTIONS.find((opt) => opt.value === visualMode) || VISUAL_MODE_OPTIONS[0];
  const expectedVisuals = computeExpectedDiagramRange({
    selectedIndicators,
    quantity: Number(quantity) || 0,
    visualMode,
  });
  let visualHintText = selectedVisualOption.help;
  if (expectedVisuals.audited && visualMode !== 'none') {
    if (expectedVisuals.diagramIndicatorsCount === 0) {
      visualHintText =
        'Selected indicators are text-only — questions will be generated without diagrams.';
    } else if (expectedVisuals.minDiagrams === expectedVisuals.targetDiagrams) {
      const pct = Number(quantity) > 0
        ? Math.round((expectedVisuals.minDiagrams / Number(quantity)) * 100)
        : 0;
      visualHintText = `At least ${expectedVisuals.minDiagrams} of ${quantity} questions (${pct}%) will include diagrams/tables based on ${expectedVisuals.diagramIndicatorsCount} of ${expectedVisuals.totalIndicatorsCount} selected indicator${expectedVisuals.totalIndicatorsCount === 1 ? '' : 's'}.`;
    } else {
      visualHintText = `${expectedVisuals.minDiagrams}–${expectedVisuals.targetDiagrams} of ${quantity} questions (40–50%) will include diagrams/tables based on ${expectedVisuals.diagramIndicatorsCount} of ${expectedVisuals.totalIndicatorsCount} selected indicator${expectedVisuals.totalIndicatorsCount === 1 ? '' : 's'}.`;
    }
  }

  const renderVisualModeField = () => {
    if (!setVisualMode) return null;
    return (
      <div className="space-y-2.5">
        <span
          className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
          id="question-visuals-label"
        >
          Diagrams &amp; visuals
        </span>
        <div
          id="question-visuals"
          className="inline-flex flex-wrap gap-1.5 rounded-2xl border-2 border-border-subtle bg-surface-sunken p-1.5"
          role="radiogroup"
          aria-labelledby="question-visuals-label"
          aria-describedby="question-visuals-hint"
          tabIndex={-1}
        >
          {VISUAL_MODE_OPTIONS.map((opt) => {
            const isSelected = visualMode === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setVisualMode(opt.value);
                  playSelect?.();
                }}
                className={cn(
                  'min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border-2 px-4 py-1.5 text-sm font-bold transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                  isSelected
                    ? 'border-accent border-b-[3px] bg-accent text-fg-inverse shadow-sm'
                    : 'border-transparent text-fg-muted hover:bg-surface-raised hover:text-fg-primary'
                )}
              >
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
        <small id="question-visuals-hint" className="block text-xs text-fg-muted">
          {visualHintText}
        </small>
      </div>
    );
  };

  const renderReadingLevelField = () => {
    if (!showReadingLevel) return null;
    const selectedReadingOption =
      READING_LEVEL_OPTIONS.find((opt) => opt.value === activeReadingLevel) || READING_LEVEL_OPTIONS[0];
    return (
      <div className="space-y-2.5">
        <span
          className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
          id="question-reading-level-label"
        >
          Wording &amp; vocabulary
        </span>
        <div
          id="question-reading-level"
          className="inline-flex flex-wrap gap-1.5 rounded-2xl border-2 border-border-subtle bg-surface-sunken p-1.5"
          role="radiogroup"
          aria-labelledby="question-reading-level-label"
          aria-describedby="question-reading-level-hint"
          tabIndex={-1}
        >
          {READING_LEVEL_OPTIONS.map((opt) => {
            const isSelected = activeReadingLevel === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setReadingLevel(opt.value);
                  playSelect?.();
                }}
                className={cn(
                  'min-h-9 rounded-xl border-2 px-4 py-1.5 text-sm font-bold transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                  isSelected
                    ? 'border-accent border-b-[3px] bg-accent text-fg-inverse shadow-sm'
                    : 'border-transparent text-fg-muted hover:bg-surface-raised hover:text-fg-primary'
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <small id="question-reading-level-hint" className="block text-xs text-fg-muted">
          {selectedReadingOption.help}
        </small>
      </div>
    );
  };

  const renderDifficultyField = () => (
    <div className="space-y-2.5">
      <span
        className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
        id="question-difficulty-label"
      >
        Difficulty
      </span>
      <div
        id="question-difficulty"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border-2 border-border-subtle bg-surface-sunken p-1.5"
        role="radiogroup"
        aria-labelledby="question-difficulty-label"
        aria-describedby="question-difficulty-hint"
        tabIndex={-1}
      >
        {Object.entries(DIFFICULTY_LABELS).map(([value, label]) => {
          const isSelected = difficulty === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                setDifficulty(value);
                playSelect?.();
              }}
              className={cn(
                'min-h-9 rounded-xl border-2 px-4 py-1.5 text-sm font-bold transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                isSelected
                  ? 'border-accent border-b-[3px] bg-accent text-fg-inverse shadow-sm'
                  : 'border-transparent text-fg-muted hover:bg-surface-raised hover:text-fg-primary'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
      <small id="question-difficulty-hint" className="block text-xs text-fg-muted">
        {DIFFICULTY_HELP[difficulty]}
      </small>
    </div>
  );

  const renderSpecificFocusField = () => {
    if (mode === 'upload' || !setIndicatorFocus) return null;
    const activePerIndicatorCount = (selectedIndicators || []).filter(
      (item) => String(indicatorFocusById?.[String(item.id)] || '').trim().length > 0
    ).length;

    return (
      <div className="space-y-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-sunken/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="question-indicator-focus"
            className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-fg-secondary"
          >
            <span>Specific part of the indicator to assess</span>
            <span className="rounded-full border border-border-subtle bg-surface px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-fg-muted">
              Optional
            </span>
          </label>
          {indicatorFocus.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setIndicatorFocus('')}
              className="min-h-[32px] rounded-lg px-2 text-xs font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            >
              Clear
            </button>
          )}
        </div>
        <p id="question-indicator-focus-hint" className="text-xs leading-relaxed text-fg-muted">
          Narrow questions to specific people, artworks, events, examples, or sub-topics within{' '}
          {mode === 'mock' ? 'your selected indicators' : 'this indicator'}. Leave blank to assess
          the entire indicator.
        </p>
        <textarea
          id="question-indicator-focus"
          rows={2}
          maxLength={500}
          value={indicatorFocus}
          aria-describedby="question-indicator-focus-hint"
          placeholder="e.g., Focus on artworks by Ablade Glover, El Anatsui, and Kofi Antubam — or list specific sub-topics, people, or examples to base questions on."
          onChange={(event) => setIndicatorFocus(event.target.value)}
          className="w-full resize-y rounded-[var(--radius-md)] border border-border-subtle bg-surface px-3.5 py-2.5 text-base text-fg-primary placeholder:text-fg-muted/80 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 sm:text-sm"
        />
        <div className="flex items-center justify-between gap-2 text-[11px] text-fg-muted">
          <span>Questions stay aligned with the official NaCCA indicator and class level.</span>
          <span className="shrink-0 font-mono">{indicatorFocus.length} / 500</span>
        </div>

        {mode === 'mock' && setIndicatorFocusById && selectedIndicators.length > 1 && (
          <details className="rounded-[var(--radius-md)] border border-border-subtle bg-surface p-3">
            <summary className="cursor-pointer list-none text-xs font-semibold text-fg-primary">
              Specify focus per indicator{' '}
              <span className="ml-1 font-normal text-fg-muted">
                {activePerIndicatorCount > 0
                  ? `(${activePerIndicatorCount} of ${selectedIndicators.length} customized)`
                  : `(optional · ${selectedIndicators.length} indicators)`}
              </span>
            </summary>
            <div className="mt-3 space-y-3 border-t border-border-subtle pt-3">
              {selectedIndicators.map((item) => {
                const key = String(item.id);
                const val = indicatorFocusById?.[key] || '';
                const inputId = `question-indicator-focus-${key}`;
                return (
                  <div key={key} className="space-y-1">
                    <label htmlFor={inputId} className="block text-xs text-fg-secondary">
                      <strong className="font-mono font-semibold text-fg-primary">
                        {item.code}
                      </strong>{' '}
                      <span className="line-clamp-1 text-fg-muted">{item.description}</span>
                    </label>
                    <input
                      id={inputId}
                      type="text"
                      maxLength={300}
                      value={val}
                      placeholder="Specific people, examples, or sub-topic for this indicator (optional)"
                      onChange={(event) =>
                        setIndicatorFocusById((prev) => ({
                          ...(prev || {}),
                          [key]: event.target.value,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-[var(--radius-md)] border border-border-subtle bg-surface-sunken/40 px-3 py-2 text-base text-fg-primary placeholder:text-fg-muted/80 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 sm:min-h-[38px] sm:text-xs"
                    />
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </div>
    );
  };

  const numericQuantity = Math.max(1, Number(quantity) || 1);
  const selectedFormatOption =
    RESPONSE_TYPE_OPTIONS.find((opt) => opt.value === questionFormat) || RESPONSE_TYPE_OPTIONS[0];

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="space-y-6"
    >
      <div className="space-y-1">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-2xl"
        >
          {questionFormat === 'subjective' ? 'Choose your assessment shape' : 'Set your question options'}
        </h2>
        <p className="text-sm text-fg-muted">
          {questionFormat === 'subjective'
            ? 'Choose a starting point; you can adjust formatting later.'
            : 'Choose response type, count, difficulty, and thinking skills.'}
        </p>
      </div>

      {target && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3.5">
            <div className="flex min-w-0 items-center gap-2.5 text-xs">
              <ClipboardList className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0">
                <strong className="block font-semibold text-fg-primary">
                  <CurriculumCodeTooltip code={target.code} /> · {target.subject} · {target.level}
                </strong>
                <span className="line-clamp-1 text-fg-muted">{target.description}</span>
                {mode === 'mock' && (
                  <span className="text-accent">({selectedIndicators.length} indicators)</span>
                )}
              </div>
            </div>
            {(isSampleActive && onResetTopic ? onResetTopic : onChangeTopic) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={isSampleActive && onResetTopic ? onResetTopic : onChangeTopic}
                title="Change selected topic"
              >
                Change
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-6 rounded-[var(--radius-xl)] border-2 border-b-4 border-border-subtle bg-surface p-5 shadow-surface sm:p-6">
        <div className="space-y-2.5">
          <span
            className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
            id="question-format-label"
          >
            Response type
          </span>
          <div
            id="question-format"
            className="inline-flex flex-wrap gap-1.5 rounded-2xl border-2 border-border-subtle bg-surface-sunken p-1.5"
            role="radiogroup"
            aria-labelledby="question-format-label"
            aria-describedby="question-format-hint"
            tabIndex={-1}
          >
            {RESPONSE_TYPE_OPTIONS.map((option) => {
              const available = mode === 'upload' ? option.value === 'multiple_choice' : option.isAvailable({ subjectiveAllowed });
              const lockedReason = mode === 'upload' && option.value === 'subjective'
                ? 'Multiple choice only for uploaded materials'
                : option.lockedReason;
              const isSelected = questionFormat === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={!available}
                  title={!available ? lockedReason : undefined}
                  onClick={() => {
                    if (!available) return;
                    setQuestionFormat(option.value);
                    playSelect?.();
                  }}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-xl border-2 px-4 py-1.5 text-sm font-bold transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50',
                    isSelected
                      ? 'border-accent border-b-[3px] bg-accent text-fg-inverse shadow-sm'
                      : 'border-transparent text-fg-muted hover:bg-surface-raised hover:text-fg-primary'
                  )}
                >
                  {!available && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>
          <small id="question-format-hint" className="block text-xs text-fg-muted">
            {selectedFormatOption.shortHint}
          </small>
        </div>

        {isGhanaianLanguage && setLanguageDialect && (
          <fieldset
            id="ghanaian-language-dialect"
            className="space-y-2.5 rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-4"
            tabIndex={-1}
          >
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-fg-secondary">
              Ghanaian language or dialect
            </legend>
            <p className="text-xs text-fg-muted">
              Choose one specific dialect to keep spelling and Bureau of Ghana Languages (BGL)
              orthography consistent. For best accuracy, upload a short passage or textbook notes.
            </p>
            <div
              className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
              role="radiogroup"
              aria-label="Ghanaian language or dialect"
            >
              {GHANAIAN_LANGUAGE_DIALECTS.map((dialect) => {
                const isSelected = languageDialect === dialect.value;
                return (
                  <button
                    key={dialect.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setLanguageDialect(dialect.value);
                      playSelect?.();
                    }}
                    className={cn(
                      'flex flex-col items-start gap-0.5 rounded-[var(--radius-md)] border-2 p-3 text-left transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                      isSelected
                        ? 'border-accent bg-accent-soft text-fg-primary shadow-sm'
                        : 'border-border-subtle bg-surface-sunken/50 text-fg-secondary hover:border-accent/40 hover:bg-surface-raised'
                    )}
                  >
                    <strong className="text-sm font-semibold text-fg-primary">
                      {dialect.label}
                    </strong>
                    <small className="text-xs text-fg-muted">{dialect.hint}</small>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {questionFormat === 'subjective' ? (
          <fieldset
            id="subjective-assessment-shape"
            className="space-y-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-4"
            tabIndex={-1}
          >
            <legend className="px-1 text-xs font-bold uppercase tracking-wider text-fg-secondary">
              Choose a starting point
            </legend>
            <p className="text-xs text-fg-muted">
              Each main question will be numbered from 1 to your chosen total.
            </p>
            <div
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              role="radiogroup"
              aria-label="Main question range"
            >
              {subjectiveQuestionSuggestions.map((value) => {
                const preset =
                  value === 5
                    ? { title: 'Quick check', duration: 'About 20 minutes' }
                    : value === 10
                    ? { title: 'Standard class test', duration: 'About 40 minutes' }
                    : { title: 'End-of-topic assessment', duration: 'About 60 minutes' };
                const selected = !customQuestionRange && Number(quantity) === value;
                return (
                  <label
                    key={value}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border p-3 transition-colors',
                      selected
                        ? 'border-accent bg-accent-soft'
                        : 'border-border-subtle bg-surface-sunken/50 hover:bg-surface-raised'
                    )}
                  >
                    <input
                      type="radio"
                      name="subjective-question-range"
                      value={value}
                      checked={selected}
                      onChange={() => {
                        setQuantity(value);
                        setQuantityEdited(true);
                        setCustomQuestionRange(false);
                        playSelect?.();
                      }}
                      className="mt-1 accent-[var(--accent-primary)]"
                    />
                    <span className="text-sm">
                      <strong className="block font-semibold text-fg-primary">{preset.title}</strong>
                      <small className="block text-xs text-fg-muted">
                        {value} questions · {preset.duration}
                      </small>
                    </span>
                  </label>
                );
              })}

              <label
                className={cn(
                  'flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] border p-3 transition-colors',
                  customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-subtle bg-surface-sunken/50 hover:bg-surface-raised'
                )}
              >
                <input
                  type="radio"
                  name="subjective-question-range"
                  value="custom"
                  checked={
                    customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))
                  }
                  onChange={() => {
                    setCustomQuestionRange(true);
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                  className="mt-1 accent-[var(--accent-primary)]"
                />
                <span className="text-sm">
                  <strong className="block font-semibold text-fg-primary">Custom</strong>
                  <small className="block text-xs text-fg-muted">Choose your question count</small>
                </span>
              </label>
            </div>

            {(customQuestionRange || !subjectiveQuestionSuggestions.includes(Number(quantity))) && (
              <div className="max-w-xs space-y-1.5 pt-1">
                <label
                  htmlFor="question-count"
                  className="block text-xs font-semibold text-fg-secondary"
                >
                  Number of main questions
                </label>
                <Input
                  ref={questionCountRef}
                  id="question-count"
                  type="number"
                  min="1"
                  max="40"
                  step="1"
                  value={quantity}
                  error={showQuantityError && !quantityValid}
                  aria-describedby="question-count-hint"
                  onChange={(event) => {
                    let value = event.target.value;
                    if (value !== '' && Number(value) > 40) value = '40';
                    setQuantity(value);
                    setCustomQuestionRange(true);
                    setQuantityEdited(true);
                  }}
                />
              </div>
            )}

            <small
              id="question-count-hint"
              className={cn(
                'block text-xs',
                showQuantityError && !quantityValid ? 'font-medium text-danger' : 'text-fg-muted'
              )}
            >
              {!quantityInRange
                ? 'Choose between 1 and 40 main questions.'
                : `The paper will contain Questions 1–${quantity}.`}
            </small>
          </fieldset>
        ) : (
          <div className="space-y-2">
            <label
              htmlFor="question-count"
              className="block text-xs font-bold uppercase tracking-wider text-fg-secondary"
            >
              Number of questions{' '}
              <span className={quantityValid ? 'text-accent' : 'text-danger'} aria-hidden="true">
                *
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-2xl border-2 border-b-[3px] border-border-subtle bg-surface-sunken p-1">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Decrease question count"
                  disabled={numericQuantity <= 1}
                  onClick={() => {
                    setQuantity(Math.max(1, numericQuantity - 1));
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </Button>
                <input
                  ref={questionCountRef}
                  id="question-count"
                  type="number"
                  min="1"
                  max="40"
                  step="1"
                  required
                  value={quantity}
                  aria-invalid={showQuantityError && !quantityValid}
                  aria-describedby="question-count-hint"
                  onChange={(event) => {
                    let value = event.target.value;
                    if (value !== '' && Number(value) > 40) value = '40';
                    setQuantity(value);
                    setQuantityEdited(true);
                  }}
                  className="w-14 bg-transparent text-center font-mono text-base font-bold text-fg-primary focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Increase question count"
                  disabled={numericQuantity >= 40}
                  onClick={() => {
                    setQuantity(Math.min(40, numericQuantity + 1));
                    setQuantityEdited(true);
                    playSelect?.();
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Quick question counts">
                {[5, 10, 20, 40].map((value) => {
                  const selected = Number(quantity) === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-label={`${value} questions`}
                      aria-pressed={selected}
                      onClick={() => {
                        setQuantity(value);
                        setQuantityEdited(true);
                        playSelect?.();
                      }}
                      className={cn(
                        'min-h-[38px] min-w-[44px] rounded-xl border-2 px-3.5 py-1.5 font-mono text-sm font-bold transition-all active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-accent',
                        selected
                          ? 'border-accent border-b-4 bg-accent text-fg-inverse shadow-sm'
                          : 'border-border-subtle border-b-[3px] bg-surface-raised text-fg-primary hover:border-accent/50'
                      )}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            </div>

            {(showQuantityError && !quantityValid) || mode === 'mock' ? (
              <small
                id="question-count-hint"
                className={cn(
                  'block text-xs',
                  showQuantityError && !quantityValid ? 'font-medium text-danger' : 'text-fg-muted'
                )}
              >
                {!quantityInRange
                  ? 'Enter a whole number between 1 and 40.'
                  : !quantityValid
                  ? `Choose at least ${selectedIndicators.length} questions, one for each selected indicator.`
                  : `Suggested: ${suggestedQuantity} for ${selectedIndicators.length} selected indicator${
                      selectedIndicators.length === 1 ? '' : 's'
                    }.`}
              </small>
            ) : (
              <small id="question-count-hint" className="block text-xs text-fg-muted">
                1 to 40 questions.
              </small>
            )}
          </div>
        )}

        {renderSpecificFocusField()}

        {questionFormat === 'subjective' && (
          <SubjectiveAdvancedFormatting
            partLayout={partLayout}
            setPartLayout={setPartLayout}
            subquestionPattern={subquestionPattern}
            setSubquestionPattern={setSubquestionPattern}
            customSubquestionCount={customSubquestionCount}
            setCustomSubquestionCount={setCustomSubquestionCount}
            resolvedSubquestionCount={resolvedSubquestionCount}
            subquestionPatternValid={subquestionPatternValid}
            quantity={quantity}
            showQuantityError={showQuantityError}
            customSubquestionCountRef={customSubquestionCountRef}
            playSelect={playSelect}
            formattingOptionsOpen={formattingOptionsOpen}
            setFormattingOptionsOpen={setFormattingOptionsOpen}
          />
        )}

        {questionFormat === 'subjective' ? (
          <details
            className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface p-4"
            open={advancedOptionsOpen}
            onToggle={(event) => setAdvancedOptionsOpen?.(event.currentTarget.open)}
          >
            <summary className="cursor-pointer list-none font-display text-sm font-semibold text-fg-primary">
              More assessment options{' '}
              <span className="ml-1.5 text-xs font-normal text-fg-muted">
                Thinking skill and difficulty
              </span>
            </summary>
            <div className="mt-4 space-y-5 border-t border-border-subtle pt-4">
              <p className="text-xs text-fg-muted">
                Optional refinements for the overall thinking demand and challenge level.
              </p>
              {renderDifficultyField()}
              {renderReadingLevelField()}
              {renderThinkingSkillField()}
            </div>
          </details>
        ) : (
          <div className="space-y-6">
            {renderDifficultyField()}
            {renderReadingLevelField()}
            {renderThinkingSkillField()}
            {renderVisualModeField()}
          </div>
        )}
      </div>

      {onResetOptions && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            disabled={optionsAreDefault}
            onClick={() => {
              setBloomTouched(false);
              onResetOptions();
            }}
          >
            Reset question options
          </Button>
        </div>
      )}
    </motion.div>
  );
}
