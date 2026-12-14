import assert from 'node:assert/strict';
import test from 'node:test';
import { coverageOverrideKey, isCoverageOutcomeCountValid, isExemplarCoverageRequested, resolveCoverageOutcomes, teacherCoverageOutcomesForRetry } from './coverageOutcomes.js';

test('exemplar coverage requires an explicit all-exemplars choice', () => {
  assert.equal(isExemplarCoverageRequested('single', ['One', 'Two']), false);
  assert.equal(isExemplarCoverageRequested('all', ['One', 'Two']), true);
  assert.equal(isExemplarCoverageRequested('all', []), false);
});

test('coverage permits no outcome, one shared outcome, or one per exemplar', () => {
  const exemplars = Array(6).fill('Exemplar');
  for (const count of [0, 1, 6]) assert.equal(isCoverageOutcomeCountValid(Array(count).fill('Outcome'), exemplars), true);
  for (const count of [2, 5, 7]) assert.equal(isCoverageOutcomeCountValid(Array(count).fill('Outcome'), exemplars), false);
  assert.equal(isCoverageOutcomeCountValid([''], exemplars), false);
});

test('one shared outcome applies to every exemplar, except explicit overrides', () => {
  const exemplars = ['First activity', 'Second activity', 'Third activity'];
  const overrides = { [coverageOverrideKey(1, exemplars[1])]: '  Specific outcome.  ' };
  assert.deepEqual(resolveCoverageOutcomes(['Shared outcome.'], exemplars, overrides), [
    'Shared outcome.', 'Specific outcome.', 'Shared outcome.',
  ]);
});

test('retry preserves saved teacher outcomes and does not invent missing ones', () => {
  const plan = {
    performance_indicators_source: 'teacher',
    exemplar_lessons: [
      { performance_indicators: ['Shared'] },
      { performance_indicators: ['Changed'] },
    ],
  };
  assert.deepEqual(teacherCoverageOutcomesForRetry(plan), ['Shared', 'Changed']);
  assert.equal(teacherCoverageOutcomesForRetry({ ...plan, exemplar_lessons: [{ performance_indicators: [] }] }), null);
  assert.equal(teacherCoverageOutcomesForRetry({ ...plan, performance_indicators_source: 'ai' }), undefined);
});

test('empty and existing per-exemplar outcomes remain unchanged', () => {
  const exemplars = ['One', 'Two'];
  assert.deepEqual(resolveCoverageOutcomes([], exemplars), []);
  assert.deepEqual(resolveCoverageOutcomes(['First', 'Second'], exemplars), ['First', 'Second']);
  assert.deepEqual(resolveCoverageOutcomes(['Shared'], exemplars, {
    [coverageOverrideKey(0, exemplars[0])]: ' ',
  }), ['Shared', 'Shared']);
});
