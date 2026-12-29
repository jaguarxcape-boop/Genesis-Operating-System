/**
 * API Client Library
 * Provides a wrapper around fetch() with automatic token refresh,
 * error handling, and consistent request/response formatting
 */

import { useAuthStore } from '../../store/authStore'
import useTenantStore from '../../store/tenantStore'
import { API_BASE_URL } from '../config'

/**
 * Generic API request handler with token refresh logic
 * @param {string} endpoint - API endpoint (e.g., '/auth/me/')
 * @param {object} options - Fetch options (method, headers, body, etc.)
 * @returns {Promise<object>} - Parsed JSON response
 */
export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', headers = {}, body, skipAuth = false, timeoutMs = 60000, ...restOptions } = options

  // Get current tokens from auth store
  const { accessToken, refreshAccessToken, logout } = useAuthStore.getState()

  // Ensure endpoint starts with /
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`

  // Get current school ID from tenant store
  const { schoolId } = useTenantStore.getState()

  // CSRF helpers (Django-style)
  const getCookie = (name) => {
    if (typeof document === 'undefined') return null;
    const cookieString = document.cookie || '';
    const cookies = cookieString.split(';').map(c => c.trim());
    for (const c of cookies) {
      if (!c) continue;
      const [k, ...v] = c.split('=');
      if (k === name) return decodeURIComponent(v.join('=')) || null;
    }
    return null;
  };

  const csrfToken = getCookie('csrftoken');

  // Build headers
  const requestHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  }

  // Only add X-School-ID if we have a valid ID in the store
  if (schoolId) {
    requestHeaders['X-School-ID'] = schoolId.toString()
  }

  // Add Authorization header if token exists and not skipping auth
  if (accessToken && !skipAuth) {
    requestHeaders['Authorization'] = `Bearer ${accessToken}`
  }

  // Add CSRF header for unsafe methods when we have a csrftoken cookie
  const unsafeMethod = !['GET', 'HEAD', 'OPTIONS'].includes(String(method).toUpperCase());
  if (!skipAuth && unsafeMethod && csrfToken) {
    // Do not override if caller already set it
    if (!requestHeaders['X-CSRFToken'] && !requestHeaders['x-csrftoken']) {
      requestHeaders['X-CSRFToken'] = csrfToken;
    }
  }

  // Detect if body is FormData (for file uploads)
  const isFormData = body instanceof FormData;

  if (isFormData) {
    // Browser must set Content-Type with boundary for FormData
    delete requestHeaders['Content-Type'];
  }

  // Helper for fetch with strict timeout + caller AbortSignal forwarding
  const fetchWithTimeout = async (fetchUrl, fetchOptions, timeoutMs = 30000) => {
    const { signal: callerSignal, ...cleanFetchOptions } = fetchOptions || {};
    const controller = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => {
      controller.abort(callerSignal.reason);
    };
    if (callerSignal) {
      if (callerSignal.aborted) {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      const res = await fetch(fetchUrl, { ...cleanFetchOptions, signal: controller.signal });
      return res;
    } catch (error) {
      if (error.name === 'AbortError' && timedOut) {
        throw new Error('Request timed out. The server took too long to respond.');
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
      if (callerSignal) {
        callerSignal.removeEventListener('abort', onCallerAbort);
      }
    }
  };

  // First request attempt
  let response = await fetchWithTimeout(url, {
    method,
    headers: requestHeaders,
    // Ensure cookies are sent so Django can read/set csrftoken and session context.
    credentials: 'include',
    body: isFormData ? body : (body ? JSON.stringify(body) : undefined),
    ...restOptions,
  }, timeoutMs)

  // Handle 401 Unauthorized - token may have expired (only for authenticated requests)
  if (response.status === 401 && !skipAuth) {
    // Try to refresh token
    const refreshed = await refreshAccessToken()

    if (refreshed) {
      // Retry request with new token
      const newAccessToken = useAuthStore.getState().accessToken
      const retryHeaders = {
        ...requestHeaders,
        'Authorization': `Bearer ${newAccessToken}`,
      }

      response = await fetchWithTimeout(url, {
        method,
        headers: retryHeaders,
        body: isFormData ? body : (body ? JSON.stringify(body) : undefined),
        ...restOptions,
        skipAuth: skipAuth, // Pass skipAuth to the retried request
      }, timeoutMs)
    } else {
      // Refresh failed - user must login again via standardized store method
      logout(true)
      throw new Error('Session expired. Please login again.')
    }
  }

  // Handle other HTTP errors
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))

    // Extract the most relevant error message
    let errorMessage = errorData.detail || errorData.message;

    if (!errorMessage && typeof errorData === 'object') {
      // If no 'detail' or 'message', look for first field error
      const firstKey = Object.keys(errorData).find(k => k !== 'status' && k !== 'code' && k !== 'technical_details') || Object.keys(errorData)[0];
      if (firstKey) {
        const errorVal = errorData[firstKey];
        errorMessage = Array.isArray(errorVal) ? errorVal[0] : errorVal;

        // Include field name for context if it's a specific field error
        if (firstKey !== 'non_field_errors') {
          errorMessage = `${firstKey}: ${errorMessage}`;
        }
      }
    }

    if (!errorMessage) {
      errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    }

    const error = new Error(errorMessage)
    error.status = response.status
    error.data = errorData
    throw error
  }

  // Parse and return response
  // Some endpoints return 204 No Content
  if (response.status === 204) {
    return { success: true }
  }

  return await response.json()
}

/**
 * GET request helper
 */
export async function apiGet(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'GET' })
}

/**
 * POST request helper 
 */
export async function apiPost(endpoint, body, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'POST', body })
}

/**
 * PUT request helper
 */
export async function apiPut(endpoint, body, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'PUT', body })
}

/**
 * PATCH request helper
 */
export async function apiPatch(endpoint, body, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'PATCH', body })
}

/**
 * DELETE request helper
 */
export async function apiDelete(endpoint, options = {}) {
  return apiRequest(endpoint, { ...options, method: 'DELETE' })
}

/**
 * Specialized downloader for binary files (blobs)
 * Handles token attachment and error extraction
 */
export async function apiDownload(endpoint, filename) {
  const { accessToken } = useAuthStore.getState()
  const { schoolId } = useTenantStore.getState()

  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`

  const headers = {}
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`
  if (schoolId) headers['X-School-ID'] = schoolId.toString()

  const response = await fetch(url, { headers })

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    throw new Error(errorData.detail || 'Download failed')
  }

  const contentDisposition = response.headers.get('Content-Disposition')
  let actualFilename = filename
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/i)
    if (filenameMatch && filenameMatch[1]) {
      actualFilename = filenameMatch[1]
    }
  }

  const blob = await response.blob()
  const downloadUrl = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = downloadUrl
  link.setAttribute('download', actualFilename)
  document.body.appendChild(link)
  link.click()
  link.parentNode.removeChild(link)
  window.URL.revokeObjectURL(downloadUrl)

  return { success: true }
}
