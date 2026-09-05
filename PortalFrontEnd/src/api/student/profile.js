import { apiGet, apiPatch, apiPost } from '../auth/client';

export async function fetchStudentProfile() {
  const response = await apiGet('/profile/');
  return response;
}

export async function updateGuardianEmail(email) {
  const response = await apiPatch('/profile/', { guardian_email: email });
  return response;
}

export async function requestGuardianEmailVerification(studentId = null) {
  const payload = studentId ? { student_id: studentId } : {};
  const response = await apiPost('/student/guardian-email/request-verification/', payload);
  return response;
}

export async function verifyGuardianEmailOTP(code, studentId = null) {
  const payload = { code, ...(studentId ? { student_id: studentId } : {}) };
  const response = await apiPost('/student/guardian-email/verify-otp/', payload);
  return response;
}

export async function publicVerifyGuardianEmail(token) {
  const response = await apiPost('/public/verify-guardian-email/', { token });
  return response;
}
