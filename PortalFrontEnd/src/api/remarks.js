import { apiGet } from './client'

export async function getRemarks() {
  return apiGet('/remarks/')
}
