import assert from 'node:assert/strict';
import test from 'node:test';
import { indicatorIdsForStrand, indicatorIdsForSubStrand, nextCurriculumIndicator, suggestedQuestionCount, updateIndicatorsForStrand } from './questionCoverage.js';
import { areQuestionOptionsDefault } from './QuestionGenerator/constants.js';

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

test('finds the next indicator across curriculum boundaries', () => {
  const tree = { strands: [
    { name: 'Numbers', sub_strands: [{ name: 'Counting', content_standards: [
      { code: 'A', indicators: [{ id: 1, code: 'A1' }, { id: 2, code: 'A2' }] },
      { code: 'B', indicators: [{ id: 3, code: 'B1', description: 'Next topic' }] },
    ] }] },
    { name: 'Shapes', sub_strands: [{ name: 'Geometry', content_standards: [
      { code: 'C', indicators: [{ id: 4, code: 'C1' }] },
    ] }] },
  ] };
  assert.equal(nextCurriculumIndicator(tree, 'A1', 'Maths', 'Basic 5').code, 'A2');
  assert.deepEqual(nextCurriculumIndicator(tree, 'A2', 'Maths', 'Basic 5'), {
    id: 3, code: 'B1', description: 'Next topic', strand: 'Numbers',
    sub_strand: 'Counting', standard: 'B', subject: 'Maths', level: 'Basic 5',
  });
  assert.equal(nextCurriculumIndicator(tree, 'B1', 'Maths', 'Basic 5').code, 'C1');
  assert.equal(nextCurriculumIndicator(tree, 'C1', 'Maths', 'Basic 5'), null);
  assert.equal(nextCurriculumIndicator(tree, 'missing', 'Maths', 'Basic 5'), null);
});

test('selects multiple whole strands while preserving refinements in other strands', () => {
  const first = updateIndicatorsForStrand([99], [1, 2], true, true);
  const combined = updateIndicatorsForStrand(first, [3, 4], true, false);
  const refined = combined.filter((id) => id !== 4);
  assert.deepEqual(combined, [1, 2, 3, 4]);
  assert.deepEqual(updateIndicatorsForStrand(refined, [1, 2], false, false), [3]);
  assert.deepEqual(updateIndicatorsForStrand(refined, [3, 4], true, false), [1, 2, 3, 4]);
});

test('only treats the current question options as default when all settings match', () => {
  const defaults = {
    questionFormat: 'multiple_choice', quantity: '8', difficulty: 'core',
    bloom: [5, 3, 4], defaultQuestionQuantity: 8,
  };
  assert.equal(areQuestionOptionsDefault(defaults), true);
  assert.equal(areQuestionOptionsDefault({ ...defaults, quantity: 5 }), false);
  assert.equal(areQuestionOptionsDefault({ ...defaults, questionFormat: 'subjective' }), false);
  assert.equal(areQuestionOptionsDefault({ ...defaults, difficulty: 'foundation' }), false);
  assert.equal(areQuestionOptionsDefault({ ...defaults, bloom: [3, 4] }), false);
  assert.equal(areQuestionOptionsDefault({ ...defaults, bloom: [3, 4, 5, 6] }), false);
});
