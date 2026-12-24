import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import { PRINT_SVG_STYLE, createQuestionDocument } from './questionWordExport.js';
import { isValidQuestionVisual } from './questionVisual.js';

test('exports edited questions and options followed by a separate answer key', async () => {
  const blob = await createQuestionDocument({
    indicator: { subject: 'Computing', level: 'JHS 1', code: 'B8.1' },
    questions: [
      { question_text: 'Edited question?', options: { A: 'First', B: 'Second' }, correct_answer: 'B', explanation: 'Because it is correct.' },
      { question_text: 'Another question?', options: { A: 'Yes', B: 'No' }, correct_answer: 'A', explanation: '' },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Computing/);
  assert.match(xml, /1\. Edited question\?/);
  assert.match(xml, /B\. Second/);
  assert.match(xml, /2\. Another question\?/);
  const answerKey = xml.indexOf('Answer key');
  assert.ok(answerKey > xml.indexOf('2. Another question?'));
  assert.match(xml.slice(answerKey), /1\. B/);
  assert.match(xml.slice(answerKey), /Because it is correct\./);
  assert.match(xml.slice(answerKey), /2\. A/);
  assert.match(xml, /w:pageBreakBefore/);
});

test('PRINT_SVG_STYLE includes print-safe stroke and fill:none rules for function_graph curves and asymptotes', () => {
  assert.match(PRINT_SVG_STYLE, /\.qv-curve-2\s*\{[^}]*fill:\s*none[^}]*stroke:/);
  assert.match(PRINT_SVG_STYLE, /\.qv-curve-3\s*\{[^}]*fill:\s*none[^}]*stroke:/);
  assert.match(PRINT_SVG_STYLE, /\.qv-asymptote\s*\{[^}]*fill:\s*none[^}]*stroke:/);
});

test('exports table visuals as bordered Word tables with header row', async () => {
  const blob = await createQuestionDocument({
    indicator: { subject: 'Mathematics', level: 'JHS 2', code: 'B8.4.1.1.3' },
    questions: [
      {
        question_text: 'Use the frequency table to find the modal score.',
        options: { A: '4', B: '5', C: '6', D: '7' },
        correct_answer: 'B',
        explanation: 'Score 5 has the highest frequency.',
        visual: {
          version: 1,
          type: 'table',
          headers: ['Score', 'Frequency'],
          rows: [['4', '2'], ['5', '6'], ['6', '3']],
        },
      },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:tbl>/);
  assert.match(xml, /<w:tblHeader\/>/);
  assert.match(xml, /<w:tr>/);
  assert.match(xml, /<w:tc>/);
  assert.match(xml, /Score/);
  assert.match(xml, /Frequency/);
  assert.match(xml, /F3F4F6/);
});

test('preserves function_graph titles/legends and dual triangle scale notes in Word export', async () => {
  const blob = await createQuestionDocument({
    indicator: { subject: 'Additional Mathematics', level: 'SHS 3', code: '3.2.2.L1.1' },
    questions: [
      {
        question_text: 'Find the amplitude of the function shown.',
        options: { A: '1', B: '2', C: '3', D: '4' },
        correct_answer: 'B',
        explanation: 'Maximum value is 2.',
        visual: {
          version: 1,
          type: 'function_graph',
          title: 'Trigonometric Waves',
          x_unit: 'degrees',
          x_min: 0,
          x_max: 360,
          x_step: 90,
          y_min: -3,
          y_max: 3,
          y_step: 1,
          curves: [
            { kind: 'sin', a: 2, label: 'y = 2 sin θ' },
            { kind: 'cos', a: 1, label: 'y = cos θ' },
          ],
          asymptotes: [90],
        },
      },
      {
        question_text: 'In the diagram below, triangle ABC is similar to triangle DEF. Find x.',
        options: { A: '6 cm', B: '9 cm', C: '12 cm', D: '15 cm' },
        correct_answer: 'B',
        explanation: 'Scale factor is 1.5.',
        visual: {
          version: 1,
          type: 'triangle_diagram',
          variant: 'scalene',
          vertices: { A: 'A', B: 'B', C: 'C' },
          sides: { AB: '4 cm', BC: '6 cm', AC: '5 cm' },
          second_triangle: {
            variant: 'scalene',
            scale: 1.35,
            vertices: { A: 'D', B: 'E', C: 'F' },
            sides: { AB: '6 cm', BC: 'x', AC: '7.5 cm' },
          },
        },
      },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Trigonometric Waves/);
  assert.match(xml, /y = 2 sin θ/);
  assert.match(xml, /y = cos θ/);
  assert.match(xml, /Not drawn to scale/);
});

test('isValidQuestionVisual supports fraction_bars, shaded_per_row, and 10x10 shaded_grid', () => {
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'shaded_grid',
      mode: 'fraction_bars',
      rows: 3,
      columns: 5,
      shaded_per_row: [2, 2, 2],
    }),
    true,
  );
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'shaded_grid',
      mode: 'fraction_bars',
      rows: 3,
      columns: 5,
      shaded_per_row: [2, 2, 2],
      shaded: 6,
    }),
    true,
  );
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'shaded_grid',
      mode: 'fraction_bars',
      rows: 3,
      columns: 5,
      shaded_per_row: [2, 2, 2],
      shaded: 5,
    }),
    false,
  );
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'shaded_grid',
      rows: 10,
      columns: 10,
      shaded: 35,
    }),
    true,
  );
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'shaded_grid',
      rows: 11,
      columns: 10,
      shaded: 35,
    }),
    false,
  );
  assert.match(PRINT_SVG_STYLE, /\.qv-bar-outline/);
});
