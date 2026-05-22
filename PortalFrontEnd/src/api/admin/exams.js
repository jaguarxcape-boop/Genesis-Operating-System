import { apiGet, apiPost, apiPatch, apiDelete, apiDownload } from '../auth/client';

const examApi = {
  // Mock Examinations
  getMockExams: () => apiGet('/exams/mock-exams/'),
  createMockExam: (data) => apiPost('/exams/mock-exams/', data),
  updateMockExam: (id, data) => apiPatch(`/exams/mock-exams/${id}/`, data),
  deleteMockExam: (id) => apiDelete(`/exams/mock-exams/${id}/`),
  recalculateGrades: (id) => apiPost(`/exams/mock-exams/${id}/recalculate_grades/`),

  // Mock Results
  getMockResults: (mockId) => apiGet(`/exams/mock-results/?mock_id=${mockId}`),
  importMockResults: (mockId, file, subjectId = null, dryRun = false) => {
    const formData = new FormData();
    formData.append('mock_id', mockId);
    formData.append('file', file);
    if (subjectId) formData.append('subject_id', subjectId);
    if (dryRun) formData.append('dry_run', 'true');
    return apiPost('/exams/mock-results/import-excel/', formData);
  },
  getMockAnalytics: (yearId, formId) => {
    return apiGet(`/exams/mock-results/analytics/?year_id=${yearId || ''}&form_id=${formId || ''}`);
  },
  getImportedSubjects: (mockId) => {
    return apiGet(`/exams/mock-results/imported-subjects/?mock_id=${mockId}`);
  },
  deleteMockResultsPerSubject: (mockId, subjectId) => {
    return apiDelete(`/exams/mock-results/delete-subject-results/?mock_id=${mockId}&subject_id=${subjectId}`);
  },
  downloadTemplate: (formId, subjectId, yearId, mockId) => {
    const params = { 
      form_id: formId || '', 
      subject_id: subjectId || '' 
    };
    if (yearId) params.year_id = yearId;
    if (mockId) params.mock_id = mockId;
    const query = new URLSearchParams(params).toString();
    return apiDownload(`/exams/mock-results/download-template/?${query}`, null);
  },

  // Mock Grading Systems
  getGradingSystems: () => apiGet('/exams/mock-grading-systems/'),
  createGradingSystem: (data) => apiPost('/exams/mock-grading-systems/', data),
  updateGradingSystem: (id, data) => apiPatch(`/exams/mock-grading-systems/${id}/`, data),
  deleteGradingSystem: (id) => apiDelete(`/exams/mock-grading-systems/${id}/`),

  // Mock Grading Scales
  getGradingScales: (systemId) => apiGet(`/exams/mock-grading-scales/${systemId ? `?system_id=${systemId}` : ''}`),
  createGradingScale: (data) => apiPost('/exams/mock-grading-scales/', data),
  updateGradingScale: (id, data) => apiPatch(`/exams/mock-grading-scales/${id}/`, data),
  deleteGradingScale: (id) => apiDelete(`/exams/mock-grading-scales/${id}/`),

  // Student specific mock analytics
  getStudentMockAnalytics: (studentId) => apiGet(`/exams/mock-results/student-analytics/?student_id=${studentId}`),
  getStudentsByForm: (formId) => apiGet(`/admin/students/enrollments/?form_id=${formId}&status=ACTIVE&is_current=true`),
};

export default examApi;
