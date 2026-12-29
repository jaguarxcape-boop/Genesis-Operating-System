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

test('isValidQuestionVisual supports Number strand audit fixes (decimals, large bounds, floats, blank table cells, wide strips, rate graphs)', () => {
  // number_line decimals, large bounds, off-tick points
  assert.equal(isValidQuestionVisual({ version: 1, type: 'number_line', start: 0, end: 1, step: 0.25, points: [{ label: 'P', value: 0.25 }] }), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'number_line', start: 10000, end: 50000, step: 5000, points: [{ label: 'A', value: 25000 }] }), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'number_line', start: -100, end: 0, step: 20, points: [{ label: 'After rise', value: -45 }] }), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'number_line', start: 1, end: 20, step: 1, points: [] }), false);
  // bar_chart floats
  assert.equal(isValidQuestionVisual({ version: 1, type: 'bar_chart', title: 'Values', value_label: 'Dec', bars: [{ label: 'A', value: 0.375 }, { label: 'B', value: 0.75 }] }), true);
  // table blank cells
  assert.equal(isValidQuestionVisual({ version: 1, type: 'table', headers: ['T', 'O', 't', 'h'], rows: [['', '3', '7', '']] }), true);
  // shaded_grid 1x30 ratio strip vs 2x12 invalid
  assert.equal(isValidQuestionVisual({ version: 1, type: 'shaded_grid', rows: 1, columns: 30, shaded: 18 }), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'shaded_grid', rows: 2, columns: 12, shaded: 8 }), false);
  // function_graph proportional rate bounds
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'function_graph', x_unit: 'number',
    x_min: 0, x_max: 6, x_step: 1, y_min: 0, y_max: 360, y_step: 60,
    curves: [{ kind: 'linear', a: 90, b: 0, label: 'y = 90x' }],
  }), true);
  // headerless 10-column number-chart table
  assert.equal(isValidQuestionVisual({
    version: 1,
    type: 'table',
    headers: Array(10).fill(''),
    rows: [Array.from({ length: 10 }, (_, i) => String(i + 1))],
  }), true);
  // coordinate_graph wide proportional bounds
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'coordinate_graph',
    x_min: 0, x_max: 5, y_min: 0, y_max: 250, step: 1,
    points: [{ x: 0, y: 0, label: '(0,0)' }, { x: 4, y: 200, label: '(4,200)' }],
    lines: [{ x1: 0, y1: 0, x2: 5, y2: 250, label: 'y = 50x' }],
  }), true);
});

test('exports headerless number-chart table without <w:tblHeader/>', async () => {
  const blob = await createQuestionDocument({
    indicator: { subject: 'Mathematics', level: 'Basic 2', code: 'B2.1.1.1.2' },
    questions: [
      {
        question_text: 'Look at the number chart. What number is below 2?',
        options: { A: '1', B: '3', C: '12', D: '20' },
        correct_answer: 'C',
        explanation: 'Adding 10 moves down one row.',
        visual: {
          version: 1,
          type: 'table',
          headers: Array(10).fill(''),
          rows: [
            Array.from({ length: 10 }, (_, i) => String(i + 1)),
            Array.from({ length: 10 }, (_, i) => String(i + 11)),
          ],
        },
      },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /<w:tbl>/);
  assert.doesNotMatch(xml, /<w:tblHeader\/>/);
  assert.match(xml, /12/);
});

test('supports Algebra upgrades: cubic function_graph, coordinate_graph inequalities & 0.5 step, number_line inequality rays', () => {
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'function_graph', x_unit: 'number',
    x_min: -3, x_max: 3, x_step: 1, y_min: -10, y_max: 10, y_step: 2,
    curves: [{ kind: 'cubic', a: 1, b: -3, c: -1, d: 3, label: 'f(x) = x³ - 3x² - x + 3' }],
  }), true);
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'coordinate_graph',
    x_min: 0, x_max: 4, y_min: 0, y_max: 20, step: 0.5,
    inequalities: [{ a: -2, b: 1, op: '>=', c: -1 }, { a: 1, b: 1, op: '<=', c: 4 }],
  }), true);
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'number_line',
    start: -5, end: 5, step: 1, shading: 'right',
    points: [{ label: '', style: 'open', value: -2 }],
  }), true);
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'number_line',
    start: -5, end: 5, step: 1, shading: 'between',
    points: [{ label: '', style: 'closed', value: -3 }, { label: '', style: 'open', value: 2 }],
  }), true);
  assert.match(PRINT_SVG_STYLE, /\.qv-ineq-ray/);
  assert.match(PRINT_SVG_STYLE, /\.qv-point-open/);
});

test('supports Data strand upgrades: grouped bar_chart, GH¢ scatter coordinate_graph, 12-row table with footnote', async () => {
  assert.equal(isValidQuestionVisual({
    version: 1,
    type: 'bar_chart',
    title: 'Books Read',
    value_label: 'Books',
    legend: ['Boys', 'Girls'],
    bars: [
      { label: 'Mon', value: 12, group: 'Boys' },
      { label: 'Mon', value: 15, group: 'Girls' },
      { label: 'Tue', value: 15, group: 'Boys' },
      { label: 'Tue', value: 10, group: 'Girls' },
    ],
  }), true);
  assert.equal(isValidQuestionVisual({
    version: 1,
    type: 'bar_chart',
    title: 'Bad',
    value_label: 'Count',
    bars: [
      { label: 'Mon', value: 12, group: 'Boys' },
      { label: 'Mon', value: 15, group: 'Boys' },
    ],
  }), false);
  assert.equal(isValidQuestionVisual({
    version: 1,
    type: 'coordinate_graph',
    title: 'Income vs Savings',
    x_label: 'Income (GH¢)',
    y_label: 'Savings (GH¢)',
    x_min: 0,
    x_max: 20000,
    y_min: 0,
    y_max: 12000,
    step: 1000,
    points: Array.from({ length: 12 }, (_, i) => ({ x: (i + 1) * 1500, y: (i + 1) * 800, label: `P${i + 1}` })),
  }), true);
  const table12 = {
    version: 1,
    type: 'table',
    title: 'Eggs Collected',
    footnote: 'Key: each * represents 5 eggs.',
    headers: ['Day', 'Count'],
    rows: Array.from({ length: 12 }, (_, i) => [`Day ${i + 1}`, String((i + 1) * 2)]),
  };
  assert.equal(isValidQuestionVisual(table12), true);
  assert.equal(isValidQuestionVisual({ ...table12, rows: [...table12.rows, ['Day 13', '26']] }), false);
  assert.match(PRINT_SVG_STYLE, /\.qv-bar-group-0/);
  assert.match(PRINT_SVG_STYLE, /\.qv-bar-group-1/);

  const blob = await createQuestionDocument({
    indicator: { subject: 'Mathematics', level: 'Basic 4', code: 'B4.4.1.1.1' },
    questions: [{
      question_text: 'Use the table to find eggs collected on Day 1.',
      options: { A: '5', B: '10', C: '15', D: '20' },
      correct_answer: 'B',
      explanation: '2 symbols represent 10 eggs.',
      visual: table12,
    }],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Eggs Collected/);
  assert.match(xml, /Key: each \* represents 5 eggs\./);
});

test('supports Calculus safety fixes: reciprocal, exp, open holes, and 12-point line_graph', () => {
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'function_graph', x_unit: 'number',
    x_min: 0, x_max: 6, x_step: 1, y_min: -5, y_max: 5, y_step: 1,
    curves: [{ kind: 'reciprocal', a: 1, b: 1, c: -3, d: 0, label: 'y = 1/(x-3)' }],
    points: [{ x: 2, y: -1, style: 'open' }],
  }), true);
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'function_graph', x_unit: 'number',
    x_min: 0, x_max: 6, x_step: 1, y_min: -5, y_max: 5, y_step: 1,
    curves: [{ kind: 'reciprocal', a: 1, b: 0, c: -3, d: 0 }],
  }), false);
  assert.equal(isValidQuestionVisual({
    version: 1, type: 'function_graph', x_unit: 'number',
    x_min: -2, x_max: 2, x_step: 1, y_min: -1, y_max: 8, y_step: 1,
    curves: [{ kind: 'exp', a: 1, b: 1, c: 0, d: 0, label: 'y = e^x' }],
  }), true);
  const line12 = {
    version: 1, type: 'line_graph', title: 'Monthly Sales', x_label: 'Month', y_label: 'Sales',
    points: Array.from({ length: 12 }, (_, i) => ({ x: `M${i + 1}`, y: (i + 1) * 5 })),
  };
  assert.equal(isValidQuestionVisual(line12), true);
  assert.equal(isValidQuestionVisual({ ...line12, points: [...line12.points, { x: 'M13', y: 65 }] }), false);
  assert.match(PRINT_SVG_STYLE, /\.qv-point-open\s*\{/);
});

test('supports Science Phase 1 polish: 120-char sequence steps and clustered temperature line_graph Word export', async () => {
  const step81 = 'Respiratory and circulatory systems increase activity to supply O₂ and remove CO₂';
  const step120 = 'A'.repeat(120);
  const step121 = 'A'.repeat(121);
  assert.equal(step81.length, 81);
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'sequence',
      steps: ['Muscle activity increases during exercise', step81, step120],
    }),
    true,
  );
  assert.equal(
    isValidQuestionVisual({
      version: 1,
      type: 'sequence',
      steps: ['Step 1', step121],
    }),
    false,
  );

  const clusteredTempLine = {
    version: 1,
    type: 'line_graph',
    title: 'Average Annual Temperature in Accra',
    x_label: 'Year',
    y_label: 'Temperature (°C)',
    points: [
      { x: 2010, y: 26.8 },
      { x: 2012, y: 27.1 },
      { x: 2014, y: 27.4 },
      { x: 2016, y: 27.4 },
      { x: 2018, y: 27.7 },
      { x: 2020, y: 28.0 },
    ],
  };
  assert.equal(isValidQuestionVisual(clusteredTempLine), true);
  const blob = await createQuestionDocument({
    indicator: { subject: 'Science', level: 'JHS 3', code: 'B9.5.4.2.1' },
    questions: [
      {
        question_text: 'In which two consecutive years shown was there no temperature increase?',
        options: { A: '2010 and 2012', B: '2012 and 2014', C: '2014 and 2016', D: '2018 and 2020' },
        correct_answer: 'C',
        explanation: 'Temperature stayed at 27.4°C in 2014 and 2016.',
        visual: clusteredTempLine,
      },
    ],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Average Annual Temperature in Accra/);
});

test('supports Science Phase 2 parametric SVG schemas in validator, PRINT_SVG_STYLE, and Word export', async () => {
  const validPhase2 = [
    { version: 1, type: 'cycle_diagram', title: 'Water Cycle', stages: [{ label: 'Evaporation' }, { label: 'Condensation' }, { label: 'Precipitation' }] },
    { version: 1, type: 'circuit_diagram', title: 'LED Bias', topology: 'series', components: [{ kind: 'battery', label: '6V' }, { kind: 'led', direction: 'forward' }] },
    { version: 1, type: 'circuit_diagram', topology: 'parallel', branches: [[{ kind: 'bulb' }], [{ kind: 'resistor' }]] },
    { version: 1, type: 'force_diagram', variant: 'lever', lever_class: 1, load_label: '40 N', effort_label: '20 N' },
    { version: 1, type: 'force_diagram', variant: 'magnet', left_poles: ['N', 'S'], right_poles: ['N', 'S'], interaction: 'attract' },
    { version: 1, type: 'solar_system_diagram', variant: 'orbits', planets: [{ name: 'Earth', orbit: 3 }, { name: 'Saturn', orbit: 6, ring: true }] },
    { version: 1, type: 'solar_system_diagram', variant: 'day_night', points: [{ label: 'P', side: 'day' }, { label: 'Q', side: 'night' }] },
    { version: 1, type: 'optics_ray_diagram', variant: 'eclipse', eclipse_type: 'solar' },
    { version: 1, type: 'optics_ray_diagram', variant: 'refraction', medium_1: 'Air', medium_2: 'Glass', angle_i: 45, angle_r: 28 },
    { version: 1, type: 'food_web_pyramid', variant: 'food_web', nodes: [{ id: 'g', label: 'Grass', level: 0 }, { id: 'l', label: 'Locust', level: 1 }, { id: 'h', label: 'Hawk', level: 2 }], edges: [['g', 'l'], ['l', 'h']] },
    { version: 1, type: 'atom_bohr_diagram', variant: 'single_atom', nucleus_label: '11p+, 12n0', shells: [2, 8, 1] },
    { version: 1, type: 'particle_model', panels: [{ label: 'P', state: 'solid' }, { label: 'Q', state: 'liquid' }, { label: 'R', state: 'gas' }, { label: 'S', state: 'solid' }] },
  ];
  for (const vis of validPhase2) {
    assert.equal(isValidQuestionVisual(vis), true, `Expected valid: ${vis.type}`);
  }
  assert.equal(isValidQuestionVisual({ version: 1, type: 'particle_model', panels: Array(5).fill({ label: 'X', state: 'gas' }) }), false);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'atom_bohr_diagram', variant: 'single_atom', nucleus_label: 'X', shells: [3, 8] }), false);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'cycle_diagram', stages: [{ label: 'A' }, { label: 'B' }] }), false);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'circuit_diagram', topology: 'series', components: [{ kind: 'banana' }, { kind: 'cell' }] }), false);
  assert.match(PRINT_SVG_STYLE, /\.qv-wire\s*\{/);
  assert.match(PRINT_SVG_STYLE, /\.qv-shadow-umbra\s*\{/);
  assert.match(PRINT_SVG_STYLE, /\.qv-electron\s*\{/);

  const blob = await createQuestionDocument({
    indicator: { subject: 'Science', level: 'JHS 3', code: 'B9.4.1.2.4' },
    questions: [{
      question_text: 'Identify the eclipse shown.',
      options: { A: 'Solar eclipse', B: 'Lunar eclipse', C: 'Equinox', D: 'Solstice' },
      correct_answer: 'A',
      explanation: 'Moon is between Sun and Earth.',
      visual: { version: 1, type: 'optics_ray_diagram', variant: 'eclipse', eclipse_type: 'solar', title: 'Eclipse Alignment' },
    }],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Eclipse Alignment/);
  assert.match(xml, /optics ray diagram/);
});

test('supports Science Phase 3 labeled_diagram templates, PRINT_SVG_STYLE, and Word export', async () => {
  const valid = {
    version: 1,
    type: 'labeled_diagram',
    template: 'plant_cell',
    title: 'Structure of a Plant Cell',
    labels: { A: 'Cell wall', C: '?', D: 'Nucleus', E: 'Vacuole' },
    highlight: 'C',
  };
  assert.equal(isValidQuestionVisual(valid), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'labeled_diagram', template: 'human_heart', labels: { A: 'Aorta', H: '?' } }), true);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'labeled_diagram', template: 'nonexistent', labels: { A: 'X' } }), false);
  assert.equal(isValidQuestionVisual({ version: 1, type: 'labeled_diagram', template: 'tooth_types', labels: { Z: '?' } }), false);
  assert.equal(isValidQuestionVisual({ ...valid, highlight: 'B' }), false);
  assert.match(PRINT_SVG_STYLE, /\.qv-callout-box\s*\{/);
  assert.match(PRINT_SVG_STYLE, /\.qv-leader-line\s*\{/);

  const blob = await createQuestionDocument({
    indicator: { subject: 'Science', level: 'JHS 1', code: 'B7.1.2.1.2' },
    questions: [{
      question_text: 'Identify the organelle marked ?.',
      options: { A: 'Chloroplast', B: 'Nucleus', C: 'Vacuole', D: 'Cell wall' },
      correct_answer: 'A',
      explanation: 'Chloroplasts absorb sunlight.',
      visual: valid,
    }],
  });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Structure of a Plant Cell/);
  assert.match(xml, /labeled diagram/);
});

test('exported MCQ and subjective question prompts are not bolded', async () => {
  const mcqBlob = await createQuestionDocument({
    indicator: { subject: 'Creative Arts', level: 'JHS 1', code: 'B7.1.1.1.1' },
    questions: [
      {
        question_text: 'Which Ghanaian artist is famous for bottle-cap sculptures?',
        options: { A: 'El Anatsui', B: 'Ablade Glover', C: 'Kofi Antubam', D: 'Ato Delaquis' },
        correct_answer: 'A',
        explanation: 'El Anatsui creates monumental bottle-cap installations.',
      },
    ],
  });
  const mcqZip = await JSZip.loadAsync(await mcqBlob.arrayBuffer());
  const mcqXml = await mcqZip.file('word/document.xml').async('string');
  const mcqRunMatch = mcqXml.match(/<w:r>[\s\S]*?1\. Which Ghanaian artist is famous for bottle-cap sculptures\?[\s\S]*?<\/w:r>/);
  assert.ok(mcqRunMatch, 'Expected MCQ question run in document.xml');
  assert.doesNotMatch(mcqRunMatch[0], /<w:b\b/, 'MCQ question text must not be bolded');

  const subjectiveBlob = await createQuestionDocument({
    question_format: 'subjective',
    indicator: { subject: 'Mathematics', level: 'JHS 2', code: 'B8.1.2.1.1' },
    exam_metadata: { class_level: 'JHS 2', subject: 'Mathematics', instructions: 'Answer all questions.' },
    questions: [
      {
        strand: 'Number',
        sub_questions: [
          {
            label: 'a',
            prompt_text: 'Simplify 3x + 5x - 2x.',
            model_answer: '6x',
            marking_guidance: { steps: [{ description: 'Combine like terms to get 6x.' }] },
          },
        ],
      },
    ],
  });
  const subjZip = await JSZip.loadAsync(await subjectiveBlob.arrayBuffer());
  const subjXml = await subjZip.file('word/document.xml').async('string');
  const subjRunMatch = subjXml.match(/<w:r>[\s\S]*?\(a\) Simplify 3x \+ 5x - 2x\.[\s\S]*?<\/w:r>/);
  assert.ok(subjRunMatch, 'Expected subjective prompt run in document.xml');
  assert.doesNotMatch(subjRunMatch[0], /<w:b\b/, 'Subjective question prompt must not be bolded');
});
