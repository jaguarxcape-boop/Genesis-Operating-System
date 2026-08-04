import { apiGet, apiPost } from '../auth/client';

/**
 * Student Finance API
 * Managed institutional ledger and Paystack flows
 */

export const getStudentDashboard = () => apiGet('/finance/student-portal/dashboard/');

export const initializePayment = (amount) => apiPost('/finance/student-portal/pay/initialize/', { amount });

export const verifyPayment = (reference) => apiPost('/finance/student-portal/pay/verify/', { reference });

export const uploadReceipt = (formData) => {
  return fetch('/api/finance/student-portal/upload-receipt/', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${sessionStorage.getItem('token') || ''}`
    },
    body: formData
  }).then(res => {
    if (!res.ok) return res.json().then(err => { throw new Error(err.detail || 'Upload failed'); });
    return res.json();
  });
};

