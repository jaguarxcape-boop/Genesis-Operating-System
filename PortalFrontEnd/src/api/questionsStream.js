/**
 * Browser SSE wrapper for Assessment Tools card-by-card question streaming.
 * Connects to `POST ${API_BASE_URL}/ai-coach/question-generator/public/generate/stream/`
 * via `streamSsePost`.
 */

import { parseSseFrame, streamSsePost } from './sseClient.js';

export { parseSseFrame };

export const PUBLIC_QUESTIONS_STREAM_PATH = '/ai-coach/question-generator/public/generate/stream/';

let cachedApiBaseUrl = null;

async function resolveApiBaseUrl(apiBaseUrlOverride) {
  if (typeof apiBaseUrlOverride === 'string' && apiBaseUrlOverride.trim()) {
    return apiBaseUrlOverride.trim().replace(/\/+$/, '');
  }
  if (cachedApiBaseUrl !== null) {
    return cachedApiBaseUrl;
  }
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    try {
      const mod = await import('./config.js');
      if (typeof mod?.API_BASE_URL === 'string' && mod.API_BASE_URL.trim()) {
        cachedApiBaseUrl = mod.API_BASE_URL.trim().replace(/\/+$/, '');
        return cachedApiBaseUrl;
      }
    } catch {
      // Fall through to non-Vite runtime fallback below.
    }
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api`;
  }
  return '/api';
}

/**
 * Stream verified Assessment Tools questions card-by-card over SSE.
 *
 * Resolves with the final `event: complete` metadata payload, or throws a
 * structured error on non-OK HTTP, non-SSE response, `event: error`,
 * timeout (`code === 'stream_timeout'`), or user cancellation (`AbortError`).
 */
export async function streamPublicQuestions(
  payload,
  {
    signal,
    onEvent,
    preFirstTokenTimeoutMs = 35000,
    idleTimeoutMs = 25000,
    fetchImpl = fetch,
    apiBaseUrl,
  } = {},
) {
  const baseUrl = await resolveApiBaseUrl(apiBaseUrl);
  const url = `${baseUrl}${PUBLIC_QUESTIONS_STREAM_PATH}`;

  return await streamSsePost(url, payload, {
    signal,
    onEvent,
    firstContentEvents: ['question'],
    streamLabel: 'Question stream',
    preFirstTokenTimeoutMs,
    idleTimeoutMs,
    fetchImpl,
  });
}
