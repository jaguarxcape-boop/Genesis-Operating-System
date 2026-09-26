/**
 * Teacher API Endpoints
 * Handles teacher-specific data: dashboard, assignments, class lists, marks, attendance, remarks
 */

import * as XLSX from 'xlsx'
import { apiGet, apiPatch, apiPost, apiDownload } from '../auth/client'

// ... existing code ...

const IMPORT_CHUNK_SIZE = Math.max(
  1,
  Number.parseInt(import.meta.env.VITE_IMPORT_CHUNK_SIZE || '3', 10) || 3
)

const ATTENDANCE_CHUNK_SIZE = 50;

/**
 * Import student assessments from Excel in chunks
 * @param {File} file - The Excel file to import
 * @param {function} onProgress - Callback for progress updates (current, total)
 * @param {number|string} expectedAssignmentId - Assignment currently open in the UI
 * @returns {Promise<Array>} - Aggregated responses from all chunks
 */
export async function teacherImportAssessmentsChunked(file, onProgress, expectedAssignmentId = null) {
  const reader = new FileReader();

  return new Promise((resolve, reject) => {
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        const jsonSheet = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false });

        if (jsonSheet.length < 4) {
          throw new Error("Excel file is too short. Expected metadata, headers, and at least one student row.");
        }

        const metaRowIndex = jsonSheet.findIndex(row => row?.[0] === 'META_TYPE');
        if (metaRowIndex === -1) {
          throw new Error("Could not find the hidden metadata row. Please use a fresh exported template.");
        }

        // Exported templates put metadata on row 1 and headers two rows later.
        const metaRow = jsonSheet[metaRowIndex];
        const meta_type = metaRow[1];
        const assignment_id = metaRow[3];

        if (!meta_type || !assignment_id) {
          throw new Error("Could not extract template metadata. Please use a fresh exported template.");
        }

        if (meta_type !== 'GRADING_SUBJECT') {
          throw new Error("This page only accepts subject grading templates.");
        }

        if (expectedAssignmentId && String(assignment_id) !== String(expectedAssignmentId)) {
          throw new Error("This template belongs to a different subject assignment. Open the matching grade sheet before importing.");
        }

        const headerRowIndex = metaRowIndex + 2;
        const studentRows = jsonSheet.slice(headerRowIndex + 1);

        if (studentRows.length === 0) {
          throw new Error("No student data found in the Excel file.");
        }

        const students = studentRows
          .map(row => ({
            admission_number: row[0],
            test_1: row[3] ?? null,
            group_work: row[4] ?? null,
            test_2: row[5] ?? null,
            project_work: row[6] ?? null,
            exam_score: row[7] ?? null,
          }))
          .filter(student => {
            if (!student.admission_number) {
              return false;
            }
            const admissionNumber = String(student.admission_number).trim();
            if (!admissionNumber || admissionNumber.toLowerCase().includes('certified by')) {
              return false;
            }
            student.admission_number = admissionNumber;
            return true;
          });

        if (students.length === 0) {
          throw new Error("No valid student rows found in the Excel file.");
        }

        const numericFields = ['test_1', 'group_work', 'test_2', 'project_work', 'exam_score'];
        students.forEach(student => {
          numericFields.forEach(field => {
            if (student[field] === '') {
              student[field] = null;
            }
            if (student[field] !== null && student[field] !== undefined) {
              const numericValue = Number(student[field]);
              if (!Number.isFinite(numericValue)) {
                throw new Error(`Invalid numeric value for ${student.admission_number}.`);
              }
              student[field] = Math.round(numericValue);
            }
          });
        });

        const chunkSize = IMPORT_CHUNK_SIZE;
        const allResponses = [];

        if (onProgress) {
          onProgress(0, students.length);
        }

        for (let i = 0; i < students.length; i += chunkSize) {
          const chunk = students.slice(i, i + chunkSize);
          const payload = {
            meta_type,
            assignment_id,
            students: chunk
          };

          const response = await apiPost('/staff/class-students/import-chunk/', payload);
          allResponses.push(response);

          if (onProgress) {
            onProgress(Math.min(i + chunkSize, students.length), students.length);
          }
        }

        resolve(allResponses);

      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = (error) => {
      reject(error);
    };

    reader.readAsArrayBuffer(file);
  });
}

/**
 * Import class teacher remarks from Excel in chunks
 * @param {File} file - The Excel file to import
 * @param {function} onProgress - Callback for progress updates (current, total)
 * @param {number|string} expectedAssignmentId - Form assignment currently open in the UI
 * @returns {Promise<Array>} - Aggregated responses from all chunks
 */
export async function teacherImportRemarksChunked(file, onProgress, expectedAssignmentId = null) {
  const reader = new FileReader();

  return new Promise((resolve, reject) => {
    reader.onload = async (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames.includes('Evaluation & Conduct')
          ? 'Evaluation & Conduct'
          : workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];

        const jsonSheet = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: false });

        if (jsonSheet.length < 4) {
          throw new Error("Excel file is too short. Expected metadata, headers, and at least one student row.");
        }

        const metaRowIndex = jsonSheet.findIndex(row => row?.[0] === 'META_TYPE');
        if (metaRowIndex === -1) {
          throw new Error("Could not find the hidden metadata row. Please use a fresh exported template.");
        }

        const metaRow = jsonSheet[metaRowIndex];
        const meta_type = metaRow[1];
        const assignment_id = metaRow[3];

        if (!meta_type || !assignment_id) {
          throw new Error("Could not extract template metadata. Please use a fresh exported template.");
        }

        if (meta_type !== 'REMARKS') {
          throw new Error("This page only accepts class remarks templates.");
        }

        if (expectedAssignmentId && String(assignment_id) !== String(expectedAssignmentId)) {
          throw new Error("This template belongs to a different class. Open the matching remarks sheet before importing.");
        }

        const headerRowIndex = metaRowIndex + 2;
        const studentRows = jsonSheet.slice(headerRowIndex + 1);

        if (studentRows.length === 0) {
          throw new Error("No student data found in the Excel file.");
        }

        const students = studentRows
          .map(row => ({
            admission_number: row[0],
            conduct: row[3] ?? '',
            interest: row[4] ?? '',
            narrative: row[5] ?? '',
          }))
          .filter(student => {
            if (!student.admission_number) {
              return false;
            }
            const admissionNumber = String(student.admission_number).trim();
            if (!admissionNumber || admissionNumber.toLowerCase().includes('certified by')) {
              return false;
            }
            student.admission_number = admissionNumber;
            return true;
          });

        if (students.length === 0) {
          throw new Error("No valid student rows found in the Excel file.");
        }

        const chunkSize = IMPORT_CHUNK_SIZE;
        const allResponses = [];

        if (onProgress) {
          onProgress(0, students.length);
        }

        for (let i = 0; i < students.length; i += chunkSize) {
          const chunk = students.slice(i, i + chunkSize);
          const payload = {
            meta_type,
            assignment_id,
            students: chunk
          };

          const response = await apiPost('/staff/class-students/import-chunk/', payload);
          allResponses.push(response);

          if (onProgress) {
            onProgress(Math.min(i + chunkSize, students.length), students.length);
          }
        }

        resolve(allResponses);

      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = (error) => {
      reject(error);
    };

    reader.readAsArrayBuffer(file);
  });
}

/**
 * Download an Excel template for grading and remarks
 * @param {number|string} assignmentId - Assignment ID
 * @param {string} filename 
 * @param {string} type - 'form' or 'subject'
 */
export async function teacherGetAssessmentTemplate(assignmentId, filename, type = 'form') {
  return apiDownload(`/staff/class-students/export/?assignment_id=${assignmentId}&type=${type}`, filename)
}

/**
 * Import student assessments from Excel
 * @param {File} file 
 */
export async function teacherImportAssessments(file) {
  const formData = new FormData()
  formData.append('file', file)
  return apiPost('/staff/class-students/import/', formData)
}

/**
 * Get teacher assignments (Subjects and Forms) for the active term
 */
export async function teacherGetAssignments() {
  return apiGet('/staff/assignments/')
}

/**
 * Get student roster for a specific assignment (Subject or Form)
 * @param {number|string} assignmentId 
 * @param {string} type - 'SUBJECT' or 'FORM'
 */
export async function teacherGetClassStudents(assignmentId, type) {
  return apiGet(`/staff/class-students/?assignment_id=${assignmentId}&type=${type}`)
}
      
/**
 * Generate AI remarks for students
 * @param {string} assignmentId - Form Assignment ID
 * @param {array} students - Array of student context objects
 */
export async function teacherGenerateAIRemarks(assignmentId, students) {
  return apiPost('/staff/generate-remarks-ai/', { assignment_id: assignmentId, students }, { timeoutMs: 120000 })
}

/**
 * Submit grades (individual or bulk)
 * @param {array} grades - [{ grade_id, scores: { test_1, ... } }]
 */
export async function teacherSubmitGrades(grades) {
  return apiPost('/staff/submit-grades/', { grades })
}

/**
 * Submit attendance for a class
 * @param {number|string} formId 
 * @param {string} date - 'YYYY-MM-DD'
 * @param {array} records - [{ student_id, status }]
 */
export async function teacherSubmitAttendance(formId, date, records) {
  return apiPost('/staff/submit-attendance/', {
    form_id: formId,
    date: date,
    records: records
  })
}

/**
 * Trigger SMS attendance notifications for a specific session
 */
export const teacherNotifyAttendance = async (formId, date) => {
  return await apiPost('/staff/notify-attendance/', { form_id: formId, date });
};

/**
 * Submit attendance for a class in chunks
 * @param {number|string} formId 
 * @param {string} date - 'YYYY-MM-DD'
 * @param {array} records - [{ student_id, status }]
 * @param {function} onProgress - Callback for progress updates (current, total)
 */
export async function teacherSubmitAttendanceChunked(formId, date, records, onProgress) {
  const chunkSize = ATTENDANCE_CHUNK_SIZE;
  const allResponses = [];

  if (onProgress) {
    onProgress(0, records.length);
  }

  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    const response = await teacherSubmitAttendance(formId, date, chunk);
    allResponses.push(response);

    if (onProgress) {
      onProgress(Math.min(i + chunkSize, records.length), records.length);
    }
  }

  return allResponses;
}

/**
 * Get the full attendance register context for a form
 * @param {number|string} formId 
 */
export async function teacherGetAttendanceRegister(formId) {
  return apiGet(`/staff/attendance-register/?form_id=${formId}`)
}

/**
 * Bulk mark students as PRESENT for selected days
 * @param {number|string} formId 
 * @param {array} studentIds 
 * @param {array} dayIds 
 */
export async function teacherBulkMarkAttendance(formId, studentIds, dayIds) {
  return apiPost('/staff/bulk-attendance/', {
    form_id: formId,
    student_ids: studentIds,
    calendar_day_ids: dayIds
  })
}

/**
 * Bulk mark students as PRESENT for selected days in chunks
 * @param {number|string} formId 
 * @param {array} studentIds 
 * @param {array} dayIds 
 * @param {function} onProgress - Callback for progress updates (current, total)
 */
export async function teacherBulkMarkAttendanceChunked(formId, studentIds, dayIds, onProgress) {
  const chunkSize = ATTENDANCE_CHUNK_SIZE;
  const allResponses = [];

  if (onProgress) {
    onProgress(0, studentIds.length);
  }

  for (let i = 0; i < studentIds.length; i += chunkSize) {
    const chunk = studentIds.slice(i, i + chunkSize);
    const response = await teacherBulkMarkAttendance(formId, chunk, dayIds);
    allResponses.push(response);

    if (onProgress) {
      onProgress(Math.min(i + chunkSize, studentIds.length), studentIds.length);
    }
  }

  return allResponses;
}

/**
 * Submit remarks for students
 * @param {array} remarks - [{ remark_id, remark, conduct, interest }]
 */
export async function teacherSubmitRemarks(remarks) {
  return apiPost('/staff/submit-remarks/', { remarks })
}

/**
 * Get detailed teacher profile
 */
export async function teacherGetProfile() {
  return apiGet('/staff/profile/')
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
  return apiGet(`/staff/assignment-detail/${assignmentId}/`)
}

/**
 * Get recent audit logs for the teacher
 */
export async function teacherGetAuditLog() {
  return apiGet('/staff/audit-log/')
}

/**
 * Change teacher password
 * @param {string} oldPassword 
 * @param {string} newPassword 
 */
export async function teacherChangePassword(oldPassword, newPassword) {
  return apiPost('/staff/change-password/', {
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
  return apiGet(`/staff/class-analytics/?assignment_id=${assignmentId}&type=${type}`)
}

/**
 * Generate qualitative AI interpretation of verified class analytics.
 */
export async function teacherGetClassAnalyticsAI(assignmentId, type, tone = 'PROFESSIONAL') {
  return apiPost('/staff/class-analytics-ai/', {
    assignment_id: assignmentId,
    type,
    tone,
  }, { timeoutMs: 120000 })
}

/**
 * =========================================================================
 * DAILY CLASSROOM ASSESSMENTS (FORMATIVE QUICK TESTS & SBA ROLL-UP)
 * =========================================================================
 */

/**
 * Get all daily assessments for a specific subject assignment
 * @param {number|string} assignmentId 
 * @param {number|string} termId (optional)
 */
export async function teacherGetDailyAssessments(assignmentId, termId = null) {
  let url = `/academics/daily-assessments/?assignment_id=${assignmentId}`
  if (termId) url += `&term_id=${termId}`
  return apiGet(url)
}

/**
 * Create a new daily assessment
 * @param {object} payload - { subject_assignment, term, title, assessment_type, topic, max_score, target_sba_component, date_administered }
 */
export async function teacherCreateDailyAssessment(payload) {
  return apiPost('/academics/daily-assessments/', payload)
}

/**
 * Delete a daily assessment
 * @param {number|string} assessmentId 
 */
export async function teacherDeleteDailyAssessment(assessmentId) {
  const { apiDelete } = await import('../auth/client')
  return apiDelete(`/academics/daily-assessments/${assessmentId}/`)
}

/**
 * Get student roster paired with recorded scores for an assessment
 * @param {number|string} assessmentId 
 */
export async function teacherGetDailyScores(assessmentId) {
  return apiGet(`/academics/daily-assessments/${assessmentId}/scores/`)
}

/**
 * Bulk save scores for an assessment
 * @param {number|string} assessmentId 
 * @param {Array} scores - [{ student_id, score, is_absent, quick_note }]
 */
export async function teacherSaveDailyScores(assessmentId, scores) {
  return apiPost(`/academics/daily-assessments/${assessmentId}/scores/`, { scores })
}

/**
 * Get diagnostic analytics for an assessment (mastery health, distribution, struggling students)
 * @param {number|string} assessmentId 
 */
export async function teacherGetDailyAnalytics(assessmentId) {
  return apiGet(`/academics/daily-assessments/${assessmentId}/analytics/`)
}

/**
 * One-click roll up daily tests into official terminal SBA (test_1, test_2, etc.)
 * @param {object} payload - { assessment_ids: [], target_component: 'test_1', method: 'AVERAGE'|'BEST_N', best_n_count: 3, target_max_weight: 20 }
 */
export async function teacherRollupDailyScoresToSBA(payload) {
  return apiPost('/academics/daily-assessments/rollup-sba/', payload)
}

/**
 * Get chronological performance trajectory for a student in this subject assignment
 * @param {number|string} assignmentId 
 * @param {number|string} studentId 
 */
export async function teacherGetStudentTrajectory(assignmentId, studentId) {
  return apiGet(`/academics/daily-assessments/student-trajectory/?assignment_id=${assignmentId}&student_id=${studentId}`)
}

/**
 * Get longitudinal term timeline across all daily assessments for this subject assignment
 * @param {number|string} assignmentId 
 */
export async function teacherGetDailyTermSummary(assignmentId) {
  return apiGet(`/academics/daily-assessments/term-summary/?assignment_id=${assignmentId}`)
}

