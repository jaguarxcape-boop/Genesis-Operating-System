import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PUBLIC_QUESTIONS_STREAM_PATH,
  streamPublicQuestions,
} from './questionsStream.js';

function makeStreamResponse(
  chunks,
  {
    contentType = 'text/event-stream; charset=utf-8',
    status = 200,
    headers = {},
  } = {},
) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      for (const chunk of chunks) {
        if (typeof chunk === 'string') {
          controller.enqueue(encoder.encode(chunk));
        } else {
          controller.enqueue(chunk);
        }
        await Promise.resolve();
      }
      controller.close();
    },
  });
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': contentType, ...headers }),
    body: stream,
  };
}

test('streamPublicQuestions forwards endpoint URL, POST JSON body, and thinking/question/complete events', async () => {
  const calls = [];
  const sampleQuestion1 = {
    question_text: 'What is 3/4 + 1/4?',
    options: { A: '1/2', B: '1', C: '3/8', D: '4/8' },
    correct_answer: 'B',
    explanation: 'Three quarters plus one quarter equals one whole.',
    indicator_code: 'B5.1.3.1.1',
    indicator_codes: ['B5.1.3.1.1'],
  };
  const sampleQuestion2 = {
    question_text: 'Which fraction is equivalent to 2/4?',
    options: { A: '1/2', B: '2/3', C: '3/4', D: '1/4' },
    correct_answer: 'A',
    explanation: 'Dividing numerator and denominator by 2 gives 1/2.',
    indicator_code: 'B5.1.3.1.1',
    indicator_codes: ['B5.1.3.1.1'],
  };
  const completeEvent = {
    provider: 'openrouter',
    generation_id: 'gen-stream-101',
    generation_status: 'complete',
    requested_count: 2,
    delivered_count: 2,
    generated_count: 2,
    omitted_count: 0,
    coverage: { uncovered_indicators: [] },
    warnings: [],
    question_format: 'multiple_choice',
    stats: {
      duration_ms: 1420,
      ttft_ms: 480,
      math_verified: 2,
      math_corrected: 0,
      math_dropped: 0,
    },
  };

  const chunks = [
    ': open\n\n',
    'event: thinking\ndata: {"stage":"diagram_slice","label":"Designing diagram questions…"}\n\n',
    `event: question\ndata: ${JSON.stringify({ index: 0, question: sampleQuestion1, delivered_count: 1, requested_count: 2 })}\n\n`,
    'event: thinking\ndata: {"stage":"text_slice","label":"Writing remaining questions…"}\n\n',
    `event: question\ndata: ${JSON.stringify({ index: 1, question: sampleQuestion2, delivered_count: 2, requested_count: 2 })}\n\n`,
    `event: complete\ndata: ${JSON.stringify(completeEvent)}\n\n`,
  ];

  const payload = {
    indicator: 42,
    quantity: 2,
    bloom_level: 3,
    bloom_levels: [3, 4],
    difficulty_level: 'core',
    question_format: 'multiple_choice',
    visual_mode: 'auto',
    learner_visuals: true,
    visitor_id: 'visitor-abc',
  };

  const received = [];
  const result = await streamPublicQuestions(payload, {
    apiBaseUrl: 'https://learn.genesisengine.org/api',
    onEvent: (evt) => received.push(evt),
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      return makeStreamResponse(chunks);
    },
  });

  assert.equal(calls.length, 1);
  assert.equal(
    calls[0].url,
    `https://learn.genesisengine.org/api${PUBLIC_QUESTIONS_STREAM_PATH}`,
  );
  assert.equal(calls[0].opts.method, 'POST');
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].opts.headers.Accept, 'text/event-stream');
  assert.deepEqual(JSON.parse(calls[0].opts.body), payload);

  assert.deepEqual(
    received.map((e) => e.event),
    ['thinking', 'question', 'thinking', 'question', 'complete'],
  );
  assert.equal(received[0].data.label, 'Designing diagram questions…');
  assert.deepEqual(received[1].data.question, sampleQuestion1);
  assert.equal(received[2].data.label, 'Writing remaining questions…');
  assert.deepEqual(received[3].data.question, sampleQuestion2);
  assert.deepEqual(result, completeEvent);
});

test('streamPublicQuestions forwards continue_context payload and uses /api fallback path when apiBaseUrl is omitted in Node', async () => {
  const calls = [];
  const payload = {
    indicators: [10, 11],
    quantity: 3,
    question_format: 'multiple_choice',
    continue_context: {
      start_index: 2,
      existing_stems: ['Stem 1', 'Stem 2'],
      existing_answer_counts: { A: 1, B: 1, C: 0, D: 0 },
      existing_visuals_delivered: 1,
      existing_indicator_codes: ['B6.1.1.1.1'],
    },
  };

  const result = await streamPublicQuestions(payload, {
    fetchImpl: async (url, opts) => {
      calls.push({ url, opts });
      return makeStreamResponse([
        'event: complete\ndata: {"generation_id":"gen-cont","delivered_count":3,"requested_count":3}\n\n',
      ]);
    },
  });

  assert.equal(calls[0].url, `/api${PUBLIC_QUESTIONS_STREAM_PATH}`);
  assert.deepEqual(JSON.parse(calls[0].opts.body), payload);
  assert.equal(result.generation_id, 'gen-cont');
});

test('streamPublicQuestions forwards AbortController cancellation as AbortError', async () => {
  const controller = new AbortController();
  const encoder = new TextEncoder();

  const fetchImpl = async (_url, opts) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(streamController) {
        streamController.enqueue(
          encoder.encode(
            'event: question\ndata: {"index":0,"question":{"question_text":"Q1"},"delivered_count":1,"requested_count":5}\n\n',
          ),
        );
        opts.signal.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          streamController.error(err);
        }, { once: true });
        setTimeout(() => controller.abort(), 15);
      },
    }),
  });

  const seenQuestions = [];
  await assert.rejects(
    () => streamPublicQuestions(
      { indicator: 1, quantity: 5 },
      {
        apiBaseUrl: 'https://learn.genesisengine.org/api',
        signal: controller.signal,
        onEvent: (evt) => {
          if (evt.event === 'question') seenQuestions.push(evt.data.question);
        },
        fetchImpl,
      },
    ),
    (err) => err.name === 'AbortError' && err.code !== 'stream_timeout',
  );
  assert.equal(seenQuestions.length, 1);
});

test('streamPublicQuestions surfaces pre-first-question HTTP 503 streaming_unavailable error shape', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 503,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({
      error: 'Question streaming is temporarily unavailable.',
      code: 'streaming_unavailable',
    }),
  });

  await assert.rejects(
    () => streamPublicQuestions(
      { indicator: 9, quantity: 5 },
      {
        apiBaseUrl: 'https://learn.genesisengine.org/api',
        fetchImpl,
      },
    ),
    (err) => (
      err.status === 503
      && err.code === 'streaming_unavailable'
      && err.message === 'Question streaming is temporarily unavailable.'
      && err.sawFirstContent === false
      && err.sawBlockStart === false
      && err.data?.code === 'streaming_unavailable'
    ),
  );
});

test('streamPublicQuestions switches to idleTimeoutMs on question event and tags Question stream label', async () => {
  const encoder = new TextEncoder();
  const fetchImpl = async (_url, opts) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(streamController) {
        streamController.enqueue(
          encoder.encode(
            'event: question\ndata: {"index":0,"question":{"question_text":"First"},"delivered_count":1,"requested_count":4}\n\n',
          ),
        );
        opts.signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          streamController.error(err);
        }, { once: true });
      },
    }),
  });

  const startedAt = Date.now();
  await assert.rejects(
    () => streamPublicQuestions(
      { indicator: 7, quantity: 4 },
      {
        apiBaseUrl: 'https://learn.genesisengine.org/api',
        preFirstTokenTimeoutMs: 500,
        idleTimeoutMs: 45,
        fetchImpl,
      },
    ),
    (err) => (
      err.code === 'stream_timeout'
      && err.message === 'Question stream timed out waiting for data.'
      && err.sawFirstContent === true
    ),
  );
  const elapsed = Date.now() - startedAt;
  assert.ok(elapsed < 300, `Expected idleTimeoutMs (~45ms), got ${elapsed}ms`);
});
