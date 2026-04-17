import { apiGet } from './client'

export async function getAttendance() {
  return apiGet('/attendance/')
}
