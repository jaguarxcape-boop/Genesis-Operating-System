import assert from 'node:assert/strict';
import test from 'node:test';
import { isValidQuestionVisual, questionVisualUnavailable } from './questionVisual.js';
import { isValidPracticeQuestion } from './learnerPracticeCache.js';

test('accepts supported visuals and rejects invalid, unknown or oversized data', () => {
  for (const visual of [
    { version: 1, type: 'shaded_grid', rows: 2, columns: 4, shaded: 3 },
    { version: 1, type: 'table', headers: ['Item', 'Count'], rows: [['Plants', '3']] },
    { version: 1, type: 'bar_chart', title: 'Plants', value_label: 'Count', bars: [{ label: 'Beans', value: 3 }] },
    { version: 1, type: 'sequence', steps: ['Seed', 'Plant'] },
    { version: 1, type: 'number_line', start: 0, end: 10, step: 2, points: [{ label: 'A', value: 4 }] },
  ]) assert.equal(isValidQuestionVisual(visual), true);
  for (const visual of [
    { version: 1, type: 'shaded_grid', rows: 2, columns: 2, shaded: 5 },
    { version: 1, type: 'table', headers: ['A', 'B'], rows: [['A']] },
    { version: 1, type: 'bar_chart', title: 'Test', value_label: 'Count', bars: [{ label: 'A', value: -1 }] },
    { version: 1, type: 'image', url: 'https://example.test/image' },
    { version: 1, type: 'number_line', start: 0, end: 10, step: 2, points: [{ label: 'A', value: 3 }] },
  ]) assert.equal(isValidQuestionVisual(visual), false);
});

test('blocks a missing or invalid referenced figure without blocking text-only questions', () => {
  assert.equal(questionVisualUnavailable({ question_text: 'What fraction of the shape below is shaded?' }), true);
  assert.equal(questionVisualUnavailable({ question_text: 'What is a shape?' }), false);
  assert.equal(questionVisualUnavailable({ question_text: 'What is shown?', visual: { type: 'unknown' } }), true);
  assert.equal(questionVisualUnavailable({ question_text: 'What fraction of the shape below is shaded?', visual: { version: 1, type: 'shaded_grid', rows: 2, columns: 2, shaded: 2 } }), false);
  assert.equal(isValidPracticeQuestion({ question_text: 'What is shown?', options: { A: 'A', B: 'B', C: 'C', D: 'D' }, correct_answer: 'A', explanation: 'Explanation', visual: { type: 'unknown' } }), false);
});
