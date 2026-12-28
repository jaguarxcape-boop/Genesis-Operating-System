import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ANSWER_SPOILER_RE, liveBlocksToAdapted } from './liveBlocksToAdapted.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const GOLDEN_PATH = path.resolve(__dirname, '../../../../../docs/plans/fixtures/study_notes_stream_golden.json');
const GOLDEN_FIXTURES = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf-8'));

const MARKER_RE = /<!--\s*block:([a-z_]+)(?:\s+title="([^"]*)")?\s*-->/gi;

function parseFixtureIntoBlocks(rawStream) {
  const blocks = [];
  let sectionIdx = 0;
  let exampleIdx = 0;
  let lastEnd = 0;
  let match;
  MARKER_RE.lastIndex = 0;

  while ((match = MARKER_RE.exec(rawStream)) !== null) {
    if (blocks.length > 0) {
      blocks[blocks.length - 1].text = rawStream.slice(lastEnd, match.index).replace(/^\r?\n/, '').trimEnd();
      blocks[blocks.length - 1].closed = true;
    }
    const kind = match[1].toLowerCase();
    const title = match[2] || '';
    let slot_id = kind;
    if (kind === 'concept' || kind === 'misconceptions') {
      slot_id = `section:${sectionIdx++}`;
    } else if (kind === 'example') {
      slot_id = `example:${exampleIdx++}`;
    }
    blocks.push({ slot_id, kind, title, text: '', closed: false });
    lastEnd = MARKER_RE.lastIndex;
  }

  if (blocks.length > 0) {
    blocks[blocks.length - 1].text = rawStream.slice(lastEnd).replace(/^\r?\n/, '').trimEnd();
    blocks[blocks.length - 1].closed = true;
  }
  return blocks;
}

test('liveBlocksToAdapted matches golden fixtures (science, math LaTeX, Ghanaian L1)', () => {
  const targets = ['science_standard', 'math_inequalities_latex', 'ghanaian_language_l1'];

  for (const id of targets) {
    const fixture = GOLDEN_FIXTURES.find((f) => f.id === id);
    assert.ok(fixture, `Missing golden fixture ${id}`);

    const blocks = parseFixtureIntoBlocks(fixture.raw_stream);
    const { adapted, activeFieldId } = liveBlocksToAdapted(blocks, { level: 'Basic 5', subject: 'Science' }, { isStreaming: false });

    assert.equal(activeFieldId, '');
    assert.equal(adapted.topic, fixture.expected.topic, `[${id}] topic`);
    assert.equal(adapted.introduction, fixture.expected.introduction, `[${id}] introduction`);
    assert.equal(adapted.activity, fixture.expected.activity, `[${id}] activity`);
    assert.equal(adapted.summary, fixture.expected.summary, `[${id}] summary`);

    assert.equal(adapted.sections.length, fixture.expected.sections.length, `[${id}] sections length`);
    fixture.expected.sections.forEach((expectedSec, idx) => {
      assert.equal(adapted.sections[idx].heading, expectedSec.heading, `[${id}] section ${idx} heading`);
      assert.deepEqual(adapted.sections[idx].rawPoints, expectedSec.points, `[${id}] section ${idx} points`);
    });

    if (id === 'science_standard') {
      assert.equal(adapted.sections[1].kind, 'table');
      assert.deepEqual(adapted.sections[1].table.columns, ['Planet', 'Type']);
      assert.equal(adapted.sections[1].table.rows.length, 2);
      assert.equal(adapted.sections[2].kind, 'misconceptions');
      assert.equal(adapted.sections[2].misconceptions.length, 2);
    }

    assert.equal(adapted.examples.length, fixture.expected.examples.length, `[${id}] examples length`);
    fixture.expected.examples.forEach((_expectedEx, idx) => {
      assert.equal(adapted.examples[idx].answerStreaming, false);
      assert.ok(adapted.examples[idx].steps.length > 0, `[${id}] example ${idx} steps parsed`);
      assert.ok(adapted.examples[idx].answer.length > 0, `[${id}] example ${idx} answer populated`);
    });

    assert.equal(adapted.keyWords.length, fixture.expected.key_words.length, `[${id}] keyWords length`);
    fixture.expected.key_words.forEach((expectedKw, idx) => {
      assert.equal(adapted.keyWords[idx].term, expectedKw.term);
      assert.equal(adapted.keyWords[idx].meaning, expectedKw.meaning);
      assert.equal(adapted.keyWords[idx].l1 || '', expectedKw.l1 || '');
    });
  }
});

test('spoiler shield hides Answer:, **Answer:**, and Final Answer: while streaming', () => {
  const variants = [
    'Question: Solve x + 2 < 5.\nSteps:\n1. Subtract 2.\nAnswer: x < 3',
    'Question: Solve x + 2 < 5.\nSteps:\n1. Subtract 2.\n**Answer:** x < 3',
    'Question: Solve x + 2 < 5.\nSteps:\n1. Subtract 2.\nFinal Answer: x < 3',
  ];

  for (const raw of variants) {
    assert.match(raw, ANSWER_SPOILER_RE);
    const live = liveBlocksToAdapted(
      [{ slot_id: 'example:0', kind: 'example', title: '', text: raw, closed: false }],
      {},
      { isStreaming: true },
    );
    assert.equal(live.adapted.examples[0].answer, '');
    assert.equal(live.adapted.examples[0].answerStreaming, true);
    assert.equal(live.adapted.examples[0].question, 'Solve x + 2 < 5.');
    assert.deepEqual(live.adapted.examples[0].steps, ['Subtract 2.']);
    assert.equal(live.activeFieldId, '');

    const finished = liveBlocksToAdapted(
      [{ slot_id: 'example:0', kind: 'example', title: '', text: raw, closed: true }],
      {},
      { isStreaming: false },
    );
    assert.equal(finished.adapted.examples[0].answer, 'x < 3');
    assert.equal(finished.adapted.examples[0].answerStreaming, false);
  }
});

test('activeFieldId tracks the live tip across blocks', () => {
  assert.equal(
    liveBlocksToAdapted([{ slot_id: 'topic', kind: 'topic', text: 'Cells', closed: false }]).activeFieldId,
    'topic',
  );
  assert.equal(
    liveBlocksToAdapted([
      { slot_id: 'topic', kind: 'topic', text: 'Cells', closed: true },
      { slot_id: 'overview', kind: 'overview', text: 'All living things...', closed: false },
    ]).activeFieldId,
    'intro',
  );
  assert.equal(
    liveBlocksToAdapted([
      { slot_id: 'section:0', kind: 'concept', title: 'Parts', text: '- Nucleus\n- Membrane', closed: false },
    ]).activeFieldId,
    'sec-0-pt-1',
  );
  assert.equal(
    liveBlocksToAdapted([
      { slot_id: 'example:0', kind: 'example', title: '', text: 'Question: Find y.\nSteps:\n1. Add 1.', closed: false },
    ]).activeFieldId,
    'ex-0-s-0',
  );
  assert.equal(
    liveBlocksToAdapted([
      { slot_id: 'summary', kind: 'summary', text: 'Key takeaway', closed: false },
    ]).activeFieldId,
    'summary',
  );
});
