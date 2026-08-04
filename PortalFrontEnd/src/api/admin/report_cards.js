import { apiGet, apiPatch } from '../auth/client';

const API_BASE = '/api/';

// Note: Django routes are mounted under /api/ in Website_Portal/Website_Portal/urls.py
// and /api/ prefix is handled by the SPA client.

export const adminGetReportCardTemplates = () => {
  return apiGet('/admin/report-card/templates/');
};

export const adminGetReportCardTemplatePreview = ({ templateId, studentId, termId } = {}) => {
  const params = new URLSearchParams();
  if (!templateId) throw new Error('templateId is required');
  params.append('template_id', templateId);
  if (studentId) params.append('student_id', studentId);
  if (termId) params.append('term_id', termId);

  return apiGet(`/admin/report-card/template-preview/?${params.toString()}`);
};

export const adminSetReportCardTemplate = (templateId) => {
  return apiPatch('/admin/report-card/set-template/', { template_id: templateId });
};
