import assert from 'node:assert/strict';
import test from 'node:test';
import { indicatorIdsForStrand, indicatorIdsForSubStrand, suggestedQuestionCount, updateIndicatorsForStrand } from './questionCoverage.js';

test('collects every indicator in a strand without duplicates', () => {
  const sub = { content_standards: [{ indicators: [{ id: 1 }, { id: 2 }] }, { indicators: [{ id: 2 }, { id: 3 }] }] };
  const strand = { sub_strands: [sub, { content_standards: [{ indicators: [{ id: 4 }] }] }] };
  assert.deepEqual(indicatorIdsForSubStrand(sub), [1, 2, 3]);
  assert.deepEqual(indicatorIdsForStrand(strand), [1, 2, 3, 4]);
  assert.deepEqual(indicatorIdsForStrand({ sub_strands: [] }), []);
});

test('suggests enough questions for coverage within the supported range', () => {
  assert.equal(suggestedQuestionCount(1), 5);
  assert.equal(suggestedQuestionCount(12), 12);
  assert.equal(suggestedQuestionCount(45), 40);
});

test('selects multiple whole strands while preserving refinements in other strands', () => {
  const first = updateIndicatorsForStrand([99], [1, 2], true, true);
  const combined = updateIndicatorsForStrand(first, [3, 4], true, false);
  const refined = combined.filter((id) => id !== 4);
  assert.deepEqual(combined, [1, 2, 3, 4]);
  assert.deepEqual(updateIndicatorsForStrand(refined, [1, 2], false, false), [3]);
  assert.deepEqual(updateIndicatorsForStrand(refined, [3, 4], true, false), [1, 2, 3, 4]);
});
