import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

let server;
let Template1Sheet;

before(async () => {
  globalThis.window = globalThis.window || {
    location: { protocol: 'http:', hostname: 'localhost', host: 'localhost:5173', origin: 'http://localhost:5173' },
  };
  server = await createServer({
    configFile: false,
    plugins: [{
      name: 'stub-rich-text-for-retry-tests',
      enforce: 'pre',
      resolveId(source) {
        if (source.endsWith('/richText')) return '\0retry-test-rich-text';
      },
      load(id) {
        if (id === '\0retry-test-rich-text') {
          return 'export const richHtmlToPlainText = value => String(value || ""); export const noteToPlainText = () => ""; export const richValueToPlainText = value => String(value || "");';
        }
      },
    }, react()],
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true },
  });
  ({ default: Template1Sheet } = await server.ssrLoadModule('/src/pages/Staff/LessonPlanner/templates/Template1Sheet.jsx'));
});

after(async () => {
  await server?.close();
});

function findElements(node, type) {
  if (Array.isArray(node)) return node.flatMap((child) => findElements(child, type));
  if (!node || typeof node !== 'object') return [];
  return [
    ...(node.type === type ? [node] : []),
    ...findElements(node.props?.children, type),
  ];
}

const planData = {
  artifact_type: 'coverage_plan',
  exemplar_lessons: [{ exemplar_index: 4 }, { exemplar_index: 8 }, {}],
};

test('only pending lessons have retry buttons and use exemplar identifiers', () => {
  const retried = [];
  const tree = Template1Sheet({
    planData,
    coverageRetry: {
      pendingSet: new Set([8, 3]),
      canRegenerate: true,
      onRegenerateDay: (index) => retried.push(index),
    },
  });
  const buttons = findElements(tree, 'button').filter((button) =>
    String(button.props?.['aria-label'] || '').startsWith('Retry lesson '),
  );
  assert.equal(buttons.length, 2);
  buttons.forEach((button) => button.props.onClick());
  assert.deepEqual(retried, [8, 3]);
  assert.equal(findElements(tree, 'tr').filter((row) => row.props.className === 'no-print').length, 2);
});

test('retry respects busy, rate limit, and unsaved states', () => {
  for (const state of [
    { isBusy: true },
    { rateLimitBlocked: true },
    { canRegenerate: false },
  ]) {
    const tree = Template1Sheet({
      planData,
      coverageRetry: { pendingSet: new Set([3]), canRegenerate: true, ...state },
    });
    const retryButtons = findElements(tree, 'button').filter((button) =>
      String(button.props?.['aria-label'] || '').startsWith('Retry lesson '),
    );
    assert.equal(retryButtons[0].props.disabled, true);
  }
  const noRetryButtons = findElements(Template1Sheet({ planData }), 'button').filter((button) =>
    String(button.props?.['aria-label'] || '').startsWith('Retry lesson '),
  );
  assert.equal(noRetryButtons.length, 0);
});

test('weekly lesson sheets query per-lesson performance_indicators paths instead of overview', () => {
  const requestedPaths = [];
  const weeklyPlan = {
    artifact_type: 'weekly_lesson_plan',
    weekly_plan: true,
    curriculum_metadata: {
      indicators: [
        { code: 'B7.1.1.1.1', description: 'Model quantities' },
        { code: 'B7.1.1.1.3', description: 'Round whole numbers' },
      ],
    },
    lesson_overview: {
      performance_indicators: [
        'Learners can model quantities.',
        'Learners can round whole numbers.',
      ],
    },
    teaching_days: [
      {
        day_number: 1,
        indicator_codes: ['B7.1.1.1.1'],
        performance_indicators: ['Learners can model quantities.'],
        phases: {},
      },
      {
        day_number: 2,
        indicator_codes: ['B7.1.1.1.3'],
        performance_indicators: ['Learners can round whole numbers.'],
        phases: {},
      },
    ],
  };
  const editor = {
    value: (_path, fallback) => fallback,
    list: (path, fallback) => {
      requestedPaths.push(path);
      if (path === 'lesson_overview.performance_indicators') {
        return weeklyPlan.lesson_overview.performance_indicators;
      }
      return fallback;
    },
  };
  const tree = Template1Sheet({ planData: weeklyPlan, weeklyPlanMode: true, editor });
  assert.ok(requestedPaths.includes('teaching_days[0].performance_indicators'));
  assert.ok(requestedPaths.includes('teaching_days[1].performance_indicators'));
  assert.ok(!requestedPaths.includes('lesson_overview.performance_indicators'));
  const sections = findElements(tree, 'section');
  assert.equal(sections.length, 2);
  const firstItems = findElements(sections[0], 'li').map((li) => li.props.children);
  const secondItems = findElements(sections[1], 'li').map((li) => li.props.children);
  assert.deepEqual(firstItems, ['Learners can model quantities.']);
  assert.deepEqual(secondItems, ['Learners can round whole numbers.']);
});

function collectText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join('');
  if (typeof node === 'object') return collectText(node.props?.children);
  return '';
}

test('Template 1 hides Performance Indicator Coverage row even when populated', () => {
  const weeklyPlan = {
    artifact_type: 'weekly_lesson_plan',
    weekly_plan: true,
    curriculum_metadata: {
      subject: 'Ghanaian Language',
      level: 'JHS 1',
      indicators: [{ code: 'B7.3.1.1.1', description: 'Identify main ideas' }],
    },
    teaching_days: [
      {
        day_number: 1,
        indicator_codes: ['B7.3.1.1.1'],
        performance_indicators: ['Learners can identify main ideas.'],
        indicator_coverage: [
          {
            indicator_code: 'B7.3.1.1.1',
            performance_indicator: 'Learners can identify main ideas.',
            teaching_activity_index: 1,
            assessment_evidence: 'Write two main ideas.',
          },
        ],
        phases: {
          phase_2_main_activities: [
            {
              title: 'Reading',
              teacher_activities: 'Guide reading.',
              core_competencies_applied: ['Communication and Collaboration (CC)'],
            },
          ],
        },
      },
    ],
  };
  const tree = Template1Sheet({ planData: weeklyPlan, weeklyPlanMode: true });
  const text = collectText(tree);
  assert.ok(!text.includes('Performance Indicator Coverage:'));
  assert.ok(text.includes('Communication and Collaboration (CC)'));
});

test('Template 1 renders APA References with italicized title and omits page when empty', () => {
  const stubEditor = {
    value: (_path, fallback) => fallback,
    list: (_path, fallback) => fallback || [],
    note: () => ({ title: '', sections: [] }),
    isEdited: () => false,
    editing: false,
  };
  const withPageHtml = renderToStaticMarkup(Template1Sheet({
    editor: stubEditor,
    planData: {
      curriculum_metadata: {
        subject: 'Ghanaian Language',
        level: 'JHS 1',
        reference_apa: {
          author: 'National Council for Curriculum and Assessment (NaCCA)',
          year: '2020',
          title: 'Ghanaian Language curriculum for B7\u2013B10 (Common Core Programme)',
          level_label: 'JHS 1',
          pages: 'p. 14',
          parenthetical: 'JHS 1, p. 14',
          publisher: 'Ministry of Education, Ghana',
          formatted: 'National Council for Curriculum and Assessment (NaCCA). (2020). Ghanaian Language curriculum for B7\u2013B10 (Common Core Programme) (JHS 1, p. 14). Ministry of Education, Ghana.',
        },
      },
      lesson_overview: {},
      phases: {},
    },
  }));
  assert.ok(withPageHtml.includes('<em>Ghanaian Language curriculum for B7\u2013B10 (Common Core Programme)</em>'));
  assert.ok(withPageHtml.includes('(JHS 1, p. 14)'));

  const withoutPageHtml = renderToStaticMarkup(Template1Sheet({
    editor: stubEditor,
    planData: {
      curriculum_metadata: {
        subject: 'Ghanaian Language',
        level: 'JHS 1',
      },
      lesson_overview: {},
      phases: {},
    },
  }));
  assert.ok(withoutPageHtml.includes('(2020).'));
  assert.ok(withoutPageHtml.includes('(JHS 1). Ministry of Education, Ghana.'));
  assert.ok(!withoutPageHtml.includes('p. '));
});
