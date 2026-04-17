import { apiGet } from './client'

export async function getGrades() {
  return apiGet('/grades/')
}
