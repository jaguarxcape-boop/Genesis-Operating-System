/**
 * Dashboard API Endpoints
 * Unified dashboard endpoint that returns different data based on user role
 */

import { apiGet } from '../auth/client'

/**
 * Get dashboard data based on authenticated user's role
 * 
 * Returns different data for:
 *   - STUDENT: Grades, attendance, form info, etc.
 *   - TEACHER: Classes, students, pending work, etc.
 *   - ADMIN: Admin dashboard metrics
 * 
 * Automatically determined by the backend based on user.role
 */
export async function getDashboard() {
  return apiGet('/dashboard/')
}
