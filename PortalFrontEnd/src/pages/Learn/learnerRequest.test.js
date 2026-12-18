import assert from 'node:assert/strict';
import test from 'node:test';
import { LearnerRequestError, learnerErrorMessage, readLearnerResponse } from './learnerRequest.js';
import { isValidPracticeQuestion } from './learnerPracticeCache.js';

const fallback = 'Please try again.';

test('reads valid JSON and rejects incomplete successful responses', async () => {
  assert.deepEqual(await readLearnerResponse(Response.json({ questions: [] }), fallback), { questions: [] });
  for (const body of ['null', '[]', 'not json']) {
    await assert.rejects(readLearnerResponse(new Response(body), fallback), /response was incomplete/i);
  }
});

test('hides HTML and server error details while preserving safe validation messages', async () => {
  await assert.rejects(readLearnerResponse(new Response('<html>bad gateway</html>', { status: 502 }), fallback), { message: fallback });
  await assert.rejects(readLearnerResponse(Response.json({ detail: 'internal detail' }, { status: 500 }), fallback), { message: fallback });
  await assert.rejects(readLearnerResponse(Response.json({ objectives: ['invalid'] }, { status: 400 }), fallback, 'Check the objective.'),
    { message: 'Check the objective.', code: 'objective_validation' });
  await assert.rejects(readLearnerResponse(Response.json({ error: 'Choose a class.' }, { status: 400 }), fallback), { message: 'Choose a class.' });
  assert.equal(learnerErrorMessage(new Error('raw network detail'), fallback), fallback);
});

test('honors Retry-After seconds and dates without exposing raw errors', async () => {
  for (const value of ['2', new Date(Date.now() + 3000).toUTCString()]) {
    await assert.rejects(
      readLearnerResponse(new Response('', { status: 429, headers: { 'Retry-After': value } }), fallback),
      (error) => error instanceof LearnerRequestError && error.retryAfterMs > 0 && /Too many requests/.test(error.message),
    );
  }
  await assert.rejects(readLearnerResponse(new Response('', { status: 429 }), fallback),
    (error) => error instanceof LearnerRequestError && error.retryAfterMs === 0);
  await assert.rejects(readLearnerResponse(Response.json({ retry_after_seconds: 4 }, { status: 429 }), fallback),
    (error) => error.code === 'rate_limit' && error.retryAfterMs === 4000);
});

test('rejects malformed question options before they are displayed or reported', () => {
  const question = { question_text: 'Which?', options: { A: 'One', B: 'Two', C: 'Three', D: 'Four' }, correct_answer: 'A', explanation: 'One.' };
  assert.ok(isValidPracticeQuestion(question));
  assert.ok(!isValidPracticeQuestion({ ...question, options: { ...question.options, B: 2 } }));
  assert.ok(!isValidPracticeQuestion({ ...question, options: { A: 'One' } }));
  assert.ok(!isValidPracticeQuestion({ ...question, correct_answer: 'E' }));
});
