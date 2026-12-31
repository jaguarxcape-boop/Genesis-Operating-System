import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDismissPatch,
  buildResetPatch,
  buildResumePatch,
  buildStepDonePatch,
  canResetOrientation,
  createEmptyOrientationState,
  getActiveOrientationStep,
  getFirstName,
  getNextOrientationTask,
  getProgressMetrics,
  readOrientationFromSearchParams,
  shouldShowOrientationPill,
  shouldShowWelcomeOrientation,
} from './orientationTracker.js';

import {
  clearOrientationHandoff,
  clearWelcomeIntroSeen,
  consumeOrientationHandoff,
  hasSeenWelcomeIntro,
  markWelcomeIntroSeen,
  peekOrientationHandoff,
  writeOrientationHandoff,
} from './orientationHandoff.js';
import { CONFETTI_CANNON_PARTICLES, BADGE_SPARKLE_RAYS } from './orientationMotion.js';

function makeMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeTeacherSession(teacherOrientation = undefined) {
  return {
    authenticated: true,
    onboarding_required: false,
    profile: {
      kind: 'teacher',
      display_name: 'Kofi Mensah',
      preferences: teacherOrientation ? { teacher_orientation: teacherOrientation } : {},
    },
  };
}

test('new teacher with no orientation state sees welcome orientation by default', () => {
  const session = makeTeacherSession();
  assert.equal(shouldShowWelcomeOrientation(session, 'teacher'), true);
  assert.equal(shouldShowOrientationPill(session, 'teacher'), false);
});

test('learner profile never sees teacher orientation', () => {
  const session = {
    authenticated: true,
    onboarding_required: false,
    profile: { kind: 'learner', display_name: 'Ama', preferences: {} },
  };
  assert.equal(shouldShowWelcomeOrientation(session, 'learner'), false);
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(), 'learner'), false);
});

test('progress tracker advances 0 -> 1 -> 2 -> 3 and completes cleanly', () => {
  let state = createEmptyOrientationState();
  assert.deepEqual(getProgressMetrics(state), {
    completedCount: 0,
    totalCount: 3,
    percent: 0,
    nextStepId: 'lesson_plan',
    isAllDone: false,
  });

  const p1 = buildStepDonePatch(state, 'lesson_plan', 'plan-1', '2026-12-30T10:00:00Z');
  assert.equal(p1.status, 'in_progress');
  state = { ...state, ...p1, steps: { ...state.steps, ...p1.steps } };
  assert.equal(getProgressMetrics(state).completedCount, 1);
  assert.equal(getProgressMetrics(state).percent, 33);
  assert.equal(getProgressMetrics(state).nextStepId, 'study_note');

  const p2 = buildStepDonePatch(state, 'study_note', 'note-1', '2026-12-30T10:01:00Z');
  assert.equal(p2.status, 'in_progress');
  state = { ...state, ...p2, steps: { ...state.steps, ...p2.steps } };
  assert.equal(getProgressMetrics(state).completedCount, 2);
  assert.equal(getProgressMetrics(state).percent, 67);
  assert.equal(getProgressMetrics(state).nextStepId, 'assessment');

  const p3 = buildStepDonePatch(state, 'assessment', 'quiz-1', '2026-12-30T10:02:00Z');
  assert.equal(p3.status, 'completed');
  assert.equal(p3.completed_at, '2026-12-30T10:02:00Z');
  state = { ...state, ...p3, steps: { ...state.steps, ...p3.steps } };
  assert.deepEqual(getProgressMetrics(state), {
    completedCount: 3,
    totalCount: 3,
    percent: 100,
    nextStepId: null,
    isAllDone: true,
  });
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(state), 'teacher'), false);
});

test('dismissing hides hub and enables compact resume pill; resuming restores hub', () => {
  const initial = createEmptyOrientationState();
  const dismissed = { ...initial, ...buildDismissPatch(initial, '2026-12-30T10:00:00Z') };
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(dismissed), 'teacher'), false);
  assert.equal(shouldShowOrientationPill(makeTeacherSession(dismissed), 'teacher'), true);

  const resumed = { ...dismissed, ...buildResumePatch(dismissed) };
  assert.equal(resumed.status, 'not_started');
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(resumed), 'teacher'), true);
});

test('reset patch clears all steps and re-enables welcome orientation', () => {
  const completed = {
    pack_id: 'science_b5_respiratory',
    status: 'completed',
    completed_at: '2026-12-30T10:02:00Z',
    steps: {
      lesson_plan: { done: true, done_at: '2026-12-30T10:00:00Z', artifact_ref: 'p1' },
      study_note: { done: true, done_at: '2026-12-30T10:01:00Z', artifact_ref: 'n1' },
      assessment: { done: true, done_at: '2026-12-30T10:02:00Z', artifact_ref: 'q1' },
    },
  };
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(completed), 'teacher'), false);
  assert.equal(canResetOrientation(makeTeacherSession(completed), 'teacher'), true);

  const resetPatch = buildResetPatch(completed);
  assert.equal(resetPatch.status, 'not_started');
  assert.equal(resetPatch.completed_at, null);
  assert.equal(resetPatch.dismissed_at, null);
  assert.equal(resetPatch.steps.lesson_plan.done, false);
  assert.equal(resetPatch.steps.study_note.done, false);
  assert.equal(resetPatch.steps.assessment.done, false);

  const afterReset = { ...completed, ...resetPatch, steps: resetPatch.steps };
  assert.equal(getProgressMetrics(afterReset).completedCount, 0);
  assert.equal(shouldShowWelcomeOrientation(makeTeacherSession(afterReset), 'teacher'), true);
});

test('readOrientationFromSearchParams detects redirect and ignores colliding step numbers', () => {
  const fromAssessment = new URLSearchParams('from=orientation&orientation_step=assessment&step=4');
  assert.deepEqual(readOrientationFromSearchParams(fromAssessment, 'assessment'), {
    isFromOrientation: true,
    orientationStep: 'assessment',
  });

  const fromNotes = new URLSearchParams('from=orientation&orientation_step=study_note&type=learner_notes');
  assert.deepEqual(readOrientationFromSearchParams(fromNotes, 'study_note'), {
    isFromOrientation: true,
    orientationStep: 'study_note',
  });

  const normalVisit = new URLSearchParams('type=learner_notes&step=2');
  assert.deepEqual(readOrientationFromSearchParams(normalVisit, 'study_note'), {
    isFromOrientation: false,
    orientationStep: 'study_note',
  });
});

test('getNextOrientationTask returns exact contextual label for every completion order', () => {
  const fresh = createEmptyOrientationState();
  // Currently doing lesson_plan -> next is study_note
  const afterPlan = getNextOrientationTask(fresh, 'lesson_plan');
  assert.equal(afterPlan.kind, 'next_step');
  assert.equal(afterPlan.step.id, 'study_note');
  assert.equal(afterPlan.label, 'Next: Create Study Notes');

  // Out of order: currently doing study_note first -> next is lesson_plan
  const afterNotesFirst = getNextOrientationTask(fresh, 'study_note');
  assert.equal(afterNotesFirst.kind, 'next_step');
  assert.equal(afterNotesFirst.step.id, 'lesson_plan');
  assert.equal(afterNotesFirst.label, 'Next: Create Lesson Plan');

  // 2 done (lesson_plan + study_note), currently finishing assessment -> claim badge
  const twoDone = {
    ...fresh,
    status: 'in_progress',
    steps: {
      lesson_plan: { done: true },
      study_note: { done: true },
      assessment: { done: false },
    },
  };
  const finalTask = getNextOrientationTask(twoDone, 'assessment');
  assert.equal(finalTask.kind, 'claim_badge');
  assert.equal(finalTask.label, 'Claim Ready to Teach Badge');

  // All 3 already done -> revisiting returns Back to Starter Kit
  const allDone = {
    ...fresh,
    status: 'completed',
    steps: {
      lesson_plan: { done: true },
      study_note: { done: true },
      assessment: { done: true },
    },
  };
  const revisit = getNextOrientationTask(allDone, 'lesson_plan');
  assert.equal(revisit.kind, 'return_hub');
  assert.equal(revisit.label, 'Back to Starter Kit');
});

test('orientation handoff tracks Just-Unlocked returns, TTL expiry, and sticky Finale state', () => {
  const storage = makeMockStorage();
  const t0 = 1_700_000_000_000;

  writeOrientationHandoff({ stepId: 'lesson_plan', prevCount: 0, nextCount: 1, isFinale: false }, storage, t0);
  assert.equal(peekOrientationHandoff(storage, t0 + 1000).stepId, 'lesson_plan');

  // Consuming a non-finale handoff removes it after returning
  const consumed = consumeOrientationHandoff(storage, t0 + 1000);
  assert.equal(consumed.nextCount, 1);
  assert.equal(peekOrientationHandoff(storage, t0 + 1000), null);

  // Stale non-finale handoffs (>5 min) expire cleanly
  writeOrientationHandoff({ stepId: 'study_note', prevCount: 1, nextCount: 2, isFinale: false }, storage, t0);
  assert.equal(peekOrientationHandoff(storage, t0 + 6 * 60 * 1000), null);

  // Finale handoff stays until explicitly cleared by "Enter my workspace"
  writeOrientationHandoff({ stepId: 'assessment', prevCount: 2, nextCount: 3, isFinale: true }, storage, t0);
  assert.equal(consumeOrientationHandoff(storage, t0 + 1000).isFinale, true);
  assert.equal(peekOrientationHandoff(storage, t0 + 2000).isFinale, true);
  clearOrientationHandoff(storage);
  assert.equal(peekOrientationHandoff(storage, t0 + 2000), null);
});

test('welcome intro seen flag tracks per-profile and clears cleanly on reset', () => {
  const storage = makeMockStorage();
  assert.equal(hasSeenWelcomeIntro('teacher-1', storage), false);
  markWelcomeIntroSeen('teacher-1', storage);
  assert.equal(hasSeenWelcomeIntro('teacher-1', storage), true);
  assert.equal(hasSeenWelcomeIntro('teacher-2', storage), false);
  clearWelcomeIntroSeen('teacher-1', storage);
  assert.equal(hasSeenWelcomeIntro('teacher-1', storage), false);
});

test('deterministic particle specs produce 32 dual-cannon confetti pieces and 8 sparkle rays', () => {
  assert.equal(CONFETTI_CANNON_PARTICLES.length, 32);
  assert.equal(CONFETTI_CANNON_PARTICLES.filter((p) => p.side === 'left').length, 16);
  assert.equal(CONFETTI_CANNON_PARTICLES.filter((p) => p.side === 'right').length, 16);
  assert.equal(BADGE_SPARKLE_RAYS.length, 8);
});

test('getActiveOrientationStep reveals tasks strictly one by one only after completion', () => {
  let state = createEmptyOrientationState();
  const s1 = getActiveOrientationStep(state);
  assert.equal(s1.step.id, 'lesson_plan');
  assert.equal(s1.stepNumber, 1);
  assert.equal(s1.totalSteps, 3);

  state = {
    ...state,
    steps: { ...state.steps, lesson_plan: { done: true } },
  };
  const s2 = getActiveOrientationStep(state);
  assert.equal(s2.step.id, 'study_note');
  assert.equal(s2.stepNumber, 2);

  state = {
    ...state,
    steps: { ...state.steps, study_note: { done: true } },
  };
  const s3 = getActiveOrientationStep(state);
  assert.equal(s3.step.id, 'assessment');
  assert.equal(s3.stepNumber, 3);

  state = {
    ...state,
    steps: { ...state.steps, assessment: { done: true } },
  };
  const done = getActiveOrientationStep(state);
  assert.equal(done.step, null);
});

test('getFirstName extracts first token safely', () => {
  assert.equal(getFirstName('Akosua Boateng'), 'Akosua');
  assert.equal(getFirstName(''), 'Teacher');
  assert.equal(getFirstName(null), 'Teacher');
});
