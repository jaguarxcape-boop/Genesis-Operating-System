import assert from 'node:assert/strict';
import test from 'node:test';
import { filterPracticeAnswers, practiceIllustrationTier, summarizePractice } from './learnerPracticeResults.js';

const questions = [
  { options: { A: 'First', B: 'Second' }, correct_answer: 'A' },
  { options: { A: 'First', B: 'Second' }, correct_answer: 'B' },
];

test('selects illustrations from the unrounded score and omits them without answers', () => {
  assert.equal(practiceIllustrationTier(0, 0), null);
  assert.equal(practiceIllustrationTier(49, 100), 'keep-going');
  assert.equal(practiceIllustrationTier(1, 2), 'making-progress');
  assert.equal(practiceIllustrationTier(7, 10), 'making-progress');
  assert.equal(practiceIllustrationTier(701, 1000), 'well-done');
});

test('summarizes correct and missed answers without changing their order', () => {
  const result = summarizePractice({
    questions, goal: 'practice',
    answers: [{ choice: 'A', revealed: true }, { choice: 'A', revealed: true }],
  });
  assert.equal(result.correctCount, 1);
  assert.equal(result.answers.length, 2);
  assert.deepEqual(result.missed.map((item) => item.index), [1]);
  assert.match(result.recommendation, /guided lesson/);
  assert.equal(result.hasMissingAnswers, false);
});

test('filters answered questions by outcome without including unavailable answers', () => {
  const result = summarizePractice({
    questions: [...questions, questions[0]], goal: 'practice',
    answers: [{ choice: 'A', revealed: true }, { choice: 'A', revealed: true }, { choice: 'B', revealed: false }],
  });
  assert.deepEqual(filterPracticeAnswers(result, 'correct').map((item) => item.index), [0]);
  assert.deepEqual(filterPracticeAnswers(result, 'missed').map((item) => item.index), [1]);
  assert.deepEqual(filterPracticeAnswers(result, 'answered').map((item) => item.index), [0, 1]);
  assert.throws(() => filterPracticeAnswers(result, 'other'), /Unknown/);
});

test('offers exam practice after a fully correct session', () => {
  const result = summarizePractice({
    questions, goal: 'exam',
    answers: [{ choice: 'A', revealed: true }, { choice: 'B', revealed: true }],
  });
  assert.equal(result.correctCount, 2);
  assert.equal(result.missed.length, 0);
  assert.match(result.recommendation, /exam/);
});

test('offers explanation review when the goal is understanding', () => {
  const result = summarizePractice({
    questions, goal: 'understand',
    answers: [{ choice: 'A', revealed: true }, { choice: 'B', revealed: true }],
  });
  assert.match(result.recommendation, /explanations/);
});

test('excludes missing, unchecked and invalid saved answers from the score', () => {
  const result = summarizePractice({
    questions: [...questions, questions[0]], goal: 'practice',
    answers: [{ choice: 'A', revealed: false }, { choice: 'C', revealed: true }],
  });
  assert.equal(result.answers.length, 0);
  assert.equal(result.correctCount, 0);
  assert.equal(result.hasMissingAnswers, true);
});
