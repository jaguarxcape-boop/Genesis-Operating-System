// src/api/profile.js
import { apiGet } from './client';

export async function fetchStudentProfile() {
  const response = await apiGet('/profile/');
  return response;
}
