import { apiGet } from './client'

export async function getSubjects() {
  return apiGet('/subjects/')
}
