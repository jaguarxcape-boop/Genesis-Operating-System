import React from 'react';
import {
  ArrowLeft, ArrowRight, LoaderCircle, RefreshCw, Sparkles,
} from 'lucide-react';
import { SINGLE_STAGES } from './constants';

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
  totalMarks = 60,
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
    ? Math.max(1, Math.min(40, Math.round(Number(totalMarks) / 15) || 4))
    : step === 1 ? suggestedQuantity : Number(quantity);
  const quantityLabel = questionFormat === 'subjective' ? 'main question' : 'question';

  return (
    <div className="public-questions-actions public-questions-workflow-actions">
      {selectedIndicators.length > 0 && (
        <div className="public-questions-impact-summary" role="group" aria-label="Generation impact summary" aria-live="polite" tabIndex={-1}>
          <div>
            <strong>
              {questionFormat === 'subjective' ? `Questions 1–${displayedQuantity}` : `${displayedQuantity} ${quantityLabel}${displayedQuantity === 1 ? '' : 's'}`}
            </strong>
            <span>{selectedIndicators.length} indicator{selectedIndicators.length === 1 ? '' : 's'} selected</span>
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
                : mode === 'mock' && !coverageMode
            ? 'Choose how to select your coverage to continue.'
            : mode === 'mock' && coverageMode === 'strand' && !wholeStrands.length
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
            <ArrowLeft size={18} aria-hidden="true" /> Back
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

        <button
          type="button"
          onClick={resetSetup}
          disabled={loading}
          aria-label="Reset current setup"
        >
          <RefreshCw size={16} aria-hidden="true" /> Reset
        </button>

        {(step !== 1 || mode !== 'single' || singleStage === 'indicator') && (
          step < 3 ? (
            <button
              className="primary"
              type="button"
              aria-label={`Continue to ${step === 1 ? 'question options' : 'review'}`}
              aria-describedby={step === 1 && !selectionValid ? 'question-selection-hint' : step === 2 && !quantityValid ? 'question-count-hint' : undefined}
              disabled={loading || (step === 1 && mode !== 'mock' && !selectionValid)}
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
                ? `Generate paper (${Number(totalMarks)} marks)`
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
