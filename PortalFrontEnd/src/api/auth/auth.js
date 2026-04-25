/**
 * Auth API Endpoints
 * Handles login, logout, token refresh, and user profile
 */

import { apiPost, apiGet } from './client'
import { ENDPOINTS } from '../config'

/**
 * Login with username and password
 * Returns access token, refresh token, and user data
 */
export async function authLogin(username, password) {
  return apiPost(ENDPOINTS.LOGIN, { username, password }, { skipAuth: true });
}

/**
 * Logout and revoke refresh token
 * Returns 204 No Content on success
 */
export async function authLogout(refreshToken) {
  return apiPost('/auth/logout/', { refresh: refreshToken })
}

/**
 * Get current user profile and role-specific data
 */
export async function authGetMe() {
  return apiGet('/auth/me/')
}
