import assert from 'node:assert/strict';
import test from 'node:test';
import { WIZARD_STEP_VERSION } from './constants.js';
import {
  getVisibleWizardSteps,
  resolveInitialWizardStep,
  resolveSearchParamWizardStep,
  resolveTargetWizardStep,
} from './wizardSteps.js';

test('fresh learner notes with skipMaterialTypeStep starts on step 2 with 3 visible steps', () => {
  const visible = getVisibleWizardSteps({
    isLearnerNotes: true,
    skipMaterialTypeStep: true,
  });
  assert.deepEqual(visible.map((step) => step.id), [2, 4, 7]);

  const initialStep = resolveInitialWizardStep({
    initialDraft: null,
    rawSearchStep: null,
    isLearnerNotes: true,
    skipMaterialTypeStep: true,
  });
  assert.equal(initialStep, 2);
});

test('saved learner notes draft on step 1 clamps to step 2 when skipMaterialTypeStep is true', () => {
  const initialStep = resolveInitialWizardStep({
    initialDraft: { wizardStepVersion: WIZARD_STEP_VERSION, activeStep: 1 },
    rawSearchStep: null,
    isLearnerNotes: true,
    skipMaterialTypeStep: true,
  });
  assert.equal(initialStep, 2);
});

test('saved learner notes drafts on steps 4 and 7 restore accurately', () => {
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: { wizardStepVersion: WIZARD_STEP_VERSION, activeStep: 4 },
      isLearnerNotes: true,
      skipMaterialTypeStep: true,
    }),
    4,
  );
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: { wizardStepVersion: WIZARD_STEP_VERSION, activeStep: 7 },
      isLearnerNotes: true,
      skipMaterialTypeStep: true,
    }),
    7,
  );
});

test('empty step search param resolves to 2 when skipping step 1, and 1 otherwise', () => {
  assert.equal(
    resolveSearchParamWizardStep(null, {
      isLearnerNotes: true,
      skipMaterialTypeStep: true,
    }),
    2,
  );
  assert.equal(
    resolveSearchParamWizardStep('', {
      isLearnerNotes: true,
      skipMaterialTypeStep: true,
    }),
    2,
  );
  assert.equal(
    resolveSearchParamWizardStep(null, {
      isLearnerNotes: true,
      skipMaterialTypeStep: false,
    }),
    1,
  );
  assert.equal(
    resolveSearchParamWizardStep(null, {
      isLearnerNotes: false,
      skipMaterialTypeStep: false,
    }),
    1,
  );
});

test('resolveTargetWizardStep clamps step 1 to 2 for learner notes when skipping step 1', () => {
  assert.equal(
    resolveTargetWizardStep(1, {
      isLearnerNotes: true,
      skipMaterialTypeStep: true,
    }),
    2,
  );
  assert.equal(
    resolveTargetWizardStep(1, {
      isLearnerNotes: true,
      skipMaterialTypeStep: false,
    }),
    1,
  );
  assert.equal(
    resolveTargetWizardStep(1, {
      isLearnerNotes: false,
      skipMaterialTypeStep: true,
    }),
    1,
  );
});

test('lesson plan and non-skipped learner notes retain step 1 and start on step 1', () => {
  assert.deepEqual(
    getVisibleWizardSteps({ isLearnerNotes: false, skipMaterialTypeStep: true }).map((step) => step.id),
    [1, 2, 3, 4, 6, 7],
  );
  assert.deepEqual(
    getVisibleWizardSteps({ isLearnerNotes: true, skipMaterialTypeStep: false }).map((step) => step.id),
    [1, 2, 4, 7],
  );
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: null,
      rawSearchStep: null,
      isLearnerNotes: false,
      skipMaterialTypeStep: true,
    }),
    1,
  );
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: null,
      rawSearchStep: null,
      isLearnerNotes: true,
      skipMaterialTypeStep: false,
    }),
    1,
  );
});

test('legacy step 5 (Teaching Time) drafts, targets, and search params redirect cleanly to step 6 (Class Details)', () => {
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: { wizardStepVersion: WIZARD_STEP_VERSION, activeStep: 5 },
      rawSearchStep: null,
      isLearnerNotes: false,
    }),
    6,
  );
  assert.equal(
    resolveInitialWizardStep({
      initialDraft: { wizardStepVersion: 5, activeStep: 7 },
      rawSearchStep: null,
      isLearnerNotes: false,
    }),
    6,
  );
  assert.equal(
    resolveTargetWizardStep(5, { isLearnerNotes: false }),
    6,
  );
  assert.equal(
    resolveSearchParamWizardStep('5', { isLearnerNotes: false }),
    6,
  );
});
