/**
 * useAuth Hook
 * Convenient hook to access auth store and methods
 * Uses separate selectors for each value to ensure stability
 */

import { useMemo } from 'react'
import { useAuthStore } from '../store/authStore'

export function useAuth() {
  // Use separate selectors to avoid object recreation issues
  const user = useAuthStore((state) => state.user)
  const accessToken = useAuthStore((state) => state.accessToken)
  const refreshToken = useAuthStore((state) => state.refreshToken)
  const isLoading = useAuthStore((state) => state.isLoading)
  const error = useAuthStore((state) => state.error)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const login = useAuthStore((state) => state.login)
  const logout = useAuthStore((state) => state.logout)
  const clearError = useAuthStore((state) => state.clearError)
  const fetchUserProfile = useAuthStore((state) => state.fetchUserProfile)
  const verifyOtp = useAuthStore((state) => state.verifyOtp)
  const resendOtp = useAuthStore((state) => state.resendOtp)

  // Memoize the returned object to maintain reference stability
  return useMemo(
    () => ({
      user,
      accessToken,
      refreshToken,
      isLoading,
      error,
      isAuthenticated,
      login,
      logout,
      clearError,
      fetchUserProfile,
      verifyOtp,
      resendOtp,
    }),
    [user, accessToken, refreshToken, isLoading, error, isAuthenticated, login, logout, clearError, fetchUserProfile, verifyOtp, resendOtp]
  )
}
