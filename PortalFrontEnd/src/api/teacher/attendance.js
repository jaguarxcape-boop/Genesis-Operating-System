import { apiGet } from '../auth/client'

export async function getAttendance() {
  return apiGet('/attendance/')
}
