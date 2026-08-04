import { apiGet, apiPatch } from '../auth/client';

export async function fetchStudentProfile() {
  const response = await apiGet('/profile/');
  return response;
}

export async function updateGuardianEmail(email) {
  const response = await apiPatch('/profile/', { guardian_email: email });
  return response;
}
