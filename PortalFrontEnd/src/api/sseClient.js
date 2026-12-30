/**
 * Pure ESM Server-Sent Events (SSE) POST streaming client.
 * Zero browser/Vite/store dependencies so it can be unit-tested directly with `node --test`.
 */

function parseRetryAfterHeader(value) {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const parsedDate = Date.parse(value);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, Math.ceil((parsedDate - Date.now()) / 1000));
  }
  return undefined;
}

/**
 * Parse a single SSE frame (separated by blank lines) into `{ event, data }`.
 * Returns `null` for blank frames or comment-only keep-alive frames (`: ...`).
 */
export function parseSseFrame(rawFrame) {
  if (!rawFrame || typeof rawFrame !== 'string') return null;

  const lines = rawFrame.split(/\r?\n/);
  let eventName = '';
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const field = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1).replace(/^ /, '');
    if (field === 'event') {
      eventName = value;
    } else if (field === 'data') {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0) return null;

  const rawData = dataLines.join('\n');
  let parsedData;
  try {
    parsedData = JSON.parse(rawData);
  } catch {
    parsedData = { raw: rawData };
  }

  return {
    event: eventName || 'message',
    data: parsedData,
  };
}

export const DEFAULT_FIRST_CONTENT_EVENTS = Object.freeze([
  'block_start',
  'question',
  'reply_delta',
  'patch_delta',
]);

function makeStreamError(message, extras = {}) {
  const error = new Error(message);
  Object.assign(error, extras);
  return error;
}

/**
 * Stream a POST request that responds with `text/event-stream`.
 *
 * - Supports caller `AbortSignal` forwarding (throws `AbortError` on user cancel).
 * - Runs a two-stage inactivity watchdog (`preFirstTokenTimeoutMs` before any event
 *   in `firstContentEvents` arrives, then `idleTimeoutMs` reset on every received chunk),
 *   throwing `err.code === 'stream_timeout'` (NOT `AbortError`) when tripped.
 * - Tracks `sawFirstContent` and exposes `sawBlockStart: sawFirstContent` on thrown
 *   errors for backward compatibility.
 * - Supports optional single HTTP 401 refresh via `onUnauthorized`.
 * - Resolves with the `event: complete` payload, or throws on non-OK HTTP,
 *   non-SSE content type, `event: error`, or unexpected EOF.
 */
export async function streamSsePost(
  url,
  body,
  {
    headers = {},
    credentials,
    signal,
    onEvent,
    onUnauthorized,
    firstContentEvents = DEFAULT_FIRST_CONTENT_EVENTS,
    streamLabel = 'AI stream',
    preFirstTokenTimeoutMs = 35000,
    idleTimeoutMs = 20000,
    fetchImpl = fetch,
  } = {},
) {
  const resolvedLabel = (
    typeof streamLabel === 'string' && streamLabel.trim()
      ? streamLabel.trim()
      : 'AI stream'
  );
  const firstContentEventSet = new Set(
    Array.isArray(firstContentEvents) || firstContentEvents instanceof Set
      ? firstContentEvents
      : DEFAULT_FIRST_CONTENT_EVENTS,
  );
  const internalController = new AbortController();
  let timedOut = false;
  let sawFirstContent = false;
  let watchdogTimer = null;

  const clearWatchdog = () => {
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const armWatchdog = (ms) => {
    clearWatchdog();
    if (!Number.isFinite(ms) || ms <= 0) return;
    watchdogTimer = setTimeout(() => {
      timedOut = true;
      internalController.abort();
    }, ms);
  };

  const onCallerAbort = () => {
    clearWatchdog();
    internalController.abort(signal.reason);
  };

  if (signal) {
    if (signal.aborted) {
      const abortErr = new Error('The operation was aborted.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const serializedBody = JSON.stringify(body ?? {});
    const sendFetch = (requestHeaders) => {
      const fetchOpts = {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...requestHeaders,
        },
        body: serializedBody,
        signal: internalController.signal,
      };
      if (credentials !== undefined) {
        fetchOpts.credentials = credentials;
      }
      return fetchImpl(url, fetchOpts);
    };

    armWatchdog(preFirstTokenTimeoutMs);
    let response = await sendFetch(headers);

    if (response.status === 401 && typeof onUnauthorized === 'function') {
      try {
        response.body?.cancel?.();
      } catch {
        // Ignore unread 401 body cleanup failures.
      }
      const refreshedHeaders = await onUnauthorized(headers);
      if (refreshedHeaders) {
        armWatchdog(preFirstTokenTimeoutMs);
        response = await sendFetch(refreshedHeaders);
      }
    }

    if (!response.ok) {
      clearWatchdog();
      let errorBody = null;
      try {
        errorBody = await response.json();
      } catch {
        errorBody = null;
      }
      const retryAfterSeconds = (
        errorBody?.retry_after_seconds
        ?? parseRetryAfterHeader(response.headers?.get?.('retry-after'))
      );
      const message = (
        errorBody?.detail
        || errorBody?.error
        || `Stream request failed with status ${response.status}.`
      );
      throw makeStreamError(message, {
        status: response.status,
        data: errorBody,
        code: errorBody?.code || errorBody?.error_code || '',
        retryAfterSeconds,
        sawFirstContent,
        sawBlockStart: sawFirstContent,
      });
    }

    const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();
    if (!contentType.includes('text/event-stream') || !response.body?.getReader) {
      clearWatchdog();
      throw makeStreamError('Server did not return an SSE stream.', {
        status: response.status,
        code: 'non_sse_response',
        sawFirstContent,
        sawBlockStart: sawFirstContent,
      });
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let completePayload = null;

    const processFrame = (rawFrame) => {
      const parsed = parseSseFrame(rawFrame);
      if (!parsed) return;
      if (!sawFirstContent && firstContentEventSet.has(parsed.event)) {
        sawFirstContent = true;
      }
      onEvent?.(parsed);
      if (parsed.event === 'complete') {
        completePayload = parsed.data;
      } else if (parsed.event === 'error') {
        const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
        const code = data.code || 'stream_failed';
        throw makeStreamError(data.detail || `${resolvedLabel} failed.`, {
          code,
          detail: data.detail,
          data,
          status: code === 'rate_limited' ? 429 : 502,
          retryAfterSeconds: data.retry_after_seconds,
          sawFirstContent,
          sawBlockStart: sawFirstContent,
        });
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const hadFirstContentBeforeChunk = sawFirstContent;
        armWatchdog(sawFirstContent ? idleTimeoutMs : preFirstTokenTimeoutMs);
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          processFrame(frame);
        }

        // If this chunk introduced the first content event, switch immediately
        // from preFirstTokenTimeoutMs to idleTimeoutMs for the next read.
        if (!hadFirstContentBeforeChunk && sawFirstContent) {
          armWatchdog(idleTimeoutMs);
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processFrame(buffer);
      }
    } finally {
      clearWatchdog();
      try {
        await reader.cancel();
      } catch {
        // Reader may already be closed cleanly.
      }
    }

    if (!completePayload) {
      throw makeStreamError('Stream ended before completion.', {
        code: 'stream_eof',
        sawFirstContent,
        sawBlockStart: sawFirstContent,
      });
    }

    return completePayload;
  } catch (error) {
    if (timedOut) {
      throw makeStreamError(`${resolvedLabel} timed out waiting for data.`, {
        code: 'stream_timeout',
        sawFirstContent,
        sawBlockStart: sawFirstContent,
      });
    }
    throw error;
  } finally {
    clearWatchdog();
    if (signal) {
      signal.removeEventListener('abort', onCallerAbort);
    }
  }
}
