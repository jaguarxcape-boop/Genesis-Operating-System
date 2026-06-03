import { apiGet, apiPatch } from '../auth/client';

export async function fetchStudentProfile() {
  const response = await apiGet('/profile/');
  return response;
}
