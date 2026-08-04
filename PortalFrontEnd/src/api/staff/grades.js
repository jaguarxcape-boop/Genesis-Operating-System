import { apiGet } from '../auth/client'

export async function getGrades() {
  return apiGet('/grades/')
}
