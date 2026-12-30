import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FIRST_CONTENT_EVENTS,
  parseSseFrame,
  streamSsePost,
} from './sseClient.js';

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

function makeStallingStreamFetch(initialChunks, delayMs = 0) {
  const encoder = new TextEncoder();
  return async (_url, opts) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(controller) {
        let timer = null;
        const enqueueAll = () => {
          for (const chunk of initialChunks) {
            controller.enqueue(
              typeof chunk === 'string' ? encoder.encode(chunk) : chunk,
            );
          }
        };
        if (delayMs > 0) {
          timer = setTimeout(enqueueAll, delayMs);
        } else {
          enqueueAll();
        }
        opts.signal.addEventListener('abort', () => {
          if (timer !== null) clearTimeout(timer);
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          controller.error(abortErr);
        }, { once: true });
      },
    }),
  });
}

test('DEFAULT_FIRST_CONTENT_EVENTS includes all canonical streaming content events', () => {
  assert.deepEqual(
    [...DEFAULT_FIRST_CONTENT_EVENTS],
    ['block_start', 'question', 'reply_delta', 'patch_delta'],
  );
});

test('multi-chunk framing reassembles split UTF-8, CRLF, multi-line data, comments, and trailing EOF frame', async () => {
  const encoder = new TextEncoder();
  const raw = [
    ': keep-alive ping\r\n\r\n',
    'event: thinking\r\ndata: {"label":"Preparing"}\r\n\r\n',
    'event: question\ndata: {"index":0,\ndata: "stem":"Find x when 2x + 3 = 11 — Ɛyɛ"}\n\n',
    // Trailing complete event without trailing blank line (flushed on EOF)
    'event: complete\ndata: {"delivered_count":1,"provider":"openrouter"}',
  ].join('');
  const bytes = encoder.encode(raw);

  // Deliberately slice every 5 bytes across JSON syntax, CRLF delimiters, and UTF-8 glyphs.
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 5) {
    chunks.push(bytes.slice(i, i + 5));
  }

  const received = [];
  const complete = await streamSsePost(
    'https://example.test/api/ai-coach/question-generator/public/generate/stream/',
    { subject: 'Mathematics' },
    {
      fetchImpl: async () => makeStreamResponse(chunks),
      onEvent: (evt) => received.push(evt),
    },
  );

  assert.deepEqual(complete, { delivered_count: 1, provider: 'openrouter' });
  assert.deepEqual(
    received.map((e) => e.event),
    ['thinking', 'question', 'complete'],
  );
  assert.equal(received[1].data.stem, 'Find x when 2x + 3 = 11 — Ɛyɛ');
  assert.equal(parseSseFrame(': comment only'), null);
});

test('switches from preFirstTokenTimeoutMs to idleTimeoutMs when any default or custom firstContentEvent arrives', async () => {
  // 1) With default firstContentEvents, `question` switches immediately to the shorter idleTimeoutMs.
  const startedAtDefault = Date.now();
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: makeStallingStreamFetch([
          'event: question\ndata: {"index":0,"question":{"id":1}}\n\n',
        ]),
        preFirstTokenTimeoutMs: 450,
        idleTimeoutMs: 45,
        streamLabel: 'Question stream',
      },
    ),
    (err) => (
      err.code === 'stream_timeout'
      && err.message === 'Question stream timed out waiting for data.'
      && err.sawFirstContent === true
      && err.sawBlockStart === true
    ),
  );
  const elapsedDefault = Date.now() - startedAtDefault;
  assert.ok(
    elapsedDefault < 300,
    `Expected idleTimeoutMs (~45ms) instead of preFirstTokenTimeoutMs (450ms), took ${elapsedDefault}ms`,
  );

  // 2) With custom firstContentEvents, `block_start` does NOT flip sawFirstContent,
  //    while the custom event DOES flip sawFirstContent and triggers idleTimeoutMs.
  const chunksBeforeCustom = [
    'event: block_start\ndata: {"slot_id":"s1"}\n\n',
    'event: error\ndata: {"code":"provider_down"}\n\n',
  ];
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: async () => makeStreamResponse(chunksBeforeCustom),
        firstContentEvents: ['custom_chunk'],
        streamLabel: 'Assessment stream',
      },
    ),
    (err) => (
      err.code === 'provider_down'
      && err.message === 'Assessment stream failed.'
      && err.sawFirstContent === false
      && err.sawBlockStart === false
    ),
  );

  const startedAtCustom = Date.now();
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: makeStallingStreamFetch([
          'event: thinking\ndata: {"label":"Waiting"}\n\n',
          'event: custom_chunk\ndata: {"text":"hi"}\n\n',
        ]),
        firstContentEvents: ['custom_chunk'],
        preFirstTokenTimeoutMs: 450,
        idleTimeoutMs: 45,
        streamLabel: 'Custom stream',
      },
    ),
    (err) => (
      err.code === 'stream_timeout'
      && err.message === 'Custom stream timed out waiting for data.'
      && err.sawFirstContent === true
      && err.sawBlockStart === true
    ),
  );
  const elapsedCustom = Date.now() - startedAtCustom;
  assert.ok(
    elapsedCustom < 300,
    `Expected custom event to switch to idleTimeoutMs (~45ms), took ${elapsedCustom}ms`,
  );
});

test('uses default "AI stream" fallback labels for unnamed errors and timeouts', async () => {
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: async () => makeStreamResponse([
          'event: reply_delta\ndata: {"text":"Hello"}\n\n',
          'event: error\ndata: {"code":"upstream_error"}\n\n',
        ]),
      },
    ),
    (err) => (
      err.message === 'AI stream failed.'
      && err.code === 'upstream_error'
      && err.sawFirstContent === true
      && err.sawBlockStart === true
    ),
  );

  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: makeStallingStreamFetch([
          'event: thinking\ndata: {"stage":"init"}\n\n',
        ]),
        preFirstTokenTimeoutMs: 40,
        idleTimeoutMs: 500,
      },
    ),
    (err) => (
      err.code === 'stream_timeout'
      && err.message === 'AI stream timed out waiting for data.'
      && err.sawFirstContent === false
      && err.sawBlockStart === false
    ),
  );
});

test('caller AbortSignal throws AbortError both when pre-aborted and when aborted mid-stream', async () => {
  // Pre-aborted signal
  const preAborted = new AbortController();
  preAborted.abort();
  let fetchCalled = false;
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        signal: preAborted.signal,
        fetchImpl: async () => {
          fetchCalled = true;
          return makeStreamResponse([]);
        },
      },
    ),
    (err) => err.name === 'AbortError' && err.code !== 'stream_timeout',
  );
  assert.equal(fetchCalled, false);

  // Mid-stream abort
  const midStreamController = new AbortController();
  const encoder = new TextEncoder();
  const fetchImpl = async (_url, opts) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode('event: patch_delta\ndata: {"slot_id":"s1","text":"A"}\n\n'),
        );
        opts.signal.addEventListener('abort', () => {
          const err = new Error('User cancelled');
          err.name = 'AbortError';
          controller.error(err);
        }, { once: true });
        setTimeout(() => midStreamController.abort(), 15);
      },
    }),
  });

  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        signal: midStreamController.signal,
        fetchImpl,
        preFirstTokenTimeoutMs: 1000,
        idleTimeoutMs: 1000,
      },
    ),
    (err) => err.name === 'AbortError' && err.code !== 'stream_timeout',
  );
});

test('HTTP 401 invokes onUnauthorized once, retries with refreshed headers, and stops on persistent 401', async () => {
  const seenAuthHeaders = [];
  let attempt = 0;

  const fetchImpl = async (_url, opts) => {
    attempt += 1;
    seenAuthHeaders.push(opts.headers.Authorization);
    if (attempt === 1) {
      return {
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ detail: 'Token expired' }),
      };
    }
    return makeStreamResponse([
      'event: reply_delta\ndata: {"text":"Refreshed!"}\n\n',
      'event: complete\ndata: {"reply":"Refreshed!"}\n\n',
    ]);
  };

  let refreshCalls = 0;
  const result = await streamSsePost(
    'https://example.test/api/lessons/study-notes-chat/',
    { message: 'Explain osmosis' },
    {
      headers: { Authorization: 'Bearer expired-token' },
      credentials: 'include',
      fetchImpl,
      onUnauthorized: async (prevHeaders) => {
        refreshCalls += 1;
        assert.equal(prevHeaders.Authorization, 'Bearer expired-token');
        return { ...prevHeaders, Authorization: 'Bearer fresh-token' };
      },
    },
  );

  assert.equal(refreshCalls, 1);
  assert.deepEqual(seenAuthHeaders, ['Bearer expired-token', 'Bearer fresh-token']);
  assert.deepEqual(result, { reply: 'Refreshed!' });

  // Persistent 401 after single refresh must NOT loop infinitely.
  let failingAttempts = 0;
  let failingRefreshCalls = 0;
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        headers: { Authorization: 'Bearer stale' },
        fetchImpl: async () => {
          failingAttempts += 1;
          return {
            ok: false,
            status: 401,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({ code: 'session_expired', detail: 'Session expired' }),
          };
        },
        onUnauthorized: async () => {
          failingRefreshCalls += 1;
          return { Authorization: 'Bearer still-bad' };
        },
      },
    ),
    (err) => err.status === 401 && err.code === 'session_expired' && err.sawBlockStart === false,
  );
  assert.equal(failingRefreshCalls, 1);
  assert.equal(failingAttempts, 2);

  // Returning null from onUnauthorized surfaces the original 401 immediately.
  let nullRefreshAttempts = 0;
  await assert.rejects(
    () => streamSsePost(
      'https://example.test/sse',
      {},
      {
        fetchImpl: async () => {
          nullRefreshAttempts += 1;
          return {
            ok: false,
            status: 401,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({ detail: 'Unauthorized' }),
          };
        },
        onUnauthorized: async () => null,
      },
    ),
    (err) => err.status === 401 && err.message === 'Unauthorized',
  );
  assert.equal(nullRefreshAttempts, 1);
});
