import { apiGet, apiPost, apiPatch, apiDelete } from '../auth/client';

/**
 * Finance API Service
 * Handles all financial ledger and fee management requests
 */

export const getLedgers = () => apiGet('/finance/ledgers/');
export const getLedgerDetails = (id) => apiGet(`/finance/ledgers/${id}/`);

export const getFeeStructures = () => apiGet('/finance/structures/');
export const createFeeStructure = (data) => apiPost('/finance/structures/', data);
export const updateFeeStructure = (id, data) => apiPatch(`/finance/structures/${id}/`, data);
export const deleteFeeStructure = (id) => apiDelete(`/finance/structures/${id}/`); // Assuming soft delete if possible, or use apiDelete

export const getFeeCategories = () => apiGet('/finance/categories/');
export const createFeeCategory = (data) => apiPost('/finance/categories/', data);
export const updateFeeCategory = (id, data) => apiPatch(`/finance/categories/${id}/`, data);
export const deleteFeeCategory = (id) => apiDelete(`/finance/categories/${id}/`);

export const getTransactions = () => apiGet('/finance/transactions/');
export const createTransaction = (data) => apiPost('/finance/transactions/', data);

export const invoiceTerm = (termId) => apiPost(`/finance/ops/invoice-term/${termId}/`);
export const getLatestBillingOperation = () => apiGet('/finance/ops/latest-billing/');

export const getPayrollProfiles = () => apiGet('/finance/payroll/');
export const processSalary = (data) => apiPost('/finance/salary-payments/', data);

export const getFinanceStats = (termId = null) => {
  const url = termId ? `/finance/ops/stats/?term_id=${termId}` : '/finance/ops/stats/';
  return apiGet(url);
};
export const getFinanceReports = () => apiGet('/finance/ops/reports/');
export const getTermProgression = () => apiGet('/finance/ops/term-progression/');
export const getYearComparison = () => apiGet('/finance/ops/year-comparison/');
export const closeYear = (yearId) => apiPost('/finance/ops/close_year/', { year_id: yearId });
