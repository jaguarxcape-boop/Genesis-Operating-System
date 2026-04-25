import { apiGet } from '../auth/client'

export async function getRemarks() {
  return apiGet('/remarks/')
}
