import { apiGet, apiPost } from '../auth/client';

/**
 * Student Finance API
 * Managed institutional ledger and Paystack flows
 */

export const getStudentDashboard = () => apiGet('/finance/student-portal/dashboard/');

export const initializePayment = (amount) => apiPost('/finance/student-portal/pay/initialize/', { amount });

export const verifyPayment = (reference) => apiPost('/finance/student-portal/pay/verify/', { reference });
