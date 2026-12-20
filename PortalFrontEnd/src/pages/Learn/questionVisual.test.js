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
    { version: 1, type: 'venn_diagram', sets: 2, labels: ['M', 'S'], regions: { a_only: 12, ab: 5, b_only: 8, outside: 3 }, shaded: ['ab'] },
    { version: 1, type: 'coordinate_graph', x_min: -4, x_max: 4, y_min: -4, y_max: 4, step: 1, points: [{ x: 1, y: 2, label: 'A' }], lines: [{ x1: -2, y1: -4, x2: 2, y2: 4 }], show_slope_triangle: true },
    { version: 1, type: 'triangle_diagram', variant: 'right', right_angle_at: 'B', sides: { AB: '3 cm', BC: '4 cm', AC: 'x' } },
    { version: 1, type: 'mensuration_shape', shape: 'cylinder', dimensions: { radius: '7 cm', height: '10 cm' } },
    { version: 1, type: 'angle_diagram', variant: 'parallel_transversal', angles: ['110°', 'x'] },
    { version: 1, type: 'pie_chart', title: 'Fruit', slices: [{ label: 'Mango', value: 90, display: '90°' }, { label: 'Apple', value: 270 }] },
    { version: 1, type: 'line_graph', title: 'Distance', x_label: 'Time (h)', y_label: 'Distance (km)', points: [{ x: 0, y: 0 }, { x: 2, y: 80 }] },
  ]) assert.equal(isValidQuestionVisual(visual), true);
  for (const visual of [
    { version: 1, type: 'shaded_grid', rows: 2, columns: 2, shaded: 5 },
    { version: 1, type: 'table', headers: ['A', 'B'], rows: [['A']] },
    { version: 1, type: 'bar_chart', title: 'Test', value_label: 'Count', bars: [{ label: 'A', value: -1 }] },
    { version: 1, type: 'image', url: 'https://example.test/image' },
    { version: 1, type: 'number_line', start: 0, end: 10, step: 2, points: [{ label: 'A', value: 3 }] },
    { version: 1, type: 'venn_diagram', sets: 2, labels: ['M'], regions: { a_only: 5 } },
    { version: 1, type: 'coordinate_graph', x_min: 5, x_max: 2, y_min: 0, y_max: 5, points: [{ x: 3, y: 1 }] },
    { version: 1, type: 'triangle_diagram', variant: 'right', sides: { XY: '5 cm' } },
    { version: 1, type: 'mensuration_shape', shape: 'hexagon', dimensions: { side: '5 cm' } },
    { version: 1, type: 'pie_chart', title: 'Fruit', slices: [{ label: 'Mango', value: 0 }, { label: 'Apple', value: 10 }] },
  ]) assert.equal(isValidQuestionVisual(visual), false);
});

test('blocks a missing or invalid referenced figure without blocking text-only questions', () => {
  assert.equal(questionVisualUnavailable({ question_text: 'What fraction of the shape below is shaded?' }), true);
  assert.equal(questionVisualUnavailable({ question_text: 'What is a shape?' }), false);
  assert.equal(questionVisualUnavailable({ question_text: 'What is shown?', visual: { type: 'unknown' } }), true);
  assert.equal(questionVisualUnavailable({ question_text: 'What fraction of the shape below is shaded?', visual: { version: 1, type: 'shaded_grid', rows: 2, columns: 2, shaded: 2 } }), false);
  assert.equal(isValidPracticeQuestion({ question_text: 'What is shown?', options: { A: 'A', B: 'B', C: 'C', D: 'D' }, correct_answer: 'A', explanation: 'Explanation', visual: { type: 'unknown' } }), false);
});
