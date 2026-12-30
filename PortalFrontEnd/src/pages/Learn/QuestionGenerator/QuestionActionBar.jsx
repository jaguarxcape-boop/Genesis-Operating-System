import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react';
import { DIFFICULTY_LABELS, SINGLE_STAGES, formatBloomSummary } from './constants';
import { Button } from '../../../components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/Dialog';

export default function QuestionActionBar({
  step,
  mode,
  singleStage,
  singleStageIndex,
  selectionValid,
  quantityValid,
  selectedIndicators,
  quantity,
  questionFormat = 'multiple_choice',
  bloom = [],
  difficulty = 'core',
  visualMode = 'auto',
  subject,
  level,
  wholeStrands,
  loading,
  switchMode,
  goToSingleStage,
  moveTo,
  requestStepValidation,
  resetSetup,
  generate,
  playNavigate,
}) {
  const [resetOpen, setResetOpen] = useState(false);

  if (!mode || step >= 4) return null;

  const bloomSummary = formatBloomSummary(bloom);
  const step1Summary =
    mode === 'mock' && selectedIndicators.length > 0
      ? `${wholeStrands.length} ${wholeStrands.length === 1 ? 'strand' : 'strands'} · ${
          selectedIndicators.length
        } ${selectedIndicators.length === 1 ? 'indicator' : 'indicators'} selected`
      : mode === 'upload' && subject && level
      ? `${subject} · ${level}`
      : '';
  const step2Summary = `${Number(quantity) || 1} ${
    questionFormat === 'subjective' ? 'written-response' : 'multiple-choice'
  } question${Number(quantity) === 1 ? '' : 's'} · ${
    DIFFICULTY_LABELS[difficulty] || 'Core'
  } · ${bloomSummary || 'Choose a thinking skill'}`;

  const getStep1PrimaryLabel = () => {
    if (selectionValid) return 'Continue to question options';
    if (mode === 'upload') {
      if (!subject) return 'Choose subject';
      if (!level) return 'Choose class level';
      return 'Upload study material';
    }
    if (mode === 'mock') {
      if (selectedIndicators.length > 40) return 'Trim indicator selection';
      if (!subject) return 'Choose subject';
      if (!level) return 'Choose class level';
      if (!wholeStrands.length) return 'Choose a strand';
    }
    return 'Select an indicator';
  };

  const getStep2PrimaryLabel = () => {
    if (!quantityValid) return 'Set question count & skills';
    const count = Number(quantity) || 1;
    return `Review ${count} question${count === 1 ? '' : 's'}`;
  };

  const isDiagramSubject = ['science', 'integrated science', 'mathematics', 'maths', 'math', 'core mathematics']
    .includes(String(subject || '').trim().toLowerCase());
  const getStep3PrimaryLabel = () => {
    const count = Number(quantity) || 1;
    if (questionFormat === 'subjective') {
      return `Generate ${count}-question paper`;
    }
    if (visualMode === 'more' && isDiagramSubject) {
      return `Generate ${count} diagram question${count === 1 ? '' : 's'}`;
    }
    return `Generate ${count} question${count === 1 ? '' : 's'}`;
  };

  const primaryCtaLabel = step === 1 ? getStep1PrimaryLabel() : getStep2PrimaryLabel();

  return (
    <div className="mt-6 space-y-2.5 rounded-[var(--radius-xl)] border border-border-subtle bg-surface p-4 shadow-surface">
      {step === 1 && (mode !== 'single' || singleStage === 'indicator') && !selectionValid && (
        <p id="question-selection-hint" className="text-xs font-medium text-warning">
          {mode === 'upload'
            ? (!subject
              ? 'Choose a subject to continue.'
              : !level
              ? 'Choose the participant level and class to continue.'
              : 'Upload and prepare your materials to continue.')
            : mode === 'mock' && selectedIndicators.length > 40
            ? `Remove ${selectedIndicators.length - 40} indicator${
                selectedIndicators.length - 40 === 1 ? '' : 's'
              } to continue.`
            : mode === 'mock' && !subject
            ? 'Choose a subject to continue.'
            : mode === 'mock' && !level
            ? 'Choose a class level to continue.'
            : mode === 'mock' && !wholeStrands.length
            ? 'Choose at least one strand to continue.'
            : 'Select at least one indicator to continue.'}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {step === 1 && (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Back to ${
                mode === 'mock' || mode === 'upload' || singleStageIndex === 0
                  ? 'question type'
                  : SINGLE_STAGES[singleStageIndex - 1]
              }`}
              onClick={() => {
                if (mode === 'mock' || mode === 'upload' || singleStageIndex === 0) {
                  switchMode(null);
                  playNavigate?.();
                } else {
                  goToSingleStage(SINGLE_STAGES[singleStageIndex - 1]);
                }
              }}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>
                {mode === 'mock' || mode === 'upload' || singleStageIndex === 0 ? 'Question type' : 'Back'}
              </span>
            </Button>
          )}

          {step > 1 && (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Back to ${step === 2 ? 'indicator selection' : 'question options'}`}
              onClick={() => moveTo(step - 1)}
              disabled={loading}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </Button>
          )}

          {step > 2 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setResetOpen(true)}
              disabled={loading}
              aria-label="Reset current setup"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset setup</span>
            </Button>
          )}
        </div>

        {step === 1 && step1Summary && (
          <span className="text-xs font-medium text-fg-muted" aria-live="polite" tabIndex={-1}>
            {step1Summary}
          </span>
        )}

        {step === 2 && (
          <span className="text-xs font-medium text-fg-muted" aria-live="polite">
            {step2Summary}
          </span>
        )}

        {(step !== 1 || mode !== 'single' || singleStage === 'indicator') && (
          step < 3 ? (
            <Button
              variant="primary"
              aria-label={primaryCtaLabel}
              aria-describedby={
                step === 1 && !selectionValid
                  ? 'question-selection-hint'
                  : step === 2 && !quantityValid
                  ? 'question-count-hint'
                  : undefined
              }
              title={
                step === 1 && !selectionValid
                  ? 'Complete your topic selection to continue.'
                  : step === 2 && !quantityValid
                  ? 'Choose 1–40 questions and at least one thinking skill to continue.'
                  : undefined
              }
              disabled={loading || (step === 1 && !selectionValid) || (step === 2 && !quantityValid)}
              onClick={() => {
                if (step === 1 && !selectionValid) {
                  requestStepValidation?.(1);
                  return;
                }
                if (step === 2 && !quantityValid) {
                  requestStepValidation?.(2);
                  return;
                }
                moveTo(step + 1);
              }}
            >
              <span>{primaryCtaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={generate}
              disabled={loading || !quantityValid}
              aria-describedby={!quantityValid ? 'review-options-error' : undefined}
            >
              {loading ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Generating…</span>
                </>
              ) : (
                <>
                  <span>{getStep3PrimaryLabel()}</span>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          )
        )}
      </div>

      {step > 2 && (
        <Dialog open={resetOpen} onOpenChange={setResetOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reset this setup?</DialogTitle>
              <DialogDescription>
                Your selected topics and question options will be cleared. Saved question sets will
                not be deleted.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setResetOpen(false)}>
                Keep editing
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setResetOpen(false);
                  resetSetup();
                }}
              >
                Reset setup
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
