/**
 * Student API Endpoints
 * Handles student-specific data fetching: grades, profile, report cards
 * 
 * Note: Dashboard data is now retrieved from the unified /api/dashboard/ endpoint
 * which automatically serves student data based on user role.
 */

import { apiGet } from '../auth/client'

/**
 * Get student grades for a specific term
 * @param {number} termId - Optional term ID; defaults to active term
 */
export async function studentGetGrades(termId = null) {
  let endpoint = '/student/grades/'
  if (termId) {
    endpoint += `?term_id=${termId}`
  }
  return apiGet(endpoint)
}

/**
 * Get student profile and enrollment details
 */
export async function studentGetProfile() {
  return apiGet('/student/profile/')
}

/**
 * Get report card for a specific academic year and term
 * @param {number} yearId - Academic year ID
 * @param {number} termId - Term ID
 */
export async function studentGetReportCard(yearId, termId) {
  if (termId && termId !== 'active') {
    return apiGet(`/student/report-card/${termId}/`)
  }
  return apiGet('/student/report-card/')
}

/**
 * Get student attendance records
 */
export async function studentGetAttendance() {
  return apiGet('/student/attendance/')
}

/**
 * Get student subjects
 */
export async function studentGetSubjects() {
  return apiGet('/student/subjects/')
}

/**
 * Get student cumulative results/transcripts
 */
export async function studentGetResults() {
  return apiGet('/student/results/')
}

/**
 * Get class teacher remarks for the student
 */
export async function studentGetRemarks() {
  return apiGet('/student/remarks/')
}

/**
 * Get print URL for report card (PDF generation)
 */
export function studentGetReportCardPrintUrl(yearId, termId) {
  return `${window.API_BASE_URL || ''}/student/report-card/print/?year_id=${yearId}&term_id=${termId}`
}

/**
 * Get student performance analytics, optionally including the AI coach.
 */
export async function studentGetAnalytics(includeAi = false) {
  return apiGet(`/student/analytics/?include_ai=${includeAi ? '1' : '0'}`)
}
