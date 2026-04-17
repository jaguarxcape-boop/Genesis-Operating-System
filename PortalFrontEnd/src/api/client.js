/**
 * API Client Library
 * Provides a wrapper around fetch() with automatic token refresh,
 * error handling, and consistent request/response formatting
 */

import { useAuthStore } from '../store/authStore'

const API_BASE_URL = 'http://localhost:8000/api'

/**
 * Generic API request handler with token refresh logic
 * @param {string} endpoint - API endpoint (e.g., '/auth/me/')
 * @param {object} options - Fetch options (method, headers, body, etc.)
 * @returns {Promise<object>} - Parsed JSON response
 */
export async function apiRequest(endpoint, options = {}) {
  const { method = 'GET', headers = {}, body, ...restOptions } = options

  // Get current tokens from auth store
  const { accessToken, refreshAccessToken, logout } = useAuthStore.getState()

  // Ensure endpoint starts with /
  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`

  // Build headers
  const requestHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  }

  // Add Authorization header if token exists
  if (accessToken) {
    requestHeaders['Authorization'] = `Bearer ${accessToken}`
  }

  // First request attempt
  let response = await fetch(url, {
    method,
    headers: requestHeaders,
    body: body ? JSON.stringify(body) : undefined,
    ...restOptions,
  })

  // Handle 401 Unauthorized - token may have expired
  if (response.status === 401) {
    // Try to refresh token
    const refreshed = await refreshAccessToken()

    if (refreshed) {
      // Retry request with new token
      const newAccessToken = useAuthStore.getState().accessToken
      const retryHeaders = {
        ...requestHeaders,
        'Authorization': `Bearer ${newAccessToken}`,
      }

      response = await fetch(url, {
        method,
        headers: retryHeaders,
        body: body ? JSON.stringify(body) : undefined,
        ...restOptions,
      })
    } else {
      // Refresh failed - user must login again
      logout()
      throw new Error('Session expired. Please login again.')
    }
  }

  // Handle other HTTP errors
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}))
    const errorMessage = errorData.detail || `HTTP ${response.status}: ${response.statusText}`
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
