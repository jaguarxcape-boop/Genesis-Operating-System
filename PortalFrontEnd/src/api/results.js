import { apiGet } from './client'

export async function getResults() {
  return apiGet('/results/')
}
