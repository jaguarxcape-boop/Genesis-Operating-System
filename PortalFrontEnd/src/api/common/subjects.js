import { apiGet } from '../auth/client'

export async function getSubjects() {
  return apiGet('/student/subjects/')
}
