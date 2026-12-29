import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countAdaptedChars,
  findSafeTailSplit,
  safeStreamCut,
  sliceAdaptedByBudget,
} from './notesStreamSlicer.js';

function makeSampleAdapted() {
  return {
    hasContent: true,
    meta: {
      level: 'Basic 5',
      subject: 'Science',
      indicatorCode: 'B5.3.2.1.1',
      indicatorDescription: 'Identify components of the solar system.',
      subStrandName: 'The Solar System',
    },
    topic: 'The Solar System',
    introduction: 'The Sun is at the centre of our solar system.',
    outline: [
      { id: 'overview', label: 'Overview' },
      { id: 'sec-0-sun', label: 'The Sun' },
      { id: 'sec-1-compare', label: 'Compare Planets' },
      { id: 'sec-2-misconceptions', label: 'Common mix-ups' },
      { id: 'examples', label: 'Examples' },
      { id: 'activity', label: 'Activity' },
      { id: 'key-words', label: 'Key Words' },
      { id: 'summary', label: 'Summary' },
    ],
    sections: [
      {
        id: 'sec-0-sun',
        kind: 'concept',
        heading: 'The Sun',
        points: ['The Sun is a star.', 'Formula: $E = mc^2$ holds.'],
        rawPoints: ['The Sun is a star.', 'Formula: $E = mc^2$ holds.'],
      },
      {
        id: 'sec-1-compare',
        kind: 'table',
        heading: 'Compare Planets',
        table: {
          caption: 'Compare Planets',
          columns: ['Planet', 'Type'],
          rows: [
            ['Earth', 'Rocky'],
            ['Jupiter', 'Gas giant'],
          ],
        },
      },
      {
        id: 'sec-2-misconceptions',
        kind: 'misconceptions',
        heading: 'Common mix-ups',
        misconceptions: [
          { wrong: 'Moon makes light.', right: 'Moon reflects sunlight.' },
        ],
      },
    ],
    examples: [
      {
        question: 'Order the inner planets.',
        steps: ['Mercury', 'Venus', 'Earth', 'Mars'],
        answer: 'Hidden answer should not stall streaming',
      },
    ],
    activity: 'Draw the orbits in your book.',
    keyWords: [
      { term: 'Orbit', meaning: 'A curved path around a star.', l1: '' },
    ],
    summary: 'Eight planets orbit the Sun.',
    reviewQuestions: [],
    buildPlainText: () => 'plain',
  };
}

test('charBudget = 0 yields empty sections and isComplete === false', () => {
  const adapted = makeSampleAdapted();
  const res = sliceAdaptedByBudget(adapted, 0);

  assert.equal(res.isComplete, false);
  assert.equal(res.adapted.topic, '');
  assert.equal(res.adapted.introduction, '');
  assert.deepEqual(res.adapted.sections, []);
  assert.deepEqual(res.adapted.examples, []);
  assert.equal(res.adapted.activity, '');
  assert.deepEqual(res.adapted.keyWords, []);
  assert.equal(res.adapted.summary, '');
  assert.deepEqual(res.adapted.outline, []);
});

test('mid-document budgets populate sections incrementally and track activeFieldId', () => {
  const adapted = makeSampleAdapted();
  const topicLen = adapted.topic.length;
  const focusLen = adapted.meta.indicatorDescription.length;
  const introLen = adapted.introduction.length;

  // Inside introduction
  const inIntro = sliceAdaptedByBudget(adapted, topicLen + focusLen + 10);
  assert.equal(inIntro.isComplete, false);
  assert.equal(inIntro.activeFieldId, 'intro');
  assert.equal(inIntro.adapted.topic, adapted.topic);
  assert.equal(inIntro.adapted.introduction.length, 10);
  assert.equal(inIntro.adapted.sections.length, 0);
  assert.deepEqual(inIntro.adapted.outline.map((item) => item.id), ['overview']);

  // Inside first section's first point
  const inSec0 = sliceAdaptedByBudget(
    adapted,
    topicLen + focusLen + introLen + 'The Sun'.length + 5,
  );
  assert.equal(inSec0.isComplete, false);
  assert.equal(inSec0.activeFieldId, 'sec-0-pt-0');
  assert.equal(inSec0.adapted.sections.length, 1);
  assert.equal(inSec0.adapted.sections[0].points.length, 1);
  assert.equal(inSec0.adapted.sections[0].points[0], 'The S');
  assert.deepEqual(inSec0.adapted.outline.map((item) => item.id), ['overview', 'sec-0-sun']);
});

test('safeStreamCut never slices inside inline or display LaTeX math', () => {
  const inlineText = 'Use $x^2 + y^2$ here.';
  const start = inlineText.indexOf('$');
  const end = inlineText.indexOf('$', start + 1) + 1;
  assert.equal(safeStreamCut(inlineText, start + 2), start);
  assert.equal(safeStreamCut(inlineText, end - 2), end);

  const displayText = 'Area $$\\frac{a}{b}$$ done.';
  const dStart = displayText.indexOf('$$');
  const dEnd = displayText.indexOf('$$', dStart + 2) + 2;
  assert.equal(safeStreamCut(displayText, dStart + 3), dStart);
  assert.equal(safeStreamCut(displayText, dEnd - 3), dEnd);
});

test('findSafeTailSplit keeps $ and ** delimiters balanced in settled', () => {
  const withMath = 'Hello world $x^2 + 1$ and plain ending text';
  const resMath = findSafeTailSplit(withMath, 16);
  assert.equal(resMath.settled + resMath.tail, withMath);
  assert.equal((resMath.settled.match(/\$/g) || []).length % 2, 0);
  assert.ok(!resMath.tail.includes('$'));

  const withUnclosedBold = 'Intro **bold text still typing';
  const resBold = findSafeTailSplit(withUnclosedBold, 10);
  assert.equal(resBold.settled + resBold.tail, withUnclosedBold);
  assert.equal((resBold.settled.match(/\*\*/g) || []).length % 2, 0);
});

test('charBudget >= totalChars returns isComplete === true with all sections intact', () => {
  const adapted = makeSampleAdapted();
  const total = countAdaptedChars(adapted);
  assert.ok(total > 0);

  const exact = sliceAdaptedByBudget(adapted, total);
  assert.equal(exact.isComplete, true);
  assert.equal(exact.activeFieldId, '');
  assert.equal(exact.adapted, adapted);

  const over = sliceAdaptedByBudget(adapted, total + 500);
  assert.equal(over.isComplete, true);
  assert.equal(over.adapted.sections.length, adapted.sections.length);
  assert.equal(over.adapted.summary, adapted.summary);
});

test('worked example answer is excluded from budget and preserved on slice', () => {
  const adapted = makeSampleAdapted();
  const total = countAdaptedChars(adapted);
  assert.ok(total > 0);
  const mid = sliceAdaptedByBudget(adapted, total - 1);
  assert.equal(mid.adapted.examples[0].answer, adapted.examples[0].answer);
});
