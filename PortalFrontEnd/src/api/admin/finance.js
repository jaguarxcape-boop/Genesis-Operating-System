import { apiGet, apiPost, apiPatch } from '../auth/client';

/**
 * Finance API Service
 * Handles all financial ledger and fee management requests
 */

export const getLedgers = () => apiGet('/finance/ledgers/');
export const getLedgerDetails = (id) => apiGet(`/finance/ledgers/${id}/`);

export const getFeeStructures = () => apiGet('/finance/structures/');
export const createFeeStructure = (data) => apiPost('/finance/structures/', data);
export const updateFeeStructure = (id, data) => apiPatch(`/finance/structures/${id}/`, data);
export const deleteFeeStructure = (id) => apiPatch(`/finance/structures/${id}/`, { is_active: false }); // Assuming soft delete if possible, or use apiDelete

export const getFeeCategories = () => apiGet('/finance/categories/');
export const createFeeCategory = (data) => apiPost('/finance/categories/', data);

export const getTransactions = () => apiGet('/finance/transactions/');
export const createTransaction = (data) => apiPost('/finance/transactions/', data);

export const invoiceTerm = (termId) => apiPost(`/finance/ops/invoice-term/${termId}/`);

export const getPayrollProfiles = () => apiGet('/finance/payroll/');
export const processSalary = (data) => apiPost('/finance/salary-payments/', data);

export const getFinanceStats = () => apiGet('/finance/ops/stats/');
