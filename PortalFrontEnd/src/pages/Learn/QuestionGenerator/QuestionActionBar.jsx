import React, { useRef } from 'react';
import {
  ArrowLeft, ArrowRight, LoaderCircle, RefreshCw, Sparkles,
} from 'lucide-react';
import { DIFFICULTY_LABELS, SINGLE_STAGES, formatBloomSummary } from './constants';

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
  const resetDialogRef = useRef(null);
  if (!mode || step >= 4) return null;
  const bloomSummary = formatBloomSummary(bloom);
  const step1Summary = mode === 'mock' && selectedIndicators.length > 0
    ? `${wholeStrands.length} ${wholeStrands.length === 1 ? 'strand' : 'strands'} · ${selectedIndicators.length} ${selectedIndicators.length === 1 ? 'indicator' : 'indicators'} selected`
    : '';
  const step2Summary = `${Number(quantity) || 1} ${questionFormat === 'subjective' ? 'written-response' : 'multiple-choice'} question${Number(quantity) === 1 ? '' : 's'} · ${DIFFICULTY_LABELS[difficulty] || 'Core'} · ${bloomSummary || 'Choose a thinking skill'}`;

  return (
    <div className="public-questions-actions public-questions-workflow-actions">
      {step === 1 && (mode !== 'single' || singleStage === 'indicator') && !selectionValid && (
        <p id="question-selection-hint" className="public-questions-action-hint">
          {mode === 'mock' && selectedIndicators.length > 40
            ? `Remove ${selectedIndicators.length - 40} indicator${selectedIndicators.length - 40 === 1 ? '' : 's'} to continue.`
            : mode === 'mock' && !subject
              ? 'Choose a subject to continue.'
              : mode === 'mock' && !level
                ? 'Choose a class level to continue.'
                : mode === 'mock' && !wholeStrands.length
                  ? 'Choose at least one strand to continue.'
                  : 'Select at least one indicator to continue.'}
        </p>
      )}

      <div className="public-questions-action-row">
        {step === 1 && (
          <button
            type="button"
            aria-label={`Back to ${mode === 'mock' || singleStageIndex === 0 ? 'question type' : SINGLE_STAGES[singleStageIndex - 1]}`}
            onClick={() => {
              if (mode === 'mock' || singleStageIndex === 0) {
                switchMode(null);
                playNavigate?.();
              } else {
                goToSingleStage(SINGLE_STAGES[singleStageIndex - 1]);
              }
            }}
          >
            <ArrowLeft size={18} aria-hidden="true" /> {mode === 'mock' || singleStageIndex === 0 ? 'Question type' : 'Back'}
          </button>
        )}

        {step > 1 && (
          <button
            type="button"
            aria-label={`Back to ${step === 2 ? 'indicator selection' : 'question options'}`}
            onClick={() => moveTo(step - 1)}
            disabled={loading}
          >
            <ArrowLeft size={18} aria-hidden="true" /> Back
          </button>
        )}

        {step > 2 && (
          <button
            type="button"
            className="public-questions-text-button public-questions-review-reset"
            onClick={(event) => {
              event.currentTarget.focus();
              resetDialogRef.current?.showModal();
            }}
            disabled={loading}
            aria-label="Reset current setup"
          >
            <RefreshCw size={16} aria-hidden="true" /> Reset setup
          </button>
        )}

        {step === 1 && step1Summary && (
          <span className="public-questions-footer-summary" aria-live="polite" tabIndex={-1}>
            {step1Summary}
          </span>
        )}

        {step === 2 && (
          <span className="public-questions-footer-summary" aria-live="polite">
            {step2Summary}
          </span>
        )}

        {(step !== 1 || mode !== 'single' || singleStage === 'indicator') && (
          step < 3 ? (
            <button
              className="primary"
              type="button"
              aria-label={`Continue to ${step === 1 ? 'question options' : 'review'}`}
              aria-describedby={step === 1 && !selectionValid ? 'question-selection-hint' : step === 2 && !quantityValid ? 'question-count-hint' : undefined}
              title={step === 1 && !selectionValid ? 'Complete your topic selection to continue.' : step === 2 && !quantityValid ? 'Choose 1–40 questions and at least one thinking skill to continue.' : undefined}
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
              Continue <ArrowRight size={18} aria-hidden="true" />
            </button>
          ) : (
            <button
              className="primary"
              type="button"
              onClick={generate}
              disabled={loading || !quantityValid}
              aria-describedby={!quantityValid ? 'review-options-error' : undefined}
            >
              {loading ? (
                <>
                  <LoaderCircle size={18} className="public-questions-spinner" aria-hidden="true" /> Generating…
                </>
              ) : (
                <>
              {questionFormat === 'subjective'
                ? `Generate ${Number(quantity)}-question paper`
                : `Generate ${Number(quantity)} question${Number(quantity) === 1 ? '' : 's'}`}
              {' '}<Sparkles size={18} aria-hidden="true" />
                </>
              )}
            </button>
          )
        )}
      </div>
      {step > 2 && (
        <dialog
          ref={resetDialogRef}
          className="public-questions-bulk-dialog public-questions-generation-confirm"
          aria-labelledby="question-reset-title"
          aria-describedby="question-reset-description"
        >
          <h2 id="question-reset-title">Reset this setup?</h2>
          <p id="question-reset-description">Your selected topics and question options will be cleared. Saved question sets will not be deleted.</p>
          <div className="public-questions-bulk-actions">
            <button type="button" onClick={() => resetDialogRef.current?.close()}>Keep editing</button>
            <button type="button" className="primary" onClick={() => { resetDialogRef.current?.close(); resetSetup(); }}>Reset setup</button>
          </div>
        </dialog>
      )}
    </div>
  );
}
