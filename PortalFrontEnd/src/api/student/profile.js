import { apiGet, apiPatch } from '../auth/client';

export async function fetchStudentProfile() {
  const response = await apiGet('/profile/');
  return response;
}

/**
 * Update student profile (nested user + profile fields)
 */
export async function updateStudentProfile(data) {
  return apiPatch('/auth/me/', data);
}
