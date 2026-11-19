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
  coverageMode,
  wholeStrands,
  loading,
  setSingleSearch,
  switchMode,
  goToSingleStage,
  moveTo,
  resetSetup,
  generate,
  playNavigate,
}) {
  if (!mode || step >= 4) return null;

  return (
    <div className="public-questions-actions public-questions-workflow-actions">
      {step === 1 && (mode !== 'single' || singleStage === 'indicator') && !selectionValid && (
        <p id="question-selection-hint" className="public-questions-action-hint">
          {mode === 'mock' && selectedIndicators.length > 40
            ? `Remove ${selectedIndicators.length - 40} indicator${selectedIndicators.length - 40 === 1 ? '' : 's'} to continue.`
            : mode === 'mock' && (!coverageMode || (coverageMode === 'strand' && !wholeStrands.length))
            ? 'Choose how to select your coverage to continue.'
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
                setSingleSearch('');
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
              disabled={step === 1 ? !selectionValid : !quantityValid}
              onClick={() => moveTo(step + 1)}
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
                  Generate questions <Sparkles size={18} aria-hidden="true" />
                </>
              )}
            </button>
          )
        )}
      </div>
    </div>
  );
}
