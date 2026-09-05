import { create } from 'zustand'
import { ENDPOINTS, API_BASE_URL } from '../api/config'
import { buildLoginRedirectUrl, getAppRelativeCurrentPath } from '../utils/authRedirect'

/**
 * Authentication Store (Zustand)
 * Manages user session, tokens, and authentication state
 */
export const useAuthStore = create((set, get) => ({
  // State
  user: null,
  accessToken: null,
  refreshToken: null,
  isLoading: true,
  error: null,
  isAuthenticated: false,
  setupComplete: null,
  schoolDetails: null,
  roadmap: null,
  temporalDetails: null,
  counts: null,
  onboardingError: null,

  /**
   * Helper to instantly verify if the current user has a specific permission
   */
  hasPermission: (permString) => {
    const user = get().user;
    if (!user) return false;
    // Admins implicitly have all permissions (or bypass checks in many cases)
    if (user.role === 'ADMIN') return true;
    return user.permissions?.includes(permString) || false;
  },

  /**
   * Helper to instantly verify if the school has a specific subscription feature
   */
  hasSubscriptionFeature: (featureCode) => {
    const user = get().user;
    if (!user || !user.subscription_features) return false;
    return user.subscription_features.includes(featureCode);
  },

  setSetupComplete: (status) => set({ setupComplete: status }),

  /**
   * Check institutional onboarding status
   */
  checkOnboardingStatus: async () => {
    set({ onboardingError: null });
    try {
      const { accessToken } = get();
      if (!accessToken) return;

      const response = await fetch(`${API_BASE_URL}/academics/onboarding/status/`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });

      if (response.status === 401) {
        get().logout(true); // Forced logout on expiration
        return null;
      }

      if (response.ok) {
        const data = await response.json();
        set({
          setupComplete: data.setup_complete,
          schoolDetails: data.school_details,
          roadmap: data.roadmap,
          temporalDetails: data.temporal_details,
          counts: data.counts,
          onboardingError: null
        });
        return data;
      } else {
        const errorMsg = response.status === 404
          ? "Institutional context could not be resolved. Please verify your domain."
          : "Server synchronization failed during institutional verification.";
        set({ onboardingError: errorMsg });
      }
    } catch (err) {
      console.error('Failed to check onboarding status:', err);
      set({ onboardingError: "Connection to the secure governance core was lost. Please check your internet." });
    }
  },

  /**
   * Restore tokens and user data from sessionStorage (called on app load)
   */
  bootstrapAuth: () => {
    set({ isLoading: true })
    try {
      const storedAccessToken = sessionStorage.getItem('accessToken')
      const storedRefreshToken = sessionStorage.getItem('refreshToken')
      const storedUser = sessionStorage.getItem('user')

      if (storedAccessToken && storedRefreshToken) {
        // Safely parse user - check if storedUser exists and is not the string "undefined"
        let user = null
        if (storedUser && storedUser !== 'undefined') {
          try {
            user = JSON.parse(storedUser)
          } catch (err) {
            console.error('Failed to parse stored user:', err)
            user = null
          }
        }

        set({
          accessToken: storedAccessToken,
          refreshToken: storedRefreshToken,
          user: user,
          isAuthenticated: !!user,
        })

        // Security Hardening: We always trigger a background user data & profile refresh 
        // to ensure subscription features, permissions, and personnel status are always 100% real-time up-to-date.
        get().fetchUserData();
        get().fetchUserProfile();

        // Always trigger a background status check so temporalDetails is available
        // for Sidebar (TEACHER/STUDENT need it too, especially after archive/end-cycle).
        get().checkOnboardingStatus();
        return
      }

      // No valid tokens found - ensure cleared state
      sessionStorage.removeItem('accessToken')
      sessionStorage.removeItem('refreshToken')
      sessionStorage.removeItem('user')
      set({ user: null, accessToken: null, refreshToken: null, isAuthenticated: false })
    } finally {
      set({ isLoading: false })
    }
  },

  /**
   * Fetch user data from /api/auth/me/ (requires valid accessToken in store)
   * Called after successful login to get user details
   */
  fetchUserData: async () => {
    try {
      const { accessToken } = get()
      if (!accessToken) {
        throw new Error('No access token available')
      }

      const response = await fetch(ENDPOINTS.ME, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
      })

      if (response.status === 401) {
        get().logout(true);
        throw new Error('Session expired');
      }

      if (!response.ok) {
        throw new Error('Failed to fetch user data')
      }

      const user = await response.json()

      // Store user data in sessionStorage and Zustand
      sessionStorage.setItem('user', JSON.stringify(user))
      set({ user })

      return user
    } catch (err) {
      console.error('Error fetching user data:', err)
      throw err
    }
  },

  /**
   * Login: POST /api/token/ with username, password, and role
   * Then fetch user data from /api/auth/me/
   * @param {string} username - User email/username
   * @param {string} password - User password
   * @param {string} role - User role ('STUDENT' or 'TEACHER') - sent for reference
   */
  login: async (username, password, role = 'STUDENT', deliveryChannel = 'SMS') => {
    set({ isLoading: true, error: null })
    try {
      // Step 1: Get tokens from /api/token/
      const tokenResponse = await fetch(ENDPOINTS.LOGIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role, delivery_channel: deliveryChannel }),
      })

      if (!tokenResponse.ok) {
        const errorData = await tokenResponse.json()
        if (errorData.requires_otp) {
           return { success: false, requiresOtp: true, ...errorData }
        }
        throw new Error(errorData.detail || 'Login failed')
      }

      const tokenData = await tokenResponse.json()
      const { access, refresh } = tokenData

      // Step 2: Store tokens in sessionStorage and Zustand
      sessionStorage.setItem('accessToken', access)
      sessionStorage.setItem('refreshToken', refresh)

      set({
        accessToken: access,
        refreshToken: refresh,
        isAuthenticated: true,
        error: null,
      })

      // Step 3: Fetch user data from /api/auth/me/ (now that we have the accessToken)
      const { fetchUserData } = get()
      const user = await fetchUserData()

      return { success: true, user }
    } catch (err) {
      const errorMessage = err.message || 'Login failed'
      set({ error: errorMessage, isAuthenticated: false, user: null })
      // Clear tokens on login failure
      sessionStorage.removeItem('accessToken')
      sessionStorage.removeItem('refreshToken')
      sessionStorage.removeItem('user')
      return { success: false, error: errorMessage }
    } finally {
      set({ isLoading: false })
    }
  },

  /**
   * resendOtp — Re-triggers the OTP SMS by calling the login endpoint again.
   * Does NOT update auth state on success — only returns the OTP-required signal.
   * The caller is responsible for resetting their countdown timer.
   */
  resendOtp: async (username, password, deliveryChannel = 'SMS') => {
    try {
      const res = await fetch(ENDPOINTS.LOGIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, delivery_channel: deliveryChannel }),
      })
      const data = await res.json()
      if (data.requires_otp) {
        return { success: true, ...data }
      }
      return { success: false, error: data.detail || 'Unexpected response from server.' }
    } catch (err) {
      return { success: false, error: err.message || 'Failed to resend OTP.' }
    }
  },

  verifyOtp: async (username_handle, otp) => {
    set({ isLoading: true, error: null })
    try {
      const tokenResponse = await fetch(`${API_BASE_URL}/token/verify-otp/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username_handle, otp }),
      })

      if (!tokenResponse.ok) {
        const errorData = await tokenResponse.json()
        throw new Error(errorData.detail || 'OTP verification failed')
      }

      const tokenData = await tokenResponse.json()
      const { access, refresh } = tokenData

      sessionStorage.setItem('accessToken', access)
      sessionStorage.setItem('refreshToken', refresh)

      set({
        accessToken: access,
        refreshToken: refresh,
        isAuthenticated: true,
        error: null,
      })

      const { fetchUserData } = get()
      const user = await fetchUserData()

      return { success: true, user }
    } catch (err) {
      const errorMessage = err.message || 'OTP verification failed'
      set({ error: errorMessage })
      return { success: false, error: errorMessage }
    } finally {
      set({ isLoading: false })
    }
  },

  /**
   * Refresh access token: POST /api/token/refresh/ with refresh token
   */
  refreshAccessToken: async () => {
    const { refreshToken, setTokens } = get()

    if (!refreshToken) {
      return false
    }

    try {
      const response = await fetch(ENDPOINTS.REFRESH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: refreshToken }),
      })

      if (!response.ok) {
        throw new Error('Token refresh failed')
      }

      const data = await response.json()
      const { access, refresh } = data

      // Update tokens in Store and sessionStorage
      setTokens(access, refresh)
      return true
    } catch {
      // Refresh failed - clear auth
      get().logout()
      return false
    }
  },

  /**
   * Update tokens in state and sessionStorage
   */
  setTokens: (accessToken, refreshToken) => {
    sessionStorage.setItem('accessToken', accessToken)
    sessionStorage.setItem('refreshToken', refreshToken)
    set({ accessToken, refreshToken })
  },

  /**
   * Logout: POST /api/auth/logout/ and clear all auth state
   */
  logout: async (isExpired = false) => {
    const { accessToken, refreshToken } = get()

    try {
      if (accessToken && refreshToken) {
        await fetch(ENDPOINTS.LOGOUT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ refresh: refreshToken }),
        })
      }
    } catch (err) {
      console.error('Logout API error:', err)
    } finally {
      // Clear sessionStorage and state regardless of API response
      sessionStorage.removeItem('accessToken')
      sessionStorage.removeItem('refreshToken')
      sessionStorage.removeItem('user')

      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        error: null,
      })

      if (isExpired) {
        const currentPath = getAppRelativeCurrentPath();
        const loginUrl = buildLoginRedirectUrl(currentPath, { expired: 'true' });
        window.location.href = loginUrl;
      } else {
        window.location.href = '/login';
      }
    }
  },

  /**
   * Fetch user profile: GET /api/auth/me/
   * Called after login to populate user details
   */
  fetchUserProfile: async () => {

    const { accessToken } = get()

    if (!accessToken) {
      return null
    }

    try {
      const response = await fetch(ENDPOINTS.ME, {
        method: 'GET',
        headers: get().getHeaders(),
      })

      if (response.status === 401) {
        get().logout(true);
        return null;
      }

      if (!response.ok) {
        throw new Error('Failed to fetch user profile')
      }

      const user = await response.json()
      sessionStorage.setItem('user', JSON.stringify(user))
      set({ user })
      return user
    } catch (err) {
      console.error('Fetch user profile error:', err)
      return null
    }
  },

  /**
   * Clear error message
   */
  clearError: () => set({ error: null }),
}))
