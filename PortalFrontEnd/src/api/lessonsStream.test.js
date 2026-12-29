import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSseFrame, streamSsePost } from './sseClient.js';

function makeStreamResponse(chunks, { contentType = 'text/event-stream; charset=utf-8', status = 200, headers = {} } = {}) {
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

test('parseSseFrame ignores comments and handles CRLF + multi-line data', () => {
  assert.equal(parseSseFrame(''), null);
  assert.equal(parseSseFrame(': keep-alive'), null);
  assert.equal(parseSseFrame(': ping\r\n: pong'), null);

  const frame = parseSseFrame('event: delta\r\ndata: {"slot_id":"topic",\r\ndata: "text":"Hello"}');
  assert.deepEqual(frame, {
    event: 'delta',
    data: { slot_id: 'topic', text: 'Hello' },
  });

  const plain = parseSseFrame('data: not-json');
  assert.deepEqual(plain, {
    event: 'message',
    data: { raw: 'not-json' },
  });
});

test('streamSsePost reassembles frames split mid-JSON and mid-UTF-8 Twi characters', async () => {
  const encoder = new TextEncoder();
  const raw = [
    ': opening stream\n\n',
    'event: thinking\ndata: {"stage":"curriculum_loaded","label":"Loaded Twi"}\n\n',
    'event: block_start\ndata: {"slot_id":"topic","kind":"topic","title":""}\n\n',
    'event: delta\ndata: {"slot_id":"topic","text":"Nkyekyɛmu ne Ɔkasafo"}\n\n',
    'event: block_end\ndata: {"slot_id":"topic"}\n\n',
    'event: complete\ndata: {"plan_id":42,"plan_data":{"study_notes":{"topic":"Nkyekyɛmu ne Ɔkasafo"}}}\n\n',
  ].join('');
  const bytes = encoder.encode(raw);

  // Split every 7 bytes to deliberately slice through JSON keys and multi-byte UTF-8 code points.
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 7) {
    chunks.push(bytes.slice(i, i + 7));
  }

  const events = [];
  const complete = await streamSsePost(
    'https://example.test/api/lessons/public/stream-notes/',
    { indicator_code: 'B7.1' },
    {
      fetchImpl: async () => makeStreamResponse(chunks),
      onEvent: (evt) => events.push(evt),
    },
  );

  assert.equal(complete.plan_id, 42);
  assert.equal(complete.plan_data.study_notes.topic, 'Nkyekyɛmu ne Ɔkasafo');
  assert.deepEqual(
    events.map((e) => e.event),
    ['thinking', 'block_start', 'delta', 'block_end', 'complete'],
  );
  assert.equal(events[2].data.text, 'Nkyekyɛmu ne Ɔkasafo');
});

test('streamSsePost forwards AbortController cancellation as AbortError', async () => {
  const controller = new AbortController();
  const fetchImpl = async (_url, opts) => new Promise((_resolve, reject) => {
    opts.signal.addEventListener('abort', () => {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
    }, { once: true });
    controller.abort();
  });

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, { signal: controller.signal, fetchImpl }),
    (err) => err.name === 'AbortError',
  );
});

test('streamSsePost throws structured error on HTTP 429 JSON response', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 429,
    headers: new Headers({ 'content-type': 'application/json', 'retry-after': '120' }),
    json: async () => ({
      code: 'rate_limited',
      detail: 'Too many requests',
      retry_after_seconds: 120,
    }),
  });

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, { fetchImpl }),
    (err) => (
      err.status === 429
      && err.code === 'rate_limited'
      && err.retryAfterSeconds === 120
      && err.message === 'Too many requests'
    ),
  );
});

test('streamSsePost rejects non-SSE 200 responses with non_sse_response code', async () => {
  const fetchImpl = async () => makeStreamResponse(
    ['<html><body>proxy error</body></html>'],
    { contentType: 'text/html', status: 200 },
  );

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, { fetchImpl }),
    (err) => err.code === 'non_sse_response' && err.sawBlockStart === false,
  );
});

test('streamSsePost surfaces mid-stream event: error with sawBlockStart === true', async () => {
  const chunks = [
    'event: block_start\ndata: {"slot_id":"topic","kind":"topic","title":""}\n\n',
    'event: delta\ndata: {"slot_id":"topic","text":"Partial"}\n\n',
    'event: error\ndata: {"code":"incomplete_notes","detail":"Provider dropped"}\n\n',
  ];

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, {
      fetchImpl: async () => makeStreamResponse(chunks),
    }),
    (err) => err.code === 'incomplete_notes' && err.sawBlockStart === true,
  );
});

test('streamSsePost throws stream_eof when connection closes before event: complete', async () => {
  const chunks = [
    'event: block_start\ndata: {"slot_id":"topic","kind":"topic","title":""}\n\n',
    'event: delta\ndata: {"slot_id":"topic","text":"Half finished"}\n\n',
  ];

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, {
      fetchImpl: async () => makeStreamResponse(chunks),
    }),
    (err) => err.code === 'stream_eof' && err.sawBlockStart === true,
  );
});

test('streamSsePost inactivity watchdog throws stream_timeout instead of AbortError', async () => {
  const fetchImpl = async (_url, opts) => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        controller.enqueue(enc.encode('event: block_start\ndata: {"slot_id":"topic","kind":"topic"}\n\n'));
        opts.signal.addEventListener('abort', () => {
          const abortErr = new Error('Aborted by watchdog');
          abortErr.name = 'AbortError';
          controller.error(abortErr);
        }, { once: true });
      },
    }),
  });

  await assert.rejects(
    () => streamSsePost('https://example.test/sse', {}, {
      fetchImpl,
      preFirstTokenTimeoutMs: 40,
      idleTimeoutMs: 40,
    }),
    (err) => err.code === 'stream_timeout' && err.name !== 'AbortError',
  );
});
