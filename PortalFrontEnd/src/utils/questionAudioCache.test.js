import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAudioClipKey,
  buildQuestionNarrationParts,
  buildQuestionSpeechText,
  getQuestionBatchId,
  prefetchQuestionAudioWindow,
} from './questionAudioCache.js';

test('getQuestionBatchId prefers history_id, then generation_id, then id', () => {
  assert.equal(getQuestionBatchId({ history_id: 'h-1', generation_id: 'g-1', id: 'i-1' }), 'h-1');
  assert.equal(getQuestionBatchId({ generation_id: 'g-1', id: 'i-1' }), 'g-1');
  assert.equal(getQuestionBatchId({ id: 'i-1' }), 'i-1');
  assert.equal(getQuestionBatchId(null), 'ephemeral');
});

test('buildQuestionNarrationParts and buildAudioClipKey do not include AI voice', () => {
  const parts = buildQuestionNarrationParts(
    { question_text: 'What is 2 + 2?', options: { A: '3', B: '4' } },
    0,
  );
  const text = buildQuestionSpeechText(parts);
  assert.equal(text, 'Question 1. What is 2 + 2? Option A. 3. Option B. 4.');
  assert.equal(buildAudioClipKey('batch-1', text), 'batch-1::Question 1. What is 2 + 2? Option A. 3. Option B. 4.');
});

test('prefetchQuestionAudioWindow fetches only current + 2 questions ahead', async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const requestedInputs = [];

  globalThis.window = {
    crypto: { randomUUID: () => 'test-uuid' },
    localStorage: { getItem: () => null },
  };
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requestedInputs.push(body);
    return new Response(new Blob(['wav-data'], { type: 'audio/wav' }), {
      status: 200,
      headers: { 'X-Voice-Tutor-Request-ID': 'req-1' },
    });
  };

  try {
    const questions = [
      { question_text: 'Q1', options: { A: '1' } },
      { question_text: 'Q2', options: { A: '2' } },
      { question_text: 'Q3', options: { A: '3' } },
      { question_text: 'Q4', options: { A: '4' } },
    ];
    await prefetchQuestionAudioWindow({
      batch: { history_id: 'batch-prefetch-test' },
      questions,
      startIndex: 0,
      lookahead: 2,
      voice: 'Aoede',
    });

    assert.equal(requestedInputs.length, 3);
    assert.deepEqual(
      requestedInputs.map((item) => item.input),
      [
        'Question 1. Q1 Option A. 1.',
        'Question 2. Q2 Option A. 2.',
        'Question 3. Q3 Option A. 3.',
      ],
    );
    assert.ok(requestedInputs.every((item) => item.voice === 'Aoede'));
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
});
