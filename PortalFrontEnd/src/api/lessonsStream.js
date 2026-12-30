/**
 * Browser SSE wrapper for live Study Notes generation.
 * Connects to `POST /api/lessons/stream-notes/` (authenticated) or
 * `POST /api/lessons/public/stream-notes/` (public).
 */

import { useAuthStore } from '../store/authStore';
import useTenantStore from '../store/tenantStore';
import { getPublicLessonVisitorId } from '../utils/publicLessonAnalytics';
import { apiPost } from './auth/client';
import { API_BASE_URL } from './config';
import { parseSseFrame, streamSsePost } from './sseClient';

export { parseSseFrame };

function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const cookieString = document.cookie || '';
  const cookies = cookieString.split(';').map((c) => c.trim());
  for (const cookie of cookies) {
    if (!cookie) continue;
    const [key, ...rest] = cookie.split('=');
    if (key === name) {
      return decodeURIComponent(rest.join('=')) || null;
    }
  }
  return null;
}

function buildAuthHeaders(accessTokenOverride) {
  const { accessToken } = useAuthStore.getState();
  const { schoolId } = useTenantStore.getState();
  const token = accessTokenOverride ?? accessToken;
  const headers = {};

  if (schoolId) {
    headers['X-School-ID'] = schoolId.toString();
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const csrfToken = getCookie('csrftoken');
  if (csrfToken) {
    headers['X-CSRFToken'] = csrfToken;
  }
  return headers;
}

/**
 * Stream study notes from the backend SSE endpoint.
 * Supports optional `continue_from: { blocks }` to resume after a user stop.
 * Resolves with the final `event: complete` payload (`{ plan_id, version, usage_id, plan_data, chat_session_token, stats }`).
 */
export async function streamStudyNotes(
  payload,
  {
    isPublic = false,
    signal,
    onEvent,
    preFirstTokenTimeoutMs = 35000,
    idleTimeoutMs = 20000,
    fetchImpl = fetch,
  } = {},
) {
  const endpoint = isPublic ? '/lessons/public/stream-notes/' : '/lessons/stream-notes/';
  const url = `${API_BASE_URL}${endpoint}`;
  const requestBody = isPublic
    ? { ...payload, visitor_id: getPublicLessonVisitorId() }
    : payload;

  const headers = isPublic ? {} : buildAuthHeaders();
  const onUnauthorized = isPublic
    ? undefined
    : async () => {
      const { refreshAccessToken } = useAuthStore.getState();
      if (typeof refreshAccessToken !== 'function') return null;
      const refreshed = await refreshAccessToken();
      if (!refreshed) return null;
      const nextToken = useAuthStore.getState().accessToken;
      return buildAuthHeaders(nextToken);
    };

  return await streamSsePost(url, requestBody, {
    headers,
    credentials: isPublic ? undefined : 'include',
    signal,
    onEvent,
    onUnauthorized,
    firstContentEvents: ['block_start', 'delta'],
    streamLabel: 'Study notes stream',
    preFirstTokenTimeoutMs,
    idleTimeoutMs,
    fetchImpl,
  });
}

/**
 * Stream a Dual-Mode NaCCA Study Notes Copilot turn (`ask`, `patch_slot`,
 * `append_example`, `generate_quiz`, or `board_summary`).
 * Supports optional `continue_partial_reply` to resume a stopped assistant turn.
 */
export async function streamStudyNotesChat(
  payload,
  {
    isPublic = false,
    signal,
    onEvent,
    preFirstTokenTimeoutMs = 35000,
    idleTimeoutMs = 20000,
    fetchImpl = fetch,
  } = {},
) {
  const endpoint = isPublic ? '/lessons/public/study-notes-chat/' : '/lessons/study-notes-chat/';
  const url = `${API_BASE_URL}${endpoint}`;
  const requestBody = isPublic
    ? { ...payload, visitor_id: getPublicLessonVisitorId() }
    : payload;

  const headers = isPublic ? {} : buildAuthHeaders();
  const onUnauthorized = isPublic
    ? undefined
    : async () => {
      const { refreshAccessToken } = useAuthStore.getState();
      if (typeof refreshAccessToken !== 'function') return null;
      const refreshed = await refreshAccessToken();
      if (!refreshed) return null;
      const nextToken = useAuthStore.getState().accessToken;
      return buildAuthHeaders(nextToken);
    };

  return await streamSsePost(url, requestBody, {
    headers,
    credentials: isPublic ? undefined : 'include',
    signal,
    onEvent,
    onUnauthorized,
    firstContentEvents: ['reply_delta', 'patch_delta'],
    streamLabel: 'Study notes chat stream',
    preFirstTokenTimeoutMs,
    idleTimeoutMs,
    fetchImpl,
  });
}

/**
 * Stream a weekly or indicator-based teacher lesson plan step
 * (`outline`, `lesson`, or `phase`) from the backend SSE endpoint.
 * Resolves with the final `event: complete` payload matching `AILessonPlanView`.
 */
export async function streamWeeklyLessonStep(
  payload,
  {
    isPublic = false,
    signal,
    onEvent,
    preFirstTokenTimeoutMs = 35000,
    idleTimeoutMs = 25000,
    fetchImpl = fetch,
  } = {},
) {
  const endpoint = isPublic ? '/lessons/public/stream-plan/' : '/lessons/stream-plan/';
  const url = `${API_BASE_URL}${endpoint}`;
  const requestBody = isPublic
    ? { ...payload, visitor_id: getPublicLessonVisitorId() }
    : payload;

  const headers = isPublic ? {} : buildAuthHeaders();
  const onUnauthorized = isPublic
    ? undefined
    : async () => {
      const { refreshAccessToken } = useAuthStore.getState();
      if (typeof refreshAccessToken !== 'function') return null;
      const refreshed = await refreshAccessToken();
      if (!refreshed) return null;
      const nextToken = useAuthStore.getState().accessToken;
      return buildAuthHeaders(nextToken);
    };

  return await streamSsePost(url, requestBody, {
    headers,
    credentials: isPublic ? undefined : 'include',
    signal,
    onEvent,
    onUnauthorized,
    firstContentEvents: ['block_start', 'delta'],
    streamLabel: 'Lesson plan stream',
    preFirstTokenTimeoutMs,
    idleTimeoutMs,
    fetchImpl,
  });
}

/**
 * Synchronize deterministic non-LLM study chat actions (Undo / Add-to-notes)
 * for an authenticated teacher's persisted GeneratedLessonPlan.
 */
export async function syncStudyNotesChatState(planId, payload) {
  return await apiPost(`/lessons/plans/${encodeURIComponent(planId)}/study-chat-state/`, payload, {
    timeoutMs: 20000,
  });
}
