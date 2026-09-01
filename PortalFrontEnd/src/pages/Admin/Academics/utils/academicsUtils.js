// Helper: format ISO date strings to human-readable form
export function formatDate(isoDate, opts = {}) {
  if (!isoDate) return null;
  try {
    const d = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
    if (Number.isNaN(d.getTime())) return isoDate;
    const { weekday = false, locale = undefined } = opts;
    const baseOpts = { year: 'numeric', month: 'short', day: 'numeric' };
    const fmtOpts = weekday ? { weekday: 'short', ...baseOpts } : baseOpts;
    return d.toLocaleDateString(locale, fmtOpts);
  } catch (err) {
    return isoDate;
  }
}

export function isTermClosed(term) {
  return Boolean(term?.is_locked || term?.ended_at);
}

export function getTermStatusLabel(term) {
  if (term?.is_active) return 'ACTIVE';
  if (term?.is_locked) return 'LOCKED';
  if (term?.ended_at) return 'CLOSED';
  return 'INACTIVE';
}

export function getStudentInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function normalizeEnrollmentStatus(enrollment) {
  const raw = enrollment?.status_display || enrollment?.status || (enrollment?.is_current ? 'Active' : 'Transferred');
  const label = String(raw || 'Pending').replace(/_/g, ' ').toLowerCase();
  if (label.includes('active') || label.includes('current')) return 'Active';
  if (label.includes('transfer') || label.includes('alumni') || label.includes('inactive')) return 'Transferred';
  if (label.includes('pending')) return 'Pending';
  return label.replace(/^./, (char) => char.toUpperCase()) || 'Pending';
}

export function getEnrollmentDateValue(enrollment) {
  return enrollment?.created_at || enrollment?.date_enrolled || enrollment?.admission_date || enrollment?.updated_at || '';
}

export function buildStudentProfileFromEnrollment(enrollment) {
  const [firstName = '', ...restNames] = String(enrollment?.student_name || '').trim().split(/\s+/).filter(Boolean);
  return {
    id: enrollment?.student,
    uuid: enrollment?.student_uuid || enrollment?.uuid,
    user_first_name: enrollment?.user_first_name || firstName,
    user_last_name: enrollment?.user_last_name || restNames.join(' '),
    user_email: enrollment?.user_email || enrollment?.email || '',
    user_username: enrollment?.user_username || enrollment?.admission_number || '',
    admission_number: enrollment?.admission_number,
    gender: enrollment?.gender,
    form: enrollment?.form,
    form_name: enrollment?.form_name,
    department: enrollment?.department,
    department_name: enrollment?.department_name,
    is_active: normalizeEnrollmentStatus(enrollment) === 'Active',
    ...enrollment,
  };
}

export function exportEnrollmentsCsv(enrollments, formName = 'class') {
  const headers = ['Student', 'Admission Number', 'Gender', 'Date Enrolled', 'Status'];
  const rows = enrollments.map((enrollment) => [
    enrollment.student_name || '',
    enrollment.admission_number || '',
    enrollment.gender || '',
    formatDate(getEnrollmentDateValue(enrollment)) || '',
    normalizeEnrollmentStatus(enrollment),
  ]);
  const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${String(formName || 'class').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-enrollments.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getWindowFormDefaults() {
  const pad = n => String(n).padStart(2, '0');
  const now = new Date();
  const later = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const toLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { name: '', starts_at: toLocal(now), ends_at: toLocal(later), ca_editing_allowed: false, exam_editing_allowed: false };
}
