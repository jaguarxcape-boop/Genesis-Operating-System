/**
 * Auth Redirect Utilities
 * Django-style `next` parameter helpers for the Genesis OS frontend.
 *
 * These utilities centralize the capture, sanitization, and restoration of a
 * user's originally-requested page across the login flow. They guard against
 * open-redirect attacks (external URLs, protocol-relative URLs, javascript:
 * URIs) while preserving deep links, query strings, and hash fragments.
 */

import { PATHS } from '../routes/paths'

const LOGIN_PATH = PATHS.AUTH.LOGIN

/**
 * Returns the React Router basename used by the SPA.
 * Mirrors the detection logic in src/routes/index.jsx so that full-browser
 * navigations (e.g. window.location.href after session expiry) target the
 * correct app root.
 *
 * @returns {string} '/' in production, '/static' on the Vite dev server
 */
export function getRouterBasename() {
  if (typeof window === 'undefined') return '/'
  return window.location.port === '5173' ? '/static' : '/'
}

/**
 * Sanitizes a candidate `next` value to ensure it is a safe internal path.
 *
 * Rejected values:
 *  - Non-strings / empty values
 *  - Values with a URL scheme (http:, https:, javascript:, data:, ...)
 *  - Protocol-relative URLs (//evil.com)
 *  - Backslash tricks (\/evil.com)
 *  - Values not starting with a single '/'
 *  - The login page itself (prevents redirect loops)
 *
 * @param {string|null|undefined} next - raw next value (query param or router state)
 * @returns {string|null} safe internal app path, or null when invalid
 */
export function sanitizeNextPath(next) {
  if (typeof next !== 'string' || !next.trim()) return null

  let candidate = next.trim()

  // Defensively decode (handles single/double encoding) before validation
  for (let i = 0; i < 2; i += 1) {
    try {
      const decoded = decodeURIComponent(candidate)
      if (decoded === candidate) break
      candidate = decoded
    } catch {
      break // malformed encoding - use raw value
    }
  }

  // Reject URL schemes: e.g. https://, javascript:, data:, mailto:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) return null

  // Reject protocol-relative URLs and backslash-based tricks
  if (candidate.startsWith('//')) return null
  if (candidate.includes('\\')) return null

  // Must be an absolute, application-relative path
  if (!candidate.startsWith('/')) return null

  // Loop protection: never send the user back to the login page
  if (
    candidate === LOGIN_PATH ||
    candidate.startsWith(`${LOGIN_PATH}?`) ||
    candidate.startsWith(`${LOGIN_PATH}#`)
  ) {
    return null
  }

  return candidate
}

/**
 * Builds a login redirect URL with an encoded `next` parameter.
 *
 * Example:
 *   buildLoginRedirectUrl('/finance/student-accounts?page=2', { expired: 'true' })
 *   => '/login?next=%2Ffinance%2Fstudent-accounts%3Fpage%3D2&expired=true'
 *
 * @param {string|null} appPath - internal app path (pathname + search + hash) to remember
 * @param {Object} [extraParams] - additional query params to include (e.g. { expired: 'true' })
 * @returns {string} router-relative login URL
 */
export function buildLoginRedirectUrl(appPath, extraParams = {}) {
  const params = new URLSearchParams()

  const safePath = sanitizeNextPath(appPath)
  if (safePath) {
    params.set('next', safePath)
  }

  Object.entries(extraParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value))
    }
  })

  const qs = params.toString()
  return qs ? `${LOGIN_PATH}?${qs}` : LOGIN_PATH
}

/**
 * Returns the current app-relative URL (pathname + search + hash).
 *
 * Outside React Router (e.g. in the auth store), window.location is used and
 * the '/static' Vite dev basename is stripped so the captured value is always
 * router-relative (e.g. /finance/student-accounts?page=2#section).
 *
 * @returns {string} app-relative current URL
 */
export function getAppRelativeCurrentPath() {
  if (typeof window === 'undefined') return '/'
  const { pathname, search, hash } = window.location
  let appPath = pathname

  const basename = getRouterBasename()
  if (basename !== '/' && (appPath === basename || appPath.startsWith(`${basename}/`))) {
    appPath = appPath.slice(basename.length) || '/'
  }

  return `${appPath}${search}${hash}`
}

