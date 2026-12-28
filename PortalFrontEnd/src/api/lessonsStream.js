/**
 * Browser SSE wrapper for live Study Notes generation.
 * Connects to `POST /api/lessons/stream-notes/` (authenticated) or
 * `POST /api/lessons/public/stream-notes/` (public).
 */

import { useAuthStore } from '../store/authStore';
import useTenantStore from '../store/tenantStore';
import { getPublicLessonVisitorId } from '../utils/publicLessonAnalytics';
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
 * Resolves with the final `event: complete` payload (`{ plan_id, version, usage_id, plan_data, stats }`).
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
    preFirstTokenTimeoutMs,
    idleTimeoutMs,
    fetchImpl,
  });
}
