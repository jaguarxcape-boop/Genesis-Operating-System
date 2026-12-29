import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Sparkles,
  Users,
} from 'lucide-react';
import { playSound } from '../../../../utils/soundEngine';

const DURATION_PRESETS = [30, 45, 60, 80, 90];

export default function Step7ClassDetails({
  classSize,
  setClassSize,
  classSizeInputRef,
  durationMinutes = 60,
  setDurationMinutes,
  durationInputRef,
  teacherNotes,
  setTeacherNotes,
  activeReviewError = null,
  isStep7Valid,
  goToStep,
}) {
  const localDurationInputRef = useRef(null);
  const resolvedDurationRef = durationInputRef || localDurationInputRef;

  const rawClassSize = String(classSize ?? '').trim();
  const parsedClassSize = rawClassSize === '' ? NaN : Number(rawClassSize);
  const isClassSizeValid = Number.isInteger(parsedClassSize) && parsedClassSize >= 5 && parsedClassSize <= 100;

  const rawDuration = String(durationMinutes ?? '').trim();
  const parsedDuration = rawDuration === '' ? NaN : Number(rawDuration);
  const isDurationValid = Number.isInteger(parsedDuration) && parsedDuration >= 30 && parsedDuration <= 120;
  const isPresetDuration = Number.isInteger(parsedDuration) && DURATION_PRESETS.includes(parsedDuration);

  const [customDurationSelected, setCustomDurationSelected] = useState(!isPresetDuration);
  const showCustomDurationInput = (
    customDurationSelected ||
    !isPresetDuration ||
    activeReviewError?.focusSubfield === 'duration_minutes'
  );

  const addSuggestion = (suggestion) => {
    if (!teacherNotes.includes(suggestion)) {
      setTeacherNotes((current) => (current ? `${current}, ${suggestion}` : suggestion));
    }
  };

  const handleSelectDurationPreset = (minutes) => {
    playSound('select');
    setCustomDurationSelected(false);
    setDurationMinutes?.(minutes);
  };

  const handleSelectCustomDuration = () => {
    playSound('select');
    setCustomDurationSelected(true);
    window.requestAnimationFrame(() => {
      resolvedDurationRef.current?.focus();
      resolvedDurationRef.current?.select?.();
    });
  };

  return (
    <div className="wizard-step-container">
      <div className="compact-field-card weekly-class-guidance-card">
        <div className="field-card-label-row">
          <div className="field-card-icon field-card-icon--blue"><Users size={18} aria-hidden="true" /></div>
          <span className="field-card-title">Class details</span>
          {isClassSizeValid && isDurationValid ? (
            <span className="field-card-pill field-card-pill--success">
              <Check size={12} strokeWidth={2.8} aria-hidden="true" /> {parsedClassSize} learners · {parsedDuration} min
            </span>
          ) : (
            <span className="field-card-pill field-card-pill--red">
              <AlertCircle size={12} strokeWidth={2.4} aria-hidden="true" /> * Required
            </span>
          )}
        </div>

        <div className="selector-grid class-details-primary-grid mb-3">
          {/* Number of learners */}
          <div className="selector-field">
            <label className="selector-label" htmlFor="planner-class-size">Number of learners</label>
            <div className="touch-stepper-wrap">
              <button
                type="button"
                className="touch-stepper-btn"
                onClick={() => setClassSize((current) => Math.max(5, (Number(current) || 35) - 1))}
                aria-label="Decrease class size"
              >
                &minus;
              </button>
              <input
                ref={classSizeInputRef}
                id="planner-class-size"
                type="number"
                inputMode="numeric"
                min="5"
                max="100"
                value={classSize}
                aria-invalid={!isClassSizeValid}
                onChange={(event) => setClassSize(event.target.value)}
                className="logistics-input touch-stepper-input"
              />
              <button
                type="button"
                className="touch-stepper-btn"
                onClick={() => setClassSize((current) => Math.min(100, (Number(current) || 35) + 1))}
                aria-label="Increase class size"
              >
                +
              </button>
            </div>
            <p className={`selector-hint${!isClassSizeValid ? ' selector-hint--error' : ''}`}>
              Enter a whole number from 5 to 100.
            </p>
          </div>

          {/* Lesson duration presets + custom */}
          <div className="selector-field class-details-duration-field">
            <span className="selector-label" id="planner-duration-label">
              <Clock size={14} aria-hidden="true" />
              <span>Lesson duration</span>
            </span>
            <div
              className="duration-presets-group"
              role="group"
              aria-labelledby="planner-duration-label"
            >
              {DURATION_PRESETS.map((minutes) => {
                const selected = !showCustomDurationInput && parsedDuration === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    className={`duration-preset-btn${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => handleSelectDurationPreset(minutes)}
                  >
                    <span>{minutes} min</span>
                    {selected && <Check size={14} strokeWidth={2.8} aria-hidden="true" />}
                  </button>
                );
              })}
              <button
                type="button"
                className={`duration-preset-btn duration-preset-btn--custom${showCustomDurationInput ? ' is-selected' : ''}`}
                aria-pressed={showCustomDurationInput}
                onClick={handleSelectCustomDuration}
              >
                <span>Custom</span>
              </button>
            </div>

            {showCustomDurationInput ? (
              <div className="duration-custom-input-wrap">
                <label className="sr-only" htmlFor="planner-duration">Custom lesson duration in minutes</label>
                <div className="duration-custom-input-row">
                  <input
                    ref={resolvedDurationRef}
                    id="planner-duration"
                    type="number"
                    inputMode="numeric"
                    min="30"
                    max="120"
                    step="5"
                    value={durationMinutes}
                    aria-invalid={!isDurationValid}
                    onChange={(event) => setDurationMinutes?.(event.target.value)}
                    className="logistics-input duration-custom-input"
                    placeholder="e.g. 70"
                  />
                  <span className="duration-custom-unit" aria-hidden="true">minutes</span>
                </div>
                <p className={`selector-hint${!isDurationValid ? ' selector-hint--error' : ''}`}>
                  Enter a whole number from 30 to 120 minutes.
                </p>
              </div>
            ) : (
              <p className="selector-hint">
                Each lesson will be paced to {parsedDuration} minutes. The AI chooses 1–5 lessons from your performance indicators.
              </p>
            )}
          </div>
        </div>

        <label className="selector-label" htmlFor="planner-teacher-notes">Optional teaching guidance</label>
        <textarea
          id="planner-teacher-notes"
          rows={3}
          placeholder="Add a focus, learner support need, or practical approach..."
          value={teacherNotes}
          onChange={(event) => setTeacherNotes(event.target.value)}
          className="logistics-input"
          style={{ width: '100%', resize: 'vertical' }}
        />

        <details className="weekly-review-guidance">
          <summary>Quick suggestions</summary>
          <div className="exemplar-chips-row mt-2">
            <div className="chips-list">
              {['Focus on slow learners', 'Hands-on group activities', 'Outdoor discovery & real specimens', 'Use improvised local materials', 'STEM inquiry method'].map((suggestion) => (
                <button key={suggestion} type="button" className="exemplar-chip" onClick={() => addSuggestion(suggestion)}>
                  <Sparkles size={11} aria-hidden="true" /><span>{suggestion}</span>
                </button>
              ))}
            </div>
          </div>
        </details>
      </div>

      <div className="wizard-step-footer step-footer-split mt-4">
        <button type="button" className="btn-wizard-back" onClick={() => goToStep(4)}>
          <ArrowLeft size={16} aria-hidden="true" /><span>Back to Indicators</span>
        </button>
        <button type="button" className="btn-wizard-next" disabled={!isStep7Valid} onClick={() => goToStep(7)}>
          <span>Review plan</span><ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
