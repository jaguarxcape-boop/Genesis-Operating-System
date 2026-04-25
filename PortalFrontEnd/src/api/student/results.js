import { apiGet } from '../auth/client'

export async function getResults() {
  return apiGet('/results/')
}
