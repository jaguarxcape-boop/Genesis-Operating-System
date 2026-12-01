import React from 'react';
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
  selectedCoverage = [],
  quantity,
  questionFormat = 'multiple_choice',
  bloom = [],
  difficulty = 'core',
  suggestedQuantity,
  subject,
  level,
  coverageMode,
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
  if (!mode || step >= 4) return null;
  const displayedQuantity = questionFormat === 'subjective' && step === 1
    ? 5
    : step === 1 ? suggestedQuantity : Number(quantity);
  const quantityLabel = questionFormat === 'subjective' ? 'main question' : 'question';
  const bloomSummary = formatBloomSummary(bloom);
  const step1Summary = mode === 'mock' && selectedIndicators.length > 0
    ? `${wholeStrands.length} ${wholeStrands.length === 1 ? 'strand' : 'strands'} · ${selectedIndicators.length} ${selectedIndicators.length === 1 ? 'indicator' : 'indicators'} selected`
    : '';
  const step2Summary = `${Number(quantity) || 1} ${questionFormat === 'subjective' ? 'written-response' : 'multiple-choice'} question${Number(quantity) === 1 ? '' : 's'} · ${DIFFICULTY_LABELS[difficulty] || 'Core'} · ${bloomSummary || 'Choose a thinking skill'}`;

  return (
    <div className="public-questions-actions public-questions-workflow-actions">
      {step !== 1 && step !== 2 && selectedIndicators.length > 0 && (
        <div className="public-questions-impact-summary" role="group" aria-label="Generation impact summary" aria-live="polite" tabIndex={-1}>
          <div>
            <strong>
              {questionFormat === 'subjective' ? `Questions 1–${displayedQuantity}` : `${displayedQuantity} ${quantityLabel}${displayedQuantity === 1 ? '' : 's'}`}
            </strong>
            {mode === 'mock' && (
              <span>{selectedIndicators.length} indicator{selectedIndicators.length === 1 ? '' : 's'} selected</span>
            )}
            {mode === 'mock' && selectedCoverage.length > 0 && (
              <span className="public-questions-impact-topics">
                {selectedCoverage.slice(0, 2).map((group) => group.strand).join(' · ')}
                {selectedCoverage.length > 2 ? ` · +${selectedCoverage.length - 2} strands` : ''}
              </span>
            )}
          </div>
          {(questionFormat === 'subjective' ? displayedQuantity : Math.max(selectedIndicators.length, displayedQuantity)) >= 20 && (
            <span className="public-questions-impact-warning">
              Larger requests use more AI capacity. Review the scope before generating.
            </span>
          )}
          {step > 1 && mode === 'mock' && (
            <button type="button" className="public-questions-text-button" onClick={() => moveTo(1)}>
              Change scope
            </button>
          )}
        </div>
      )}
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
            onClick={resetSetup}
            disabled={loading}
            aria-label="Reset current setup"
          >
            <RefreshCw size={16} aria-hidden="true" /> Reset
          </button>
        )}

        {step === 1 && step1Summary && (
          <span className="public-questions-footer-summary" aria-live="polite">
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
              disabled={loading}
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
    </div>
  );
}
