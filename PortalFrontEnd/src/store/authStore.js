import { create } from 'zustand'

/**
 * Authentication Store (Zustand)
 * Manages user session, tokens, and authentication state
 */
export const useAuthStore = create((set, get) => ({
  // State
  user: null,
  accessToken: null,
  refreshToken: null,
  // Start in a loading state until bootstrapAuth runs
  isLoading: true,
  error: null,
  isAuthenticated: false,

  /**
   * Restore tokens and user data from localStorage (called on app load)
   */
  bootstrapAuth: () => {
    set({ isLoading: true })
    try {
      const storedAccessToken = localStorage.getItem('accessToken')
      const storedRefreshToken = localStorage.getItem('refreshToken')
      const storedUser = localStorage.getItem('user')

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
          isAuthenticated: true,
        })
        return
      }

      // No valid tokens found - ensure cleared state
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')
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

      const response = await fetch('http://localhost:8000/api/auth/me/', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
      })

      if (!response.ok) {
        throw new Error('Failed to fetch user data')
      }

      const user = await response.json()

      // Store user data in localStorage and Zustand
      localStorage.setItem('user', JSON.stringify(user))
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
  login: async (username, password, role = 'STUDENT') => {
    set({ isLoading: true, error: null })
    try {
      // Step 1: Get tokens from /api/token/
      const tokenResponse = await fetch('http://localhost:8000/api/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role }),
      })

      if (!tokenResponse.ok) {
        const errorData = await tokenResponse.json()
        throw new Error(errorData.detail || 'Login failed')
      }

      const tokenData = await tokenResponse.json()
      const { access, refresh } = tokenData

      // Step 2: Store tokens in localStorage and Zustand
      localStorage.setItem('accessToken', access)
      localStorage.setItem('refreshToken', refresh)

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
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')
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
      const response = await fetch('http://localhost:8000/api/token/refresh/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh: refreshToken }),
      })

      if (!response.ok) {
        throw new Error('Token refresh failed')
      }

      const data = await response.json()
      const { access, refresh } = data

      // Update tokens in Store and localStorage
      setTokens(access, refresh)
      return true
    } catch (err) {
      // Refresh failed - clear auth
      get().logout()
      return false
    }
  },

  /**
   * Update tokens in state and localStorage
   */
  setTokens: (accessToken, refreshToken) => {
    localStorage.setItem('accessToken', accessToken)
    localStorage.setItem('refreshToken', refreshToken)
    set({ accessToken, refreshToken })
  },

  /**
   * Logout: POST /api/auth/logout/ and clear all auth state
   */
  logout: async () => {
    const { accessToken, refreshToken } = get()

    try {
      if (accessToken && refreshToken) {
        await fetch('http://localhost:8000/api/auth/logout/', {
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
      // Clear localStorage and state regardless of API response
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
      localStorage.removeItem('user')

      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        error: null,
      })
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
      const response = await fetch('http://localhost:8000/api/auth/me/', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
      })

      if (!response.ok) {
        throw new Error('Failed to fetch user profile')
      }

      const user = await response.json()
      localStorage.setItem('user', JSON.stringify(user))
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
