import assert from 'node:assert/strict';
import test from 'node:test';
import { readPracticeQuestions, saveFirstPracticeQuestions } from './learnerPracticeCache.js';

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
}

const choices = { source: 'student', topic: 'Fractions', level: 'Basic 5', goal: 'practice', familiarity: 'new' };
const questionSet = {
  generationId: 1, requestedCount: 5,
  questions: [{ question_text: 'Which?', options: { A: '1', B: '2', C: '3', D: '4' }, correct_answer: 'A', explanation: 'One.' }],
};

test('reuses the first set for matching choices without overwriting it with later sets', () => {
  const storage = memoryStorage();
  assert.equal(readPracticeQuestions(storage, choices), null);
  saveFirstPracticeQuestions(storage, choices, questionSet);
  saveFirstPracticeQuestions(storage, choices, { ...questionSet, generationId: 2 });
  assert.deepEqual(readPracticeQuestions(storage, { ...choices, topic: '  FRACTIONS  ' }), questionSet);
  for (const change of [{ topic: 'Decimals' }, { level: 'Basic 6' }, { goal: 'exam' }, { familiarity: 'some' }]) {
    assert.equal(readPracticeQuestions(storage, { ...choices, ...change }), null);
  }
});

test('separates curriculum indicators from student topics and other indicators', () => {
  const storage = memoryStorage();
  const curriculum = { ...choices, source: 'curriculum', indicatorId: 1 };
  saveFirstPracticeQuestions(storage, curriculum, questionSet);
  assert.deepEqual(readPracticeQuestions(storage, curriculum), questionSet);
  assert.equal(readPracticeQuestions(storage, { ...curriculum, indicatorId: 2 }), null);
  assert.equal(readPracticeQuestions(storage, choices), null);
});

test('reports damaged cached data and storage failures without overwriting it', () => {
  const storage = { getItem: () => '{bad', setItem: () => assert.fail('must not overwrite') };
  assert.throws(() => readPracticeQuestions(storage, choices));
  assert.throws(() => saveFirstPracticeQuestions(storage, choices, questionSet));
  assert.throws(() => saveFirstPracticeQuestions({ getItem: () => null, setItem: () => { throw new Error('full'); } }, choices, questionSet), /full/);
  assert.throws(() => saveFirstPracticeQuestions(memoryStorage(), choices, { ...questionSet, questions: [{}] }), /Invalid/);
});
