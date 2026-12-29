import {
  LEARNER_NOTES_STEPS,
  LESSON_PLAN_STEPS,
  WIZARD_STEP_VERSION,
} from './constants.js';

export function getVisibleWizardSteps({
  isLearnerNotes = false,
  skipMaterialTypeStep = false,
} = {}) {
  if (!isLearnerNotes) return LESSON_PLAN_STEPS;
  if (skipMaterialTypeStep) {
    return LEARNER_NOTES_STEPS.filter((step) => step.id !== 1);
  }
  return LEARNER_NOTES_STEPS;
}

export function resolveInitialWizardStep({
  initialDraft = null,
  rawSearchStep = null,
  isLearnerNotes = false,
  skipMaterialTypeStep = false,
} = {}) {
  const defaultStep = (isLearnerNotes && skipMaterialTypeStep) ? 2 : 1;
  const s = Number.isInteger(initialDraft?.activeStep)
    ? initialDraft.activeStep
    : rawSearchStep;
  const restoredStep = initialDraft?.wizardStepVersion === WIZARD_STEP_VERSION
    ? s
    : s === 1 || s === 2
      ? s
      : s === 3 || s === 4 || s === 5
        ? 3
        : s === 6
          ? 4
          : s === 7
            ? 5
            : s === 8
              ? 6
              : s === 9
                ? 7
                : s;
  if (isLearnerNotes && [3, 4, 5, 6].includes(restoredStep)) {
    return 4;
  }
  if (isLearnerNotes && restoredStep === 7) return 7;
  if (isLearnerNotes && skipMaterialTypeStep && restoredStep === 1) return 2;
  if (!isLearnerNotes && restoredStep === 5) return 6;
  return (restoredStep >= 1 && restoredStep <= 7) ? restoredStep : defaultStep;
}

export function resolveTargetWizardStep(step, {
  isLearnerNotes = false,
  skipMaterialTypeStep = false,
} = {}) {
  const targetStep = isLearnerNotes
    ? ({ 3: 2, 4: 4, 5: 4, 6: 7, 7: 7, 8: 7, 9: 7 }[step] || step)
    : (step === 5 ? 6 : step);
  if (isLearnerNotes && skipMaterialTypeStep && targetStep === 1) {
    return 2;
  }
  return targetStep;
}

export function resolveSearchParamWizardStep(rawParam, {
  isLearnerNotes = false,
  skipMaterialTypeStep = false,
} = {}) {
  const defaultStep = (isLearnerNotes && skipMaterialTypeStep) ? 2 : 1;
  const paramStep = rawParam ? Number(rawParam) : defaultStep;
  const clampedStep = paramStep >= 1 && paramStep <= 9 ? paramStep : defaultStep;
  return resolveTargetWizardStep(clampedStep, {
    isLearnerNotes,
    skipMaterialTypeStep,
  });
}
