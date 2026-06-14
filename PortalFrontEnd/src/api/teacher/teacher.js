/**
 * Teacher API Endpoints
 * Handles teacher-specific data: dashboard, assignments, class lists, marks, attendance, remarks
 */

import { apiGet, apiPatch, apiPost, apiDownload } from '../auth/client'

/**
 * Download an Excel template for grading and remarks
 * @param {number|string} assignmentId - Assignment ID
 * @param {string} filename 
 * @param {string} type - 'form' or 'subject'
 */
export async function teacherGetAssessmentTemplate(assignmentId, filename, type = 'form') {
  return apiDownload(`/teacher/class-students/export/?assignment_id=${assignmentId}&type=${type}`, filename)
}

/**
 * Import student assessments from Excel (Legacy File Upload)
 * @param {File} file 
 */
export async function teacherImportAssessments(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPost('/teacher/class-students/import/', formData)
}

/**
 * Import student assessments via chunked JSON payload
 * @param {object} payload - { meta_type, assignment_id, rows: [...] }
 */
export async function teacherImportAssessmentsJSON(payload) {
  return apiPost('/teacher/class-students/import/', payload)
}

/**
 * Get teacher assignments (Subjects and Forms) for the active term
 */
export async function teacherGetAssignments() {
  return apiGet('/teacher/assignments/')
}

/**
 * Get student roster for a specific assignment (Subject or Form)
 * @param {number|string} assignmentId 
 * @param {string} type - 'SUBJECT' or 'FORM'
 */
export async function teacherGetClassStudents(assignmentId, type) {
  return apiGet(`/teacher/class-students/?assignment_id=${assignmentId}&type=${type}`)
}

/**
 * Submit grades (individual or bulk)
 * @param {array} grades - [{ grade_id, scores: { test_1, ... } }]
 */
export async function teacherSubmitGrades(grades) {
  return apiPost('/teacher/submit-grades/', { grades })
}

/**
 * Submit attendance for a class
 * @param {number|string} formId 
 * @param {string} date - 'YYYY-MM-DD'
 * @param {array} records - [{ student_id, status }]
 */
/**
 * Submit attendance for a class
 * @param {number|string} formId 
 * @param {string} date - 'YYYY-MM-DD'
 * @param {array} records - [{ student_id, status }]
 */
export async function teacherSubmitAttendance(formId, date, records) {
  return apiPost('/teacher/submit-attendance/', {
    form_id: formId,
    date: date,
    records: records
  })
}

/**
 * Get the full attendance register context for a form
 * @param {number|string} formId 
 */
export async function teacherGetAttendanceRegister(formId) {
  return apiGet(`/teacher/attendance-register/?form_id=${formId}`)
}

/**
 * Bulk mark students as PRESENT for selected days
 * @param {number|string} formId 
 * @param {array} studentIds 
 * @param {array} dayIds 
 */
export async function teacherBulkMarkAttendance(formId, studentIds, dayIds) {
  return apiPost('/teacher/bulk-attendance/', {
    form_id: formId,
    student_ids: studentIds,
    calendar_day_ids: dayIds
  })
}

/**
 * Submit remarks for students
 * @param {array} remarks - [{ remark_id, remark, conduct, interest }]
 */
export async function teacherSubmitRemarks(remarks) {
  return apiPost('/teacher/submit-remarks/', { remarks })
}

/**
 * Get detailed teacher profile
 */
export async function teacherGetProfile() {
  return apiGet('/teacher/profile/')
}

/**
 * Update teacher profile (nested user + profile fields)
 * @param {object} data - { first_name, last_name, other_names, email, username, phone_number, profile_picture, ... }
 */
export async function teacherUpdateProfile(data) {
  // If data contains a File object (profile_picture), we must use FormData
  if (data.profile_picture instanceof File) {
    const formData = new FormData()
    Object.keys(data).forEach(key => {
      if (data[key] !== undefined && data[key] !== null) {
        formData.append(key, data[key])
      }
    })
    return apiPatch('/auth/me/', formData)
  }
  
  return apiPatch('/auth/me/', data)
}

/**
 * Get detailed analytics for a subject assignment
 * @param {number|string} assignmentId 
 */
export async function teacherGetAssignmentDetail(assignmentId) {
  return apiGet(`/teacher/assignment-detail/${assignmentId}/`)
}

/**
 * Get recent audit logs for the teacher
 */
export async function teacherGetAuditLog() {
  return apiGet('/teacher/audit-log/')
}

/**
 * Change teacher password
 * @param {string} oldPassword 
 * @param {string} newPassword 
 */
export async function teacherChangePassword(oldPassword, newPassword) {
  return apiPost('/teacher/change-password/', {
    old_password: oldPassword,
    new_password: newPassword
  })
}

/**
 * Get class performance analytics
 * @param {number|string} assignmentId 
 * @param {string} type - 'SUBJECT' or 'FORM'
 */
export async function teacherGetClassAnalytics(assignmentId, type) {
  return apiGet(`/teacher/class-analytics/?assignment_id=${assignmentId}&type=${type}`)
}
